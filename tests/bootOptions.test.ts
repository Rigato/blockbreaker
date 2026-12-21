import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BUILD_TARGET_CONFIG,
  BUILD_TARGETS,
  resolveBuildTarget,
} from '../src/boot/buildTarget';
import { bootPlatform as bootLagged } from '../src/boot/platformBootLagged';
import { bootPlatform as bootMock } from '../src/boot/platformBootMock';
import { bootPlatform as bootY8 } from '../src/boot/platformBootY8';
import { bootPlatform as bootYandex } from '../src/boot/platformBootYandex';
import { readBootOptions } from '../src/boot/query';
import type { YandexSdkLike } from '../src/platform/YandexAdapter';
import {
  FakeStorage,
  installFakeSdkEnv,
  type FakeSdkEnv,
} from './helpers/fakeSdkEnv';

let env: FakeSdkEnv | null = null;
let originalLocalStorage: PropertyDescriptor | undefined;
let localStorageInstalled = false;

function installEnv(): FakeSdkEnv {
  env = installFakeSdkEnv();
  return env;
}

function installLocalStorage(): FakeStorage {
  const storage = new FakeStorage();
  originalLocalStorage = Object.getOwnPropertyDescriptor(
    globalThis,
    'localStorage',
  );
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    writable: true,
    value: storage,
  });
  localStorageInstalled = true;
  return storage;
}

beforeEach(() => {
  vi.stubEnv('VITE_Y8_APP_ID', 'app-123');
  vi.stubEnv('VITE_Y8_GAME_ID', 'game-456');
  vi.stubEnv('VITE_LAGGED_DEV_ID', 'dev-1');
  vi.stubEnv('VITE_LAGGED_PUB_ID', 'pub-2');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  env?.restore();
  env = null;
  if (localStorageInstalled) {
    if (originalLocalStorage) {
      Object.defineProperty(globalThis, 'localStorage', originalLocalStorage);
    } else {
      Reflect.deleteProperty(globalThis, 'localStorage');
    }
    localStorageInstalled = false;
    originalLocalStorage = undefined;
  }
});

describe('readBootOptions', () => {
  it('enables debug and save reset only with the exact M0 flags', () => {
    expect(readBootOptions('?debug=1&resetSave=1')).toEqual({
      debug: true,
      resetSave: true,
      adMock: null,
    });
  });

  it('accepts the four ad simulator modes', () => {
    expect(readBootOptions('?debug=1&adMock=show')).toEqual({
      debug: true,
      resetSave: false,
      adMock: 'show',
    });
    expect(readBootOptions('?debug=1&adMock=fail')).toEqual({
      debug: true,
      resetSave: false,
      adMock: 'fail',
    });
    expect(readBootOptions('?debug=1&adMock=rewarded')).toEqual({
      debug: true,
      resetSave: false,
      adMock: 'rewarded',
    });
    expect(readBootOptions('?debug=1&adMock=rewarded-fail')).toEqual({
      debug: true,
      resetSave: false,
      adMock: 'rewarded-fail',
    });
    expect(readBootOptions('?debug=1&adMock=1').adMock).toBeNull();
  });

  it('does not enable debug for arbitrary values', () => {
    expect(readBootOptions('?debug=true')).toEqual({
      debug: false,
      resetSave: false,
      adMock: null,
    });
    expect(readBootOptions('?debug=0&resetSave=yes')).toEqual({
      debug: false,
      resetSave: false,
      adMock: null,
    });
  });

  it('returns both flags off for an empty query', () => {
    expect(readBootOptions('')).toEqual({
      debug: false,
      resetSave: false,
      adMock: null,
    });
  });
});

describe('resolveBuildTarget', () => {
  it('defaults vite dev (serve) to mock without an explicit target', () => {
    expect(resolveBuildTarget({ command: 'serve', mode: 'development' })).toBe(
      'mock',
    );
    expect(resolveBuildTarget({ command: 'serve' })).toBe('mock');
  });

  it('defaults a plain vite build or preview to bridge', () => {
    expect(resolveBuildTarget({ command: 'build', mode: 'production' })).toBe(
      'bridge',
    );
    expect(resolveBuildTarget({ command: 'build' })).toBe('bridge');
    expect(
      resolveBuildTarget({
        command: 'serve',
        mode: 'production',
        isPreview: true,
      }),
    ).toBe('bridge');
  });

  it('honors BUILD_TARGET over dev and build defaults', () => {
    for (const target of BUILD_TARGETS) {
      expect(
        resolveBuildTarget({
          command: 'serve',
          mode: 'development',
          envTarget: target,
        }),
      ).toBe(target);
      expect(
        resolveBuildTarget({
          command: 'build',
          mode: 'production',
          envTarget: target,
        }),
      ).toBe(target);
    }
  });

  it('honors a matching vite mode and ignores unknown values', () => {
    expect(resolveBuildTarget({ command: 'build', mode: 'clean' })).toBe(
      'clean',
    );
    expect(resolveBuildTarget({ command: 'build', mode: 'yandex' })).toBe(
      'yandex',
    );
    expect(
      resolveBuildTarget({
        command: 'serve',
        mode: 'development',
        envTarget: 'unknown',
      }),
    ).toBe('mock');
    expect(
      resolveBuildTarget({
        command: 'build',
        mode: 'production',
        envTarget: 'unknown',
      }),
    ).toBe('bridge');
  });

  it('maps every target to its own boot module and outDir', () => {
    expect(BUILD_TARGET_CONFIG.yandex).toEqual({
      bootModule: 'src/boot/platformBootYandex.ts',
      outDir: 'dist-yandex',
    });
    expect(BUILD_TARGET_CONFIG.y8).toEqual({
      bootModule: 'src/boot/platformBootY8.ts',
      outDir: 'dist-y8',
    });
    expect(BUILD_TARGET_CONFIG.lagged).toEqual({
      bootModule: 'src/boot/platformBootLagged.ts',
      outDir: 'dist-lagged',
    });
    expect(BUILD_TARGET_CONFIG.mock).toEqual({
      bootModule: 'src/boot/platformBootMock.ts',
      outDir: 'dist-mock',
    });
    expect(BUILD_TARGET_CONFIG.bridge).toEqual({
      bootModule: 'src/boot/platformBootBridge.ts',
      outDir: 'dist',
    });
    expect(BUILD_TARGET_CONFIG.clean).toEqual({
      bootModule: 'src/boot/platformBootClean.ts',
      outDir: 'dist-clean',
    });

    const outDirs = Object.values(BUILD_TARGET_CONFIG).map(
      (config) => config.outDir,
    );
    expect(new Set(outDirs).size).toBe(outDirs.length);
  });
});

