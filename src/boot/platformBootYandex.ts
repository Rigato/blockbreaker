import type { PlatformService } from '../game/contracts';
import { GAME_CONFIG } from '../game/config';
import { browserLanguage } from '../platform/adapterEnvironment';
import { createFallbackAdapter } from '../platform/FallbackAdapter';
import { createYandexService } from '../platform/YandexAdapter';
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
    buildTarget: 'yandex',
  };
}

/**
 * Boots the Yandex Games build. The SDK is loaded from the host (`./sdk.js`);
 * any missing SDK, timeout or init failure degrades to the fallback adapter
 * so the game stays playable without ads or platform storage.
 */
export async function bootPlatform(): Promise<BootResult> {
  const startedAt = performance.now();

  let yandex: PlatformService | null = null;
  try {
    yandex = await createYandexService(GAME_CONFIG.boot.bridgeInitTimeoutMs);
  } catch (error) {
    console.warn('[boot] yandex SDK init threw; using fallback', error);
  }
  if (yandex) return result(yandex, startedAt, false);

  console.warn('[boot] yandex SDK unavailable; using fallback adapter');
  return result(createFallbackAdapter(browserLanguage()), startedAt, true);
}
