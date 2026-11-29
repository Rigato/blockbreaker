import {
  MOD_UNLOCKS,
  PERK_UNLOCKS,
  STARTER_PERK_IDS,
  getUnlock,
} from './meta';
import { PERK_BY_ID, PERK_CATALOG } from './perks';
import { PERK_MOD_BY_ID, PERK_MOD_CATALOG } from './perkMods';

export interface PerkValidationIssue {
  path: string;
  message: string;
}

/** Structural checks for the perk + mod catalogs (not covered by phases). */
export function validatePerkCatalog(): PerkValidationIssue[] {
  const issues: PerkValidationIssue[] = [];
  const push = (path: string, message: string): void => {
    issues.push({ path, message });
  };

  if (PERK_CATALOG.length !== 17) {
    push('perks', `expected 17 base perks, found ${PERK_CATALOG.length}`);
  }
  if (STARTER_PERK_IDS.length !== 10) {
    push('starters', `expected 10 starters, found ${STARTER_PERK_IDS.length}`);
  }
  if (PERK_UNLOCKS.length !== 7) {
    push('perk-unlocks', `expected 7 perk unlocks, found ${PERK_UNLOCKS.length}`);
  }
  if (PERK_MOD_CATALOG.length !== 19) {
    push('mods', `expected 19 mods, found ${PERK_MOD_CATALOG.length}`);
  }
  if (getUnlock('momentum') !== undefined) {
    push('momentum', 'Momentum must stay removed from the catalog');
  }

  const allIds = new Set<string>();
  for (const perk of PERK_CATALOG) {
    if (allIds.has(perk.id)) push(perk.id, 'duplicate perk id');
    allIds.add(perk.id);
    if (perk.maxLevel < 1) push(perk.id, 'maxLevel must be >= 1');
    if (perk.kind === 'unique' && perk.maxLevel !== 1) {
      push(perk.id, 'unique perks must have maxLevel 1');
    }
  }
  for (const mod of PERK_MOD_CATALOG) {
    if (allIds.has(mod.id)) push(mod.id, 'duplicate content id');
    allIds.add(mod.id);
    const parent = PERK_BY_ID.get(mod.parentPerkId);
    if (!parent) {
      push(mod.id, `unknown parent perk "${mod.parentPerkId}"`);
      continue;
    }
    if (mod.requiredParentLevel < 1) {
      push(mod.id, 'requiredParentLevel must be >= 1');
    }
    if (mod.requiredParentLevel > parent.maxLevel) {
      push(
        mod.id,
        `requires parent level ${mod.requiredParentLevel} but ${parent.id} caps at ${parent.maxLevel}`,
      );
    }
    if (mod.cost <= 0) push(mod.id, 'cost must be positive');
    if (mod.tier < 1 || mod.tier > 4) push(mod.id, 'tier must be 1..4');
  }

  for (const unlock of PERK_UNLOCKS) {
    if (!PERK_BY_ID.has(unlock.id)) {
      push(unlock.id, 'perk unlock is not in PERK_CATALOG');
    }
    if ((STARTER_PERK_IDS as readonly string[]).includes(unlock.id)) {
      push(unlock.id, 'starter perks cannot also be unlocks');
    }
  }
  for (const mod of MOD_UNLOCKS) {
    if (!PERK_MOD_BY_ID.has(mod.id)) {
      push(mod.id, 'mod unlock is not in PERK_MOD_CATALOG');
    }
  }
  for (const perk of PERK_CATALOG) {
    if (!PERK_MOD_CATALOG.some((mod) => mod.parentPerkId === perk.id)) {
      push(perk.id, 'every base perk must have at least one mod');
    }
  }

  return issues;
}
