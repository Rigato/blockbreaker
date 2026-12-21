import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  Y8AdConfig,
  Y8AppConfig,
  Y8SdkLike,
  Y8ShowAdOptions,
} from '../src/platform/Y8Adapter';
import {
  Y8Adapter,
  Y8_SDK_URL,
  createY8Service,
  interstitialResultFromY8BreakStatus,
  rewardedResultFromY8BreakStatus,
} from '../src/platform/Y8Adapter';
import { BrowserStorage } from '../src/storage/BrowserStorage';
import {
  FakeStorage,
  installFakeSdkEnv,
  type FakeSdkEnv,
} from './helpers/fakeSdkEnv';

function createFakeY8Sdk() {
  const showAd = vi.fn((_options: Y8ShowAdOptions): unknown => undefined);
  const init = vi.fn(
    (_appConfig: Y8AppConfig, _adConfig?: Y8AdConfig): unknown => undefined,
  );
  const sdk: Y8SdkLike = { init, showAd };
  return { sdk, init, showAd };
}

type FakeY8Sdk = ReturnType<typeof createFakeY8Sdk>;

function lastShowAdOptions(fake: FakeY8Sdk): Y8ShowAdOptions {
  const options = fake.showAd.mock.calls.at(-1)?.[0];
  if (!options) throw new Error('showAd was not called');
  return options;
}

function installY8Global(env: FakeSdkEnv, sdk: Y8SdkLike) {
  const sdkFactory = vi.fn(() => sdk);
  const emitReadyEvent = vi.fn(() => {
    env.window.dispatchEvent(new Event('y8sdk.ready'));
  });
  env.setWindowProperty('y8', { sdk: sdkFactory, emitReadyEvent });
  return { sdkFactory, emitReadyEvent };
}

let env: FakeSdkEnv | null = null;

function installEnv(): FakeSdkEnv {
  env = installFakeSdkEnv();
  return env;
}

beforeEach(() => {
  vi.stubEnv('VITE_Y8_APP_ID', 'app-123');
  vi.stubEnv('VITE_Y8_GAME_ID', 'game-456');
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  env?.restore();
  env = null;
});

describe('Y8 break status mapping', () => {
  it('maps interstitial statuses to shown, skipped or failed', () => {
    expect(interstitialResultFromY8BreakStatus('viewed')).toBe('shown');
    expect(interstitialResultFromY8BreakStatus('dismissed')).toBe('shown');

    for (const status of [
      'noAdPreloaded',
      'frequencyCapped',
      'notReady',
      'ignored',
    ]) {
      expect(interstitialResultFromY8BreakStatus(status)).toBe('skipped');
    }

    for (const status of ['timeout', 'error', 'other', 'unknown', undefined]) {
      expect(interstitialResultFromY8BreakStatus(status)).toBe('failed');
    }
  });

  it('maps rewarded statuses to rewarded, closed, skipped or failed', () => {
    expect(rewardedResultFromY8BreakStatus('viewed')).toBe('rewarded');
    expect(rewardedResultFromY8BreakStatus('dismissed')).toBe('closed');

    for (const status of [
      'noAdPreloaded',
      'frequencyCapped',
      'notReady',
      'ignored',
    ]) {
      expect(rewardedResultFromY8BreakStatus(status)).toBe('skipped');
    }

    for (const status of ['timeout', 'error', 'other', 'unknown', undefined]) {
      expect(rewardedResultFromY8BreakStatus(status)).toBe('failed');
    }
  });
});

