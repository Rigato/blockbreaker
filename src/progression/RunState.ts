import type {
  EvolutionOffer,
  PerkChoice,
  PerkOffer,
  PerkState,
  PerkSummary,
  ProgressionService,
  RunModifiers,
  RunStartOptions,
  XpGain,
} from '../game/contracts';
import { BASE_RUN_MODIFIERS, GAME_CONFIG } from '../game/config';
import {
  FALLBACK_PERK,
  PERK_BY_ID,
  PERK_CATALOG,
  type PerkDefinition,
} from '../content/perks';
import {
  PERK_MOD_BY_ID,
  PERK_MOD_CATALOG,
  type PerkModDefinition,
} from '../content/perkMods';
import { createRng } from '../sim/rng';
import { xpCostForLevel } from './xp';

/** XP required to advance from `level` (1-based) to the next level. */
export function xpToNextForLevel(level: number, firstLevelXp?: number): number {
  return xpCostForLevel(level, firstLevelXp);
}

/** Alias matching the curve named in the plan. */
export const xpToNext = xpToNextForLevel;

const OFFER_SIZE = 3;

/**
 * Pure run progression: XP curve, queued level ups, perk offers, evolution
 * mods, choices and derived modifiers. No Phaser, DOM or persistence.
 */
export class RunState implements ProgressionService {
  private currentSeed = 0;
  private currentLevel = 1;
  private currentXp = 0;
  private currentPendingLevelUps = 0;
  private readonly levels = new Map<string, number>();
  private currentOffers: PerkOffer[] = [];
  private currentEvolutions: EvolutionOffer[] = [];
  private compoundingStacks = 0;
  private firstLevelXp: number | undefined;
  private basePaddleWidthMultiplier = 1;
  private lastBlockMagnetTurnRate = 0;
  private rng = createRng(0);
  private unlockedPerkIds: ReadonlySet<string> = new Set(
    PERK_CATALOG.map((definition) => definition.id),
  );
  private unlockedModIds: ReadonlySet<string> = new Set();
  private readonly activeModsByPerk = new Map<string, string>();

  get seed(): number {
    return this.currentSeed;
  }

  get level(): number {
    return this.currentLevel;
  }

  get xp(): number {
    return this.currentXp;
  }

  get xpToNext(): number {
    return xpToNextForLevel(this.currentLevel, this.firstLevelXp);
  }

  get pendingLevelUps(): number {
    return this.currentPendingLevelUps;
  }

  get modifiers(): RunModifiers {
    return this.deriveModifiers();
  }

  get perks(): readonly PerkState[] {
    const acquired: PerkState[] = [];
    for (const definition of PERK_CATALOG) {
      const level = this.levelOf(definition.id);
      if (level > 0) {
        acquired.push(
          toPerkState(definition, level, this.modNameFor(definition.id)),
        );
      }
    }
    const fallbackLevel = this.levelOf(FALLBACK_PERK.id);
    if (fallbackLevel > 0) acquired.push(toPerkState(FALLBACK_PERK, fallbackLevel));
    return acquired;
  }

  startRun(
    seed: number,
    unlockedPerkIds?: Iterable<string>,
    options: RunStartOptions = {},
  ): void {
    this.currentSeed = seed;
    this.firstLevelXp = options.firstLevelXp;
    this.basePaddleWidthMultiplier =
      Number.isFinite(options.paddleWidthMultiplier) &&
      (options.paddleWidthMultiplier ?? 0) > 0
        ? options.paddleWidthMultiplier!
        : 1;
    this.lastBlockMagnetTurnRate =
      Number.isFinite(options.lastBlockMagnetTurnRate) &&
      (options.lastBlockMagnetTurnRate ?? 0) > 0
        ? options.lastBlockMagnetTurnRate!
        : 0;
    this.unlockedPerkIds = unlockedPerkIds === undefined
      ? new Set(PERK_CATALOG.map((definition) => definition.id))
      : new Set(unlockedPerkIds);
    this.unlockedModIds = new Set(options.unlockedModIds ?? []);
    this.reset();
  }

  reset(): void {
    this.currentLevel = 1;
    this.currentXp = 0;
    this.currentPendingLevelUps = 0;
    this.compoundingStacks = 0;
    this.levels.clear();
    this.activeModsByPerk.clear();
    this.currentOffers = [];
    this.currentEvolutions = [];
    this.rng = createRng(this.currentSeed);
  }

