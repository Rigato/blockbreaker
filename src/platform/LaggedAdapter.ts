import type {
  AdsService,
  InterstitialResult,
  PlatformDiagnostics,
  PlatformMessage,
  PlatformMessagePayload,
  PlatformService,
  RewardedResult,
  Unsubscribe,
} from '../game/contracts';
import { GAME_CONFIG } from '../game/config';
import { BrowserStorage } from '../storage/BrowserStorage';
import {
  AD_OPEN_TIMEOUT_MS,
  AdSettlement,
  INTERSTITIAL_PLAY_TIMEOUT_MS,
  REWARDED_PLAY_TIMEOUT_MS,
} from './adTiming';
import {
  browserLanguage,
  documentIsHidden,
  isThenable,
  noopUnsubscribe,
  readEnvValue,
  subscribePauseByVisibility,
  swallowThenableRejection,
} from './adapterEnvironment';
import { withTimeout } from './async';
import { loadSdkGlobal } from './sdkScriptLoader';

export const LAGGED_SDK_URL = 'https://lagged.com/api/rev-share/lagged.js';

export interface LaggedApiAdsLike {
  show(onClosed: () => void): unknown;
}

export interface LaggedGEventsLike {
  reward(
    canShowReward: (success: boolean, showAdFn: () => void) => void,
    rewardSuccess: (success: boolean) => void,
  ): unknown;
}

/** Minimal surface of the Lagged SDK instance used by Bricklike. */
export interface LaggedSdkLike {
  readonly APIAds?: LaggedApiAdsLike;
  readonly GEvents?: LaggedGEventsLike;
}

/** Global as loaded by the official `lagged.js` script. */
export interface LaggedGlobalLike extends LaggedSdkLike {
  init(devId: string, pubId: string): unknown;
}

export interface LaggedAdapterOptions {
  initDurationMs?: number;
  storage?: BrowserStorage;
}

function getLaggedGlobal(): LaggedGlobalLike | undefined {
  if (typeof window === 'undefined') return undefined;
  const candidate = (window as unknown as { LaggedAPI?: LaggedGlobalLike })
    .LaggedAPI;
  return candidate && typeof candidate === 'object' ? candidate : undefined;
}

/**
 * Lagged adapter. The SDK must already be initialized; boot code loads and
 * initializes it through `createLaggedService`.
 */
export class LaggedAdapter implements PlatformService {
  readonly id = 'lagged';
  readonly language: string;
  readonly isAudioEnabled = true;
  readonly storage: BrowserStorage;
  readonly ads: AdsService;

  private readonly sdk: LaggedSdkLike;
  private readonly initDurationMs: number | null;
  private adInFlight: 'interstitial' | 'rewarded' | null = null;

  constructor(sdk: LaggedSdkLike, options: LaggedAdapterOptions = {}) {
    this.sdk = sdk;
    this.language = browserLanguage();
    this.initDurationMs = options.initDurationMs ?? null;
    this.storage = options.storage ?? new BrowserStorage();

    this.ads = {
      get isInterstitialSupported(): boolean {
        return typeof sdk.APIAds?.show === 'function';
      },
      get isRewardedSupported(): boolean {
        return typeof sdk.GEvents?.reward === 'function';
      },
      showInterstitial: (placement) => this.showInterstitial(placement),
      showRewarded: (placement) => this.showRewarded(placement),
    };
  }

  get isPaused(): boolean {
    return documentIsHidden();
  }

  get diagnostics(): PlatformDiagnostics {
    return {
      source: 'lagged',
      storageKind: this.storage.isPersistent ? 'bridge' : 'memory',
      bridgeVersion: null,
      initDurationMs: this.initDurationMs,
    };
  }

  async sendMessage(
    message: PlatformMessage,
    payload?: PlatformMessagePayload,
  ): Promise<void> {
    // Lagged has no gameplay events; keep a debug trace only.
    console.debug('[platform] lagged message', message, payload ?? {});
  }

  onPauseChanged(listener: (paused: boolean) => void): Unsubscribe {
    return subscribePauseByVisibility(listener);
  }

