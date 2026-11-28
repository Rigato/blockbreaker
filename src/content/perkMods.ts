import type { PerkSummary } from '../game/contracts';
import { GAME_CONFIG } from '../game/config';
import { PERK_BY_ID } from './perks';

/** A purchasable evolution for one base perk. Presentation text is English. */
export interface PerkModDefinition extends PerkSummary {
  /** Base perk that must be owned and active before this mod can be offered. */
  readonly parentPerkId: string;
  /** Earliest level of the base perk that unlocks the evolution offer. */
  readonly requiredParentLevel: number;
  /** True when the parent is unique, so the mod has a fixed magnitude. */
  readonly fixed: boolean;
  /** Workshop price tier (independent from the parent perk tier). */
  readonly tier: number;
  readonly cost: number;
}

function mod(
  definition: Omit<PerkModDefinition, 'fixed' | 'requiredParentLevel'> & {
    requiredParentLevel?: number;
  },
): PerkModDefinition {
  const parent = PERK_BY_ID.get(definition.parentPerkId);
  return {
    ...definition,
    requiredParentLevel: definition.requiredParentLevel ?? 1,
    fixed: parent?.maxLevel === 1,
  };
}

/**
 * The nineteen perk mods. Owned in the meta, but only one mod per base perk can
 * be active in a run; the choice happens in the level-up evolution slot.
 */
