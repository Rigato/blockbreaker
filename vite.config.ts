import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import {
  BUILD_TARGET_CONFIG,
  resolveBuildTarget,
} from './src/boot/buildTarget.ts';

const root = path.dirname(fileURLToPath(import.meta.url));

/**
 * One source, one build target per portal:
 * - `bridge` (build default): Playgama Bridge runtime in public/, dist/;
 * - `clean`: no Playgama or portal SDK, dist-clean/;
 * - `yandex`: Yandex Games SDK loaded from the host at runtime, dist-yandex/;
 * - `y8`: Y8 SDK loaded from the CDN at runtime, dist-y8/;
 * - `lagged`: Lagged SDK loaded from the CDN at runtime, dist-lagged/;
 * - `mock` (dev default): fallback adapter only, dist-mock/.
 *
 * `BUILD_TARGET` (or a matching Vite mode) selects the boot module at resolve
 * time, so each bundle does not rely on dead-code elimination to drop another
 * portal's loader.
 */
export default defineConfig(({ command, mode, isPreview }) => {
  const target = resolveBuildTarget({
    envTarget: process.env.BUILD_TARGET,
    mode,
    command,
    isPreview,
  });
  const { bootModule: bootFile, outDir } = BUILD_TARGET_CONFIG[target];
  const bootModule = path.resolve(root, bootFile);

  return {
    base: './',
    resolve: {
      alias: {
        '@boot-target': bootModule,
      },
    },
    build: {
      target: 'es2020',
      sourcemap: false,
      assetsDir: 'assets',
      chunkSizeWarningLimit: 1800,
      outDir,
    },
    test: {
      environment: 'node',
      include: ['tests/**/*.test.ts'],
      exclude: ['tests/e2e/**', 'node_modules/**'],
      restoreMocks: true,
    },
  };
});