  addXp(baseAmount: number): XpGain {
    const base = Number.isFinite(baseAmount) && baseAmount > 0 ? baseAmount : 0;
    const gained = base * this.modifiers.xpMultiplier;

    this.currentXp += gained;
    let levelsGained = 0;
    while (this.currentXp >= this.xpToNext) {
      this.currentXp -= this.xpToNext;
      this.currentLevel += 1;
      levelsGained += 1;
      this.currentPendingLevelUps += 1;
    }
    if (this.isModActive('quick_study', 'quick_study_compounding')) {
      this.compoundingStacks += levelsGained;
    }

    return {
      baseAmount: base,
      gained,
      level: this.currentLevel,
      xp: this.currentXp,
      xpToNext: this.xpToNext,
      levelsGained,
      pendingLevelUps: this.currentPendingLevelUps,
    };
  }

  takeOffers(): readonly PerkOffer[] {
    if (this.currentPendingLevelUps <= 0) return [];
    if (this.currentOffers.length > 0) return this.currentOffers;

    const eligible = PERK_CATALOG.filter(
      (definition) =>
        this.unlockedPerkIds.has(definition.id) &&
        this.levelOf(definition.id) < definition.maxLevel &&
        (definition.requires === undefined || this.levelOf(definition.requires) > 0),
    );
    const pool: PerkDefinition[] = [...eligible];
    if (eligible.length < OFFER_SIZE) pool.push(FALLBACK_PERK);

    const picked = this.pickDistinct(pool, Math.min(OFFER_SIZE, pool.length));
    this.currentOffers = picked.map((definition) => {
      const currentLevel = this.levelOf(definition.id);
      return {
        id: definition.id,
        name: definition.name,
        description: definition.description,
        maxLevel: definition.maxLevel,
        kind: definition.kind,
        currentLevel,
        nextLevel: currentLevel + 1,
      };
    });
    return this.currentOffers;
  }

  takeEvolutionOffers(): readonly EvolutionOffer[] {
    if (this.currentPendingLevelUps <= 0) return [];
    if (this.currentEvolutions.length > 0) return this.currentEvolutions;

    this.currentEvolutions = PERK_MOD_CATALOG.filter((definition) => {
      if (!this.unlockedModIds.has(definition.id)) return false;
      const parentLevel = this.levelOf(definition.parentPerkId);
      if (parentLevel < definition.requiredParentLevel) return false;
      if (this.activeModsByPerk.has(definition.parentPerkId)) return false;
      return true;
    }).map((definition) => this.toEvolutionOffer(definition));

    return this.currentEvolutions;
  }

  choosePerk(perkId: string): PerkChoice {
    const offer = this.currentOffers.find((candidate) => candidate.id === perkId);
    if (!offer) {
      throw new Error(`Perk "${perkId}" is not in the current offer`);
    }

    const definition = PERK_BY_ID.get(perkId);
    if (!definition) throw new Error(`Unknown perk "${perkId}"`);

    const level = this.applyLevel(definition);
    this.currentOffers = [];
    this.currentEvolutions = [];
    this.currentPendingLevelUps = Math.max(0, this.currentPendingLevelUps - 1);

    return {
      perk: toPerkState(definition, level, this.modNameFor(definition.id)),
      modifiers: this.modifiers,
      pendingLevelUps: this.currentPendingLevelUps,
      spawnedBalls: definition.id === 'multiball' ? 1 : 0,
    };
  }

  chooseEvolution(modId: string): PerkChoice {
    const offer = this.currentEvolutions.find((candidate) => candidate.id === modId);
    if (!offer) {
      throw new Error(`Evolution "${modId}" is not in the current offer`);
    }
    const definition = PERK_MOD_BY_ID.get(modId);
    if (!definition) throw new Error(`Unknown evolution "${modId}"`);
    const parent = PERK_BY_ID.get(definition.parentPerkId);
    if (!parent) throw new Error(`Unknown parent perk "${definition.parentPerkId}"`);

    this.activeModsByPerk.set(definition.parentPerkId, definition.id);
    this.currentOffers = [];
    this.currentEvolutions = [];
    this.currentPendingLevelUps = Math.max(0, this.currentPendingLevelUps - 1);

    return {
      perk: toPerkState(
        parent,
        this.levelOf(parent.id),
        this.modNameFor(parent.id),
      ),
      mod: offer,
      modifiers: this.modifiers,
      pendingLevelUps: this.currentPendingLevelUps,
      spawnedBalls: 0,
    };
  }

