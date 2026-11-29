import type { RunModifiers, SimTuning } from '../game/contracts';

/**
 * Frozen M0 tuning defaults.
 *
 * These are the starting values from the implementation plan (§3). Gameplay
 * code must read them from here rather than hardcoding numbers. Values are
 * adjusted only at a gate, with the change recorded.
 */
export const GAME_CONFIG = {
  logicalWidth: 720,
  worldHeight: {
    min: 1280,
    max: 1440,
  },
  fixedStepHz: 120,
  maxStepsPerFrame: 5,

  paddle: {
    width: 100,
    height: 18,
    maxSpeed: 2808,
  },

  ball: {
    radius: 9,
    baseSpeed: 520,
    speedPerWave: 40,
    /** Authored campaign cap; per-world limits live in `content/worlds.ts`. */
    maxSpeed: 780,
    /** Absolute in-run cap for rails and other speed boosts. */
    hardMaxSpeed: 1100,
    maxBalls: 8,
    /** Long cooldown before a lost Multiball extra respawns. */
    respawnMs: 10_000,
  },

  stage: {
    /** Desktop shell never grows wider than this. */
    maxWidthPx: 540,
    /** 9:16 — shortest accepted portrait aspect. */
    minAspect: 9 / 16,
    /** 1:2 — tallest accepted portrait aspect. */
    maxAspect: 1 / 2,
  },

  boot: {
    bridgeInitTimeoutMs: 10_000,
    storageTimeoutMs: 3_000,
  },

  storage: {
    saveKey: 'bb.save',
    settingsKey: 'bb.settings',
  },

  progression: {
    baseXpToNext: 20,
    xpStepPerLevel: 10,
    /** Global -35% tuning applied to the XP curve at the G4 review. */
    xpCurveMultiplier: 0.65,
    /** Extra first-level discount so the first perk arrives quickly. */
    firstLevelXpFactor: 0.6,
    /**
     * Tutorial-only first level threshold. Four 1 HP blocks are enough for
     * three kills (75%) to fill the bar and teach the perk choice.
     */
    tutorialFirstLevelXp: 3,
  },

  /** First-run assists. They are run modifiers so a future perk can reuse them. */
  tutorial: {
    /** Training wheels: the tutorial paddle is twice the campaign width. */
    paddleWidthMultiplier: 2,
    /** Radians per second the ball turns toward the last block. */
    lastBlockMagnetTurnRate: 3.5,
    /**
     * Turn-rate ceiling as the ball closes in on the last block. A fixed rate
     * lets a fast ball orbit forever at its natural turning radius.
     */
    lastBlockMagnetMaxTurnRate: 20,
  },

  perks: {
    widePaddleStep: 0.12,
    /** Giant Ball is deliberately chunky: two levels nearly double the radius. */
    giantBallStep: 0.4,
    quickStudyStep: 0.2,
    turretBaseMs: 3200,
    turretStepMs: 400,
    turretMinMs: 1200,
    laserCooldownMs: 8000,
    laserDamage: 1,
    laserTargetsBase: 3,
    laserTargetsPerLevel: 1,
    foresightLookAheadMs: 400,
    stickyHoldMs: 2500,
    safetyCharges: 1,
    explosiveEvery: 8,
    fallbackXpStep: 0.1,
    critChanceStep: 0.08,
    critMultiplier: 2,
    laserWidthStep: 0.1,
    laserCooldownStep: 0.1,
    reviveCharges: 1,
    reviveBalls: 1,
    secondChanceBalls: 3,
    safetyNetBounceBonus: 2,
    safetyNetBounceHits: 3,
    paddleChargeSpeed: 80,
    foresightMarkBonus: 1,
    multiballRelayMs: 2500,
    quickStudyCompoundStep: 0.02,
    quickStudyCompoundCap: 0.3,
    turretFocusRefund: 0.1,
    critShatterDamage: 1,
    explosiveCoreWideCenterDamage: 2,
    explosiveCoreWideRingDamage: 1,
    stickyHoldStepMs: 400,
    stickyHoldMaxBonus: 4,
    giantBallCrushDamage: 1,
    bombardierEvery: 12,
    bombardierCenterDamage: 2,
    bombardierRingDamage: 1,
    bombardierFuseEvery: 8,
    bombardierFuseRingBonus: 1,
    bossSlayerEvery: 10,
    bossSlayerDamage: 3,
    bossSlayerMaxCharges: 2,
    hotStreakHits: 5,
    hotStreakIgnitionHits: 3,
    hotStreakDamageStep: 1,
    hotStreakDurationMs: 3000,
    hotStreakIgnitionStepMs: 500,
    overkillMaxSplash: 2,
    overkillDeepCutDamage: 1,
    shieldBashEvery: 8,
    shieldBashDamage: 1,
    shieldBashRows: 2,
    shieldBashAftershockRows: 3,
    shieldBashBottomDamage: 2,
    conductorChainBase: 0.5,
    conductorChainStep: 0.1,
  },

  elements: {
    portalCooldownMs: 300,
    rotorMaxStepPx: 8,
    regenEveryMs: 3500,
    generatorEveryMs: 5000,
    generatorMaxSpawns: 3,
    movingRangeCells: 0.22,
    movingPeriodMs: 2400,
    multiplierDurationMs: 6000,
    multiplierXpFactor: 2,
    multiplierScoreFactor: 2,
    bossCorrosionStacks: 3,
    bossCorrosionStep: 0.06,
    phasedArmoredMs: 2200,
    phasedExposedMs: 1800,
    platedToolReduction: 1,
    splittingSpawns: 2,
    beltDegPer100Ms: 18,
    railAcceleration: 900,
    gustStrength: 140,
    gustPeriodMs: 11_000,
  },

  debug: {
    sampleMs: 500,
  },
} as const;

