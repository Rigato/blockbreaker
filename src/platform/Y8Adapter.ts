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
import { injectSdkScript } from './sdkScriptLoader';

/** Always loaded from the Y8 CDN; the portal forbids bundling a local copy. */
export const Y8_SDK_URL = 'https://cdn.y8.com/minimal-sdk/2-0/y8.min.js';

export type Y8AdType = 'start' | 'pause' | 'next' | 'browse' | 'reward';

export interface Y8AdBreakInfo {
  breakStatus?: string;
  breakType?: string;
  breakName?: string;
  breakFormat?: string;
}

export interface Y8ShowAdOptions {
  type?: Y8AdType;
  name?: string;
  beforeAd?: () => void;
  afterAd?: () => void;
  beforeReward?: (showAdFn: () => void) => void;
  adViewed?: () => void;
  adDismissed?: () => void;
  adBreakDone?: (info: Y8AdBreakInfo) => void;
}

export interface Y8AppConfig {
  appId: string;
  autoLogin?: boolean;
}

export interface Y8AdConfig {
  gameId: string;
  preloadAdBreaks?: 'on' | 'auto';
  sound?: 'on' | 'off';
  onReady?: () => void;
}

/** Minimal surface of the Y8 SDK instance used by Bricklike. */
export interface Y8SdkLike {
  init(appConfig: Y8AppConfig, adConfig?: Y8AdConfig): unknown;
  showAd(options: Y8ShowAdOptions): unknown;
}

/** Global as exposed by the official `y8.min.js` script. */
export interface Y8GlobalLike {
  sdk(): Y8SdkLike;
  emitReadyEvent?: () => void;
}

export interface Y8AdapterOptions {
  initDurationMs?: number;
  storage?: BrowserStorage;
}

export function interstitialResultFromY8BreakStatus(
  breakStatus: string | undefined,
): InterstitialResult {
  switch (breakStatus) {
    case 'viewed':
    case 'dismissed':
      return 'shown';
    case 'noAdPreloaded':
    case 'frequencyCapped':
    case 'notReady':
    case 'ignored':
      return 'skipped';
    default:
      return 'failed';
  }
}

export function rewardedResultFromY8BreakStatus(
  breakStatus: string | undefined,
): RewardedResult {
  switch (breakStatus) {
    case 'viewed':
      return 'rewarded';
    case 'dismissed':
      return 'closed';
    case 'noAdPreloaded':
    case 'frequencyCapped':
    case 'notReady':
    case 'ignored':
      return 'skipped';
    default:
      return 'failed';
  }
}

function getY8Global(): Y8GlobalLike | undefined {
  if (typeof window === 'undefined') return undefined;
  const candidate = (window as unknown as { y8?: Y8GlobalLike }).y8;
  return candidate && typeof candidate === 'object' ? candidate : undefined;
}

function readY8Sdk(): Y8SdkLike | undefined {
  const global = getY8Global();
  if (!global || typeof global.sdk !== 'function') return undefined;
  try {
    const sdk = global.sdk();
    return sdk && typeof sdk === 'object' ? sdk : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Loads the Y8 SDK script and resolves its SDK instance on `y8sdk.ready`.
 * `emitReadyEvent()` re-announces readiness when the script already loaded,
 * since the async script may beat this listener and fire the event first.
 */
function waitForY8Sdk(timeoutMs: number): Promise<Y8SdkLike | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(null);
  }

  return new Promise<Y8SdkLike | null>((resolve) => {
    let settled = false;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    let script: HTMLScriptElement | null = null;

    const finish = (sdk: Y8SdkLike | null): void => {
      if (settled) return;
      settled = true;
      if (timeout !== undefined) clearTimeout(timeout);
      window.removeEventListener('y8sdk.ready', check);
      script?.removeEventListener('load', onLoad);
      script?.removeEventListener('error', onError);
      resolve(sdk);
    };

    const check = (): void => {
      const sdk = readY8Sdk();
      if (sdk) finish(sdk);
    };

    const reannounce = (): void => {
      const global = getY8Global();
      if (!global || typeof global.emitReadyEvent !== 'function') return;
      try {
        global.emitReadyEvent();
      } catch {
        // Re-announcing is best-effort; the ready event and timeout still run.
      }
    };

    const onLoad = (): void => {
      reannounce();
      check();
    };
    const onError = (): void => finish(null);

    window.addEventListener('y8sdk.ready', check);
    timeout = setTimeout(() => finish(null), timeoutMs);

    const global = getY8Global();
    if (global) {
      if (typeof global.emitReadyEvent === 'function') reannounce();
      else check();
      return;
    }

    script = injectSdkScript(Y8_SDK_URL);
    if (!script) {
      finish(null);
      return;
    }
    script.addEventListener('load', onLoad, { once: true });
    script.addEventListener('error', onError, { once: true });
  });
}

/**
 * Y8 adapter. The SDK must already be initialized; boot code loads and
 * initializes it through `createY8Service`.
 */
export class Y8Adapter implements PlatformService {
  readonly id = 'y8';
  readonly language: string;
  readonly isAudioEnabled = true;
  readonly storage: BrowserStorage;
  readonly ads: AdsService;

  private readonly sdk: Y8SdkLike;
  private readonly initDurationMs: number | null;
  private adInFlight: 'interstitial' | 'rewarded' | null = null;

