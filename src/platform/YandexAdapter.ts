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
  REWARDED_CLOSE_GRACE_MS,
  REWARDED_PLAY_TIMEOUT_MS,
} from './adTiming';
import {
  browserLanguage,
  documentIsHidden,
  noopUnsubscribe,
  subscribePauseByVisibility,
  swallowThenableRejection,
} from './adapterEnvironment';
import { withTimeout } from './async';
import { loadSdkGlobal } from './sdkScriptLoader';

/** Loaded from the Yandex Games host; the relative URL is a portal rule. */
export const YANDEX_SDK_URL = './sdk.js';

export interface YandexAdCallbacks {
  onOpen?: () => void;
  onClose?: (wasShown: boolean) => void;
  onError?: (error: unknown) => void;
}

export interface YandexRewardedCallbacks extends YandexAdCallbacks {
  onRewarded?: () => void;
}

export interface YandexAdLike {
  showFullscreenAdv?(options?: { callbacks?: YandexAdCallbacks }): unknown;
  showRewardedVideo?(options?: { callbacks?: YandexRewardedCallbacks }): unknown;
}

export interface YandexFeaturesLike {
  LoadingAPI?: { ready?: () => void };
  GameplayAPI?: { start?: () => void; stop?: () => void };
}

export interface YandexEnvironmentLike {
  i18n?: { lang?: string | null };
}

/** Minimal surface of the Yandex Games SDK used by Bricklike. */
export interface YandexSdkLike {
  readonly adv?: YandexAdLike;
  readonly features?: YandexFeaturesLike;
  readonly environment?: YandexEnvironmentLike;
}

/** Global as loaded by the official `sdk.js` script. */
export interface YandexGlobalLike {
  init(): Promise<YandexSdkLike> | YandexSdkLike;
}

export interface YandexAdapterOptions {
  initDurationMs?: number;
  storage?: BrowserStorage;
}

function getYandexGlobal(): YandexGlobalLike | undefined {
  if (typeof window === 'undefined') return undefined;
  const candidate = (window as unknown as { YaGames?: YandexGlobalLike })
    .YaGames;
  return candidate && typeof candidate === 'object' ? candidate : undefined;
}

function yandexLanguage(sdk: YandexSdkLike): string {
  try {
    const lang = sdk.environment?.i18n?.lang;
    if (typeof lang === 'string' && lang.length > 0) return lang;
  } catch {
    // Fall through to the browser language.
  }
  return browserLanguage();
}

/**
 * Yandex Games adapter. The SDK must already be initialized; boot code loads
 * and initializes it through `createYandexService`.
 */
export class YandexAdapter implements PlatformService {
  readonly id = 'yandex';
  readonly language: string;
  readonly isAudioEnabled = true;
  readonly storage: BrowserStorage;
  readonly ads: AdsService;

  private readonly sdk: YandexSdkLike;
  private readonly initDurationMs: number | null;
  private adInFlight: 'interstitial' | 'rewarded' | null = null;