export const FIXED_STEP_SECONDS = 1 / GAME_CONFIG.fixedStepHz;

/** Neutral modifiers used before any perk is acquired. */
export const BASE_RUN_MODIFIERS: RunModifiers = {
  paddleWidthMultiplier: 1,
  ballRadiusMultiplier: 1,
  lastBlockMagnetTurnRate: 0,
  ballDamage: 1,
  xpMultiplier: 1,
  maxBalls: GAME_CONFIG.ball.maxBalls,
  turretInterval: null,
  stickyPaddle: false,
  laserCooldown: null,
  laserLevel: 0,
  safetyNetCharges: 0,
  explosiveEvery: null,
  multiballLevel: 0,
  trajectoryGuide: false,
  critChance: 0,
  critMultiplier: GAME_CONFIG.perks.critMultiplier,
  laserTargetBonus: 0,
  laserWidthMultiplier: 1,
  laserCooldownMultiplier: 1,
  reviveCharges: 0,
  reviveBalls: 1,
  bombardierEvery: null,
  bombardierCenterDamage: GAME_CONFIG.perks.bombardierCenterDamage,
  bombardierRingDamage: GAME_CONFIG.perks.bombardierRingDamage,
  bossSlayerEvery: null,
  bossSlayerDamage: GAME_CONFIG.perks.bossSlayerDamage,
  safetyNetBounceBonus: 0,
  safetyNetBounceHits: 0,
  paddleChargeBonus: 0,
  paddleChargeSpeed: GAME_CONFIG.perks.paddleChargeSpeed,
  foresightMarkBonus: 0,
  multiballRelayMs: null,
  quickStudyCompoundStep: 0,
  quickStudyCompoundCap: 0,
  turretFocus: false,
  turretFocusRefund: 0,
  critShatterDamage: 0,
  explosiveCoreWide: false,
  stickyHoldDamageStep: 0,
  stickyHoldMaxBonus: 0,
  giantBallCrushDamage: 0,
  overkillDeepCut: false,
  overkillDeepCutDamage: GAME_CONFIG.perks.overkillDeepCutDamage,
  hotStreakHits: 0,
  hotStreakDamage: 0,
  hotStreakDurationMs: 0,
  overkillMaxSplash: 0,
  shieldBashEvery: null,
  shieldBashDamage: 0,
  shieldBashBottomDamage: 0,
  shieldBashRows: 0,
  conductorChainFactor: 0,
  bossDamageBonus: 0,
  ballSpeedMultiplier: 1,
  scoreMultiplier: 1,
};

/** M1 default feel values; the debug panel starts from these. */
export const SIM_TUNING_DEFAULTS: SimTuning = {
  ballSpeedScale: 1,
  paddleWidth: GAME_CONFIG.paddle.width,
  paddleMaxSpeed: GAME_CONFIG.paddle.maxSpeed,
  ballRadius: GAME_CONFIG.ball.radius,
  paddleMaxAngleDeg: 60,
  fixedStepHz: GAME_CONFIG.fixedStepHz,
};

/** Bounds used by the debug sliders. */
export const SIM_TUNING_LIMITS = {
  ballSpeedScale: { min: 0.5, max: 2, step: 0.05 },
  paddleWidth: { min: 80, max: 240, step: 2 },
  paddleMaxSpeed: { min: 800, max: 4000, step: 50 },
  ballRadius: { min: 5, max: 16, step: 0.5 },
  paddleMaxAngleDeg: { min: 30, max: 75, step: 1 },
  fixedStepHz: { min: 60, max: 240, step: 60 },
} as const;
