/**
 * Stable boot entry for the game. Vite resolves `@boot-target` to the selected
 * target's implementation at build time (see vite.config.ts), so each bundle
 * never contains another portal's loader or SDK.
 */
export { bootPlatform } from '@boot-target';
export type { BootResult, BuildTarget } from './bootTypes';
