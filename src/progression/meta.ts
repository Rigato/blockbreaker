import type {
  MetaProgress,
  MetaPurchaseError,
  MetaState,
  WorkshopNodeView,
} from '../game/contracts';
import {
  MOD_UNLOCKS,
  PERK_UNLOCKS,
  getModParentState,
  getUnlock,
  getUnlockPresentation,
  isModUnlocked,
  isPerkUnlocked,
  type MetaModUnlock,
  type MetaUnlock,
} from '../content/meta';
import { PERK_CATALOG } from '../content/perks';
import { PERK_MOD_CATALOG } from '../content/perkMods';

/** Safety cap for a single campaign or Endless run; normal runs stay below it. */
export const MAX_SPARKS_PER_RUN = 250;

/** Sparks awarded for defeating a boss. */
export const SPARKS_PER_BOSS = 3;

/** Sparks awarded by every phase clear, before the first-clear bonus. */
export const SPARKS_PER_PHASE_CLEAR = 6;

/** Extra Sparks awarded the first time a phase is cleared. */
export const SPARKS_PER_FIRST_CLEAR = 6;

/** One-time bonus for clearing the final phase of a world. */
export const SPARKS_PER_WORLD_CLEAR = 30;

/** Historical Momentum price, refunded once when a v0.8 save is migrated. */
export const MOMENTUM_REFUND = 35;

/** Consecutive block hits that each grant one Spark, once per wave. */
export const COMBO_SPARK_MILESTONES = [5, 10, 15] as const;

type UnknownRecord = Record<string, unknown>;

export type PurchaseUnlockResult =
  | { ok: true; meta: MetaProgress; unlock: MetaUnlock | MetaModUnlock }
  | { ok: false; error: MetaPurchaseError; meta: MetaProgress };

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function nonNegativeInteger(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.floor(value)
    : 0;
}

/** Safe parse of the persisted meta block; invalid entries fall back to zero. */
export function sanitizeMeta(value: unknown): MetaProgress {
  const record = isRecord(value) ? value : {};
  const sparks = nonNegativeInteger(record.sparks);
  const unlocks: string[] = [];
  const seen = new Set<string>();

  if (Array.isArray(record.unlocks)) {
    for (const id of record.unlocks) {
      if (typeof id !== 'string' || seen.has(id)) continue;
      if (getUnlock(id) === undefined) continue;
      seen.add(id);
      unlocks.push(id);
    }
  }

  return { sparks, unlocks };
}

/**
 * v0.9 migration: Momentum was removed from the catalog. Refund its historical
 * price once and drop the id. Reclassified laser/boss ids stay in place because
 * they now resolve as mod unlocks. Must run before sanitizeMeta.
 */
export function migrateMetaForV090(value: unknown): {
  meta: MetaProgress;
  migrated: boolean;
} {
  const record = isRecord(value) ? value : {};
  const raw = Array.isArray(record.unlocks) ? record.unlocks : [];
  const hadMomentum = raw.some((id) => id === 'momentum');
  const sparks = nonNegativeInteger(record.sparks) + (hadMomentum ? MOMENTUM_REFUND : 0);
  const meta = sanitizeMeta({ sparks, unlocks: raw });
  return { meta, migrated: hadMomentum };
}

/**
 * Pure purchase. Known, unowned and affordable unlocks debit Sparks and append
 * the id; every failure returns the sanitized input unchanged. A mod requires
 * its parent perk to be owned first.
 */
export function purchaseUnlock(
  meta: MetaProgress,
  id: string,
): PurchaseUnlockResult {
  const current = sanitizeMeta(meta);
  const unlock = getUnlock(id);
  if (!unlock) return { ok: false, error: 'unknown', meta: current };
  if (current.unlocks.includes(id)) {
    return { ok: false, error: 'owned', meta: current };
  }
  const mod = MOD_UNLOCKS.find((candidate) => candidate.id === id);
  if (mod) {
    const parent = getModParentState(current, mod);
    if (!parent.parentUnlocked) {
      return { ok: false, error: 'requires', meta: current };
    }
  }
  if (current.sparks < unlock.cost) {
    return { ok: false, error: 'insufficient', meta: current };
  }

  return {
    ok: true,
    meta: {
      sparks: current.sparks - unlock.cost,
      unlocks: [...current.unlocks, id],
    },
    unlock,
  };
}

