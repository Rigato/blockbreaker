import { describe, expect, it, vi } from 'vitest';
import type {
  PhaseResult,
  SaveV3,
  SettingsV1,
  StorageService,
} from '../src/game/contracts';
import { GAME_CONFIG } from '../src/game/config';
import { MemoryStorage } from '../src/platform/MemoryStorage';
import {
  MAX_PHASE,
  StorageSaveRepository,
  applyEndlessResult,
  applyPhaseResult,
  createDefaultSave,
  createDefaultSettings,
  getEndlessStats,
  getPhaseStats,
  parseSave,
  parseSaveDetailed,
  parseSettings,
} from '../src/progression/Save';

function makeResult(overrides: Partial<PhaseResult> = {}): PhaseResult {
  return {
    phaseId: 'phase-1',
    phaseName: 'Phase 1',
    phaseIndex: 1,
    phaseCount: 6,
    victory: true,
    score: 1000,
    timeMs: 60_000,
    level: 5,
    perks: [],
    bestScore: null,
    bestTimeMs: null,
    nextPhaseId: 'phase-2',
    ...overrides,
  };
}

function makeSave(overrides: Partial<SaveV3> = {}): SaveV3 {
  return {
    ...createDefaultSave(123),
    ...overrides,
  };
}

class ThrowingStorage implements StorageService {
  async get(): Promise<(string | null)[]> {
    throw new Error('get failed');
  }
  async set(): Promise<void> {
    throw new Error('set failed');
  }
  async delete(): Promise<void> {
    throw new Error('delete failed');
  }
}

describe('save defaults', () => {
  it('creates a version 2 save at the tutorial with empty meta', () => {
    expect(createDefaultSave(42)).toEqual({
      version: 3,
      unlockedPhase: 0,
      phases: {},
      endless: { bestWave: 0, bestScore: 0, runs: 0 },
      campaignComplete: false,
      meta: { sparks: 0, unlocks: [] },
      updatedAt: 42,
    });
  });

  it('creates default settings with sound on', () => {
    expect(createDefaultSettings()).toEqual({
      version: 1,
      sound: true,
      music: true,
      screenShake: true,
    });
    expect(MAX_PHASE).toBe(18);
  });
});

