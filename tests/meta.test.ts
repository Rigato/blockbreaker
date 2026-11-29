import { describe, expect, it } from 'vitest';
import type { MetaProgress } from '../src/game/contracts';
import {
  META_UNLOCKS,
  MOD_UNLOCKS,
  STARTER_PERK_IDS,
  getStarterPerkIds,
  getUnlock,
  getUnlockedModIds,
  getUnlockedPerkIds,
  isModUnlocked,
  isPerkUnlocked,
} from '../src/content/meta';
import { PERK_MOD_BY_ID, PERK_MOD_CATALOG } from '../src/content/perkMods';
import { PERK_BY_ID, PERK_CATALOG } from '../src/content/perks';
import {
  COMBO_SPARK_MILESTONES,
  MAX_SPARKS_PER_RUN,
  MOMENTUM_REFUND,
  SPARKS_PER_BOSS,
  RunSparkWaveClaims,
  capRunSparks,
  getMetaState,
  migrateMetaForV090,
  purchaseUnlock,
  sanitizeMeta,
  sparksForPhaseClear,
  sparksForWave,
} from '../src/progression/meta';

function emptyMeta(): MetaProgress {
  return { sparks: 0, unlocks: [] };
}

describe('meta content definitions', () => {
  it('ships exactly the ten starter perks', () => {
    expect(STARTER_PERK_IDS).toEqual([
      'multiball',
      'wide_paddle',
      'power_ball',
      'quick_study',
      'auto_turret',
      'giant_ball',
      'safety_net',
      'prism_laser',
      'foresight',
      'critical_strike',
    ]);
    expect(new Set(STARTER_PERK_IDS).size).toBe(10);
    for (const id of STARTER_PERK_IDS) {
      expect(PERK_BY_ID.has(id)).toBe(true);
    }
  });

  it('ships the seven current unlocks with the designed tiers and costs', () => {
    expect(
      META_UNLOCKS.map(({ id, tier, cost }) => ({ id, tier, cost })),
    ).toEqual([
      { id: 'second_chance', tier: 1, cost: 12 },
      { id: 'explosive_core', tier: 1, cost: 15 },
      { id: 'sticky_paddle', tier: 1, cost: 18 },
      { id: 'bombardier', tier: 2, cost: 40 },
      { id: 'hot_streak', tier: 3, cost: 75 },
      { id: 'overkill', tier: 4, cost: 100 },
      { id: 'shield_bash', tier: 4, cost: 110 },
    ]);
    for (const unlock of META_UNLOCKS) {
      expect(PERK_BY_ID.has(unlock.id)).toBe(true);
    }
  });

  it('ships nineteen mods with valid parent perks', () => {
    expect(PERK_MOD_CATALOG).toHaveLength(19);
    expect(MOD_UNLOCKS).toHaveLength(19);
    for (const mod of PERK_MOD_CATALOG) {
      expect(PERK_BY_ID.has(mod.parentPerkId)).toBe(true);
      expect(mod.requiredParentLevel).toBeGreaterThanOrEqual(1);
      expect(mod.cost).toBeGreaterThan(0);
      expect(mod.tier).toBeGreaterThanOrEqual(1);
      expect(mod.tier).toBeLessThanOrEqual(4);
    }
    expect(PERK_MOD_BY_ID.get('boss_slayer')?.parentPerkId).toBe('power_ball');
    expect(PERK_MOD_BY_ID.get('laser_focus')?.parentPerkId).toBe('prism_laser');
  });

  it('partitions the catalog into 10 starters and 7 unlocks', () => {
    const starter = new Set<string>(STARTER_PERK_IDS);
    for (const unlock of META_UNLOCKS) {
      expect(starter.has(unlock.id)).toBe(false);
    }
    expect(STARTER_PERK_IDS).toHaveLength(10);
    expect(META_UNLOCKS).toHaveLength(7);
    expect(PERK_CATALOG).toHaveLength(17);
    const all = new Set([...STARTER_PERK_IDS, ...META_UNLOCKS.map((unlock) => unlock.id)]);
    expect(all.size).toBe(17);
    expect([...all].sort()).toEqual(PERK_CATALOG.map((perk) => perk.id).sort());
    for (const mod of PERK_MOD_CATALOG) {
      expect(PERK_BY_ID.has(mod.id)).toBe(false);
    }
  });

  it('looks up unlocks by id', () => {
    expect(getUnlock('second_chance')).toEqual({
      id: 'second_chance',
      tier: 1,
      cost: 12,
    });
    expect(getUnlock('boss_slayer')).toMatchObject({
      id: 'boss_slayer',
      tier: 2,
      cost: 26,
      parentPerkId: 'power_ball',
    });
    expect(getUnlock('not_a_perk')).toBeUndefined();
  });

  it('returns starter ids as a fresh copy', () => {
    const first = getStarterPerkIds();
    expect(first).toEqual([...STARTER_PERK_IDS]);
    first.push('second_chance');
    expect(getStarterPerkIds()).toHaveLength(10);
  });

  it('combines starters with valid purchases', () => {
    expect(getUnlockedPerkIds(emptyMeta())).toEqual([...STARTER_PERK_IDS]);

    const meta: MetaProgress = {
      sparks: 0,
      unlocks: ['second_chance', 'hot_streak', 'second_chance', 'unknown'],
    };
    const unlocked = getUnlockedPerkIds(meta);
    expect(unlocked).toHaveLength(12);
    expect(new Set(unlocked).size).toBe(12);
    expect(unlocked).toContain('second_chance');
    expect(unlocked).toContain('hot_streak');
    expect(unlocked).not.toContain('unknown');
    expect(unlocked).not.toContain('boss_slayer');
  });

  it('reports starter, bought and locked perks', () => {
    const meta: MetaProgress = { sparks: 0, unlocks: ['second_chance'] };
    expect(isPerkUnlocked(meta, 'multiball')).toBe(true);
    expect(isPerkUnlocked(meta, 'foresight')).toBe(true);
    expect(isPerkUnlocked(meta, 'second_chance')).toBe(true);
    expect(isPerkUnlocked(meta, 'hot_streak')).toBe(false);
    expect(isPerkUnlocked(meta, 'not_a_perk')).toBe(false);
  });

  it('reports mod ownership only when the parent perk is owned', () => {
    const meta: MetaProgress = {
      sparks: 0,
      unlocks: ['boss_slayer', 'bombardier_fuse'],
    };
    expect(getUnlockedModIds(meta)).toEqual(['boss_slayer']);
    expect(isModUnlocked(meta, 'boss_slayer')).toBe(true);
    expect(isModUnlocked(meta, 'bombardier_fuse')).toBe(false);
    expect(isModUnlocked(meta, 'unknown')).toBe(false);
  });
});

