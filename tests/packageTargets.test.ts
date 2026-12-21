import { describe, expect, it } from 'vitest';
import {
  TARGETS,
  missingRequiredEnv,
  parseTargets,
  validateTextFile,
} from '../scripts/package.mjs';

const file = { relative: 'assets/index.js' };

function issuesFor(text: string, target = TARGETS.yandex): string {
  return validateTextFile(file, text, target).join('\n');
}

describe('package targets config', () => {
  it('defines the three portal targets with distinct ZIP and manifest names', () => {
    expect(TARGETS.yandex).toMatchObject({
      label: 'yandex',
      distDir: 'dist-yandex',
      zipName: 'blockbreaker-web-yandex.zip',
      manifestName: 'manifest-yandex.json',
      requireBridgeConfig: false,
      forbidPlaygamaAssets: true,
    });
    expect(TARGETS.y8).toMatchObject({
      label: 'y8',
      distDir: 'dist-y8',
      zipName: 'blockbreaker-web-y8.zip',
      manifestName: 'manifest-y8.json',
      requireBridgeConfig: false,
      forbidPlaygamaAssets: true,
    });
    expect(TARGETS.lagged).toMatchObject({
      label: 'lagged',
      distDir: 'dist-lagged',
      zipName: 'blockbreaker-web-lagged.zip',
      manifestName: 'manifest-lagged.json',
      requireBridgeConfig: false,
      forbidPlaygamaAssets: true,
    });
  });

  it('keeps the existing bridge and clean packaging config intact', () => {
    expect(TARGETS.bridge).toMatchObject({
      distDir: 'dist',
      zipName: 'blockbreaker-web.zip',
      manifestName: 'manifest.json',
      requireBridgeConfig: true,
      forbidPlaygamaAssets: false,
    });
    expect(TARGETS.clean).toMatchObject({
      distDir: 'dist-clean',
      zipName: 'blockbreaker-web-clean.zip',
      manifestName: 'manifest-clean.json',
      targetZipBytes: 20 * 1024 * 1024,
    });
  });

  it('gives every portal target positive size limits', () => {
    for (const name of ['yandex', 'y8', 'lagged'] as const) {
      const target = TARGETS[name];
      expect(target.maxFiles).toBeGreaterThan(0);
      expect(target.maxBytes).toBeGreaterThan(0);
      expect(target.maxZipBytes).toBeGreaterThan(0);
      expect(target.maxZipBytes).toBeLessThanOrEqual(target.maxBytes);
    }
  });
});

describe('parseTargets', () => {
  it('defaults to bridge + clean and preserves the legacy all alias', () => {
    expect(parseTargets([])).toEqual(['bridge', 'clean']);
    expect(parseTargets(['--target', 'all'])).toEqual(['bridge', 'clean']);
    expect(parseTargets(['--target=all'])).toEqual(['bridge', 'clean']);
  });

  it('accepts each target and comma-separated lists', () => {
    expect(parseTargets(['--target', 'yandex'])).toEqual(['yandex']);
    expect(parseTargets(['--target', 'y8'])).toEqual(['y8']);
    expect(parseTargets(['--target=lagged'])).toEqual(['lagged']);
    expect(
      parseTargets(['--target', 'bridge,clean,yandex,y8,lagged']),
    ).toEqual(['bridge', 'clean', 'yandex', 'y8', 'lagged']);
    expect(parseTargets(['--target', 'y8,y8,yandex'])).toEqual([
      'y8',
      'yandex',
    ]);
  });

  it('rejects mock (dev-only) with a clear message', () => {
    expect(() => parseTargets(['--target', 'mock'])).toThrow(/dev-only/);
    expect(() => parseTargets(['--target', 'y8,mock'])).toThrow(/dev-only/);
  });

  it('rejects unknown, empty and missing target values', () => {
    expect(() => parseTargets(['--target', 'itch'])).toThrow(/unknown --target/);
    expect(() => parseTargets(['--target='])).toThrow(/invalid --target/);
    expect(() => parseTargets(['--target'])).toThrow(/missing value/);
  });
});

describe('missingRequiredEnv', () => {
  it('requires Y8 IDs to package the y8 target', () => {
    expect(missingRequiredEnv(TARGETS.y8, {})).toEqual([
      'VITE_Y8_APP_ID',
      'VITE_Y8_GAME_ID',
    ]);
    expect(missingRequiredEnv(TARGETS.y8, { VITE_Y8_APP_ID: 'app' })).toEqual([
      'VITE_Y8_GAME_ID',
    ]);
    expect(
      missingRequiredEnv(TARGETS.y8, {
        VITE_Y8_APP_ID: 'app',
        VITE_Y8_GAME_ID: 'game',
      }),
    ).toEqual([]);
  });

  it('requires Lagged IDs to package the lagged target', () => {
    expect(missingRequiredEnv(TARGETS.lagged, {})).toEqual([
      'VITE_LAGGED_DEV_ID',
      'VITE_LAGGED_PUB_ID',
    ]);
    expect(
      missingRequiredEnv(TARGETS.lagged, {
        VITE_LAGGED_DEV_ID: '',
        VITE_LAGGED_PUB_ID: 'pub',
      }),
    ).toEqual(['VITE_LAGGED_DEV_ID']);
    expect(
      missingRequiredEnv(TARGETS.lagged, {
        VITE_LAGGED_DEV_ID: 'dev',
        VITE_LAGGED_PUB_ID: 'pub',
      }),
    ).toEqual([]);
  });

  it('treats whitespace-only IDs as missing and leaves other targets ID-free', () => {
    expect(
      missingRequiredEnv(TARGETS.y8, {
        VITE_Y8_APP_ID: '   ',
        VITE_Y8_GAME_ID: 'game',
      }),
    ).toEqual(['VITE_Y8_APP_ID']);
    for (const name of ['bridge', 'clean', 'yandex'] as const) {
      expect(missingRequiredEnv(TARGETS[name], {})).toEqual([]);
    }
  });
});

