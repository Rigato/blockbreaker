import type { InterstitialResult, RewardedResult } from '../game/contracts';

/** Time allowed for an SDK to accept an ad request and start the creative. */
export const AD_OPEN_TIMEOUT_MS = 15_000;
/** Safety timeout once a fullscreen/interstitial creative is on screen. */
export const INTERSTITIAL_PLAY_TIMEOUT_MS = 90_000;
/** Safety timeout once a rewarded creative is on screen. */
export const REWARDED_PLAY_TIMEOUT_MS = 180_000;
/** Some SDKs emit `closed` just before `rewarded`; wait briefly for the reward. */
export const REWARDED_CLOSE_GRACE_MS = 500;

export type AdKind = 'interstitial' | 'rewarded';
export type AdResult = InterstitialResult | RewardedResult;

/**
 * Settles one ad request at most once and owns its watchdog timers. Adapter
 * callbacks funnel through `finish`; every timer is cleared and the cleanup
 * hook releases the adapter's in-flight lock before the promise resolves.
 */
export class AdSettlement<TResult extends AdResult> {
  private settled = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private graceTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly resolve: (result: TResult) => void,
    private readonly cleanup: () => void,
  ) {}

  get isSettled(): boolean {
    return this.settled;
  }

  /** (Re)arms the main watchdog; used to extend the window when the ad opens. */
  arm(ms: number, onTimeout: () => TResult): void {
    if (this.settled) return;
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.finish(onTimeout()), ms);
  }

  /** Schedules a short grace settle without cancelling the main watchdog. */
  scheduleGrace(ms: number, onGrace: () => TResult): void {
    if (this.settled) return;
    if (this.graceTimer !== undefined) clearTimeout(this.graceTimer);
    this.graceTimer = setTimeout(() => this.finish(onGrace()), ms);
  }

  finish(result: TResult): void {
    if (this.settled) return;
    this.settled = true;
    if (this.timer !== undefined) clearTimeout(this.timer);
    if (this.graceTimer !== undefined) clearTimeout(this.graceTimer);
    this.timer = undefined;
    this.graceTimer = undefined;

    try {
      this.cleanup();
    } catch {
      // The SDK may already be gone; the promise must still settle.
    }
    this.resolve(result);
  }
}