  constructor(sdk: Y8SdkLike, options: Y8AdapterOptions = {}) {
    this.sdk = sdk;
    this.language = browserLanguage();
    this.initDurationMs = options.initDurationMs ?? null;
    this.storage = options.storage ?? new BrowserStorage();

    this.ads = {
      get isInterstitialSupported(): boolean {
        return typeof sdk.showAd === 'function';
      },
      get isRewardedSupported(): boolean {
        return typeof sdk.showAd === 'function';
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
      source: 'y8',
      storageKind: this.storage.isPersistent ? 'bridge' : 'memory',
      bridgeVersion: null,
      initDurationMs: this.initDurationMs,
    };
  }

  async sendMessage(
    message: PlatformMessage,
    payload?: PlatformMessagePayload,
  ): Promise<void> {
    // Y8 has no gameplay events; keep a debug trace only.
    console.debug('[platform] y8 message', message, payload ?? {});
  }

  onPauseChanged(listener: (paused: boolean) => void): Unsubscribe {
    return subscribePauseByVisibility(listener);
  }

  onAudioChanged(_listener: (enabled: boolean) => void): Unsubscribe {
    return noopUnsubscribe();
  }

  private showInterstitial(placement: string): Promise<InterstitialResult> {
    const showAd = this.sdk.showAd;
    if (typeof showAd !== 'function') return Promise.resolve('skipped');
    if (this.adInFlight !== null) return Promise.resolve('skipped');
    this.adInFlight = 'interstitial';
    const requestAd = showAd.bind(this.sdk);

    return new Promise<InterstitialResult>((resolve) => {
      const settlement = new AdSettlement<InterstitialResult>(resolve, () => {
        this.adInFlight = null;
      });
      settlement.arm(AD_OPEN_TIMEOUT_MS, () => 'failed');

      try {
        const request = requestAd({
          type: 'next',
          name: placement || 'interstitial',
          beforeAd: () =>
            settlement.arm(INTERSTITIAL_PLAY_TIMEOUT_MS, () => 'failed'),
          afterAd: () => settlement.finish('shown'),
          adBreakDone: (info) =>
            settlement.finish(
              interstitialResultFromY8BreakStatus(info?.breakStatus),
            ),
        });
        swallowThenableRejection(request, () => settlement.finish('failed'));
      } catch {
        settlement.finish('failed');
      }
    });
  }

  private showRewarded(placement: string): Promise<RewardedResult> {
    const showAd = this.sdk.showAd;
    if (typeof showAd !== 'function') return Promise.resolve('skipped');
    if (this.adInFlight !== null) return Promise.resolve('skipped');
    this.adInFlight = 'rewarded';
    const requestAd = showAd.bind(this.sdk);

    return new Promise<RewardedResult>((resolve) => {
      const settlement = new AdSettlement<RewardedResult>(resolve, () => {
        this.adInFlight = null;
      });
      settlement.arm(AD_OPEN_TIMEOUT_MS, () => 'failed');

      try {
        const request = requestAd({
          type: 'reward',
          name: placement || 'reward',
          beforeAd: () =>
            settlement.arm(REWARDED_PLAY_TIMEOUT_MS, () => 'failed'),
          beforeReward: (showAdFn) => {
            settlement.arm(REWARDED_PLAY_TIMEOUT_MS, () => 'failed');
            if (typeof showAdFn !== 'function') {
              settlement.finish('failed');
              return;
            }
            try {
              showAdFn();
            } catch {
              settlement.finish('failed');
            }
          },
          adViewed: () => settlement.finish('rewarded'),
          adDismissed: () => settlement.finish('closed'),
          adBreakDone: (info) =>
            settlement.finish(
              rewardedResultFromY8BreakStatus(info?.breakStatus),
            ),
        });
        swallowThenableRejection(request, () => settlement.finish('failed'));
      } catch {
        settlement.finish('failed');
      }
    });
  }
}

/**
 * Loads and initializes the Y8 SDK. Returns null when the IDs are missing or
 * any step fails so the boot path can fall back instead of hanging.
 */
export async function createY8Service(
  timeoutMs: number = GAME_CONFIG.boot.bridgeInitTimeoutMs,
): Promise<PlatformService | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return null;
  }

  const appId = readEnvValue(import.meta.env.VITE_Y8_APP_ID);
  const gameId = readEnvValue(import.meta.env.VITE_Y8_GAME_ID);
  if (!appId || !gameId) {
    console.warn(
      '[platform] Y8 SDK requires VITE_Y8_APP_ID and VITE_Y8_GAME_ID; using fallback.',
    );
    return null;
  }

  const startedAt = performance.now();

  let sdk: Y8SdkLike | null;
  try {
    sdk = await withTimeout(waitForY8Sdk(timeoutMs), timeoutMs, 'y8.sdk');
  } catch {
    return null;
  }
  if (!sdk || typeof sdk.init !== 'function') return null;

  try {
    const result = sdk.init(
      { appId, autoLogin: true },
      { gameId, preloadAdBreaks: 'auto', sound: 'on' },
    );
    if (isThenable(result)) {
      await withTimeout(Promise.resolve(result), timeoutMs, 'y8.init');
    }
  } catch {
    return null;
  }

  try {
    return new Y8Adapter(sdk, {
      initDurationMs: Math.round(performance.now() - startedAt),
    });
  } catch {
    return null;
  }
}