export const PERK_MOD_CATALOG: readonly PerkModDefinition[] = [
  mod({
    id: 'safety_net_bounce',
    parentPerkId: 'safety_net',
    name: 'Bounce Back',
    description: `After a Safety Net save, the ball deals +${GAME_CONFIG.perks.safetyNetBounceBonus} damage for its next ${GAME_CONFIG.perks.safetyNetBounceHits} blocks.`,
    maxLevel: 1,
    kind: 'unique',
    tier: 1,
    cost: 8,
  }),
  mod({
    id: 'wide_paddle_charge',
    parentPerkId: 'wide_paddle',
    name: 'Charged Guard',
    description: 'Hitting the ball while the paddle is moving charges the next block hit for +1 damage per Wide Paddle level.',
    maxLevel: 1,
    kind: 'unique',
    tier: 1,
    cost: 10,
  }),
  mod({
    id: 'foresight_marked',
    parentPerkId: 'foresight',
    name: 'Marked Path',
    description: `The first block in each ball's predicted path is marked and takes +${GAME_CONFIG.perks.foresightMarkBonus} damage from the next hit.`,
    maxLevel: 1,
    kind: 'unique',
    tier: 1,
    cost: 10,
  }),
  mod({
    id: 'second_chance_trio',
    parentPerkId: 'second_chance',
    name: 'Second Wind',
    description: `Second Chance revives with ${GAME_CONFIG.perks.secondChanceBalls} balls instead of one.`,
    maxLevel: 1,
    kind: 'unique',
    tier: 1,
    cost: 12,
  }),
  mod({
    id: 'multiball_relay',
    parentPerkId: 'multiball',
    name: 'Relay',
    description: 'A lost Multiball extra returns after 2.5 s, once per Multiball level per wave.',
    maxLevel: 1,
    kind: 'unique',
    tier: 2,
    cost: 18,
  }),
  mod({
    id: 'quick_study_compounding',
    parentPerkId: 'quick_study',
    name: 'Compounding',
    description: `Each level-up adds +${percent(GAME_CONFIG.perks.quickStudyCompoundStep)} XP per Quick Study level, up to +${percent(GAME_CONFIG.perks.quickStudyCompoundCap)}.`,
    maxLevel: 1,
    kind: 'unique',
    tier: 2,
    cost: 20,
  }),
  mod({
    id: 'auto_turret_focus',
    parentPerkId: 'auto_turret',
    name: 'Focus Fire',
    description: 'The turret aims at the lowest ball and each kill refunds 10% of its cooldown per Arcane Turret level.',
    maxLevel: 1,
    kind: 'unique',
    tier: 2,
    cost: 20,
  }),
  mod({
    id: 'critical_strike_shatter',
    parentPerkId: 'critical_strike',
    name: 'Shatter',
    description: 'Critical hits splash 1 damage per Critical Strike level to one orthogonal neighbour.',
    maxLevel: 1,
    kind: 'unique',
    tier: 2,
    cost: 22,
  }),
  mod({
    id: 'explosive_core_wide',
    parentPerkId: 'explosive_core',
    name: 'Wide Blast',
    description: `Explosive Core detonates a 3x3 blast (${GAME_CONFIG.perks.explosiveCoreWideCenterDamage} center, ${GAME_CONFIG.perks.explosiveCoreWideRingDamage} around) instead of one cell.`,
    maxLevel: 1,
    kind: 'unique',
    tier: 2,
    cost: 22,
  }),
  mod({
    id: 'sticky_paddle_hold',
    parentPerkId: 'sticky_paddle',
    name: 'Charged Hold',
    description: `Holding the ball charges the next hit: +1 damage per ${GAME_CONFIG.perks.stickyHoldStepMs} ms, up to +${GAME_CONFIG.perks.stickyHoldMaxBonus}.`,
    maxLevel: 1,
    kind: 'unique',
    tier: 2,
    cost: 24,
  }),
  mod({
    id: 'boss_slayer',
    parentPerkId: 'power_ball',
    name: 'Boss Slayer',
    description: `Every ${GAME_CONFIG.perks.bossSlayerEvery} destroyed blocks arms one charge (max 2, persists between waves). The next direct boss hit deals +3, +1 per Power Ball level above 1.`,
    maxLevel: 1,
    kind: 'unique',
    tier: 2,
    cost: 26,
  }),
  mod({
    id: 'giant_ball_crush',
    parentPerkId: 'giant_ball',
    name: 'Crush',
    description: 'A Giant Ball hit that destroys a block deals 1 damage per Giant Ball level to its four orthogonal neighbours.',
    maxLevel: 1,
    kind: 'unique',
    tier: 3,
    cost: 34,
  }),
  mod({
    id: 'laser_focus',
    parentPerkId: 'prism_laser',
    name: 'Laser Focus',
    description: `Prism Laser gains +1 target and +${percent(GAME_CONFIG.perks.laserWidthStep)} beam width per Prism Laser level.`,
    maxLevel: 1,
    kind: 'unique',
    tier: 3,
    cost: 36,
  }),
  mod({
    id: 'overcharge',
    parentPerkId: 'prism_laser',
    name: 'Overcharge',
    description: `Prism Laser cooldown is reduced by ${percent(GAME_CONFIG.perks.laserCooldownStep)} per Prism Laser level.`,
    maxLevel: 1,
    kind: 'unique',
    tier: 3,
    cost: 36,
  }),
  mod({
    id: 'hot_streak_ignition',
    parentPerkId: 'hot_streak',
    name: 'Ignition',
    description: `Hot Streak triggers after ${GAME_CONFIG.perks.hotStreakIgnitionHits} hits and lasts 0.5 s longer per Hot Streak level.`,
    maxLevel: 1,
    kind: 'unique',
    tier: 3,
    cost: 42,
  }),
  mod({
    id: 'bombardier_fuse',
    parentPerkId: 'bombardier',
    name: 'Short Fuse',
    description: `Bombardier arms every ${GAME_CONFIG.perks.bombardierFuseEvery} blocks and its ring deals +1 damage.`,
    maxLevel: 1,
    kind: 'unique',
    tier: 3,
    cost: 45,
  }),
  mod({
    id: 'conductor',
    parentPerkId: 'prism_laser',
    name: 'Conductor',
    description: `Each Prism Laser target chains once to an adjacent block for ${percent(GAME_CONFIG.perks.conductorChainBase)} + ${percent(GAME_CONFIG.perks.conductorChainStep)} per Prism Laser level (minimum 1).`,
    maxLevel: 1,
    kind: 'unique',
    tier: 4,
    cost: 50,
  }),
  mod({
    id: 'overkill_deep_cut',
    parentPerkId: 'overkill',
    name: 'Deep Cut',
    description: 'Overkill excess also splashes 1 damage to the four diagonal blocks.',
    maxLevel: 1,
    kind: 'unique',
    tier: 4,
    cost: 58,
  }),
  mod({
    id: 'shield_bash_aftershock',
    parentPerkId: 'shield_bash',
    name: 'Aftershock',
    description: 'Shield Bash hits 3 rows and deals 2 damage on the bottom row.',
    maxLevel: 1,
    kind: 'unique',
    tier: 4,
    cost: 62,
  }),
];

export const PERK_MOD_BY_ID: ReadonlyMap<string, PerkModDefinition> = new Map(
  PERK_MOD_CATALOG.map((definition) => [definition.id, definition] as const),
);

/** Mods that belong to one base perk, in catalog order. */
export function getModsForPerk(perkId: string): readonly PerkModDefinition[] {
  return PERK_MOD_CATALOG.filter((definition) => definition.parentPerkId === perkId);
}

function percent(value: number): string {
  return `${Math.round(value * 100)}%`;
}
