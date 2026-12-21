import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LaggedSdkLike } from '../src/platform/LaggedAdapter';
import {
  LAGGED_SDK_URL,
  LaggedAdapter,
  createLaggedService,
} from '../src/platform/LaggedAdapter';
import { BrowserStorage } from '../src/storage/BrowserStorage';
import {
  FakeStorage,
  installFakeSdkEnv,
  type FakeSdkEnv,
} from './helpers/fakeSdkEnv';

function createFakeLaggedSdk() {
  const interstitial = vi.fn((_onClosed: () => void): unknown => undefined);
  const reward = vi.fn(
    (
      _canShowReward: (success: boolean, showAdFn: () => void) => void,
      _rewardSuccess: (success: boolean) => void,
    ): unknown => undefined,
  );
  const init = vi.fn((_devId: string, _pubId: string): unknown => undefined);

  const sdk = {
    init,
    APIAds: { show: interstitial },
    GEvents: { reward },
  };
  return { sdk, init, interstitial, reward };
}

type FakeLaggedSdk = ReturnType<typeof createFakeLaggedSdk>;

function lastInterstitialCallback(fake: FakeLaggedSdk): () => void {
  const callback = fake.interstitial.mock.calls.at(-1)?.[0];
  if (!callback) throw new Error('APIAds.show was not called');
  return callback;
}

function lastRewardedCallbacks(fake: FakeLaggedSdk): {
  canShowReward: (success: boolean, showAdFn: () => void) => void;
  rewardSuccess: (success: boolean) => void;
} {
  const call = fake.reward.mock.calls.at(-1);
  if (!call) throw new Error('GEvents.reward was not called');
  return { canShowReward: call[0], rewardSuccess: call[1] };
}

let env: FakeSdkEnv | null = null;

function installEnv(): FakeSdkEnv {
  env = installFakeSdkEnv();
  return env;
}

beforeEach(() => {
  vi.stubEnv('VITE_LAGGED_DEV_ID', 'dev-1');
  vi.stubEnv('VITE_LAGGED_PUB_ID', 'pub-2');
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  env?.restore();
  env = null;
});

describe('LaggedAdapter identity and diagnostics', () => {
  it('exposes the Lagged identity, language, ad support and diagnostics', () => {
    const fake = createFakeLaggedSdk();
    const adapter = new LaggedAdapter(fake.sdk, {
      initDurationMs: 9,
      storage: new BrowserStorage(new FakeStorage()),
    });
    const expectedLanguage =
      typeof navigator === 'undefined' ? 'en' : navigator.language || 'en';

    expect(adapter.id).toBe('lagged');
    expect(adapter.language).toBe(expectedLanguage);
    expect(adapter.isAudioEnabled).toBe(true);
    expect(adapter.isPaused).toBe(false);
    expect(adapter.diagnostics).toEqual({
      source: 'lagged',
      storageKind: 'bridge',
      bridgeVersion: null,
      initDurationMs: 9,
    });
    expect(adapter.ads.isInterstitialSupported).toBe(true);
    expect(adapter.ads.isRewardedSupported).toBe(true);
  });

  it('reports memory storage when browser storage is unavailable', () => {
    const adapter = new LaggedAdapter(createFakeLaggedSdk().sdk, {
      storage: new BrowserStorage(null),
    });

    expect(adapter.diagnostics.storageKind).toBe('memory');
  });

  it('targets the official Lagged script', () => {
    expect(LAGGED_SDK_URL).toBe('https://lagged.com/api/rev-share/lagged.js');
  });

  it('skips ads when the SDK has no ad APIs', async () => {
    const sdk: LaggedSdkLike = {};
    const adapter = new LaggedAdapter(sdk);

    expect(adapter.ads.isInterstitialSupported).toBe(false);
    expect(adapter.ads.isRewardedSupported).toBe(false);
    await expect(adapter.ads.showInterstitial('wave_completed')).resolves.toBe(
      'skipped',
    );
    await expect(adapter.ads.showRewarded('revive')).resolves.toBe('skipped');
  });
});