describe('Y8Adapter identity and diagnostics', () => {
  it('exposes the Y8 identity, language, ad support and diagnostics', () => {
    const fake = createFakeY8Sdk();
    const adapter = new Y8Adapter(fake.sdk, {
      initDurationMs: 17,
      storage: new BrowserStorage(new FakeStorage()),
    });
    const expectedLanguage =
      typeof navigator === 'undefined' ? 'en' : navigator.language || 'en';

    expect(adapter.id).toBe('y8');
    expect(adapter.language).toBe(expectedLanguage);
    expect(adapter.isAudioEnabled).toBe(true);
    expect(adapter.isPaused).toBe(false);
    expect(adapter.diagnostics).toEqual({
      source: 'y8',
      storageKind: 'bridge',
      bridgeVersion: null,
      initDurationMs: 17,
    });
    expect(adapter.ads.isInterstitialSupported).toBe(true);
    expect(adapter.ads.isRewardedSupported).toBe(true);
  });

  it('reports memory storage when browser storage is unavailable', () => {
    const adapter = new Y8Adapter(createFakeY8Sdk().sdk, {
      storage: new BrowserStorage(null),
    });

    expect(adapter.diagnostics.storageKind).toBe('memory');
  });

  it('targets the Y8 CDN script', () => {
    expect(Y8_SDK_URL).toBe('https://cdn.y8.com/minimal-sdk/2-0/y8.min.js');
  });

  it('skips ads when the SDK has no showAd', async () => {
    const sdk: Y8SdkLike = {
      init: vi.fn(),
      showAd: undefined as unknown as Y8SdkLike['showAd'],
    };
    const adapter = new Y8Adapter(sdk);

    expect(adapter.ads.isInterstitialSupported).toBe(false);
    expect(adapter.ads.isRewardedSupported).toBe(false);
    await expect(adapter.ads.showInterstitial('wave_completed')).resolves.toBe(
      'skipped',
    );
    await expect(adapter.ads.showRewarded('revive')).resolves.toBe('skipped');
  });
});

