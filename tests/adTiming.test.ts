import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AD_OPEN_TIMEOUT_MS,
  AdSettlement,
  INTERSTITIAL_PLAY_TIMEOUT_MS,
  REWARDED_CLOSE_GRACE_MS,
  REWARDED_PLAY_TIMEOUT_MS,
} from '../src/platform/adTiming';

afterEach(() => {
  vi.useRealTimers();
});

describe('ad timing constants', () => {
  it('matches the BridgeAdapter windows', () => {
    expect(AD_OPEN_TIMEOUT_MS).toBe(15_000);
    expect(INTERSTITIAL_PLAY_TIMEOUT_MS).toBe(90_000);
    expect(REWARDED_PLAY_TIMEOUT_MS).toBe(180_000);
    expect(REWARDED_CLOSE_GRACE_MS).toBe(500);
  });
});

describe('AdSettlement', () => {
  it('settles once and runs cleanup once', () => {
    const resolve = vi.fn();
    const cleanup = vi.fn();
    const settlement = new AdSettlement<'shown' | 'failed'>(resolve, cleanup);

    settlement.finish('shown');
    settlement.finish('failed');

    expect(settlement.isSettled).toBe(true);
    expect(cleanup).toHaveBeenCalledOnce();
    expect(resolve).toHaveBeenCalledOnce();
    expect(resolve).toHaveBeenCalledWith('shown');
  });

  it('re-arms the watchdog when the ad opens', async () => {
    vi.useFakeTimers();
    const resolve = vi.fn();
    const settlement = new AdSettlement<'shown' | 'failed'>(resolve, () => {});

    settlement.arm(AD_OPEN_TIMEOUT_MS, () => 'failed');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(resolve).not.toHaveBeenCalled();

    settlement.arm(INTERSTITIAL_PLAY_TIMEOUT_MS, () => 'failed');
    await vi.advanceTimersByTimeAsync(20_000);
    expect(resolve).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(70_000);
    expect(resolve).toHaveBeenCalledOnce();
    expect(resolve).toHaveBeenCalledWith('failed');
  });

  it('settles on the grace timer unless a final result arrives first', async () => {
    vi.useFakeTimers();

    const firstResolve = vi.fn();
    const first = new AdSettlement<'rewarded' | 'closed'>(firstResolve, () => {});
    first.scheduleGrace(REWARDED_CLOSE_GRACE_MS, () => 'closed');
    await vi.advanceTimersByTimeAsync(REWARDED_CLOSE_GRACE_MS);
    expect(firstResolve).toHaveBeenCalledWith('closed');

    const secondResolve = vi.fn();
    const second = new AdSettlement<'rewarded' | 'closed'>(secondResolve, () => {});
    second.scheduleGrace(REWARDED_CLOSE_GRACE_MS, () => 'closed');
    second.finish('rewarded');
    await vi.advanceTimersByTimeAsync(REWARDED_CLOSE_GRACE_MS);
    expect(secondResolve).toHaveBeenCalledOnce();
    expect(secondResolve).toHaveBeenCalledWith('rewarded');
  });

  it('still settles when cleanup throws and ignores timers after finish', async () => {
    vi.useFakeTimers();
    const resolve = vi.fn();
    const settlement = new AdSettlement<'shown' | 'failed'>(resolve, () => {
      throw new Error('sdk gone');
    });

    settlement.arm(100, () => 'failed');
    settlement.finish('shown');
    settlement.arm(100, () => 'failed');

    await vi.advanceTimersByTimeAsync(200);
    expect(resolve).toHaveBeenCalledOnce();
    expect(resolve).toHaveBeenCalledWith('shown');
    expect(vi.getTimerCount()).toBe(0);
  });
});