describe('LaggedAdapter storage', () => {
  it('persists save keys in browser storage', async () => {
    const backing = new FakeStorage();
    const adapter = new LaggedAdapter(createFakeLaggedSdk().sdk, {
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

describe('LaggedAdapter platform messages', () => {
  it('logs a debug trace and always resolves', async () => {
    const debug = vi.spyOn(console, 'debug').mockImplementation(() => undefined);
    const adapter = new LaggedAdapter(createFakeLaggedSdk().sdk);

    await expect(
      adapter.sendMessage('game_ready', { world: 'w1' }),
    ).resolves.toBeUndefined();
    expect(debug).toHaveBeenCalledWith(
      '[platform] lagged message',
      'game_ready',
      { world: 'w1' },
    );

    await adapter.sendMessage('level_failed');
    expect(debug).toHaveBeenLastCalledWith(
      '[platform] lagged message',
      'level_failed',
      {},
    );
  });
});

describe('LaggedAdapter interstitial ads', () => {
  it('requests APIAds.show and maps the callback to shown', async () => {
    const fake = createFakeLaggedSdk();
    const adapter = new LaggedAdapter(fake.sdk);

    const result = adapter.ads.showInterstitial('phase_completed');
    expect(fake.interstitial).toHaveBeenCalledOnce();
    const callback = lastInterstitialCallback(fake);
    callback();
    callback();
    await expect(result).resolves.toBe('shown');
  });

  it('maps throws and rejected promises to failed', async () => {
    const fake = createFakeLaggedSdk();
    const adapter = new LaggedAdapter(fake.sdk);

    fake.interstitial.mockImplementationOnce(() => {
      throw new Error('adblock');
    });
    await expect(
      adapter.ads.showInterstitial('phase_completed'),
    ).resolves.toBe('failed');

    fake.interstitial.mockImplementationOnce(() =>
      Promise.reject(new Error('blocked')),
    );
    await expect(
      adapter.ads.showInterstitial('phase_completed'),
    ).resolves.toBe('failed');
  });

  it('fails after 90 s when the close callback never fires', async () => {
    vi.useFakeTimers();
    const fake = createFakeLaggedSdk();
    const adapter = new LaggedAdapter(fake.sdk);

    const result = adapter.ads.showInterstitial('phase_completed');
    await vi.advanceTimersByTimeAsync(90_000);

    await expect(result).resolves.toBe('failed');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('skips a second ad while one is in flight', async () => {
    const fake = createFakeLaggedSdk();
    const adapter = new LaggedAdapter(fake.sdk);

    const first = adapter.ads.showInterstitial('wave_completed');
    await expect(adapter.ads.showRewarded('revive')).resolves.toBe('skipped');
    expect(fake.reward).not.toHaveBeenCalled();

    lastInterstitialCallback(fake)();
    await expect(first).resolves.toBe('shown');
  });
});

describe('LaggedAdapter rewarded ads', () => {
  it('runs the two-step reward flow and rewards on rewardSuccess(true)', async () => {
    const fake = createFakeLaggedSdk();
    const adapter = new LaggedAdapter(fake.sdk);

    const result = adapter.ads.showRewarded('revive');
    expect(fake.reward).toHaveBeenCalledOnce();
    const { canShowReward, rewardSuccess } = lastRewardedCallbacks(fake);
    let settled = false;
    void result.then(() => {
      settled = true;
    });

    const showAdFn = vi.fn();
    canShowReward(true, showAdFn);
    expect(showAdFn).toHaveBeenCalledOnce();
    await Promise.resolve();
    expect(settled).toBe(false);

    rewardSuccess(true);
    await expect(result).resolves.toBe('rewarded');
  });

  it('maps rewardSuccess(false) to closed', async () => {
    const fake = createFakeLaggedSdk();
    const adapter = new LaggedAdapter(fake.sdk);

    const result = adapter.ads.showRewarded('revive');
    const { canShowReward, rewardSuccess } = lastRewardedCallbacks(fake);
    canShowReward(true, () => {});
    rewardSuccess(false);

    await expect(result).resolves.toBe('closed');
  });

  it('skips when no rewarded ad is available', async () => {
    const fake = createFakeLaggedSdk();
    const adapter = new LaggedAdapter(fake.sdk);

    const result = adapter.ads.showRewarded('revive');
    const { canShowReward } = lastRewardedCallbacks(fake);
    const showAdFn = vi.fn();
    canShowReward(false, showAdFn);

    await expect(result).resolves.toBe('skipped');
    expect(showAdFn).not.toHaveBeenCalled();
  });

  it('fails when showAdFn throws or is missing', async () => {
    const fake = createFakeLaggedSdk();
    const adapter = new LaggedAdapter(fake.sdk);

    const throwing = adapter.ads.showRewarded('revive');
    lastRewardedCallbacks(fake).canShowReward(true, () => {
      throw new Error('cannot show');
    });
    await expect(throwing).resolves.toBe('failed');

    const missing = adapter.ads.showRewarded('revive');
    lastRewardedCallbacks(fake).canShowReward(
      true,
      undefined as unknown as () => void,
    );
    await expect(missing).resolves.toBe('failed');
  });

  it('maps throws and rejected promises to failed', async () => {
    const fake = createFakeLaggedSdk();
    const adapter = new LaggedAdapter(fake.sdk);

    fake.reward.mockImplementationOnce(() => {
      throw new Error('adblock');
    });
    await expect(adapter.ads.showRewarded('revive')).resolves.toBe('failed');

    fake.reward.mockImplementationOnce(() => Promise.reject(new Error('blocked')));
    await expect(adapter.ads.showRewarded('revive')).resolves.toBe('failed');
  });

  it('fails after 15 s when availability never answers', async () => {
    vi.useFakeTimers();
    const fake = createFakeLaggedSdk();
    const adapter = new LaggedAdapter(fake.sdk);

    const result = adapter.ads.showRewarded('revive');
    await vi.advanceTimersByTimeAsync(15_000);

    await expect(result).resolves.toBe('failed');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('extends the window to 180 s once the ad is available', async () => {
    vi.useFakeTimers();
    const fake = createFakeLaggedSdk();
    const adapter = new LaggedAdapter(fake.sdk);

    const open = adapter.ads.showRewarded('revive');
    let settled = false;
    void open.then(() => {
      settled = true;
    });
    lastRewardedCallbacks(fake).canShowReward(true, () => {});
    await vi.advanceTimersByTimeAsync(120_000);
    expect(settled).toBe(false);
    lastRewardedCallbacks(fake).rewardSuccess(true);
    await expect(open).resolves.toBe('rewarded');

    const stuck = adapter.ads.showRewarded('revive');
    lastRewardedCallbacks(fake).canShowReward(true, () => {});
    await vi.advanceTimersByTimeAsync(180_000);
    await expect(stuck).resolves.toBe('failed');
  });

  it('releases the lock after an unavailable rewarded ad', async () => {
    const fake = createFakeLaggedSdk();
    const adapter = new LaggedAdapter(fake.sdk);

    const first = adapter.ads.showRewarded('revive');
    lastRewardedCallbacks(fake).canShowReward(false, () => {});
    await expect(first).resolves.toBe('skipped');

    const second = adapter.ads.showRewarded('revive');
    const { canShowReward, rewardSuccess } = lastRewardedCallbacks(fake);
    canShowReward(true, () => {});
    rewardSuccess(true);
    await expect(second).resolves.toBe('rewarded');
  });
});

describe('LaggedAdapter pause and audio events', () => {
  it('tracks visibility, blur and focus and unsubscribes', () => {
    const fakeEnv = installEnv();
    const adapter = new LaggedAdapter(createFakeLaggedSdk().sdk);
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
    const adapter = new LaggedAdapter(createFakeLaggedSdk().sdk);
    const listener = vi.fn();

    const unsubscribe = adapter.onPauseChanged(listener);
    expect(() => unsubscribe()).not.toThrow();
    expect(listener).not.toHaveBeenCalled();

    const audioUnsubscribe = adapter.onAudioChanged(listener);
    expect(() => audioUnsubscribe()).not.toThrow();
    expect(listener).not.toHaveBeenCalled();
  });
});

describe('createLaggedService', () => {
  it('injects the Lagged script, initializes with the env IDs and returns the adapter', async () => {
    const fakeEnv = installEnv();
    const fake = createFakeLaggedSdk();

    const pending = createLaggedService(500);
    expect(fakeEnv.document.scripts).toHaveLength(1);
    expect(fakeEnv.document.scripts[0]?.src).toBe(LAGGED_SDK_URL);
    expect(fake.init).not.toHaveBeenCalled();

    fakeEnv.setWindowProperty('LaggedAPI', fake.sdk);
    fakeEnv.loadScript(LAGGED_SDK_URL);

    const service = await pending;
    expect(service).toBeInstanceOf(LaggedAdapter);
    expect(service?.id).toBe('lagged');
    expect(service?.diagnostics.source).toBe('lagged');
    expect(service?.diagnostics.initDurationMs).toEqual(expect.any(Number));
    expect(fake.init).toHaveBeenCalledWith('dev-1', 'pub-2');
  });

  it('uses an already loaded LaggedAPI global without injecting a script', async () => {
    const fakeEnv = installEnv();
    const fake = createFakeLaggedSdk();
    fakeEnv.setWindowProperty('LaggedAPI', fake.sdk);

    const service = await createLaggedService(500);

    expect(service).toBeInstanceOf(LaggedAdapter);
    expect(fakeEnv.document.scripts).toHaveLength(0);
    expect(fake.init).toHaveBeenCalledWith('dev-1', 'pub-2');
  });

  it('reuses an existing script tag', async () => {
    const fakeEnv = installEnv();
    const existing = fakeEnv.document.createElement('script');
    existing.src = LAGGED_SDK_URL;
    fakeEnv.document.head.appendChild(existing);
    const fake = createFakeLaggedSdk();

    const pending = createLaggedService(500);
    expect(fakeEnv.document.scripts).toHaveLength(1);
    expect(fakeEnv.document.scripts[0]).toBe(existing);

    fakeEnv.setWindowProperty('LaggedAPI', fake.sdk);
    fakeEnv.loadScript(LAGGED_SDK_URL);

    await expect(pending).resolves.toBeInstanceOf(LaggedAdapter);
  });

  it('returns null and warns when the env IDs are missing', async () => {
    const fakeEnv = installEnv();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    vi.stubEnv('VITE_LAGGED_DEV_ID', '');
    await expect(createLaggedService(500)).resolves.toBeNull();
    expect(warn).toHaveBeenCalled();

    vi.stubEnv('VITE_LAGGED_DEV_ID', 'dev-1');
    vi.stubEnv('VITE_LAGGED_PUB_ID', '');
    await expect(createLaggedService(500)).resolves.toBeNull();

    expect(fakeEnv.document.scripts).toHaveLength(0);
  });

  it('returns null when the SDK script fails to load', async () => {
    const fakeEnv = installEnv();

    const pending = createLaggedService(500);
    fakeEnv.failScript(LAGGED_SDK_URL);

    await expect(pending).resolves.toBeNull();
  });

  it('returns null when LaggedAPI never appears', async () => {
    vi.useFakeTimers();
    const fakeEnv = installEnv();

    const pending = createLaggedService(100);
    fakeEnv.loadScript(LAGGED_SDK_URL);
    await vi.advanceTimersByTimeAsync(100);

    await expect(pending).resolves.toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('returns null when init throws, rejects or hangs', async () => {
    const fakeEnv = installEnv();
    const throwing = createFakeLaggedSdk();
    throwing.init.mockImplementationOnce(() => {
      throw new Error('init failed');
    });
    fakeEnv.setWindowProperty('LaggedAPI', throwing.sdk);
    await expect(createLaggedService(500)).resolves.toBeNull();

    const rejecting = createFakeLaggedSdk();
    rejecting.init.mockImplementationOnce(() =>
      Promise.reject(new Error('init rejected')),
    );
    fakeEnv.setWindowProperty('LaggedAPI', rejecting.sdk);
    await expect(createLaggedService(500)).resolves.toBeNull();

    vi.useFakeTimers();
    const hanging = createFakeLaggedSdk();
    hanging.init.mockImplementationOnce(
      () => new Promise<unknown>(() => undefined),
    );
    fakeEnv.setWindowProperty('LaggedAPI', hanging.sdk);
    const pending = createLaggedService(100);
    await vi.advanceTimersByTimeAsync(100);
    await expect(pending).resolves.toBeNull();
  });

  it('returns null when the global lacks init', async () => {
    const fakeEnv = installEnv();
    const fake = createFakeLaggedSdk();
    fakeEnv.setWindowProperty('LaggedAPI', {
      APIAds: fake.sdk.APIAds,
      GEvents: fake.sdk.GEvents,
    });

    await expect(createLaggedService(500)).resolves.toBeNull();
  });

  it('returns null without a DOM', async () => {
    await expect(createLaggedService(500)).resolves.toBeNull();
  });
});
