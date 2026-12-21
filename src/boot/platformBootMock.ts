import { browserLanguage } from '../platform/adapterEnvironment';
import { createFallbackAdapter } from '../platform/FallbackAdapter';
import type { BootResult } from './bootTypes';

/**
 * Boots the mock build used for local development (`npm run dev` default):
 * no portal SDK, no ads, in-memory fallback storage for the session.
 */
export async function bootPlatform(): Promise<BootResult> {
  const startedAt = performance.now();
  const platform = createFallbackAdapter(browserLanguage());

  console.info(
    '[boot] mock target: no portal SDK loaded; using fallback adapter with in-memory storage',
  );

  return {
    platform,
    elapsedMs: Math.round(performance.now() - startedAt),
    bridgeFailed: false,
    storagePersistent: platform.diagnostics.storageKind !== 'memory',
    storageLabel: platform.diagnostics.storageKind,
    buildTarget: 'mock',
  };
}