describe('safe parse', () => {
  it('falls back to defaults for corrupt JSON and unknown roots', () => {
    expect(parseSave('not json', 7)).toEqual(createDefaultSave(7));
    expect(parseSave('"text"', 7)).toEqual(createDefaultSave(7));
    expect(parseSave('[]', 7)).toEqual(createDefaultSave(7));
    expect(parseSave('null', 7)).toEqual(createDefaultSave(7));
    expect(parseSave('', 7)).toEqual(createDefaultSave(7));
    expect(parseSave(null, 7)).toEqual(createDefaultSave(7));
    expect(parseSave(undefined, 7)).toEqual(createDefaultSave(7));
  });

  it('rejects future or unknown versions', () => {
    for (const version of [0, 4, 99, '2']) {
      const raw = JSON.stringify({ version, unlockedPhase: 3, phases: {} });
      expect(parseSave(raw, 9)).toEqual(createDefaultSave(9));
    }
  });

  it('accepts a version 2 root and fills missing fields', () => {
    expect(parseSave(JSON.stringify({ version: 2 }), 3)).toEqual(
      createDefaultSave(3),
    );
  });

  it('merges missing or wrong-typed fields safely', () => {
    const raw = JSON.stringify({
      version: 1,
      unlockedPhase: 99,
      phases: {
        'phase-1': { bestScore: -5, attempts: 'x', bestLevel: 2.9 },
        'phase-2': null,
        bad: 12,
      },
      updatedAt: 'yesterday',
    });

    const save = parseSave(raw, 555);

    expect(save.version).toBe(3);
    expect(save.unlockedPhase).toBe(18);
    expect(save.updatedAt).toBe(555);
    expect(save.meta).toEqual({ sparks: 0, unlocks: [] });
    expect(save.phases['phase-1']).toEqual({
      bestTimeMs: null,
      bestScore: null,
      attempts: 0,
      clears: 0,
      bestLevel: 2,
    });
    expect(save.phases['phase-2']).toBeUndefined();
    expect(save.phases['bad']).toBeUndefined();
  });

  it('migrates a version 1 root with defaults', () => {
    const save = parseSave(JSON.stringify({ version: 1 }), 3);
    expect(save).toEqual(createDefaultSave(3));
  });

  it('clamps unlockedPhase into 0..18', () => {
    expect(parseSave(JSON.stringify({ version: 1, unlockedPhase: 0 })).unlockedPhase).toBe(0);
    expect(parseSave(JSON.stringify({ version: 1, unlockedPhase: -3 })).unlockedPhase).toBe(0);
    expect(parseSave(JSON.stringify({ version: 1, unlockedPhase: 2 })).unlockedPhase).toBe(2);
    expect(parseSave(JSON.stringify({ version: 1, unlockedPhase: 4 })).unlockedPhase).toBe(4);
    expect(parseSave(JSON.stringify({ version: 1, unlockedPhase: 7 })).unlockedPhase).toBe(7);
    expect(parseSave(JSON.stringify({ version: 1, unlockedPhase: 99 })).unlockedPhase).toBe(18);
  });

  it('migrates a v1 save with unlockedPhase 3 into version 3', () => {
    const raw = JSON.stringify({
      version: 1,
      unlockedPhase: 3,
      phases: {
        'phase-1': { bestScore: 1200, bestTimeMs: 40_000, attempts: 2, clears: 1, bestLevel: 5 },
        'phase-2': { bestScore: 900, bestTimeMs: 55_000, attempts: 1, clears: 1, bestLevel: 4 },
        'phase-3': { bestScore: 800, bestTimeMs: null, attempts: 1, clears: 0, bestLevel: 3 },
      },
      updatedAt: 1000,
    });

    const save = parseSave(raw, 2000);
    expect(save.version).toBe(3);
    expect(save.unlockedPhase).toBe(3);
    expect(save.meta).toEqual({ sparks: 0, unlocks: [] });

    const canOpen = (index: number): boolean => index <= save.unlockedPhase;
    expect([1, 2, 3].map(canOpen)).toEqual([true, true, true]);
    expect([4, 5, 6].map(canOpen)).toEqual([false, false, false]);

    expect(getPhaseStats(save, 'phase-3')).toEqual({
      bestTimeMs: null,
      bestScore: 800,
      attempts: 1,
      clears: 0,
      bestLevel: 3,
    });
    expect(getPhaseStats(save, 'phase-4')).toEqual({
      bestTimeMs: null,
      bestScore: null,
      attempts: 0,
      clears: 0,
      bestLevel: 0,
    });
    expect(getPhaseStats(save, 'phase-6').clears).toBe(0);
  });

  it('ignores v1 meta data during migration', () => {
    const save = parseSave(
      JSON.stringify({
        version: 1,
        meta: { sparks: 99, unlocks: ['second_chance'] },
      }),
      1,
    );
    expect(save.meta).toEqual({ sparks: 0, unlocks: [] });
  });

  it('sanitizes version 2 meta sparks and unlock ids', () => {
    const raw = JSON.stringify({
      version: 2,
      meta: {
        sparks: 12.9,
        unlocks: [
          'second_chance',
          'second_chance',
          'not_a_perk',
          'multiball',
          5,
          'explosive_core',
          null,
        ],
      },
    });

    const save = parseSave(raw, 1);
    expect(save.meta).toEqual({
      sparks: 12,
      unlocks: ['second_chance', 'explosive_core'],
    });
  });

  it('refunds Momentum and keeps reclassified mod ids on v0.8 saves', () => {
    const raw = JSON.stringify({
      version: 3,
      meta: {
        sparks: 10,
        unlocks: ['momentum', 'boss_slayer', 'laser_focus', 'second_chance'],
      },
    });

    const detailed = parseSaveDetailed(raw, 1);
    expect(detailed.migrated).toBe(true);
    expect(detailed.save.meta).toEqual({
      sparks: 45,
      unlocks: ['boss_slayer', 'laser_focus', 'second_chance'],
    });

    const plain = parseSave(raw, 1);
    expect(plain.meta.sparks).toBe(45);
    expect(plain.meta.unlocks).not.toContain('momentum');
  });

  it('does not refund a save without Momentum', () => {
    const raw = JSON.stringify({
      version: 3,
      meta: { sparks: 10, unlocks: ['second_chance'] },
    });
    const detailed = parseSaveDetailed(raw, 1);
    expect(detailed.migrated).toBe(false);
    expect(detailed.save.meta).toEqual({
      sparks: 10,
      unlocks: ['second_chance'],
    });
  });

  it('defaults malformed version 2 meta fields', () => {
    const negative = parseSave(
      JSON.stringify({ version: 2, meta: { sparks: -4, unlocks: 'nope' } }),
      1,
    );
    expect(negative.meta).toEqual({ sparks: 0, unlocks: [] });

    const wrongTypes = parseSave(
      JSON.stringify({ version: 2, meta: { sparks: '12', unlocks: {} } }),
      1,
    );
    expect(wrongTypes.meta).toEqual({ sparks: 0, unlocks: [] });
  });

  it('infers unlockedPhase from clears when the field is missing', () => {
    const raw = JSON.stringify({
      version: 1,
      phases: {
        tutorial: { clears: 1 },
        'phase-1': { clears: 1 },
        'phase-2': { clears: 1 },
        'phase-3': { clears: 1 },
        'phase-4': { clears: 1 },
        'phase-5': { clears: 1 },
      },
    });

    const save = parseSave(raw, 100);
    expect(save.unlockedPhase).toBe(6);
    expect(save.campaignComplete).toBe(false);
  });

  it('fills endless stats for a save written before the Endless field existed', () => {
    const raw = JSON.stringify({
      version: 1,
      unlockedPhase: 2,
      phases: {},
      updatedAt: 100,
    });

    const save = parseSave(raw, 100);
    expect(save).toEqual({
      version: 3,
      unlockedPhase: 2,
      phases: {},
      endless: { bestWave: 0, bestScore: 0, runs: 0 },
      campaignComplete: false,
      meta: { sparks: 0, unlocks: [] },
      updatedAt: 100,
    });
  });

  it('infers campaign completion from a phase-6 clear in an old save', () => {
    const raw = JSON.stringify({
      version: 1,
      unlockedPhase: 6,
      phases: {
        'phase-6': { bestScore: 9000, bestTimeMs: 120_000, attempts: 1, clears: 1, bestLevel: 12 },
      },
      updatedAt: 100,
    });

    expect(parseSave(raw, 100).campaignComplete).toBe(true);
    expect(
      parseSave(JSON.stringify({ version: 1, unlockedPhase: 6, phases: {} }), 100)
        .campaignComplete,
    ).toBe(false);
  });

  it('preserves v2 campaign and endless progress while sanitizing meta', () => {
    const raw = JSON.stringify({
      version: 3,
      unlockedPhase: 7,
      phases: {
        'phase-4': { bestScore: 4000, bestTimeMs: 80_000, attempts: 2, clears: 1, bestLevel: 8 },
      },
      endless: { bestWave: 18, bestScore: 9000, runs: 4 },
      campaignComplete: true,
      meta: { sparks: 47, unlocks: ['sticky_paddle', 'sticky_paddle'] },
      updatedAt: 123,
    });

    const save = parseSave(raw, 999);
    expect(save).toMatchObject({
      version: 3,
      unlockedPhase: 7,
      endless: { bestWave: 18, bestScore: 9000, runs: 4 },
      campaignComplete: true,
      meta: { sparks: 47, unlocks: ['sticky_paddle'] },
      updatedAt: 123,
    });
  });

  it('sanitizes malformed endless stats to non-negative integers', () => {
    const raw = JSON.stringify({
      version: 1,
      endless: { bestWave: '9', bestScore: -3, runs: 2.9 },
      updatedAt: 1,
    });

    const save = parseSave(raw, 1);
    expect(save.endless).toEqual({ bestWave: 0, bestScore: 0, runs: 2 });

    const floats = parseSave(
      JSON.stringify({ version: 1, endless: { bestWave: 7.8, bestScore: 12.3, runs: 1.9 } }),
      1,
    );
    expect(floats.endless).toEqual({ bestWave: 7, bestScore: 12, runs: 1 });
  });

  it('defaults invalid settings to sound on', () => {
    expect(parseSettings(null)).toEqual(createDefaultSettings());
    expect(parseSettings('nope')).toEqual(createDefaultSettings());
    expect(parseSettings(JSON.stringify({ version: 2, sound: false }))).toEqual(
      createDefaultSettings(),
    );
    expect(parseSettings(JSON.stringify({ version: 1, sound: 'yes' }))).toEqual(
      createDefaultSettings(),
    );
    expect(parseSettings(JSON.stringify({ version: 1, sound: false }))).toEqual({
      version: 1,
      sound: false,
      music: true,
      screenShake: true,
    });
  });
});

