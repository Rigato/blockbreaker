import { describe, expect, it } from 'vitest';
import { GAME_CONFIG } from '../src/game/config';
import { RunState } from '../src/progression/RunState';

function run(): RunState {
  const state = new RunState();
  state.startRun(11);
  return state;
}

function withBase(perkId: string, levels = 1): RunState {
  const state = run();
  for (let level = 0; level < levels; level += 1) state.grantPerk(perkId);
  return state;
}

describe('perk mod wiring', () => {
  it('Safety Net Bounce Back exposes the damage window', () => {
    const state = withBase('safety_net');
    expect(state.modifiers.safetyNetBounceBonus).toBe(0);
    state.grantMod('safety_net_bounce');
    expect(state.modifiers.safetyNetBounceBonus).toBe(
      GAME_CONFIG.perks.safetyNetBounceBonus,
    );
    expect(state.modifiers.safetyNetBounceHits).toBe(
      GAME_CONFIG.perks.safetyNetBounceHits,
    );
  });

  it('Charged Guard scales with Wide Paddle level', () => {
    const state = withBase('wide_paddle', 3);
    state.grantMod('wide_paddle_charge');
    expect(state.modifiers.paddleChargeBonus).toBe(3);
    expect(state.modifiers.paddleChargeSpeed).toBe(
      GAME_CONFIG.perks.paddleChargeSpeed,
    );
  });

  it('Marked Path exposes the marked-block bonus', () => {
    const state = withBase('foresight');
    state.grantMod('foresight_marked');
    expect(state.modifiers.foresightMarkBonus).toBe(
      GAME_CONFIG.perks.foresightMarkBonus,
    );
  });

  it('Second Wind changes revive balls without adding charges', () => {
    const state = withBase('second_chance');
    expect(state.modifiers.reviveBalls).toBe(1);
    state.grantMod('second_chance_trio');
    expect(state.modifiers.reviveBalls).toBe(GAME_CONFIG.perks.secondChanceBalls);
    expect(state.modifiers.reviveCharges).toBe(1);
  });

  it('Relay exposes the fast respawn window', () => {
    const state = withBase('multiball');
    expect(state.modifiers.multiballRelayMs).toBeNull();
    state.grantMod('multiball_relay');
    expect(state.modifiers.multiballRelayMs).toBe(
      GAME_CONFIG.perks.multiballRelayMs,
    );
  });

  it('Compounding grows XP after level-ups and respects its cap', () => {
    const state = withBase('quick_study', 2);
    state.grantMod('quick_study_compounding');
    const before = state.modifiers.xpMultiplier;
    state.addXp(state.xpToNext);
    expect(state.modifiers.xpMultiplier).toBeGreaterThan(before);
    for (let index = 0; index < 40; index += 1) state.addXp(state.xpToNext);
    expect(state.modifiers.xpMultiplier).toBeLessThanOrEqual(
      1 +
        GAME_CONFIG.perks.quickStudyStep * 2 +
        GAME_CONFIG.perks.quickStudyCompoundCap +
        1e-9,
    );
  });

  it('Focus Fire exposes turret aiming and refund', () => {
    const state = withBase('auto_turret', 3);
    state.grantMod('auto_turret_focus');
    expect(state.modifiers.turretFocus).toBe(true);
    expect(state.modifiers.turretFocusRefund).toBeCloseTo(
      GAME_CONFIG.perks.turretFocusRefund * 3,
    );
  });

  it('Shatter scales with Critical Strike level', () => {
    const state = withBase('critical_strike', 3);
    state.grantMod('critical_strike_shatter');
    expect(state.modifiers.critShatterDamage).toBeCloseTo(
      GAME_CONFIG.perks.critShatterDamage * 3,
    );
  });

  it('Wide Blast exposes the wider explosion flag', () => {
    const state = withBase('explosive_core');
    state.grantMod('explosive_core_wide');
    expect(state.modifiers.explosiveCoreWide).toBe(true);
  });

  it('Charged Hold exposes hold damage and its cap', () => {
    const state = withBase('sticky_paddle');
    state.grantMod('sticky_paddle_hold');
    expect(state.modifiers.stickyHoldDamageStep).toBe(1);
    expect(state.modifiers.stickyHoldMaxBonus).toBe(
      GAME_CONFIG.perks.stickyHoldMaxBonus,
    );
  });

  it('Crush scales with Giant Ball level', () => {
    const state = withBase('giant_ball', 2);
    state.grantMod('giant_ball_crush');
    expect(state.modifiers.giantBallCrushDamage).toBeCloseTo(
      GAME_CONFIG.perks.giantBallCrushDamage * 2,
    );
  });

  it('Ignition lowers the Hot Streak threshold and extends its window', () => {
    const state = withBase('hot_streak', 2);
    expect(state.modifiers.hotStreakHits).toBe(5);
    state.grantMod('hot_streak_ignition');
    expect(state.modifiers.hotStreakHits).toBe(
      GAME_CONFIG.perks.hotStreakIgnitionHits,
    );
    expect(state.modifiers.hotStreakDurationMs).toBeCloseTo(
      GAME_CONFIG.perks.hotStreakDurationMs +
        GAME_CONFIG.perks.hotStreakIgnitionStepMs * 2,
    );
  });

  it('Short Fuse lowers the Bombardier interval and adds ring damage', () => {
    const state = withBase('bombardier');
    const baseRing = state.modifiers.bombardierRingDamage;
    state.grantMod('bombardier_fuse');
    expect(state.modifiers.bombardierEvery).toBe(
      GAME_CONFIG.perks.bombardierFuseEvery,
    );
    expect(state.modifiers.bombardierRingDamage).toBe(
      baseRing + GAME_CONFIG.perks.bombardierFuseRingBonus,
    );
  });

  it('Deep Cut exposes the diagonal splash', () => {
    const state = withBase('overkill');
    state.grantMod('overkill_deep_cut');
    expect(state.modifiers.overkillDeepCut).toBe(true);
    expect(state.modifiers.overkillDeepCutDamage).toBe(
      GAME_CONFIG.perks.overkillDeepCutDamage,
    );
  });

  it('Aftershock extends Shield Bash rows and bottom-row damage', () => {
    const state = withBase('shield_bash');
    state.grantMod('shield_bash_aftershock');
    expect(state.modifiers.shieldBashRows).toBe(
      GAME_CONFIG.perks.shieldBashAftershockRows,
    );
    expect(state.modifiers.shieldBashBottomDamage).toBe(
      GAME_CONFIG.perks.shieldBashBottomDamage,
    );
  });

  it('keeps unchosen mods dormant', () => {
    const state = withBase('prism_laser');
    expect(state.modifiers.laserTargetBonus).toBe(0);
    expect(state.modifiers.laserCooldownMultiplier).toBe(1);
    expect(state.modifiers.conductorChainFactor).toBe(0);
  });
});