describe('sanitizeMeta', () => {
  it('defaults missing, non-object and malformed values', () => {
    expect(sanitizeMeta(undefined)).toEqual({ sparks: 0, unlocks: [] });
    expect(sanitizeMeta(null)).toEqual({ sparks: 0, unlocks: [] });
    expect(sanitizeMeta('meta')).toEqual({ sparks: 0, unlocks: [] });
    expect(sanitizeMeta([])).toEqual({ sparks: 0, unlocks: [] });
    expect(sanitizeMeta({ sparks: '9', unlocks: 'second_chance' })).toEqual({
      sparks: 0,
      unlocks: [],
    });
  });

  it('floors non-negative sparks and keeps valid unlock ids once', () => {
    expect(
      sanitizeMeta({
        sparks: 12.9,
        unlocks: [
          'second_chance',
          'second_chance',
          'not_a_perk',
          'multiball',
          7,
          'explosive_core',
          null,
        ],
      }),
    ).toEqual({
      sparks: 12,
      unlocks: ['second_chance', 'explosive_core'],
    });
  });

  it('clamps negative, non-finite and missing sparks to zero', () => {
    expect(sanitizeMeta({ sparks: -3 }).sparks).toBe(0);
    expect(sanitizeMeta({ sparks: Number.NaN }).sparks).toBe(0);
    expect(sanitizeMeta({ sparks: Number.POSITIVE_INFINITY }).sparks).toBe(0);
    expect(sanitizeMeta({}).sparks).toBe(0);
  });
});