describe('forbiddenTerms isolation', () => {
  it('blocks other portals SDKs and strings in the yandex ZIP', () => {
    for (const term of ['playgama', 'crazygames', 'LaggedAPI', 'y8sdk']) {
      expect(issuesFor(`const x = "${term}";`, TARGETS.yandex)).toContain(
        'forbidden term',
      );
    }
    expect(issuesFor('const g = window.YaGames; import("./sdk.js");')).toBe('');
  });

  it('blocks other portals SDKs and strings in the y8 ZIP', () => {
    for (const term of ['playgama', 'crazygames', 'ysdk', 'LaggedAPI']) {
      expect(issuesFor(`const x = "${term}";`, TARGETS.y8)).toContain(
        'forbidden term',
      );
    }
    expect(
      issuesFor(
        'const u = "https://cdn.y8.com/minimal-sdk/2-0/y8.min.js"; window.addEventListener("y8sdk.ready", f);',
        TARGETS.y8,
      ),
    ).toBe('');
  });

  it('blocks other portals SDKs and strings in the lagged ZIP', () => {
    for (const term of ['playgama', 'crazygames', 'ysdk', 'y8sdk']) {
      expect(issuesFor(`const x = "${term}";`, TARGETS.lagged)).toContain(
        'forbidden term',
      );
    }
    expect(
      issuesFor(
        'const u = "https://lagged.com/api/rev-share/lagged.js"; window.LaggedAPI.init("a", "b");',
        TARGETS.lagged,
      ),
    ).toBe('');
  });

  it('keeps the clean target forbidding Playgama and CrazyGames', () => {
    for (const term of [
      'playgama',
      'sdk.crazygames.com',
      'crazygames.com',
      '1001juegos.com',
    ]) {
      expect(issuesFor(`const x = "${term}";`, TARGETS.clean)).toContain(
        'forbidden term',
      );
    }
    expect(issuesFor('const v = "plain game code";', TARGETS.clean)).toBe('');
  });
});

describe('allowedHosts per target', () => {
  it('allows Yandex hosts and local preview only in the yandex target', () => {
    for (const url of [
      'https://games.yandex.ru/game',
      'https://games.yandex.com/game',
      'https://yandex.ru/games',
      'http://localhost:5173/',
      'https://phaser.io',
      'https://www.w3.org/2000/svg',
    ]) {
      expect(issuesFor(`fetch("${url}");`, TARGETS.yandex)).toBe('');
    }
    for (const url of [
      'https://cdn.y8.com/minimal-sdk/2-0/y8.min.js',
      'https://lagged.com/api/rev-share/lagged.js',
      'https://sdk.crazygames.com/crazygames-sdk-v3.js',
      'https://evil.example/steal.js',
    ]) {
      expect(issuesFor(`fetch("${url}");`, TARGETS.yandex)).toContain(
        'external URL is not allowed',
      );
    }
  });

  it('allows Y8 and its CDN only in the y8 target', () => {
    for (const url of [
      'https://cdn.y8.com/minimal-sdk/2-0/y8.min.js',
      'https://www.y8.com/games/bricklike',
      'http://localhost:5173/',
      'https://phaser.io',
      'https://www.w3.org/2000/svg',
    ]) {
      expect(issuesFor(`fetch("${url}");`, TARGETS.y8)).toBe('');
    }
    for (const url of [
      'https://games.yandex.ru/game',
      'https://lagged.com/api/rev-share/lagged.js',
      'https://evil.example/steal.js',
    ]) {
      expect(issuesFor(`fetch("${url}");`, TARGETS.y8)).toContain(
        'external URL is not allowed',
      );
    }
  });

  it('allows Lagged only in the lagged target', () => {
    for (const url of [
      'https://lagged.com/api/rev-share/lagged.js',
      'https://www.lagged.com/games/bricklike',
      'http://localhost:5173/',
      'https://phaser.io',
      'https://www.w3.org/2000/svg',
    ]) {
      expect(issuesFor(`fetch("${url}");`, TARGETS.lagged)).toBe('');
    }
    for (const url of [
      'https://cdn.y8.com/minimal-sdk/2-0/y8.min.js',
      'https://games.yandex.ru/game',
      'https://evil.example/steal.js',
    ]) {
      expect(issuesFor(`fetch("${url}");`, TARGETS.lagged)).toContain(
        'external URL is not allowed',
      );
    }
  });

  it('still rejects absolute asset paths in portal targets', () => {
    expect(
      issuesFor('<script src="/assets/index.js"></script>', TARGETS.yandex),
    ).toContain('absolute src/href path');
  });
});