  grantPerk(perkId: string): PerkChoice {
    const definition = PERK_BY_ID.get(perkId);
    if (!definition) {
      return {
        perk: { id: perkId, name: perkId, level: 0, maxLevel: 0 },
        modifiers: this.modifiers,
        pendingLevelUps: this.currentPendingLevelUps,
        spawnedBalls: 0,
      };
    }

    const currentLevel = this.levelOf(perkId);
    if (currentLevel >= definition.maxLevel) {
      return {
        perk: toPerkState(definition, currentLevel, this.modNameFor(definition.id)),
        modifiers: this.modifiers,
        pendingLevelUps: this.currentPendingLevelUps,
        spawnedBalls: 0,
      };
    }

    const level = this.applyLevel(definition);
    return {
      perk: toPerkState(definition, level, this.modNameFor(definition.id)),
      modifiers: this.modifiers,
      pendingLevelUps: this.currentPendingLevelUps,
      spawnedBalls: definition.id === 'multiball' ? 1 : 0,
    };
  }

  grantMod(modId: string): PerkChoice {
    const definition = PERK_MOD_BY_ID.get(modId);
    if (!definition) {
      return {
        perk: { id: modId, name: modId, level: 0, maxLevel: 0 },
        modifiers: this.modifiers,
        pendingLevelUps: this.currentPendingLevelUps,
        spawnedBalls: 0,
      };
    }
    const parent = PERK_BY_ID.get(definition.parentPerkId);
    if (!parent) {
      return {
        perk: { id: definition.parentPerkId, name: definition.parentPerkId, level: 0, maxLevel: 0 },
        modifiers: this.modifiers,
        pendingLevelUps: this.currentPendingLevelUps,
        spawnedBalls: 0,
      };
    }
    this.activeModsByPerk.set(definition.parentPerkId, definition.id);
    return {
      perk: toPerkState(parent, this.levelOf(parent.id), this.modNameFor(parent.id)),
      mod: this.toEvolutionOffer(definition),
      modifiers: this.modifiers,
      pendingLevelUps: this.currentPendingLevelUps,
      spawnedBalls: 0,
    };
  }

  getCatalog(): readonly PerkSummary[] {
    return PERK_CATALOG.map((definition) => ({
      id: definition.id,
      name: definition.name,
      description: definition.description,
      maxLevel: definition.maxLevel,
      kind: definition.kind,
    }));
  }

  private levelOf(perkId: string): number {
    return this.levels.get(perkId) ?? 0;
  }

  private activeMod(parentPerkId: string): string | undefined {
    return this.activeModsByPerk.get(parentPerkId);
  }

  private isModActive(parentPerkId: string, modId: string): boolean {
    return this.activeMod(parentPerkId) === modId;
  }

  private modNameFor(parentPerkId: string): string | undefined {
    const modId = this.activeMod(parentPerkId);
    return modId ? PERK_MOD_BY_ID.get(modId)?.name : undefined;
  }

  private applyLevel(definition: PerkDefinition): number {
    const next = Math.min(this.levelOf(definition.id) + 1, definition.maxLevel);
    this.levels.set(definition.id, next);
    return next;
  }

  private toEvolutionOffer(definition: PerkModDefinition): EvolutionOffer {
    const parent = PERK_BY_ID.get(definition.parentPerkId);
    return {
      id: definition.id,
      name: definition.name,
      description: definition.description,
      parentId: definition.parentPerkId,
      parentName: parent?.name ?? definition.parentPerkId,
      parentLevel: this.levelOf(definition.parentPerkId),
      tier: definition.tier,
      fixed: definition.fixed,
    };
  }