describe('StorageSaveRepository', () => {
  it('round-trips save and settings through storage keys', async () => {
    const storage = new MemoryStorage();
    const repository = new StorageSaveRepository(storage);
    const save: SaveV3 = {
      version: 3,
      unlockedPhase: 2,
      phases: {
        'phase-1': {
          bestTimeMs: 42_000,
          bestScore: 1234,
          attempts: 2,
          clears: 1,
          bestLevel: 6,
        },
      },
      endless: { bestWave: 0, bestScore: 0, runs: 0 },
      campaignComplete: false,
      meta: { sparks: 23, unlocks: ['second_chance'] },
      updatedAt: 777,
    };
    const settings: SettingsV1 = { version: 1, sound: false, music: true, screenShake: false };

    await repository.save(save);
    await repository.saveSettings(settings);

    await expect(repository.load()).resolves.toEqual({ save, settings });
    await expect(storage.get([GAME_CONFIG.storage.saveKey])).resolves.toEqual([
      JSON.stringify(save),
    ]);
    await expect(storage.get([GAME_CONFIG.storage.settingsKey])).resolves.toEqual([
      JSON.stringify(settings),
    ]);
  });

  it('flags a migrated Momentum save so the game can persist it', async () => {
    const storage = new MemoryStorage();
    const legacy = JSON.stringify({
      version: 3,
      meta: { sparks: 5, unlocks: ['momentum', 'boss_slayer'] },
    });
    await storage.set([GAME_CONFIG.storage.saveKey], [legacy]);

    const repository = new StorageSaveRepository(storage, undefined, () => 1);
    const snapshot = await repository.load();
    expect(snapshot.migrated).toBe(true);
    expect(snapshot.save.meta).toEqual({
      sparks: 40,
      unlocks: ['boss_slayer'],
    });
  });

  it('uses the configured keys and equal-length arrays', async () => {
    const storage = new MemoryStorage();
    const getSpy = vi.spyOn(storage, 'get');
    const setSpy = vi.spyOn(storage, 'set');
    const deleteSpy = vi.spyOn(storage, 'delete');
    const repository = new StorageSaveRepository(storage);
    const save = createDefaultSave(1);
    const settings = createDefaultSettings();

    await repository.load();
    await repository.save(save);
    await repository.saveSettings(settings);
    await repository.reset();

    expect(getSpy).toHaveBeenCalledWith([
      GAME_CONFIG.storage.saveKey,
      GAME_CONFIG.storage.settingsKey,
    ]);
    expect(setSpy).toHaveBeenNthCalledWith(
      1,
      [GAME_CONFIG.storage.saveKey],
      [JSON.stringify(save)],
    );
    expect(setSpy).toHaveBeenNthCalledWith(
      2,
      [GAME_CONFIG.storage.settingsKey],
      [JSON.stringify(settings)],
    );
    expect(deleteSpy).toHaveBeenCalledWith([
      GAME_CONFIG.storage.saveKey,
      GAME_CONFIG.storage.settingsKey,
    ]);
  });

  it('returns defaults on a first boot with empty storage', async () => {
    const repository = new StorageSaveRepository(new MemoryStorage(), undefined, () => 11);
    await expect(repository.load()).resolves.toEqual({
      save: createDefaultSave(11),
      settings: createDefaultSettings(),
    });
  });

  it('returns defaults when storage throws or returns invalid values', async () => {
    const throwing = new StorageSaveRepository(new ThrowingStorage(), undefined, () => 5);
    await expect(throwing.load()).resolves.toEqual({
      save: createDefaultSave(5),
      settings: createDefaultSettings(),
    });

    const storage = new MemoryStorage();
    await storage.set(
      [GAME_CONFIG.storage.saveKey, GAME_CONFIG.storage.settingsKey],
      ['{broken', 'also broken'],
    );
    const corrupt = new StorageSaveRepository(storage, undefined, () => 6);
    await expect(corrupt.load()).resolves.toEqual({
      save: createDefaultSave(6),
      settings: createDefaultSettings(),
    });
  });

  it('resets both keys and reloads defaults', async () => {
    const storage = new MemoryStorage();
    const repository = new StorageSaveRepository(storage, undefined, () => 8);
    await repository.save(makeSave({ unlockedPhase: 3 }));
    await repository.saveSettings({ version: 1, sound: false, music: true, screenShake: true });

    await repository.reset();

    await expect(
      storage.get([GAME_CONFIG.storage.saveKey, GAME_CONFIG.storage.settingsKey]),
    ).resolves.toEqual([null, null]);
    await expect(repository.load()).resolves.toEqual({
      save: createDefaultSave(8),
      settings: createDefaultSettings(),
    });
  });

  it('loads a legacy v1 save as v3', async () => {
    const storage = new MemoryStorage();
    await storage.set(
      [GAME_CONFIG.storage.saveKey],
      [JSON.stringify({ version: 1, unlockedPhase: 4, phases: {} })],
    );
    const repository = new StorageSaveRepository(storage, undefined, () => 20);

    const snapshot = await repository.load();
    expect(snapshot.save.version).toBe(3);
    expect(snapshot.save.unlockedPhase).toBe(4);
    expect(snapshot.save.meta).toEqual({ sparks: 0, unlocks: [] });
  });
});