  onAudioChanged(_listener: (enabled: boolean) => void): Unsubscribe {
    return noopUnsubscribe();
  }

  private showInterstitial(_placement: string): Promise<InterstitialResult> {
    const apiAds = this.sdk.APIAds;
    if (!apiAds || typeof apiAds.show !== 'function') {
      return Promise.resolve('skipped');
    }
    if (this.adInFlight !== null) return Promise.resolve('skipped');
    this.adInFlight = 'interstitial';
    const show = apiAds.show.bind(apiAds);

    return new Promise<InterstitialResult>((resolve) => {
      const settlement = new AdSettlement<InterstitialResult>(resolve, () => {
        this.adInFlight = null;
      });
      // `APIAds.show` only reports completion (no open event), so the play
      // watchdog covers the whole request instead of a short open window.
      settlement.arm(INTERSTITIAL_PLAY_TIMEOUT_MS, () => 'failed');

      try {
        const request = show(() => settlement.finish('shown'));
        swallowThenableRejection(request, () => settlement.finish('failed'));
      } catch {
        settlement.finish('failed');
      }
    });
  }

  private showRewarded(_placement: string): Promise<RewardedResult> {
    const gEvents = this.sdk.GEvents;
    if (!gEvents || typeof gEvents.reward !== 'function') {
      return Promise.resolve('skipped');
    }
    if (this.adInFlight !== null) return Promise.resolve('skipped');
    this.adInFlight = 'rewarded';
    const requestReward = gEvents.reward.bind(gEvents);

    return new Promise<RewardedResult>((resolve) => {
      const settlement = new AdSettlement<RewardedResult>(resolve, () => {
        this.adInFlight = null;
      });
      // Step 1 answers whether a rewarded ad is available; step 2 plays it.
      settlement.arm(AD_OPEN_TIMEOUT_MS, () => 'failed');

      try {
        const request = requestReward(
          (success, showAdFn) => {
            if (settlement.isSettled) return;
            if (success !== true || typeof showAdFn !== 'function') {
              settlement.finish(success === true ? 'failed' : 'skipped');
              return;
            }
            settlement.arm(REWARDED_PLAY_TIMEOUT_MS, () => 'failed');
            try {
              showAdFn();
            } catch {
              settlement.finish('failed');
            }
          },
          (success) => {
            settlement.finish(success === true ? 'rewarded' : 'closed');
          },
        );
        swallowThenableRejection(request, () => settlement.finish('failed'));
      } catch {
        settlement.finish('failed');
      }
    });
  }
}

/**
 * Loads and initializes the Lagged SDK. Returns null when the IDs are missing
 * or any step fails so the boot path can fall back instead of hanging.
 */
export async function createLaggedService(
  timeoutMs: number = GAME_CONFIG.boot.bridgeInitTimeoutMs,
): Promise<PlatformService | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return null;
  }

  const devId = readEnvValue(import.meta.env.VITE_LAGGED_DEV_ID);
  const pubId = readEnvValue(import.meta.env.VITE_LAGGED_PUB_ID);
  if (!devId || !pubId) {
    console.warn(
      '[platform] Lagged SDK requires VITE_LAGGED_DEV_ID and VITE_LAGGED_PUB_ID; using fallback.',
    );
    return null;
  }

  const startedAt = performance.now();

  let sdk: LaggedGlobalLike | null;
  try {
    sdk = await withTimeout(
      loadSdkGlobal({ src: LAGGED_SDK_URL, timeoutMs, read: getLaggedGlobal }),
      timeoutMs,
      'lagged.sdk',
    );
  } catch {
    return null;
  }
  if (!sdk || typeof sdk.init !== 'function') return null;

  try {
    const result = sdk.init(devId, pubId);
    if (isThenable(result)) {
      await withTimeout(Promise.resolve(result), timeoutMs, 'lagged.init');
    }
  } catch {
    return null;
  }

  try {
    return new LaggedAdapter(sdk, {
      initDurationMs: Math.round(performance.now() - startedAt),
    });
  } catch {
    return null;
  }
}
