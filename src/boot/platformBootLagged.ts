import type { PlatformService } from '../game/contracts';
import { GAME_CONFIG } from '../game/config';
import { browserLanguage } from '../platform/adapterEnvironment';
import { createFallbackAdapter } from '../platform/FallbackAdapter';
import { createLaggedService } from '../platform/LaggedAdapter';
import type { BootResult } from './bootTypes';

function result(
  platform: PlatformService,
  startedAt: number,
  sdkFailed: boolean,
): BootResult {
  return {
    platform,
    elapsedMs: Math.round(performance.now() - startedAt),
    bridgeFailed: sdkFailed,
    storagePersistent: platform.diagnostics.storageKind !== 'memory',
    storageLabel: platform.diagnostics.storageKind,
    buildTarget: 'lagged',
  };
}

/**
 * Boots the Lagged build. The SDK comes from the Lagged CDN at runtime;
 * missing IDs, a blocked script, timeout or init failure degrade to the
 * fallback adapter so the game stays playable without ads or platform storage.
 */
export async function bootPlatform(): Promise<BootResult> {
  const startedAt = performance.now();

  let lagged: PlatformService | null = null;
  try {
    lagged = await createLaggedService(GAME_CONFIG.boot.bridgeInitTimeoutMs);
  } catch (error) {
    console.warn('[boot] lagged SDK init threw; using fallback', error);
  }
  if (lagged) return result(lagged, startedAt, false);

  console.warn('[boot] lagged SDK unavailable; using fallback adapter');
  return result(createFallbackAdapter(browserLanguage()), startedAt, true);
}