describe('applyPhaseResult', () => {
  it('unlocks level 1 when the tutorial is cleared', () => {
    const next = applyPhaseResult(
      createDefaultSave(),
      makeResult({
        phaseId: 'tutorial',
        phaseName: 'Tutorial',
        phaseIndex: 0,
        tutorial: true,
        nextPhaseId: 'phase-1',
      }),
      5,
    );

    expect(next.unlockedPhase).toBe(1);
    expect(next.phases['tutorial']?.clears).toBe(1);
    expect(next.campaignComplete).toBe(false);
  });

  it('unlocks phases sequentially and opens world II after phase 6', () => {
    let save = createDefaultSave();

    for (let index = 1; index <= 5; index += 1) {
      save = applyPhaseResult(
        save,
        makeResult({
          phaseId: `phase-${index}`,
          phaseIndex: index,
          nextPhaseId: `phase-${index + 1}`,
        }),
        index * 10,
      );
      expect(save.unlockedPhase).toBe(index + 1);
    }

    save = applyPhaseResult(
      save,
      makeResult({ phaseId: 'phase-6', phaseIndex: 6, nextPhaseId: null }),
      60,
    );
    expect(save.unlockedPhase).toBe(7);
    expect(save.campaignComplete).toBe(true);
    expect(save.updatedAt).toBe(60);
  });

  it('does not unlock on defeat and keeps the best time', () => {
    const save = makeSave({
      phases: {
        'phase-1': {
          bestTimeMs: 30_000,
          bestScore: 500,
          attempts: 1,
          clears: 1,
          bestLevel: 4,
        },
      },
    });

    const next = applyPhaseResult(
      save,
      makeResult({ victory: false, timeMs: 10_000, score: 900, level: 2 }),
      99,
    );

    expect(next.unlockedPhase).toBe(0);
    expect(next.phases['phase-1']).toEqual({
      bestTimeMs: 30_000,
      bestScore: 900,
      attempts: 2,
      clears: 1,
      bestLevel: 4,
    });
    expect(next.updatedAt).toBe(99);
  });

  it('keeps the fastest winning time and highest score and level', () => {
    const save = makeSave({
      phases: {
        'phase-1': {
          bestTimeMs: 50_000,
          bestScore: 100,
          attempts: 2,
          clears: 2,
          bestLevel: 5,
        },
      },
    });

    const faster = applyPhaseResult(
      save,
      makeResult({ timeMs: 40_000, score: 50, level: 4 }),
      1,
    );
    expect(faster.phases['phase-1']).toEqual({
      bestTimeMs: 40_000,
      bestScore: 100,
      attempts: 3,
      clears: 3,
      bestLevel: 5,
    });

    const slower = applyPhaseResult(
      faster,
      makeResult({ timeMs: 90_000, score: 500, level: 9 }),
      2,
    );
    expect(slower.phases['phase-1']).toEqual({
      bestTimeMs: 40_000,
      bestScore: 500,
      attempts: 4,
      clears: 4,
      bestLevel: 9,
    });
  });

  it('initializes stats for an unseen phase', () => {
    const next = applyPhaseResult(
      createDefaultSave(),
      makeResult({ phaseId: 'phase-2', phaseIndex: 2, score: 0, timeMs: 0, level: 1 }),
      1,
    );
    expect(getPhaseStats(next, 'phase-2')).toEqual({
      bestTimeMs: 0,
      bestScore: 0,
      attempts: 1,
      clears: 1,
      bestLevel: 1,
    });
  });

  it('preserves meta progression without sharing the object', () => {
    const save = makeSave({
      meta: { sparks: 27, unlocks: ['second_chance', 'sticky_paddle'] },
    });
    const next = applyPhaseResult(save, makeResult(), 1);

    expect(next.meta).toEqual({
      sparks: 27,
      unlocks: ['second_chance', 'sticky_paddle'],
    });
    expect(next.meta).not.toBe(save.meta);
    expect(next.meta.unlocks).not.toBe(save.meta.unlocks);
  });

  it('is pure and does not mutate the input save', () => {
    const save = makeSave({
      unlockedPhase: 1,
      phases: {
        'phase-1': {
          bestTimeMs: null,
          bestScore: null,
          attempts: 0,
          clears: 0,
          bestLevel: 0,
        },
      },
    });
    const frozen = JSON.parse(JSON.stringify(save)) as SaveV3;
    Object.freeze(save);
    Object.freeze(save.meta);
    Object.freeze(save.meta.unlocks);
    Object.freeze(save.phases);
    Object.freeze(save.phases['phase-1']);

    const next = applyPhaseResult(save, makeResult(), 1);

    expect(save).toEqual(frozen);
    expect(next).not.toBe(save);
    expect(next.phases).not.toBe(save.phases);
    expect(next.phases['phase-1']).not.toBe(save.phases['phase-1']);
    expect(next.version).toBe(3);
  });

  it('returns fresh default stats for unknown phases', () => {
    const save = createDefaultSave();
    const first = getPhaseStats(save, 'missing');
    first.attempts = 5;
    expect(getPhaseStats(save, 'missing').attempts).toBe(0);
  });
});