describe('Y8Adapter storage', () => {
  it('persists save keys in browser storage', async () => {
    const backing = new FakeStorage();
    const adapter = new Y8Adapter(createFakeY8Sdk().sdk, {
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

describe('Y8Adapter platform messages', () => {
  it('logs a debug trace and always resolves', async () => {
    const debug = vi.spyOn(console, 'debug').mockImplementation(() => undefined);
    const adapter = new Y8Adapter(createFakeY8Sdk().sdk);

    await expect(
      adapter.sendMessage('game_ready', { world: 'w1' }),
    ).resolves.toBeUndefined();
    expect(debug).toHaveBeenCalledWith(
      '[platform] y8 message',
      'game_ready',
      { world: 'w1' },
    );

    await adapter.sendMessage('level_started');
    expect(debug).toHaveBeenLastCalledWith(
      '[platform] y8 message',
      'level_started',
      {},
    );
  });
});

describe('Y8Adapter interstitial ads', () => {
  it('requests a next placement and maps afterAd to shown', async () => {
    const fake = createFakeY8Sdk();
    const adapter = new Y8Adapter(fake.sdk);

    const result = adapter.ads.showInterstitial('phase_completed');
    expect(fake.showAd).toHaveBeenCalledOnce();
    const options = lastShowAdOptions(fake);
    expect(options.type).toBe('next');
    expect(options.name).toBe('phase_completed');
    expect(options.beforeReward).toBeUndefined();

    options.beforeAd?.();
    options.afterAd?.();
    options.adBreakDone?.({ breakStatus: 'noAdPreloaded' });
    await expect(result).resolves.toBe('shown');
  });

  it('maps adBreakDone statuses for interstitials', async () => {
    const fake = createFakeY8Sdk();
    const adapter = new Y8Adapter(fake.sdk);

    const skipped = adapter.ads.showInterstitial('phase_completed');
    lastShowAdOptions(fake).adBreakDone?.({ breakStatus: 'frequencyCapped' });
    await expect(skipped).resolves.toBe('skipped');

    const failed = adapter.ads.showInterstitial('phase_completed');
    lastShowAdOptions(fake).adBreakDone?.({ breakStatus: 'timeout' });
    await expect(failed).resolves.toBe('failed');

    const shown = adapter.ads.showInterstitial('phase_completed');
    lastShowAdOptions(fake).adBreakDone?.({ breakStatus: 'dismissed' });
    await expect(shown).resolves.toBe('shown');
  });

  it('maps throws and rejected promises to failed', async () => {
    const fake = createFakeY8Sdk();
    const adapter = new Y8Adapter(fake.sdk);

    fake.showAd.mockImplementationOnce(() => {
      throw new Error('adblock');
    });
    await expect(
      adapter.ads.showInterstitial('phase_completed'),
    ).resolves.toBe('failed');

    fake.showAd.mockImplementationOnce(() =>
      Promise.reject(new Error('blocked')),
    );
    await expect(
      adapter.ads.showInterstitial('phase_completed'),
    ).resolves.toBe('failed');
  });

  it('fails after 15 s when no callback fires', async () => {
    vi.useFakeTimers();
    const fake = createFakeY8Sdk();
    const adapter = new Y8Adapter(fake.sdk);

    const result = adapter.ads.showInterstitial('phase_completed');
    await vi.advanceTimersByTimeAsync(15_000);

    await expect(result).resolves.toBe('failed');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('extends the window to 90 s once beforeAd fires', async () => {
    vi.useFakeTimers();
    const fake = createFakeY8Sdk();
    const adapter = new Y8Adapter(fake.sdk);

    const result = adapter.ads.showInterstitial('phase_completed');
    let settled = false;
    void result.then(() => {
      settled = true;
    });
    lastShowAdOptions(fake).beforeAd?.();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(settled).toBe(false);
    lastShowAdOptions(fake).adBreakDone?.({ breakStatus: 'viewed' });
    await expect(result).resolves.toBe('shown');

    const stuck = adapter.ads.showInterstitial('phase_completed');
    lastShowAdOptions(fake).beforeAd?.();
    await vi.advanceTimersByTimeAsync(90_000);
    await expect(stuck).resolves.toBe('failed');
  });

  it('skips a second ad while one is in flight', async () => {
    const fake = createFakeY8Sdk();
    const adapter = new Y8Adapter(fake.sdk);

    const first = adapter.ads.showInterstitial('wave_completed');
    await expect(adapter.ads.showRewarded('revive')).resolves.toBe('skipped');
    expect(fake.showAd).toHaveBeenCalledTimes(1);

    lastShowAdOptions(fake).afterAd?.();
    await expect(first).resolves.toBe('shown');
  });
});

describe('Y8Adapter rewarded ads', () => {
  it('waits for beforeReward and rewards only after adViewed', async () => {
    const fake = createFakeY8Sdk();
    const adapter = new Y8Adapter(fake.sdk);

    const result = adapter.ads.showRewarded('revive');
    const options = lastShowAdOptions(fake);
    expect(options.type).toBe('reward');
    expect(options.name).toBe('revive');

    let settled = false;
    void result.then(() => {
      settled = true;
    });

    const showAdFn = vi.fn();
    options.beforeReward?.(showAdFn);
    expect(showAdFn).toHaveBeenCalledOnce();
    await Promise.resolve();
    expect(settled).toBe(false);

    options.adViewed?.();
    options.adDismissed?.();
    await expect(result).resolves.toBe('rewarded');
  });

  it('maps adDismissed to closed', async () => {
    const fake = createFakeY8Sdk();
    const adapter = new Y8Adapter(fake.sdk);

    const result = adapter.ads.showRewarded('revive');
    const options = lastShowAdOptions(fake);
    options.beforeReward?.(() => {});
    options.adDismissed?.();

    await expect(result).resolves.toBe('closed');
  });

  it('maps adBreakDone statuses for rewarded ads', async () => {
    const fake = createFakeY8Sdk();
    const adapter = new Y8Adapter(fake.sdk);

    const skipped = adapter.ads.showRewarded('revive');
    lastShowAdOptions(fake).adBreakDone?.({ breakStatus: 'noAdPreloaded' });
    await expect(skipped).resolves.toBe('skipped');

    const closed = adapter.ads.showRewarded('revive');
    lastShowAdOptions(fake).adBreakDone?.({ breakStatus: 'dismissed' });
    await expect(closed).resolves.toBe('closed');

    const failed = adapter.ads.showRewarded('revive');
    lastShowAdOptions(fake).adBreakDone?.({ breakStatus: 'error' });
    await expect(failed).resolves.toBe('failed');

    const rewarded = adapter.ads.showRewarded('revive');
    lastShowAdOptions(fake).adBreakDone?.({ breakStatus: 'viewed' });
    await expect(rewarded).resolves.toBe('rewarded');
  });

  it('maps a failing showAdFn, throw or rejection to failed', async () => {
    const fake = createFakeY8Sdk();
    const adapter = new Y8Adapter(fake.sdk);

    const throwingShowAd = adapter.ads.showRewarded('revive');
    lastShowAdOptions(fake).beforeReward?.(() => {
      throw new Error('cannot show');
    });
    await expect(throwingShowAd).resolves.toBe('failed');

    fake.showAd.mockImplementationOnce(() => {
      throw new Error('adblock');
    });
    await expect(adapter.ads.showRewarded('revive')).resolves.toBe('failed');

    fake.showAd.mockImplementationOnce(() =>
      Promise.reject(new Error('blocked')),
    );
    await expect(adapter.ads.showRewarded('revive')).resolves.toBe('failed');
  });

  it('fails after 15 s when the rewarded ad never becomes available', async () => {
    vi.useFakeTimers();
    const fake = createFakeY8Sdk();
    const adapter = new Y8Adapter(fake.sdk);

    const result = adapter.ads.showRewarded('revive');
    await vi.advanceTimersByTimeAsync(15_000);

    await expect(result).resolves.toBe('failed');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('keeps waiting while the rewarded ad plays and fails after 180 s', async () => {
    vi.useFakeTimers();
    const fake = createFakeY8Sdk();
    const adapter = new Y8Adapter(fake.sdk);

    const open = adapter.ads.showRewarded('revive');
    let settled = false;
    void open.then(() => {
      settled = true;
    });
    lastShowAdOptions(fake).beforeReward?.(() => {});
    await vi.advanceTimersByTimeAsync(120_000);
    expect(settled).toBe(false);
    lastShowAdOptions(fake).adViewed?.();
    await expect(open).resolves.toBe('rewarded');

    const stuck = adapter.ads.showRewarded('revive');
    lastShowAdOptions(fake).beforeReward?.(() => {});
    await vi.advanceTimersByTimeAsync(180_000);
    await expect(stuck).resolves.toBe('failed');
  });
});

describe('Y8Adapter pause and audio events', () => {
  it('tracks visibility, blur and focus and unsubscribes', () => {
    const fakeEnv = installEnv();
    const adapter = new Y8Adapter(createFakeY8Sdk().sdk);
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
    const adapter = new Y8Adapter(createFakeY8Sdk().sdk);
    const listener = vi.fn();

    const unsubscribe = adapter.onPauseChanged(listener);
    expect(() => unsubscribe()).not.toThrow();
    expect(listener).not.toHaveBeenCalled();

    const audioUnsubscribe = adapter.onAudioChanged(listener);
    expect(() => audioUnsubscribe()).not.toThrow();
    expect(listener).not.toHaveBeenCalled();
  });
});

describe('createY8Service', () => {
  it('injects the Y8 CDN script and initializes with the env IDs', async () => {
    const fakeEnv = installEnv();
    const fake = createFakeY8Sdk();

    const pending = createY8Service(500);
    expect(fakeEnv.document.scripts).toHaveLength(1);
    expect(fakeEnv.document.scripts[0]?.src).toBe(Y8_SDK_URL);
    expect(fake.init).not.toHaveBeenCalled();

    installY8Global(fakeEnv, fake.sdk);
    fakeEnv.loadScript(Y8_SDK_URL);

    const service = await pending;
    expect(service).toBeInstanceOf(Y8Adapter);
    expect(service?.id).toBe('y8');
    expect(service?.diagnostics.source).toBe('y8');
    expect(service?.diagnostics.initDurationMs).toEqual(expect.any(Number));
    expect(fake.init).toHaveBeenCalledWith(
      { appId: 'app-123', autoLogin: true },
      { gameId: 'game-456', preloadAdBreaks: 'auto', sound: 'on' },
    );
  });

  it('re-announces readiness when the SDK loaded before the listener', async () => {
    const fakeEnv = installEnv();
    const fake = createFakeY8Sdk();
    const installed = installY8Global(fakeEnv, fake.sdk);

    const service = await createY8Service(500);

    expect(service).toBeInstanceOf(Y8Adapter);
    expect(installed.emitReadyEvent).toHaveBeenCalled();
    expect(fakeEnv.document.scripts).toHaveLength(0);
    expect(fake.init).toHaveBeenCalledOnce();
  });

  it('reuses an existing Y8 script tag', async () => {
    const fakeEnv = installEnv();
    const existing = fakeEnv.document.createElement('script');
    existing.src = Y8_SDK_URL;
    fakeEnv.document.head.appendChild(existing);
    const fake = createFakeY8Sdk();

    const pending = createY8Service(500);
    expect(fakeEnv.document.scripts).toHaveLength(1);
    expect(fakeEnv.document.scripts[0]).toBe(existing);

    installY8Global(fakeEnv, fake.sdk);
    fakeEnv.loadScript(Y8_SDK_URL);

    await expect(pending).resolves.toBeInstanceOf(Y8Adapter);
  });

  it('returns null and warns when the env IDs are missing', async () => {
    const fakeEnv = installEnv();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    vi.stubEnv('VITE_Y8_APP_ID', '');
    await expect(createY8Service(500)).resolves.toBeNull();
    expect(warn).toHaveBeenCalled();

    vi.stubEnv('VITE_Y8_APP_ID', 'app-123');
    vi.stubEnv('VITE_Y8_GAME_ID', '');
    await expect(createY8Service(500)).resolves.toBeNull();

    expect(fakeEnv.document.scripts).toHaveLength(0);
  });

  it('returns null when the Y8 script fails to load', async () => {
    const fakeEnv = installEnv();

    const pending = createY8Service(500);
    fakeEnv.failScript(Y8_SDK_URL);

    await expect(pending).resolves.toBeNull();
  });

  it('returns null when y8sdk.ready never fires', async () => {
    vi.useFakeTimers();
    installEnv();

    const pending = createY8Service(100);
    await vi.advanceTimersByTimeAsync(100);

    await expect(pending).resolves.toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('returns null when sdk() throws or returns nothing', async () => {
    vi.useFakeTimers();
    const fakeEnv = installEnv();
    fakeEnv.setWindowProperty('y8', {
      sdk: () => {
        throw new Error('sdk unavailable');
      },
      emitReadyEvent: () => {
        fakeEnv.window.dispatchEvent(new Event('y8sdk.ready'));
      },
    });

    const pending = createY8Service(100);
    await vi.advanceTimersByTimeAsync(100);

    await expect(pending).resolves.toBeNull();
  });

  it('returns null when init throws, rejects or hangs', async () => {
    const fakeEnv = installEnv();
    const throwing = createFakeY8Sdk();
    throwing.init.mockImplementationOnce(() => {
      throw new Error('init failed');
    });
    installY8Global(fakeEnv, throwing.sdk);
    await expect(createY8Service(500)).resolves.toBeNull();

    const rejecting = createFakeY8Sdk();
    rejecting.init.mockImplementationOnce(() =>
      Promise.reject(new Error('init rejected')),
    );
    installY8Global(fakeEnv, rejecting.sdk);
    await expect(createY8Service(500)).resolves.toBeNull();

    vi.useFakeTimers();
    const hanging = createFakeY8Sdk();
    hanging.init.mockImplementationOnce(
      () => new Promise<unknown>(() => undefined),
    );
    installY8Global(fakeEnv, hanging.sdk);
    const pending = createY8Service(100);
    await vi.advanceTimersByTimeAsync(100);
    await expect(pending).resolves.toBeNull();
  });

  it('returns null without a DOM', async () => {
    await expect(createY8Service(500)).resolves.toBeNull();
  });
});