describe('platform boot per target', () => {
  it('boots the mock target with the fallback adapter and a clear log', async () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    const result = await bootMock();

    expect(result.buildTarget).toBe('mock');
    expect(result.platform.id).toBe('mock');
    expect(result.platform.diagnostics.source).toBe('fallback');
    expect(result.bridgeFailed).toBe(false);
    expect(result.storagePersistent).toBe(false);
    expect(result.storageLabel).toBe('memory');
    expect(result.elapsedMs).toBeGreaterThanOrEqual(0);
    expect(info).toHaveBeenCalledWith(expect.stringMatching(/mock/i));
  });

  it('falls back when the Yandex SDK is unavailable', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const result = await bootYandex();

    expect(result.buildTarget).toBe('yandex');
    expect(result.platform.diagnostics.source).toBe('fallback');
    expect(result.bridgeFailed).toBe(true);
    expect(result.storagePersistent).toBe(false);
    expect(result.storageLabel).toBe('memory');
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/yandex/i));
  });

  it('boots the Yandex SDK when it initializes', async () => {
    installEnv();
    installLocalStorage();
    const sdk: YandexSdkLike = {
      environment: { i18n: { lang: 'ru' } },
      features: { LoadingAPI: { ready: vi.fn() } },
      adv: { showFullscreenAdv: vi.fn() },
    };
    env?.setWindowProperty('YaGames', { init: () => sdk });

    const result = await bootYandex();

    expect(result.buildTarget).toBe('yandex');
    expect(result.platform.id).toBe('yandex');
    expect(result.platform.diagnostics.source).toBe('yandex');
    expect(result.platform.language).toBe('ru');
    expect(result.bridgeFailed).toBe(false);
    expect(result.storagePersistent).toBe(true);
    expect(result.storageLabel).toBe('bridge');
    expect(typeof result.platform.diagnostics.initDurationMs).toBe('number');
  });

  it('falls back when the Y8 IDs are missing', async () => {
    installEnv();
    vi.stubEnv('VITE_Y8_APP_ID', '');
    vi.stubEnv('VITE_Y8_GAME_ID', '');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    const result = await bootY8();

    expect(result.buildTarget).toBe('y8');
    expect(result.platform.diagnostics.source).toBe('fallback');
    expect(result.bridgeFailed).toBe(true);
    expect(result.storagePersistent).toBe(false);
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/y8/i));
  });

  it('boots the Y8 SDK when it initializes', async () => {
    installEnv();
    installLocalStorage();
    const init = vi.fn(() => undefined);
    const showAd = vi.fn(() => undefined);
    const sdk = { init, showAd };
    const fakeWindow = env?.window;
    env?.setWindowProperty('y8', {
      sdk: () => sdk,
      emitReadyEvent: () => {
        fakeWindow?.dispatchEvent(new Event('y8sdk.ready'));
      },
    });

    const result = await bootY8();

    expect(result.buildTarget).toBe('y8');
    expect(result.platform.id).toBe('y8');
    expect(result.platform.diagnostics.source).toBe('y8');
    expect(result.bridgeFailed).toBe(false);
    expect(result.storagePersistent).toBe(true);
    expect(result.storageLabel).toBe('bridge');
    expect(init).toHaveBeenCalledWith(
      expect.objectContaining({ appId: 'app-123' }),
      expect.objectContaining({ gameId: 'game-456' }),
    );
  });

  it('falls back when the Lagged IDs are missing', async () => {
    installEnv();
    vi.stubEnv('VITE_LAGGED_DEV_ID', '');
    vi.stubEnv('VITE_LAGGED_PUB_ID', '');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    const result = await bootLagged();

    expect(result.buildTarget).toBe('lagged');
    expect(result.platform.diagnostics.source).toBe('fallback');
    expect(result.bridgeFailed).toBe(true);
    expect(result.storagePersistent).toBe(false);
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/lagged/i));
  });

  it('boots the Lagged SDK when it initializes', async () => {
    installEnv();
    installLocalStorage();
    const init = vi.fn(() => undefined);
    env?.setWindowProperty('LaggedAPI', {
      init,
      APIAds: { show: vi.fn(() => undefined) },
      GEvents: { reward: vi.fn(() => undefined) },
    });

    const result = await bootLagged();

    expect(result.buildTarget).toBe('lagged');
    expect(result.platform.id).toBe('lagged');
    expect(result.platform.diagnostics.source).toBe('lagged');
    expect(result.bridgeFailed).toBe(false);
    expect(result.storagePersistent).toBe(true);
    expect(result.storageLabel).toBe('bridge');
    expect(init).toHaveBeenCalledWith('dev-1', 'pub-2');
  });
});