/**
 * Sparks for clearing one wave: plus one base Spark, one more per twelve
 * destroyed blocks, and one per combo milestone reached during the wave.
 */
export function sparksForWave({
  blocks,
  comboMilestones,
}: {
  blocks: number;
  comboMilestones: number;
}): number {
  const destroyed = nonNegativeInteger(blocks);
  const milestones = Math.min(
    COMBO_SPARK_MILESTONES.length,
    nonNegativeInteger(comboMilestones),
  );
  return 1 + Math.floor(destroyed / 12) + milestones;
}

/** Sparks for one phase clear: always six, twelve on the first clear. */
export function sparksForPhaseClear(firstClear: boolean): number {
  return SPARKS_PER_PHASE_CLEAR + (firstClear ? SPARKS_PER_FIRST_CLEAR : 0);
}

/** Clamps an accumulated run total to the per-run cap. */
export function capRunSparks(amount: number): number {
  return Math.min(MAX_SPARKS_PER_RUN, nonNegativeInteger(amount));
}

/**
 * Tracks which waves have already paid Sparks in one run. A wave claims its
 * key on the first award; reloading that key later in the same run suppresses
 * all of its wave, combo and boss awards.
 */
export class RunSparkWaveClaims {
  private readonly claimed = new Set<string>();
  private currentKey: string | null = null;
  private blocked = false;

  /** Clears every claim; call only when a new run starts. */
  reset(): void {
    this.claimed.clear();
    this.currentKey = null;
    this.blocked = false;
  }

  /** Starts one wave attempt; a previously claimed key is suppressed. */
  beginWave(key: string): void {
    this.currentKey = key;
    this.blocked = this.claimed.has(key);
  }

  /**
   * True when the current attempt may award Sparks. The first successful call
   * claims the current wave, while later calls in the same attempt still pay.
   */
  claim(): boolean {
    if (this.blocked) return false;
    if (this.currentKey !== null) this.claimed.add(this.currentKey);
    return true;
  }

  get isBlocked(): boolean {
    return this.blocked;
  }
}

/** Builds the Workshop tree: 17 perk roots with their mod children. */
export function getMetaState(meta: MetaProgress): MetaState {
  const current = sanitizeMeta(meta);
  const perkTier = new Map(PERK_UNLOCKS.map((unlock) => [unlock.id, unlock.tier]));
  const nodes: WorkshopNodeView[] = PERK_CATALOG.map((perk) => {
    const cost = PERK_UNLOCKS.find((unlock) => unlock.id === perk.id)?.cost ?? 0;
    const tier = perkTier.get(perk.id) ?? 0;
    const owned = isPerkUnlocked(current, perk.id);
    const children = PERK_MOD_CATALOG.filter(
      (mod) => mod.parentPerkId === perk.id,
    ).map((mod): WorkshopNodeView => {
      const presentation = getUnlockPresentation(mod.id);
      return {
        id: mod.id,
        kind: 'mod',
        name: presentation?.name ?? mod.id,
        description: presentation?.description ?? '',
        cost: mod.cost,
        tier: mod.tier,
        parentId: perk.id,
        parentName: perk.name,
        fixed: mod.fixed,
        owned: isModUnlocked(current, mod.id),
        affordable: current.sparks >= mod.cost,
        available: isPerkUnlocked(current, perk.id),
        children: [],
      };
    });

    return {
      id: perk.id,
      kind: 'perk',
      name: perk.name,
      description: perk.description,
      cost,
      tier,
      fixed: perk.maxLevel === 1,
      owned,
      affordable: owned || current.sparks >= cost,
      available: true,
      children,
    };
  });

  const allMods = nodes.flatMap((node) => node.children);
  return {
    sparks: current.sparks,
    nodes,
    perksUnlocked: nodes.filter((node) => node.owned).length,
    perksTotal: nodes.length,
    modsUnlocked: allMods.filter((node) => node.owned).length,
    modsTotal: allMods.length,
  };
}
