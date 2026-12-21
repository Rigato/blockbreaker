import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  YandexAdCallbacks,
  YandexRewardedCallbacks,
  YandexSdkLike,
} from '../src/platform/YandexAdapter';
import {
  YANDEX_SDK_URL,
  YandexAdapter,
  createYandexService,
} from '../src/platform/YandexAdapter';
import { BrowserStorage } from '../src/storage/BrowserStorage';
import {
  FakeStorage,
  installFakeSdkEnv,
  type FakeSdkEnv,
} from './helpers/fakeSdkEnv';

interface YandexAdRequest {
  callbacks?: YandexAdCallbacks;
}

interface YandexRewardedRequest {
  callbacks?: YandexRewardedCallbacks;
}

interface FakeYandexSdkOptions {
  language?: string;
  omitLanguage?: boolean;
  omitFeatures?: boolean;
  omitAdv?: boolean;
}

function createFakeYandexSdk(options: FakeYandexSdkOptions = {}) {
  const fullscreen = vi.fn((_request?: YandexAdRequest): unknown => undefined);
  const rewarded = vi.fn(
    (_request?: YandexRewardedRequest): unknown => undefined,
  );
  const ready = vi.fn();
  const start = vi.fn();
  const stop = vi.fn();

  const sdk: YandexSdkLike = {
    ...(options.omitLanguage
      ? {}
      : { environment: { i18n: { lang: options.language ?? 'ru' } } }),
    ...(options.omitFeatures
      ? {}
      : {
          features: {
            LoadingAPI: { ready },
            GameplayAPI: { start, stop },
          },
        }),
    ...(options.omitAdv
      ? {}
      : {
          adv: {
            showFullscreenAdv: fullscreen,
            showRewardedVideo: rewarded,
          },
        }),
  };

  return { sdk, fullscreen, rewarded, ready, start, stop };
}

type FakeYandexSdk = ReturnType<typeof createFakeYandexSdk>;

function lastFullscreenCallbacks(fake: FakeYandexSdk): YandexAdCallbacks {
  const callbacks = fake.fullscreen.mock.calls.at(-1)?.[0]?.callbacks;
  if (!callbacks) throw new Error('showFullscreenAdv was not called');
  return callbacks;
}

function lastRewardedCallbacks(fake: FakeYandexSdk): YandexRewardedCallbacks {
  const callbacks = fake.rewarded.mock.calls.at(-1)?.[0]?.callbacks;
  if (!callbacks) throw new Error('showRewardedVideo was not called');
  return callbacks;
}

let env: FakeSdkEnv | null = null;

function installEnv(): FakeSdkEnv {
  env = installFakeSdkEnv();
  return env;
}

afterEach(() => {
  vi.useRealTimers();
  env?.restore();
  env = null;
});

describe('YandexAdapter identity and diagnostics', () => {
  it('exposes the Yandex identity, language, ad support and diagnostics', () => {
    const fake = createFakeYandexSdk({ language: 'ru' });
    const adapter = new YandexAdapter(fake.sdk, {
      initDurationMs: 42,
      storage: new BrowserStorage(new FakeStorage()),
    });

    expect(adapter.id).toBe('yandex');
    expect(adapter.language).toBe('ru');
    expect(adapter.isAudioEnabled).toBe(true);
    expect(adapter.isPaused).toBe(false);
    expect(adapter.diagnostics).toEqual({
      source: 'yandex',
      storageKind: 'bridge',
      bridgeVersion: null,
      initDurationMs: 42,
    });
    expect(adapter.ads.isInterstitialSupported).toBe(true);
    expect(adapter.ads.isRewardedSupported).toBe(true);
  });

  it('falls back to the browser language when the SDK has none', () => {
    const expected =
      typeof navigator === 'undefined' ? 'en' : navigator.language || 'en';
    const adapter = new YandexAdapter(
      createFakeYandexSdk({ omitLanguage: true }).sdk,
    );

    expect(adapter.language).toBe(expected);
  });

  it('reports memory storage when browser storage is unavailable', () => {
    const adapter = new YandexAdapter(createFakeYandexSdk().sdk, {
      storage: new BrowserStorage(null),
    });

    expect(adapter.diagnostics.storageKind).toBe('memory');
  });

  it('reports no ad support when the SDK has no adv object', async () => {
    const adapter = new YandexAdapter(
      createFakeYandexSdk({ omitAdv: true }).sdk,
    );

    expect(adapter.ads.isInterstitialSupported).toBe(false);
    expect(adapter.ads.isRewardedSupported).toBe(false);
    await expect(adapter.ads.showInterstitial('results')).resolves.toBe(
      'skipped',
    );
    await expect(adapter.ads.showRewarded('revive')).resolves.toBe('skipped');
  });

  it('targets the relative Yandex SDK script', () => {
    expect(YANDEX_SDK_URL).toBe('./sdk.js');
  });
});

