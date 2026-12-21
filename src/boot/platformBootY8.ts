import type { PlatformService } from '../game/contracts';
import { GAME_CONFIG } from '../game/config';
import { browserLanguage } from '../platform/adapterEnvironment';
import { createFallbackAdapter } from '../platform/FallbackAdapter';
import { createY8Service } from '../platform/Y8Adapter';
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
    buildTarget: 'y8',
  };
}

/**
 * Boots the Y8 build. The SDK comes from the Y8 CDN at runtime; missing IDs,
 * a blocked script, timeout or init failure degrade to the fallback adapter
 * so the game stays playable without ads or platform storage.
 */
export async function bootPlatform(): Promise<BootResult> {
  const startedAt = performance.now();

  let y8: PlatformService | null = null;
  try {
    y8 = await createY8Service(GAME_CONFIG.boot.bridgeInitTimeoutMs);
  } catch (error) {
    console.warn('[boot] y8 SDK init threw; using fallback', error);
  }
  if (y8) return result(y8, startedAt, false);

  console.warn('[boot] y8 SDK unavailable; using fallback adapter');
  return result(createFallbackAdapter(browserLanguage()), startedAt, true);
}