  private deriveModifiers(): RunModifiers {
    const modifiers: RunModifiers = { ...BASE_RUN_MODIFIERS };
    const {
      widePaddleStep,
      giantBallStep,
      quickStudyStep,
      fallbackXpStep,
      turretBaseMs,
      turretStepMs,
      turretMinMs,
      laserCooldownMs,
      safetyCharges,
      explosiveEvery,
      critChanceStep,
      critMultiplier,
      laserWidthStep,
      laserCooldownStep,
      reviveCharges,
      secondChanceBalls,
      safetyNetBounceBonus,
      safetyNetBounceHits,
      paddleChargeSpeed,
      foresightMarkBonus,
      multiballRelayMs,
      quickStudyCompoundStep,
      quickStudyCompoundCap,
      turretFocusRefund,
      critShatterDamage,
      stickyHoldMaxBonus,
      giantBallCrushDamage,
      bombardierEvery,
      bombardierCenterDamage,
      bombardierRingDamage,
      bombardierFuseEvery,
      bombardierFuseRingBonus,
      bossSlayerEvery,
      bossSlayerDamage,
      hotStreakHits,
      hotStreakIgnitionHits,
      hotStreakDamageStep,
      hotStreakDurationMs,
      hotStreakIgnitionStepMs,
      overkillMaxSplash,
      overkillDeepCutDamage,
      shieldBashEvery,
      shieldBashDamage,
      shieldBashRows,
      shieldBashAftershockRows,
      shieldBashBottomDamage,
      conductorChainBase,
      conductorChainStep,
    } = GAME_CONFIG.perks;

    const widePaddle = this.levelOf('wide_paddle');
    const giantBall = this.levelOf('giant_ball');
    const powerBall = this.levelOf('power_ball');
    const quickStudy = this.levelOf('quick_study');
    const fallback = this.levelOf(FALLBACK_PERK.id);
    const turret = this.levelOf('auto_turret');
    const laserLevel = this.levelOf('prism_laser');
    const multiballLevel = this.levelOf('multiball');
    const critLevel = this.levelOf('critical_strike');
    const hotStreakLevel = this.levelOf('hot_streak');
    const overkillLevel = this.levelOf('overkill');
    const shieldBashLevel = this.levelOf('shield_bash');

    const laserFocus = this.isModActive('prism_laser', 'laser_focus');
    const overcharge = this.isModActive('prism_laser', 'overcharge');
    const conductor = this.isModActive('prism_laser', 'conductor');
    const bossSlayer = this.isModActive('power_ball', 'boss_slayer');
    const safetyBounce = this.isModActive('safety_net', 'safety_net_bounce');
    const chargedGuard = this.isModActive('wide_paddle', 'wide_paddle_charge');
    const markedPath = this.isModActive('foresight', 'foresight_marked');
    const secondWind = this.isModActive('second_chance', 'second_chance_trio');
    const relay = this.isModActive('multiball', 'multiball_relay');
    const compounding = this.isModActive('quick_study', 'quick_study_compounding');
    const focusFire = this.isModActive('auto_turret', 'auto_turret_focus');
    const shatter = this.isModActive('critical_strike', 'critical_strike_shatter');
    const wideBlast = this.isModActive('explosive_core', 'explosive_core_wide');
    const chargedHold = this.isModActive('sticky_paddle', 'sticky_paddle_hold');
    const crush = this.isModActive('giant_ball', 'giant_ball_crush');
    const ignition = this.isModActive('hot_streak', 'hot_streak_ignition');
    const shortFuse = this.isModActive('bombardier', 'bombardier_fuse');
    const deepCut = this.isModActive('overkill', 'overkill_deep_cut');
    const aftershock = this.isModActive('shield_bash', 'shield_bash_aftershock');

    modifiers.paddleWidthMultiplier =
      this.basePaddleWidthMultiplier * (1 + widePaddleStep * widePaddle);
    modifiers.ballRadiusMultiplier = 1 + giantBallStep * giantBall;
    modifiers.lastBlockMagnetTurnRate = this.lastBlockMagnetTurnRate;
    modifiers.ballDamage = 1 + powerBall;
    modifiers.xpMultiplier =
      1 +
      quickStudyStep * quickStudy +
      fallbackXpStep * fallback +
      (compounding
        ? Math.min(
            quickStudyCompoundCap,
            quickStudyCompoundStep * quickStudy * this.compoundingStacks,
          )
        : 0);
    modifiers.maxBalls = BASE_RUN_MODIFIERS.maxBalls;
    modifiers.turretInterval =
      turret > 0
        ? Math.max(turretMinMs, turretBaseMs - turretStepMs * (turret - 1))
        : null;
    modifiers.turretFocus = focusFire;
    modifiers.turretFocusRefund = focusFire ? turretFocusRefund * turret : 0;
    modifiers.stickyPaddle = this.levelOf('sticky_paddle') > 0;
    modifiers.laserCooldown =
      laserLevel > 0
        ? laserCooldownMs *
          Math.max(0.6, 1 - (overcharge ? laserCooldownStep * laserLevel : 0))
        : null;
    modifiers.laserLevel = laserLevel;
    modifiers.safetyNetCharges =
      this.levelOf('safety_net') > 0 ? safetyCharges : 0;
    modifiers.safetyNetBounceBonus = safetyBounce ? safetyNetBounceBonus : 0;
    modifiers.safetyNetBounceHits = safetyBounce ? safetyNetBounceHits : 0;
    modifiers.paddleChargeBonus = chargedGuard ? widePaddle : 0;
    modifiers.paddleChargeSpeed = paddleChargeSpeed;
    modifiers.foresightMarkBonus = markedPath ? foresightMarkBonus : 0;
    modifiers.explosiveEvery =
      this.levelOf('explosive_core') > 0 ? explosiveEvery : null;
    modifiers.explosiveCoreWide = wideBlast;
    modifiers.multiballLevel = multiballLevel;
    modifiers.multiballRelayMs = relay ? multiballRelayMs : null;
    modifiers.trajectoryGuide = this.levelOf('foresight') > 0;
    modifiers.critChance = critChanceStep * critLevel;
    modifiers.critMultiplier = critMultiplier;
    modifiers.critShatterDamage = shatter ? critShatterDamage * critLevel : 0;
    modifiers.laserTargetBonus =
      laserFocus && laserLevel > 0 ? laserLevel : 0;
    modifiers.laserWidthMultiplier =
      1 + (laserFocus ? laserWidthStep * laserLevel : 0);
    modifiers.laserCooldownMultiplier = Math.max(
      0.6,
      1 - (overcharge ? laserCooldownStep * laserLevel : 0),
    );
    modifiers.reviveCharges = this.levelOf('second_chance') > 0 ? reviveCharges : 0;
    modifiers.reviveBalls = secondWind ? secondChanceBalls : 1;
    modifiers.bombardierEvery =
      this.levelOf('bombardier') > 0
        ? shortFuse
          ? bombardierFuseEvery
          : bombardierEvery
        : null;
    modifiers.bombardierCenterDamage = bombardierCenterDamage;
    modifiers.bombardierRingDamage =
      bombardierRingDamage + (shortFuse ? bombardierFuseRingBonus : 0);
    modifiers.bossSlayerEvery = bossSlayer ? bossSlayerEvery : null;
    modifiers.bossSlayerDamage = bossSlayer
      ? Math.min(5, bossSlayerDamage + Math.max(0, powerBall - 1))
      : bossSlayerDamage;
    modifiers.hotStreakHits = hotStreakLevel > 0
      ? ignition
        ? hotStreakIgnitionHits
        : hotStreakHits
      : 0;
    modifiers.hotStreakDamage = hotStreakDamageStep * hotStreakLevel;
    modifiers.hotStreakDurationMs = hotStreakLevel > 0
      ? hotStreakDurationMs + (ignition ? hotStreakIgnitionStepMs * hotStreakLevel : 0)
      : 0;
    modifiers.overkillMaxSplash =
      overkillLevel > 0 ? overkillMaxSplash : 0;
    modifiers.overkillDeepCut = deepCut;
    modifiers.overkillDeepCutDamage = overkillDeepCutDamage;
    modifiers.shieldBashEvery =
      shieldBashLevel > 0 ? shieldBashEvery : null;
    modifiers.shieldBashDamage = shieldBashLevel > 0 ? shieldBashDamage : 0;
    modifiers.shieldBashBottomDamage = aftershock ? shieldBashBottomDamage : 0;
    modifiers.shieldBashRows = shieldBashLevel > 0
      ? aftershock
        ? shieldBashAftershockRows
        : shieldBashRows
      : 0;
    modifiers.stickyHoldDamageStep = chargedHold ? 1 : 0;
    modifiers.stickyHoldMaxBonus = chargedHold ? stickyHoldMaxBonus : 0;
    modifiers.giantBallCrushDamage = crush ? giantBallCrushDamage * giantBall : 0;
    modifiers.conductorChainFactor = conductor
      ? conductorChainBase + conductorChainStep * Math.max(0, laserLevel - 1)
      : 0;
    modifiers.ballSpeedMultiplier = 1;
    modifiers.scoreMultiplier = 1;

    return modifiers;
  }

  private pickDistinct(
    pool: readonly PerkDefinition[],
    count: number,
  ): PerkDefinition[] {
    const remaining = [...pool];
    const picked: PerkDefinition[] = [];
    while (picked.length < count && remaining.length > 0) {
      const index = Math.floor(this.rng() * remaining.length);
      const [definition] = remaining.splice(index, 1);
      if (definition) picked.push(definition);
    }
    return picked;
  }
}

function toPerkState(
  definition: PerkDefinition,
  level: number,
  modName?: string,
): PerkState {
  return {
    id: definition.id,
    name: definition.name,
    level,
    maxLevel: definition.maxLevel,
    ...(modName ? { modName } : {}),
  };
}