  constructor(sdk: YandexSdkLike, options: YandexAdapterOptions = {}) {
    this.sdk = sdk;
    this.language = yandexLanguage(sdk);
    this.initDurationMs = options.initDurationMs ?? null;
    this.storage = options.storage ?? new BrowserStorage();

    this.ads = {
      get isInterstitialSupported(): boolean {
        return typeof sdk.adv?.showFullscreenAdv === 'function';
      },
      get isRewardedSupported(): boolean {
        return typeof sdk.adv?.showRewardedVideo === 'function';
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
      source: 'yandex',
      storageKind: this.storage.isPersistent ? 'bridge' : 'memory',
      bridgeVersion: null,
      initDurationMs: this.initDurationMs,
    };
  }

  async sendMessage(
    message: PlatformMessage,
    _payload?: PlatformMessagePayload,
  ): Promise<void> {
    const features = this.sdk.features;

    try {
      if (message === 'game_ready') {
        features?.LoadingAPI?.ready?.();
      } else if (message === 'level_started' || message === 'level_resumed') {
        features?.GameplayAPI?.start?.();
      } else if (
        message === 'level_paused' ||
        message === 'level_completed' ||
        message === 'level_failed'
      ) {
        features?.GameplayAPI?.stop?.();
      }
    } catch {
      // Gameplay notifications must never break the game.
    }
  }

  onPauseChanged(listener: (paused: boolean) => void): Unsubscribe {
    return subscribePauseByVisibility(listener);
  }

  onAudioChanged(_listener: (enabled: boolean) => void): Unsubscribe {
    return noopUnsubscribe();
  }

  private showInterstitial(_placement: string): Promise<InterstitialResult> {
    const adv = this.sdk.adv;
    if (!adv || typeof adv.showFullscreenAdv !== 'function') {
      return Promise.resolve('skipped');
    }
    if (this.adInFlight !== null) return Promise.resolve('skipped');
    this.adInFlight = 'interstitial';
    const showFullscreenAdv = adv.showFullscreenAdv.bind(adv);

    return new Promise<InterstitialResult>((resolve) => {
      const settlement = new AdSettlement<InterstitialResult>(resolve, () => {
        this.adInFlight = null;
      });
      settlement.arm(AD_OPEN_TIMEOUT_MS, () => 'failed');

      try {
        const request = showFullscreenAdv({
          callbacks: {
            onOpen: () =>
              settlement.arm(INTERSTITIAL_PLAY_TIMEOUT_MS, () => 'failed'),
            onClose: (wasShown) =>
              settlement.finish(wasShown ? 'shown' : 'skipped'),
            onError: () => settlement.finish('failed'),
          },
        });
        swallowThenableRejection(request, () => settlement.finish('failed'));
      } catch {
        settlement.finish('failed');
      }
    });
  }

  private showRewarded(_placement: string): Promise<RewardedResult> {
    const adv = this.sdk.adv;
    if (!adv || typeof adv.showRewardedVideo !== 'function') {
      return Promise.resolve('skipped');
    }
    if (this.adInFlight !== null) return Promise.resolve('skipped');
    this.adInFlight = 'rewarded';
    const showRewardedVideo = adv.showRewardedVideo.bind(adv);

    return new Promise<RewardedResult>((resolve) => {
      let rewarded = false;
      const settlement = new AdSettlement<RewardedResult>(resolve, () => {
        this.adInFlight = null;
      });
      settlement.arm(AD_OPEN_TIMEOUT_MS, () => 'failed');

      try {
        const request = showRewardedVideo({
          callbacks: {
            onOpen: () =>
              settlement.arm(REWARDED_PLAY_TIMEOUT_MS, () => 'failed'),
            onRewarded: () => {
              rewarded = true;
              settlement.finish('rewarded');
            },
            onClose: (wasShown) => {
              const fallback: RewardedResult = wasShown ? 'closed' : 'skipped';
              settlement.scheduleGrace(REWARDED_CLOSE_GRACE_MS, () =>
                rewarded ? 'rewarded' : fallback,
              );
            },
            onError: () => settlement.finish('failed'),
          },
        });
        swallowThenableRejection(request, () => settlement.finish('failed'));
      } catch {
        settlement.finish('failed');
      }
    });
  }
}

/**
 * Loads and initializes the Yandex Games SDK. Returns null on any failure so
 * the boot path can fall back instead of hanging.
 */
export async function createYandexService(
  timeoutMs: number = GAME_CONFIG.boot.bridgeInitTimeoutMs,
): Promise<PlatformService | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return null;
  }

  const startedAt = performance.now();

  let yaGames: YandexGlobalLike | null;
  try {
    yaGames = await withTimeout(
      loadSdkGlobal({
        src: YANDEX_SDK_URL,
        timeoutMs,
        read: getYandexGlobal,
      }),
      timeoutMs,
      'yandex.sdk',
    );
  } catch {
    return null;
  }
  if (!yaGames || typeof yaGames.init !== 'function') return null;

  let ysdk: YandexSdkLike;
  try {
    const initialized = await withTimeout(
      Promise.resolve(yaGames.init()),
      timeoutMs,
      'yandex.init',
    );
    if (!initialized || typeof initialized !== 'object') return null;
    ysdk = initialized;
  } catch {
    return null;
  }

  try {
    return new YandexAdapter(ysdk, {
      initDurationMs: Math.round(performance.now() - startedAt),
    });
  } catch {
    return null;
  }
}
