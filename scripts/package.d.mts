export interface PackageTarget {
  readonly label: string;
  readonly distDir: string;
  readonly zipName: string;
  readonly manifestName: string;
  readonly requireBridgeConfig: boolean;
  readonly forbidPlaygamaAssets: boolean;
  readonly requiredEnv: readonly string[];
  readonly maxFiles: number;
  readonly maxBytes: number;
  readonly maxZipBytes: number;
  readonly targetZipBytes: number | null;
  readonly allowedHosts: ReadonlySet<string>;
  readonly vendorFiles: ReadonlySet<string>;
  readonly forbiddenTerms: readonly RegExp[];
}

export type PackageTargetName =
  | 'bridge'
  | 'clean'
  | 'yandex'
  | 'y8'
  | 'lagged';

export const TARGETS: Record<PackageTargetName, PackageTarget>;
export const TARGET_NAMES: PackageTargetName[];
export function parseTargets(argv: readonly string[]): PackageTargetName[];
export function missingRequiredEnv(
  target: PackageTarget,
  env?: Record<string, string | undefined>,
): string[];
export function validateTextFile(
  file: { relative: string },
  text: string,
  target: PackageTarget,
): string[];