describe('purchaseUnlock', () => {
  it('debits Sparks, appends the unlock and stays pure', () => {
    const meta: MetaProgress = { sparks: 20, unlocks: [] };
    Object.freeze(meta);
    Object.freeze(meta.unlocks);

    const result = purchaseUnlock(meta, 'second_chance');

    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error('expected a successful purchase');
    expect(result.unlock).toEqual({
      id: 'second_chance',
      tier: 1,
      cost: 12,
    });
    expect(result.meta).toEqual({ sparks: 8, unlocks: ['second_chance'] });
    expect(result.meta).not.toBe(meta);
    expect(meta).toEqual({ sparks: 20, unlocks: [] });
  });

  it('rejects unknown perks without changing meta', () => {
    const meta: MetaProgress = { sparks: 100, unlocks: [] };
    const result = purchaseUnlock(meta, 'not_a_perk');
    expect(result).toMatchObject({ ok: false, error: 'unknown', meta });
  });

  it('rejects owned perks without charging twice', () => {
    const meta: MetaProgress = { sparks: 100, unlocks: ['sticky_paddle'] };
    const result = purchaseUnlock(meta, 'sticky_paddle');
    expect(result).toMatchObject({
      ok: false,
      error: 'owned',
      meta: { sparks: 100, unlocks: ['sticky_paddle'] },
    });
  });

  it('rejects purchases above the current balance', () => {
    const meta: MetaProgress = { sparks: 11, unlocks: [] };
    const result = purchaseUnlock(meta, 'second_chance');
    expect(result).toMatchObject({
      ok: false,
      error: 'insufficient',
      meta: { sparks: 11, unlocks: [] },
    });
  });

  it('allows buying at exactly the listed cost', () => {
    const result = purchaseUnlock({ sparks: 12, unlocks: [] }, 'second_chance');
    expect(result).toMatchObject({
      ok: true,
      meta: { sparks: 0, unlocks: ['second_chance'] },
    });
  });

  it('keeps multiple purchases in order', () => {
    const first = purchaseUnlock({ sparks: 100, unlocks: [] }, 'second_chance');
    if (!first.ok) throw new Error('expected first purchase');
    const second = purchaseUnlock(first.meta, 'hot_streak');
    expect(second).toMatchObject({
      ok: true,
      meta: { sparks: 13, unlocks: ['second_chance', 'hot_streak'] },
    });
  });

  it('buys a mod after its parent and rejects it before that', () => {
    const blocked = purchaseUnlock({ sparks: 100, unlocks: [] }, 'bombardier_fuse');
    expect(blocked).toMatchObject({ ok: false, error: 'requires' });

    const parent = purchaseUnlock({ sparks: 100, unlocks: [] }, 'bombardier');
    if (!parent.ok) throw new Error('expected parent purchase');
    const mod = purchaseUnlock(parent.meta, 'bombardier_fuse');
    expect(mod).toMatchObject({
      ok: true,
      meta: { sparks: 15, unlocks: ['bombardier', 'bombardier_fuse'] },
    });
  });
});

describe('migrateMetaForV090', () => {
  it('refunds Momentum once and keeps reclassified ids', () => {
    const migrated = migrateMetaForV090({
      sparks: 10,
      unlocks: ['momentum', 'boss_slayer', 'laser_focus', 'second_chance'],
    });
    expect(migrated.migrated).toBe(true);
    expect(migrated.meta.sparks).toBe(10 + MOMENTUM_REFUND);
    expect(migrated.meta.unlocks).toEqual([
      'boss_slayer',
      'laser_focus',
      'second_chance',
    ]);
  });

  it('is a no-op without Momentum', () => {
    const migrated = migrateMetaForV090({ sparks: 7, unlocks: ['second_chance'] });
    expect(migrated.migrated).toBe(false);
    expect(migrated.meta).toEqual({ sparks: 7, unlocks: ['second_chance'] });
  });
});

describe('Sparks formulas', () => {
  it('exposes the new economy constants', () => {
    expect(MAX_SPARKS_PER_RUN).toBe(250);
    expect(SPARKS_PER_BOSS).toBe(3);
    expect(COMBO_SPARK_MILESTONES).toEqual([5, 10, 15]);
  });

  it('awards a wave base of one plus one per twelve destroyed blocks', () => {
    expect(sparksForWave({ blocks: 0, comboMilestones: 0 })).toBe(1);
    expect(sparksForWave({ blocks: 11, comboMilestones: 0 })).toBe(1);
    expect(sparksForWave({ blocks: 12, comboMilestones: 0 })).toBe(2);
    expect(sparksForWave({ blocks: 23, comboMilestones: 0 })).toBe(2);
    expect(sparksForWave({ blocks: 24, comboMilestones: 0 })).toBe(3);
    expect(sparksForWave({ blocks: 100, comboMilestones: 0 })).toBe(9);
  });

  it('adds one Spark per combo milestone, capped at three', () => {
    expect(sparksForWave({ blocks: 0, comboMilestones: 1 })).toBe(2);
    expect(sparksForWave({ blocks: 0, comboMilestones: 2 })).toBe(3);
    expect(sparksForWave({ blocks: 0, comboMilestones: 3 })).toBe(4);
    expect(sparksForWave({ blocks: 0, comboMilestones: 9 })).toBe(4);
    expect(sparksForWave({ blocks: 24, comboMilestones: 3 })).toBe(6);
  });

  it('ignores negative and fractional wave inputs', () => {
    expect(sparksForWave({ blocks: -4, comboMilestones: 0 })).toBe(1);
    expect(sparksForWave({ blocks: 3.9, comboMilestones: 2.8 })).toBe(3);
    expect(sparksForWave({ blocks: Number.NaN, comboMilestones: 0 })).toBe(1);
  });

  it('pays six per phase clear and twelve on the first clear', () => {
    expect(sparksForPhaseClear(false)).toBe(6);
    expect(sparksForPhaseClear(true)).toBe(12);
  });

  it('caps an accumulated run at 250 Sparks', () => {
    expect(capRunSparks(0)).toBe(0);
    expect(capRunSparks(249)).toBe(249);
    expect(capRunSparks(250)).toBe(250);
    expect(capRunSparks(251)).toBe(MAX_SPARKS_PER_RUN);
    expect(capRunSparks(999)).toBe(MAX_SPARKS_PER_RUN);
    expect(capRunSparks(-3)).toBe(0);
    expect(capRunSparks(Number.NaN)).toBe(0);
    expect(capRunSparks(12.9)).toBe(12);
  });
});