describe('endless stats', () => {
  it('returns zeroed stats when the save has none', () => {
    const save = createDefaultSave();
    const stats = getEndlessStats(save);
    expect(stats).toEqual({ bestWave: 0, bestScore: 0, runs: 0 });

    stats.bestWave = 99;
    expect(getEndlessStats(save).bestWave).toBe(0);
  });

  it('records the first endless run', () => {
    const next = applyEndlessResult(createDefaultSave(), 7, 1200, 50);
    expect(next.endless).toEqual({ bestWave: 7, bestScore: 1200, runs: 1 });
    expect(next.updatedAt).toBe(50);
  });

  it('keeps the bests when a worse run finishes but counts it', () => {
    const save = makeSave({ endless: { bestWave: 10, bestScore: 5000, runs: 2 } });
    const next = applyEndlessResult(save, 4, 800, 60);
    expect(next.endless).toEqual({ bestWave: 10, bestScore: 5000, runs: 3 });
    expect(next.updatedAt).toBe(60);
  });

  it('updates both bests when a better run finishes', () => {
    const save = makeSave({ endless: { bestWave: 10, bestScore: 5000, runs: 2 } });
    const next = applyEndlessResult(save, 12, 6000, 70);
    expect(next.endless).toEqual({ bestWave: 12, bestScore: 6000, runs: 3 });
  });

  it('floors fractional wave and score values', () => {
    const next = applyEndlessResult(createDefaultSave(), 7.9, 1200.8, 1);
    expect(next.endless).toEqual({ bestWave: 7, bestScore: 1200, runs: 1 });
  });

  it('does not change unlockedPhase, phases or meta', () => {
    const save = makeSave({
      unlockedPhase: 4,
      phases: {
        'phase-1': {
          bestTimeMs: 30_000,
          bestScore: 900,
          attempts: 1,
          clears: 1,
          bestLevel: 3,
        },
      },
      meta: { sparks: 18, unlocks: ['explosive_core'] },
    });

    const next = applyEndlessResult(save, 5, 1000, 1);
    expect(next.unlockedPhase).toBe(4);
    expect(next.phases).toEqual(save.phases);
    expect(next.meta).toEqual({ sparks: 18, unlocks: ['explosive_core'] });
    expect(next.meta).not.toBe(save.meta);
  });

  it('applyPhaseResult preserves endless stats', () => {
    const save = makeSave({ endless: { bestWave: 8, bestScore: 300, runs: 4 } });
    const next = applyPhaseResult(save, makeResult(), 1);
    expect(next.endless).toEqual({ bestWave: 8, bestScore: 300, runs: 4 });
  });
});