describe('YandexAdapter storage', () => {
  it('persists save keys in browser storage', async () => {
    const backing = new FakeStorage();
    const adapter = new YandexAdapter(createFakeYandexSdk().sdk, {
      storage: new BrowserStorage(backing),
    });

    await adapter.storage.set(['bb.save'], ['save-1']);
    expect(backing.values.get('bb.save')).toBe('save-1');
    await expect(adapter.storage.get(['bb.save'])).resolves.toEqual(['save-1']);

    await adapter.storage.delete(['bb.save']);
    await expect(adapter.storage.get(['bb.save'])).resolves.toEqual([null]);
    expect(adapter.diagnostics.storageKind).toBe('bridge');
  });
});

describe('YandexAdapter platform messages', () => {
  it('maps ready and gameplay messages to the Yandex features API', async () => {
    const fake = createFakeYandexSdk();
    const adapter = new YandexAdapter(fake.sdk);

    await adapter.sendMessage('game_ready');
    expect(fake.ready).toHaveBeenCalledOnce();
    expect(fake.start).not.toHaveBeenCalled();
    expect(fake.stop).not.toHaveBeenCalled();

    await adapter.sendMessage('level_started');
    await adapter.sendMessage('level_resumed');
    expect(fake.start).toHaveBeenCalledTimes(2);
    expect(fake.stop).not.toHaveBeenCalled();

    await adapter.sendMessage('level_paused');
    await adapter.sendMessage('level_completed');
    await adapter.sendMessage('level_failed');
    expect(fake.stop).toHaveBeenCalledTimes(3);
    expect(fake.start).toHaveBeenCalledTimes(2);
  });

  it('never rejects when SDK notifications throw', async () => {
    const fake = createFakeYandexSdk();
    fake.ready.mockImplementation(() => {
      throw new Error('offline');
    });
    fake.start.mockImplementation(() => {
      throw new Error('offline');
    });
    fake.stop.mockImplementation(() => {
      throw new Error('offline');
    });
    const adapter = new YandexAdapter(fake.sdk);

    await expect(adapter.sendMessage('game_ready')).resolves.toBeUndefined();
    await expect(adapter.sendMessage('level_started')).resolves.toBeUndefined();
    await expect(adapter.sendMessage('level_paused')).resolves.toBeUndefined();
  });

  it('accepts messages without a features API', async () => {
    const adapter = new YandexAdapter(
      createFakeYandexSdk({ omitFeatures: true }).sdk,
    );

    await expect(adapter.sendMessage('game_ready')).resolves.toBeUndefined();
    await expect(adapter.sendMessage('level_started')).resolves.toBeUndefined();
    await expect(adapter.sendMessage('level_failed')).resolves.toBeUndefined();
  });
});