describe('RunSparkWaveClaims', () => {
  it('claims on first award and keeps paying later awards in the same attempt', () => {
    const claims = new RunSparkWaveClaims();

    claims.beginWave('phase-1:p1w1');
    expect(claims.isBlocked).toBe(false);
    expect(claims.claim()).toBe(true);
    expect(claims.claim()).toBe(true);
    expect(claims.claim()).toBe(true);

    claims.beginWave('phase-1:p1w2');
    expect(claims.isBlocked).toBe(false);
    expect(claims.claim()).toBe(true);
  });

  it('suppresses every award when the same wave is reloaded in the run', () => {
    const claims = new RunSparkWaveClaims();

    claims.beginWave('phase-1:p1w1');
    expect(claims.claim()).toBe(true);

    claims.beginWave('phase-2:p2w1');
    expect(claims.claim()).toBe(true);

    claims.beginWave('phase-1:p1w1');
    expect(claims.isBlocked).toBe(true);
    expect(claims.claim()).toBe(false);
    expect(claims.claim()).toBe(false);

    claims.beginWave('endless:1');
    expect(claims.isBlocked).toBe(false);
    expect(claims.claim()).toBe(true);
    claims.beginWave('endless:1');
    expect(claims.isBlocked).toBe(true);
    expect(claims.claim()).toBe(false);
  });

  it('clears all claims only when a new run resets the tracker', () => {
    const claims = new RunSparkWaveClaims();

    claims.beginWave('phase-1:p1w1');
    expect(claims.claim()).toBe(true);
    claims.beginWave('phase-1:p1w1');
    expect(claims.claim()).toBe(false);

    claims.reset();
    claims.beginWave('phase-1:p1w1');
    expect(claims.isBlocked).toBe(false);
    expect(claims.claim()).toBe(true);
  });
});

describe('getMetaState', () => {
  it('builds the 17-perk tree with mod children and counts', () => {
    const state = getMetaState({ sparks: 40, unlocks: [] });

    expect(state.sparks).toBe(40);
    expect(state.nodes).toHaveLength(17);
    expect(state.perksUnlocked).toBe(10);
    expect(state.perksTotal).toBe(17);
    expect(state.modsUnlocked).toBe(0);
    expect(state.modsTotal).toBe(19);

    const prism = state.nodes.find((node) => node.id === 'prism_laser');
    expect(prism?.children.map((child) => child.id)).toEqual([
      'laser_focus',
      'overcharge',
      'conductor',
    ]);
    expect(prism?.owned).toBe(true);
    expect(prism?.children[0]?.available).toBe(true);
    expect(prism?.children[0]?.cost).toBe(36);

    const secondChance = state.nodes.find((node) => node.id === 'second_chance');
    expect(secondChance).toMatchObject({
      kind: 'perk',
      cost: 12,
      tier: 1,
      owned: false,
      affordable: true,
      available: true,
    });
    expect(secondChance?.children.map((child) => child.id)).toEqual([
      'second_chance_trio',
    ]);
  });

  it('marks owned nodes and locks mods behind their parent perk', () => {
    const state = getMetaState({
      sparks: 40,
      unlocks: ['second_chance', 'second_chance', 'not_a_perk', 'boss_slayer'],
    });

    expect(state.perksUnlocked).toBe(11);
    expect(state.modsUnlocked).toBe(1);
    const secondChance = state.nodes.find((node) => node.id === 'second_chance');
    expect(secondChance?.owned).toBe(true);
    expect(secondChance?.children[0]?.available).toBe(true);
    const bombardier = state.nodes.find((node) => node.id === 'bombardier');
    expect(bombardier?.owned).toBe(false);
    expect(bombardier?.children[0]).toMatchObject({
      id: 'bombardier_fuse',
      available: false,
      affordable: false,
    });
  });

  it('sanitizes sparks before building the view', () => {
    const state = getMetaState({ sparks: -9, unlocks: [] });
    expect(state.sparks).toBe(0);
    expect(state.nodes.every((node) => node.owned || !node.affordable)).toBe(
      true,
    );
  });
});
