import type { BuildTarget } from './bootTypes.ts';

export const BUILD_TARGETS: readonly BuildTarget[] = [
  'bridge',
  'clean',
  'yandex',
  'y8',
  'lagged',
  'mock',
];

export interface BuildTargetConfig {
  readonly bootModule: string;
  readonly outDir: string;
}

/** Target-to-boot/outDir mapping consumed by vite.config.ts. */
export const BUILD_TARGET_CONFIG: Record<BuildTarget, BuildTargetConfig> = {
  bridge: { bootModule: 'src/boot/platformBootBridge.ts', outDir: 'dist' },
  clean: { bootModule: 'src/boot/platformBootClean.ts', outDir: 'dist-clean' },
  yandex: { bootModule: 'src/boot/platformBootYandex.ts', outDir: 'dist-yandex' },
  y8: { bootModule: 'src/boot/platformBootY8.ts', outDir: 'dist-y8' },
  lagged: { bootModule: 'src/boot/platformBootLagged.ts', outDir: 'dist-lagged' },
  mock: { bootModule: 'src/boot/platformBootMock.ts', outDir: 'dist-mock' },
};

export function isBuildTarget(value: string | undefined): value is BuildTarget {
  return value !== undefined && (BUILD_TARGETS as readonly string[]).includes(value);
}

export interface ResolveBuildTargetOptions {
  /** Explicit `BUILD_TARGET` environment value, if any. */
  envTarget?: string;
  /** Vite mode (`development`, `production`, `clean`, ...). */
  mode?: string;
  /** Vite command (`serve` for dev/preview, `build` for build). */
  command?: string;
  /** True for `vite preview`; it must not default to the dev mock target. */
  isPreview?: boolean;
}

/**
 * Resolves the build target: explicit BUILD_TARGET wins, then a matching Vite
 * mode. Without either, `vite dev` defaults to `mock` (no portal SDK), while a
 * plain `vite build` or `vite preview` stays on `bridge`.
 */
export function resolveBuildTarget(
  options: ResolveBuildTargetOptions,
): BuildTarget {
  if (isBuildTarget(options.envTarget)) return options.envTarget;
  if (isBuildTarget(options.mode)) return options.mode;
  return options.command === 'serve' && options.isPreview !== true
    ? 'mock'
    : 'bridge';
}
