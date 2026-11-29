import type { MetaProgress } from '../game/contracts';
import { PERK_BY_ID } from './perks';
import { PERK_MOD_BY_ID, type PerkModDefinition } from './perkMods';

/** One perk that can be bought in the Workshop. */
export interface MetaUnlock {
  readonly id: string;
  readonly tier: number;
  readonly cost: number;
}

/** One perk mod that can be bought in the Workshop. */
export interface MetaModUnlock extends MetaUnlock {
  readonly parentPerkId: string;
  readonly requiredParentLevel: number;
  readonly fixed: boolean;
}

/**
 * Perks available from the first run. Starter perks are implicit in the save;
 * only bought unlocks are persisted in `meta.unlocks`.
 */
export const STARTER_PERK_IDS = [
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
] as const;

/** Locked perks and their Workshop prices, ordered by tier then cost. */
export const PERK_UNLOCKS: readonly MetaUnlock[] = [
  { id: 'second_chance', tier: 1, cost: 12 },
  { id: 'explosive_core', tier: 1, cost: 15 },
  { id: 'sticky_paddle', tier: 1, cost: 18 },
  { id: 'bombardier', tier: 2, cost: 40 },
  { id: 'hot_streak', tier: 3, cost: 75 },
  { id: 'overkill', tier: 4, cost: 100 },
  { id: 'shield_bash', tier: 4, cost: 110 },
];

/** Backwards-compatible name for the base perk unlock table. */
export const META_UNLOCKS = PERK_UNLOCKS;

/** Perk mods and their Workshop prices, derived from the mod catalog. */
export const MOD_UNLOCKS: readonly MetaModUnlock[] = [...PERK_MOD_BY_ID.values()].map(
  (definition): MetaModUnlock => ({
    id: definition.id,
    tier: definition.tier,
    cost: definition.cost,
    parentPerkId: definition.parentPerkId,
    requiredParentLevel: definition.requiredParentLevel,
    fixed: definition.fixed,
  }),
);

const STARTER_SET: ReadonlySet<string> = new Set(STARTER_PERK_IDS);
const PERK_UNLOCK_BY_ID: ReadonlyMap<string, MetaUnlock> = new Map(
  PERK_UNLOCKS.map((unlock) => [unlock.id, unlock] as const),
);
const MOD_UNLOCK_BY_ID: ReadonlyMap<string, MetaModUnlock> = new Map(
  MOD_UNLOCKS.map((unlock) => [unlock.id, unlock] as const),
);
const UNLOCK_BY_ID: ReadonlyMap<string, MetaUnlock | MetaModUnlock> = new Map([
  ...PERK_UNLOCK_BY_ID,
  ...MOD_UNLOCK_BY_ID,
]);

export function getUnlock(id: string): MetaUnlock | MetaModUnlock | undefined {
  return UNLOCK_BY_ID.get(id);
}

export function isPerkUnlock(id: string): boolean {
  return PERK_UNLOCK_BY_ID.has(id);
}

export function isModUnlock(id: string): boolean {
  return MOD_UNLOCK_BY_ID.has(id);
}

/** Starter perks plus every purchased perk unlock, without duplicates. */
export function getUnlockedPerkIds(meta: MetaProgress): string[] {
  const ids = new Set<string>(STARTER_PERK_IDS);
  for (const id of meta.unlocks) {
    if (PERK_UNLOCK_BY_ID.has(id)) ids.add(id);
  }
  return [...ids];
}

/** Purchased perk mods, without duplicates and in save order. */
export function getUnlockedModIds(meta: MetaProgress): string[] {
  const ids = new Set<string>();
  for (const id of meta.unlocks) {
    if (isModUnlocked(meta, id)) ids.add(id);
  }
  return [...ids];
}

/** True for starter perks and for bought perks; locked perks return false. */
export function isPerkUnlocked(meta: MetaProgress, id: string): boolean {
  if (STARTER_SET.has(id)) return true;
  return PERK_UNLOCK_BY_ID.has(id) && meta.unlocks.includes(id);
}

/** True for bought mods whose parent perk is also unlocked. */
export function isModUnlocked(meta: MetaProgress, id: string): boolean {
  const unlock = MOD_UNLOCK_BY_ID.get(id);
  if (!unlock) return false;
  if (!meta.unlocks.includes(id)) return false;
  return isPerkUnlocked(meta, unlock.parentPerkId);
}

/** Fresh copy of the ten starter ids, in catalog order. */
export function getStarterPerkIds(): string[] {
  return [...STARTER_PERK_IDS];
}

/** Catalog presentation for a Workshop node; text lives in the catalogs. */
export function getUnlockPresentation(id: string): {
  name: string;
  description: string;
} | null {
  const mod = PERK_MOD_BY_ID.get(id);
  if (mod) {
    return { name: mod.name, description: mod.description };
  }
  if (!UNLOCK_BY_ID.has(id)) return null;
  const perk = PERK_BY_ID.get(id);
  return {
    name: perk?.name ?? id,
    description: perk?.description ?? '',
  };
}

/** Mod definition for a Workshop child node. */
export function getModUnlock(id: string): MetaModUnlock | undefined {
  return MOD_UNLOCK_BY_ID.get(id);
}

/** True when the parent perk is available for a mod purchase. */
export function getModParentState(meta: MetaProgress, mod: MetaModUnlock): {
  parentName: string;
  parentUnlocked: boolean;
} {
  const parent = PERK_BY_ID.get(mod.parentPerkId);
  return {
    parentName: parent?.name ?? mod.parentPerkId,
    parentUnlocked: isPerkUnlocked(meta, mod.parentPerkId),
  };
}

export type { PerkModDefinition };