describe('YandexAdapter interstitial ads', () => {
  it('shows a fullscreen ad and maps onClose(wasShown) to shown/skipped', async () => {
    const fake = createFakeYandexSdk();
    const adapter = new YandexAdapter(fake.sdk);

    const shown = adapter.ads.showInterstitial('phase_completed');
    expect(fake.fullscreen).toHaveBeenCalledOnce();
    const callbacks = lastFullscreenCallbacks(fake);
    callbacks.onOpen?.();
    callbacks.onClose?.(true);
    callbacks.onClose?.(false);
    await expect(shown).resolves.toBe('shown');

    const skipped = adapter.ads.showInterstitial('phase_completed');
    lastFullscreenCallbacks(fake).onClose?.(false);
    await expect(skipped).resolves.toBe('skipped');
  });

  it('maps onError, throws and rejected promises to failed', async () => {
    const fake = createFakeYandexSdk();
    const adapter = new YandexAdapter(fake.sdk);

    const errored = adapter.ads.showInterstitial('phase_completed');
    lastFullscreenCallbacks(fake).onError?.(new Error('no fill'));
    await expect(errored).resolves.toBe('failed');

    fake.fullscreen.mockImplementationOnce(() => {
      throw new Error('adblock');
    });
    await expect(adapter.ads.showInterstitial('phase_completed')).resolves.toBe(
      'failed',
    );

    fake.fullscreen.mockImplementationOnce(() =>
      Promise.reject(new Error('blocked')),
    );
    await expect(adapter.ads.showInterstitial('phase_completed')).resolves.toBe(
      'failed',
    );
  });

  it('fails after 15 s when the ad never opens', async () => {
    vi.useFakeTimers();
    const fake = createFakeYandexSdk();
    const adapter = new YandexAdapter(fake.sdk);

    const result = adapter.ads.showInterstitial('phase_completed');
    await vi.advanceTimersByTimeAsync(15_000);

    await expect(result).resolves.toBe('failed');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('keeps waiting while the ad is open and releases the lock', async () => {
    vi.useFakeTimers();
    const fake = createFakeYandexSdk();
    const adapter = new YandexAdapter(fake.sdk);

    const result = adapter.ads.showInterstitial('phase_completed');
    let settled = false;
    void result.then(() => {
      settled = true;
    });
    lastFullscreenCallbacks(fake).onOpen?.();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(settled).toBe(false);

    lastFullscreenCallbacks(fake).onClose?.(true);
    await expect(result).resolves.toBe('shown');

    const next = adapter.ads.showInterstitial('phase_completed');
    lastFullscreenCallbacks(fake).onClose?.(true);
    await expect(next).resolves.toBe('shown');
  });

  it('fails after 90 s while the ad stays open', async () => {
    vi.useFakeTimers();
    const fake = createFakeYandexSdk();
    const adapter = new YandexAdapter(fake.sdk);

    const result = adapter.ads.showInterstitial('phase_completed');
    lastFullscreenCallbacks(fake).onOpen?.();
    await vi.advanceTimersByTimeAsync(90_000);

    await expect(result).resolves.toBe('failed');
  });

  it('skips a second ad while one is in flight', async () => {
    const fake = createFakeYandexSdk();
    const adapter = new YandexAdapter(fake.sdk);

    const first = adapter.ads.showInterstitial('phase_completed');
    await expect(adapter.ads.showRewarded('revive')).resolves.toBe('skipped');
    expect(fake.rewarded).not.toHaveBeenCalled();

    lastFullscreenCallbacks(fake).onClose?.(true);
    await expect(first).resolves.toBe('shown');
  });
});

describe('YandexAdapter rewarded ads', () => {
  it('rewards only after onRewarded and ignores a late close', async () => {
    const fake = createFakeYandexSdk();
    const adapter = new YandexAdapter(fake.sdk);

    const result = adapter.ads.showRewarded('revive');
    let settled = false;
    void result.then(() => {
      settled = true;
    });
    const callbacks = lastRewardedCallbacks(fake);
    callbacks.onOpen?.();
    await Promise.resolve();
    expect(settled).toBe(false);

    callbacks.onRewarded?.();
    callbacks.onClose?.(true);
    await expect(result).resolves.toBe('rewarded');
  });

  it('maps an early close to closed after the grace window', async () => {
    vi.useFakeTimers();
    const fake = createFakeYandexSdk();
    const adapter = new YandexAdapter(fake.sdk);

    const result = adapter.ads.showRewarded('revive');
    const callbacks = lastRewardedCallbacks(fake);
    callbacks.onOpen?.();
    callbacks.onClose?.(true);
    await vi.advanceTimersByTimeAsync(500);

    await expect(result).resolves.toBe('closed');
  });

  it('maps a close without a shown ad to skipped', async () => {
    vi.useFakeTimers();
    const fake = createFakeYandexSdk();
    const adapter = new YandexAdapter(fake.sdk);

    const result = adapter.ads.showRewarded('revive');
    lastRewardedCallbacks(fake).onClose?.(false);
    await vi.advanceTimersByTimeAsync(500);

    await expect(result).resolves.toBe('skipped');
  });

  it('accepts onRewarded arriving during the close grace window', async () => {
    vi.useFakeTimers();
    const fake = createFakeYandexSdk();
    const adapter = new YandexAdapter(fake.sdk);

    const result = adapter.ads.showRewarded('revive');
    const callbacks = lastRewardedCallbacks(fake);
    callbacks.onOpen?.();
    callbacks.onClose?.(true);
    callbacks.onRewarded?.();

    await expect(result).resolves.toBe('rewarded');
  });

  it('maps onError, throws and rejected promises to failed', async () => {
    const fake = createFakeYandexSdk();
    const adapter = new YandexAdapter(fake.sdk);

    const errored = adapter.ads.showRewarded('revive');
    lastRewardedCallbacks(fake).onError?.(new Error('no fill'));
    await expect(errored).resolves.toBe('failed');

    fake.rewarded.mockImplementationOnce(() => {
      throw new Error('adblock');
    });
    await expect(adapter.ads.showRewarded('revive')).resolves.toBe('failed');

    fake.rewarded.mockImplementationOnce(() =>
      Promise.reject(new Error('blocked')),
    );
    await expect(adapter.ads.showRewarded('revive')).resolves.toBe('failed');
  });

  it('fails after 15 s when the rewarded ad never opens', async () => {
    vi.useFakeTimers();
    const fake = createFakeYandexSdk();
    const adapter = new YandexAdapter(fake.sdk);

    const result = adapter.ads.showRewarded('revive');
    await vi.advanceTimersByTimeAsync(15_000);

    await expect(result).resolves.toBe('failed');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('keeps waiting while open and fails after 180 s', async () => {
    vi.useFakeTimers();
    const fake = createFakeYandexSdk();
    const adapter = new YandexAdapter(fake.sdk);

    const open = adapter.ads.showRewarded('revive');
    let settled = false;
    void open.then(() => {
      settled = true;
    });
    lastRewardedCallbacks(fake).onOpen?.();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(settled).toBe(false);
    lastRewardedCallbacks(fake).onRewarded?.();
    await expect(open).resolves.toBe('rewarded');

    const stuck = adapter.ads.showRewarded('revive');
    lastRewardedCallbacks(fake).onOpen?.();
    await vi.advanceTimersByTimeAsync(180_000);
    await expect(stuck).resolves.toBe('failed');
  });
});

describe('YandexAdapter pause and audio events', () => {
  it('tracks visibility, blur and focus and unsubscribes', () => {
    const fakeEnv = installEnv();
    const adapter = new YandexAdapter(createFakeYandexSdk().sdk);
    const listener = vi.fn();

    expect(adapter.isPaused).toBe(false);
    const unsubscribe = adapter.onPauseChanged(listener);

    fakeEnv.document.setHidden(true);
    expect(listener).toHaveBeenLastCalledWith(true);
    expect(adapter.isPaused).toBe(true);

    fakeEnv.window.dispatchEvent(new Event('focus'));
    expect(listener).toHaveBeenLastCalledWith(true);

    fakeEnv.document.setHidden(false);
    expect(listener).toHaveBeenLastCalledWith(false);
    expect(adapter.isPaused).toBe(false);

    fakeEnv.window.dispatchEvent(new Event('blur'));
    expect(listener).toHaveBeenLastCalledWith(true);

    fakeEnv.window.dispatchEvent(new Event('focus'));
    expect(listener).toHaveBeenLastCalledWith(false);

    unsubscribe();
    const calls = listener.mock.calls.length;
    fakeEnv.document.setHidden(true);
    fakeEnv.window.dispatchEvent(new Event('blur'));
    expect(listener).toHaveBeenCalledTimes(calls);
  });

  it('returns a safe no-op subscription without a DOM', () => {
    const adapter = new YandexAdapter(createFakeYandexSdk().sdk);
    const listener = vi.fn();

    const unsubscribe = adapter.onPauseChanged(listener);
    expect(() => unsubscribe()).not.toThrow();
    expect(listener).not.toHaveBeenCalled();
    expect(adapter.isPaused).toBe(false);

    const audioUnsubscribe = adapter.onAudioChanged(listener);
    expect(() => audioUnsubscribe()).not.toThrow();
    expect(listener).not.toHaveBeenCalled();
  });
});

describe('createYandexService', () => {
  it('injects ./sdk.js, initializes YaGames and returns the adapter', async () => {
    const fakeEnv = installEnv();
    const fake = createFakeYandexSdk({ language: 'en' });
    const init = vi.fn(async () => fake.sdk);

    const pending = createYandexService(500);
    expect(fakeEnv.document.scripts).toHaveLength(1);
    expect(fakeEnv.document.scripts[0]?.src).toBe('./sdk.js');

    fakeEnv.setWindowProperty('YaGames', { init });
    fakeEnv.loadScript('./sdk.js');

    const service = await pending;
    expect(service).toBeInstanceOf(YandexAdapter);
    expect(service?.id).toBe('yandex');
    expect(service?.language).toBe('en');
    expect(service?.diagnostics.source).toBe('yandex');
    expect(service?.diagnostics.initDurationMs).toEqual(expect.any(Number));
    expect(init).toHaveBeenCalledOnce();
  });

  it('reuses an existing script tag', async () => {
    const fakeEnv = installEnv();
    const existing = fakeEnv.document.createElement('script');
    existing.src = './sdk.js';
    fakeEnv.document.head.appendChild(existing);

    const pending = createYandexService(500);
    expect(fakeEnv.document.scripts).toHaveLength(1);
    expect(fakeEnv.document.scripts[0]).toBe(existing);

    const fake = createFakeYandexSdk();
    fakeEnv.setWindowProperty('YaGames', { init: async () => fake.sdk });
    fakeEnv.loadScript('./sdk.js');

    await expect(pending).resolves.toBeInstanceOf(YandexAdapter);
  });

  it('uses an already loaded YaGames global without injecting a script', async () => {
    const fakeEnv = installEnv();
    const fake = createFakeYandexSdk();
    fakeEnv.setWindowProperty('YaGames', { init: vi.fn(async () => fake.sdk) });

    const service = await createYandexService(500);

    expect(service).toBeInstanceOf(YandexAdapter);
    expect(fakeEnv.document.scripts).toHaveLength(0);
  });

  it('returns null when the SDK script fails to load', async () => {
    const fakeEnv = installEnv();

    const pending = createYandexService(500);
    fakeEnv.failScript('./sdk.js');

    await expect(pending).resolves.toBeNull();
  });

  it('returns null when the SDK global never appears', async () => {
    vi.useFakeTimers();
    const fakeEnv = installEnv();

    const pending = createYandexService(100);
    fakeEnv.loadScript('./sdk.js');
    await vi.advanceTimersByTimeAsync(100);

    await expect(pending).resolves.toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('returns null when the SDK global never appears before the timeout', async () => {
    vi.useFakeTimers();
    installEnv();

    const pending = createYandexService(100);
    await vi.advanceTimersByTimeAsync(100);

    await expect(pending).resolves.toBeNull();
  });

  it('returns null when YaGames.init rejects or throws', async () => {
    const fakeEnv = installEnv();
    fakeEnv.setWindowProperty('YaGames', {
      init: vi.fn(async () => {
        throw new Error('init blocked');
      }),
    });
    await expect(createYandexService(500)).resolves.toBeNull();

    fakeEnv.setWindowProperty('YaGames', {
      init: () => {
        throw new Error('adblock');
      },
    });
    await expect(createYandexService(500)).resolves.toBeNull();
  });

  it('returns null when YaGames.init hangs past the timeout', async () => {
    vi.useFakeTimers();
    const fakeEnv = installEnv();
    fakeEnv.setWindowProperty('YaGames', {
      init: () => new Promise<YandexSdkLike>(() => undefined),
    });

    const pending = createYandexService(100);
    await vi.advanceTimersByTimeAsync(100);

    await expect(pending).resolves.toBeNull();
  });

  it('returns null when the global or initialized SDK is malformed', async () => {
    const fakeEnv = installEnv();
    fakeEnv.setWindowProperty('YaGames', {});
    await expect(createYandexService(500)).resolves.toBeNull();

    fakeEnv.setWindowProperty('YaGames', {
      init: vi.fn(async () => null),
    });
    await expect(createYandexService(500)).resolves.toBeNull();
  });

  it('returns null without a DOM', async () => {
    await expect(createYandexService(500)).resolves.toBeNull();
  });
});
