import type {
  EndlessStats,
  PhaseResult,
  PhaseStats,
  SaveRepository,
  SaveSnapshot,
  SaveV3,
  SettingsV1,
  StorageService,
} from '../game/contracts';
import { GAME_CONFIG } from '../game/config';
import { MAX_PHASE_INDEX } from '../content/worlds';
import { migrateMetaForV090, sanitizeMeta } from './meta';

/**
 * Highest campaign phase; `unlockedPhase` is clamped to 0..MAX_PHASE
 * (0 = tutorial, 1..6 world I, 7..12 world II, 13..18 world III).
 */
export const MAX_PHASE = MAX_PHASE_INDEX;

/** Clearing this world-I phase unlocks Endless and world II. */
export const WORLD_ONE_FINAL_INDEX = 6;

const SAVE_VERSION = 3 as const;
const SETTINGS_VERSION = 1 as const;

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function nonNegativeInteger(value: unknown, fallback: number): number {
  if (!isFiniteNumber(value) || value < 0) return fallback;
  return Math.floor(value);
}

function nullableNonNegativeNumber(value: unknown): number | null {
  if (!isFiniteNumber(value) || value < 0) return null;
  return value;
}

function parseJson(raw: string | null | undefined): unknown {
  if (typeof raw !== 'string' || raw.length === 0) return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function defaultPhaseStats(): PhaseStats {
  return {
    bestTimeMs: null,
    bestScore: null,
    attempts: 0,
    clears: 0,
    bestLevel: 0,
  };
}

/** Zeroed Endless statistics for new saves or missing/malformed data. */
export function defaultEndlessStats(): EndlessStats {
  return {
    bestWave: 0,
    bestScore: 0,
    runs: 0,
  };
}

/** Parses one `EndlessStats` entry, falling back per field. */
function sanitizeEndlessStats(value: unknown): EndlessStats {
  const record = isRecord(value) ? value : {};
  return {
    bestWave: nonNegativeInteger(record.bestWave, 0),
    bestScore: nonNegativeInteger(record.bestScore, 0),
    runs: nonNegativeInteger(record.runs, 0),
  };
}

/** Parses one `PhaseStats` entry, falling back per field. */
function sanitizePhaseStats(value: unknown): PhaseStats {
  const record = isRecord(value) ? value : {};
  return {
    bestTimeMs: nullableNonNegativeNumber(record.bestTimeMs),
    bestScore: nullableNonNegativeNumber(record.bestScore),
    attempts: nonNegativeInteger(record.attempts, 0),
    clears: nonNegativeInteger(record.clears, 0),
    bestLevel: nonNegativeInteger(record.bestLevel, 0),
  };
}

function sanitizePhases(value: unknown): Record<string, PhaseStats> {
  if (!isRecord(value)) return {};
  const phases: Record<string, PhaseStats> = {};
  for (const [phaseId, stats] of Object.entries(value)) {
    if (phaseId.length === 0 || !isRecord(stats)) continue;
    phases[phaseId] = sanitizePhaseStats(stats);
  }
  return phases;
}

export function createDefaultSave(now: number = Date.now()): SaveV3 {
  return {
    version: SAVE_VERSION,
    unlockedPhase: 0,
    phases: {},
    endless: defaultEndlessStats(),
    campaignComplete: false,
    meta: { sparks: 0, unlocks: [] },
    updatedAt: now,
  };
}

export function createDefaultSettings(): SettingsV1 {
  return {
    version: SETTINGS_VERSION,
    sound: true,
    music: true,
    screenShake: true,
  };
}

export function createDefaultSnapshot(now: number = Date.now()): SaveSnapshot {
  return {
    save: createDefaultSave(now),
    settings: createDefaultSettings(),
  };
}

/**
 * Safe parse of `bb.save`. Never throws: invalid JSON, unknown/future versions
 * or malformed roots yield defaults; v1/v2 saves migrate to v3 without losing
 * campaign or Endless progress.
 */
export function parseSave(
  raw: string | null | undefined,
  now: number = Date.now(),
): SaveV3 {
  return parseSaveDetailed(raw, now).save;
}

/**
 * Detailed parse used by the repository so a migrated save can be persisted
 * immediately. The migration is data-only; the schema stays v3.
 */
export function parseSaveDetailed(
  raw: string | null | undefined,
  now: number = Date.now(),
): { save: SaveV3; migrated: boolean } {
  const parsed = parseJson(raw);
  if (
    !isRecord(parsed) ||
    (parsed.version !== 1 && parsed.version !== 2 && parsed.version !== SAVE_VERSION)
  ) {
    return { save: createDefaultSave(now), migrated: false };
  }

  const sourceVersion = parsed.version;
  let unlockedPhase = isFiniteNumber(parsed.unlockedPhase)
    ? Math.min(MAX_PHASE, Math.max(0, Math.floor(parsed.unlockedPhase)))
    : 0;
  const phases = sanitizePhases(parsed.phases);

  // Old or partial saves can have clears without a valid unlockedPhase. Infer
  // the unlock from the recorded clears instead of stranding the player at 0.
  for (const [phaseId, stats] of Object.entries(phases)) {
    if (stats.clears <= 0) continue;
    if (phaseId === 'tutorial') {
      unlockedPhase = Math.max(unlockedPhase, 1);
      continue;
    }
    const match = /^phase-(\d+)$/.exec(phaseId);
    if (match) {
      unlockedPhase = Math.max(
        unlockedPhase,
        Math.min(MAX_PHASE, Number(match[1]) + 1),
      );
    }
  }

  // Saves from before the flag existed unlock Endless when phase 6 already
  // has a recorded clear. campaignComplete intentionally keeps meaning
  // "world I cleared", so old saves keep their exact meaning.
  const campaignComplete =
    parsed.campaignComplete === true || (phases['phase-6']?.clears ?? 0) > 0;
  if (campaignComplete) {
    unlockedPhase = Math.max(unlockedPhase, WORLD_ONE_FINAL_INDEX + 1);
  }

  // v1 has no meta block: starters stay implicit and nothing is bought yet.
  const migrated =
    sourceVersion >= 2
      ? migrateMetaForV090(parsed.meta)
      : { meta: { sparks: 0, unlocks: [] }, migrated: false };

  return {
    save: {
      version: SAVE_VERSION,
      unlockedPhase,
      phases,
      endless: sanitizeEndlessStats(parsed.endless),
      campaignComplete,
      meta: migrated.meta,
      updatedAt: isFiniteNumber(parsed.updatedAt) && parsed.updatedAt >= 0
        ? parsed.updatedAt
        : now,
    },
    migrated: migrated.migrated,
  };
}

/** Safe parse of `bb.settings`; anything invalid falls back to sound on. */
export function parseSettings(raw: string | null | undefined): SettingsV1 {
  const parsed = parseJson(raw);
  if (!isRecord(parsed) || parsed.version !== SETTINGS_VERSION) {
    return createDefaultSettings();
  }
  return {
    version: SETTINGS_VERSION,
    sound: typeof parsed.sound === 'boolean' ? parsed.sound : true,
    music: typeof parsed.music === 'boolean' ? parsed.music : true,
    screenShake:
      typeof parsed.screenShake === 'boolean' ? parsed.screenShake : true,
  };
}

/** Persists save/settings through the platform `StorageService` only. */
export class StorageSaveRepository implements SaveRepository {
  private readonly saveKey: string;
  private readonly settingsKey: string;

  constructor(
    private readonly storage: StorageService,
    keys: { saveKey: string; settingsKey: string } = GAME_CONFIG.storage,
    private readonly now: () => number = Date.now,
  ) {
    this.saveKey = keys.saveKey;
    this.settingsKey = keys.settingsKey;
  }

  async load(): Promise<SaveSnapshot> {
    let values: (string | null)[] = [];
    try {
      values = await this.storage.get([this.saveKey, this.settingsKey]);
    } catch {
      return createDefaultSnapshot(this.now());
    }

    if (!Array.isArray(values)) {
      return createDefaultSnapshot(this.now());
    }

    const parsed = parseSaveDetailed(values[0], this.now());
    const snapshot: SaveSnapshot = {
      save: parsed.save,
      settings: parseSettings(values[1]),
    };
    if (parsed.migrated) snapshot.migrated = true;
    return snapshot;
  }

  async save(save: SaveV3): Promise<void> {
    await this.storage.set([this.saveKey], [JSON.stringify(save)]);
  }

  async saveSettings(settings: SettingsV1): Promise<void> {
    await this.storage.set([this.settingsKey], [JSON.stringify(settings)]);
  }

  async reset(): Promise<void> {
    await this.storage.delete([this.saveKey, this.settingsKey]);
  }
}

/** Phase stats for `phaseId`, with zeroed defaults and no shared references. */
export function getPhaseStats(save: SaveV3, phaseId: string): PhaseStats {
  const stats = save.phases[phaseId];
  if (stats === undefined) return defaultPhaseStats();
  return {
    bestTimeMs: stats.bestTimeMs,
    bestScore: stats.bestScore,
    attempts: stats.attempts,
    clears: stats.clears,
    bestLevel: stats.bestLevel,
  };
}

/**
 * Pure, immutable update of the save after a finished phase. The active run is
 * never persisted; only stats and the sequential unlock are recorded.
 */
export function applyPhaseResult(
  save: SaveV3,
  result: PhaseResult,
  now: number = Date.now(),
): SaveV3 {
  const previous = getPhaseStats(save, result.phaseId);
  const score = isFiniteNumber(result.score) && result.score >= 0 ? result.score : 0;
  const timeMs =
    isFiniteNumber(result.timeMs) && result.timeMs >= 0 ? result.timeMs : 0;
  const level = nonNegativeInteger(result.level, previous.bestLevel);

  const bestScore =
    previous.bestScore === null ? score : Math.max(previous.bestScore, score);
  const bestTimeMs = result.victory
    ? previous.bestTimeMs === null
      ? timeMs
      : Math.min(previous.bestTimeMs, timeMs)
    : previous.bestTimeMs;

  const nextStats: PhaseStats = {
    bestTimeMs,
    bestScore,
    attempts: previous.attempts + 1,
    clears: previous.clears + (result.victory ? 1 : 0),
    bestLevel: Math.max(previous.bestLevel, level),
  };

  const unlockedPhase = result.victory
    ? Math.max(
        save.unlockedPhase,
        Math.min(MAX_PHASE, nonNegativeInteger(result.phaseIndex, 0) + 1),
      )
    : save.unlockedPhase;

  return {
    version: SAVE_VERSION,
    unlockedPhase,
    phases: {
      ...save.phases,
      [result.phaseId]: nextStats,
    },
    endless: getEndlessStats(save),
    campaignComplete:
      save.campaignComplete === true ||
      (result.victory && result.phaseIndex >= WORLD_ONE_FINAL_INDEX),
    meta: sanitizeMeta(save.meta),
    updatedAt: now,
  };
}

/** Endless stats for `save`, with zeroed defaults and no shared references. */
export function getEndlessStats(save: SaveV3): EndlessStats {
  const stats = save.endless;
  if (!isRecord(stats)) return defaultEndlessStats();
  return {
    bestWave: nonNegativeInteger(stats.bestWave, 0),
    bestScore: nonNegativeInteger(stats.bestScore, 0),
    runs: nonNegativeInteger(stats.runs, 0),
  };
}

/**
 * Pure, immutable update of the save after a finished Endless run. Only the
 * Endless bests/runs and `updatedAt` change; campaign progress is untouched.
 */
export function applyEndlessResult(
  save: SaveV3,
  wave: number,
  score: number,
  now: number = Date.now(),
): SaveV3 {
  const previous = getEndlessStats(save);
  const waveReached = nonNegativeInteger(wave, 0);
  const runScore = nonNegativeInteger(score, 0);

  return {
    ...save,
    meta: sanitizeMeta(save.meta),
    endless: {
      bestWave: Math.max(previous.bestWave, waveReached),
      bestScore: Math.max(previous.bestScore, runScore),
      runs: previous.runs + 1,
    },
    updatedAt: now,
  };
}
