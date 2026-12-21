/**
 * Shared contracts frozen at the end of M0.
 *
 * Gameplay must never branch on platform identity. All platform access goes
 * through PlatformService, and all persistent data is a string handled by the
 * StorageService (the Bridge receives arrays of equal length).
 */

export type Unsubscribe = () => void;

export type PlatformSource =
  | 'bridge'
  | 'fallback'
  | 'crazygames'
  | 'yandex'
  | 'y8'
  | 'lagged';
export type StorageKind = 'bridge' | 'memory';

export interface StorageService {
  /** Returns one value per requested key; missing keys are `null`. */
  get(keys: readonly string[]): Promise<(string | null)[]>;
  /** Keys and values must have the same length. */
  set(keys: readonly string[], values: readonly string[]): Promise<void>;
  delete(keys: readonly string[]): Promise<void>;
}

export type InterstitialResult = 'shown' | 'skipped' | 'failed';
export type RewardedResult = 'rewarded' | 'closed' | 'failed' | 'skipped';

/** UI state emitted while a results or mid-run ad is requested/finished. */
export type AdState = 'requested' | 'finished';

export interface AdsService {
  readonly isInterstitialSupported: boolean;
  readonly isRewardedSupported: boolean;
  showInterstitial(placement: string): Promise<InterstitialResult>;
  showRewarded(placement: string): Promise<RewardedResult>;
}

export type PlatformMessage =
  | 'game_ready'
  | 'level_started'
  | 'level_paused'
  | 'level_resumed'
  | 'level_completed'
  | 'level_failed';

export interface PlatformMessagePayload {
  world?: string | number;
  level?: string | number;
  [key: string]: string | number | undefined;
}

export interface PlatformDiagnostics {
  readonly source: PlatformSource;
  readonly storageKind: StorageKind;
  readonly bridgeVersion: string | null;
  readonly initDurationMs: number | null;
}

export interface PlatformService {
  /** Bridge platform id (`mock`, `playgama`, `crazy_games`, ...). */
  readonly id: string;
  /** Language reported by the platform; UI strings stay English in the MVP. */
  readonly language: string;
  readonly isAudioEnabled: boolean;
  readonly isPaused: boolean;
  readonly storage: StorageService;
  readonly ads: AdsService;
  readonly diagnostics: PlatformDiagnostics;

  sendMessage(message: PlatformMessage, payload?: PlatformMessagePayload): Promise<void>;
  onPauseChanged(listener: (paused: boolean) => void): Unsubscribe;
  onAudioChanged(listener: (enabled: boolean) => void): Unsubscribe;
}

export interface PhaseStats {
  bestTimeMs: number | null;
  bestScore: number | null;
  attempts: number;
  clears: number;
  bestLevel: number;
}

/** Persisted Endless-mode statistics. */
export interface EndlessStats {
  bestWave: number;
  bestScore: number;
  runs: number;
}

/**
 * Persisted meta progression. `unlocks` stores generic content ids: perk
 * unlocks and perk mods bought in the Workshop. Save v3 keeps this shape.
 */
export interface MetaProgress {
  sparks: number;
  unlocks: string[];
}

/** Per-source Sparks actually added to the run total, after the cap. */
export interface SparksBreakdown {
  waves: number;
  bosses: number;
  clear: number;
  firstClear: number;
  combo: number;
}

/** Source of a live Sparks award during a run. */
export type SparksReason = 'wave' | 'boss' | 'clear' | 'firstClear' | 'combo';

/** Legacy v1 save, kept so `parseSave` can migrate existing players. */
export interface SaveV1 {
  version: 1;
  /** 0 = tutorial only; 1..6 = campaign phases unlocked. */
  unlockedPhase: number;
  phases: Record<string, PhaseStats>;
  endless: EndlessStats;
  /** True once phase 6 has been cleared; unlocks Endless mode. */
  campaignComplete: boolean;
  updatedAt: number;
}

/** Persisted save (v3). Active runs are intentionally not saved. */
export interface SaveV3 {
  version: 3;
  /** 0 = tutorial only; 1..18 = global campaign phase unlocked. */
  unlockedPhase: number;
  phases: Record<string, PhaseStats>;
  endless: EndlessStats;
  /** True once world I phase 6 has been cleared; unlocks Endless mode. */
  campaignComplete: boolean;
  meta: MetaProgress;
  updatedAt: number;
}

/** Legacy v2 shape kept so `parseSave` can migrate existing players. */
export interface SaveV2 {
  version: 2;
  unlockedPhase: number;
  phases: Record<string, PhaseStats>;
  endless: EndlessStats;
  campaignComplete: boolean;
  meta: MetaProgress;
  updatedAt: number;
}

/** One node in the Workshop tree: a perk (root) or one of its mods (child). */
export interface WorkshopNodeView {
  id: string;
  kind: 'perk' | 'mod';
  name: string;
  description: string;
  cost: number;
  tier: number;
  /** Mods only: the perk this node belongs to. */
  parentId?: string;
  /** Mods only: display name of the parent perk. */
  parentName?: string;
  /** Mods with a single-level parent show a fixed magnitude. */
  fixed: boolean;
  owned: boolean;
  affordable: boolean;
  /** False when a mod's parent perk is still locked. */
  available: boolean;
  children: readonly WorkshopNodeView[];
}

/** Read-only meta progression state consumed by the Workshop UI. */
export interface MetaState {
  sparks: number;
  nodes: readonly WorkshopNodeView[];
  perksUnlocked: number;
  perksTotal: number;
  modsUnlocked: number;
  modsTotal: number;
}

export type MetaPurchaseError =
  | 'unknown'
  | 'owned'
  | 'insufficient'
  | 'requires';

export interface MetaPurchaseResult {
  ok: boolean;
  error?: MetaPurchaseError;
  meta: MetaState;
}

export interface SettingsV1 {
  version: 1;
  /** Sound effects. */
  sound: boolean;
  /** Ambient music loop, independent from SFX. */
  music: boolean;
  /** Camera shake feedback. */
  screenShake: boolean;
}

export interface SaveSnapshot {
  save: SaveV3;
  settings: SettingsV1;
  /** Runtime-only: the save was migrated on load and should be persisted. */
  migrated?: boolean;
}

/** Persistence boundary used by the M3 game; backed by PlatformService storage. */
export interface SaveRepository {
  load(): Promise<SaveSnapshot>;
  save(save: SaveV3): Promise<void>;
  saveSettings(settings: SettingsV1): Promise<void>;
  reset(): Promise<void>;
}

/** Derived modifier values consumed by gameplay. Base tuning is never mutated. */
export interface RunModifiers {
  paddleWidthMultiplier: number;
  ballRadiusMultiplier: number;
  /**
   * Radians per second each ball turns toward the last remaining block.
   * 0 disables the assist; the tutorial enables it and a future perk may too.
   */
  lastBlockMagnetTurnRate: number;
  ballDamage: number;
  xpMultiplier: number;
  maxBalls: number;
  /** Milliseconds between automatic turret shots; null when not acquired. */
  turretInterval: number | null;
  stickyPaddle: boolean;
  /** Laser cooldown in milliseconds; null when not acquired. */
  laserCooldown: number | null;
  /** Prism Laser level (0–3): damage per beam and extra targets scale with it. */
  laserLevel: number;
  safetyNetCharges: number;
  explosiveEvery: number | null;
  /** Number of extra Multiball slots that can respawn after a loss. */
  multiballLevel: number;
  /** Foresight: draw a short dotted prediction ahead of each ball. */
  trajectoryGuide: boolean;
  /** Critical strike chance in [0, 1]. */
  critChance: number;
  /** Damage multiplier applied on a critical hit. */
  critMultiplier: number;
  /** Extra laser targets granted by perks. */
  laserTargetBonus: number;
  /** Multiplier applied to the laser beam width. */
  laserWidthMultiplier: number;
  /** Multiplier applied to the laser cooldown (lower is faster). */
  laserCooldownMultiplier: number;
  /** Remaining Second Chance revives for the run. */
  reviveCharges: number;
  /** Balls spawned by each Second Chance revive. */
  reviveBalls: number;
  /** Blocks destroyed between Bombardier charges; null when not acquired. */
  bombardierEvery: number | null;
  /** Bombardier blast damage at the center and in the ring. */
  bombardierCenterDamage: number;
  bombardierRingDamage: number;
  /** Blocks destroyed between Boss Slayer charges; null when not acquired. */
  bossSlayerEvery: number | null;
  /** Boss Slayer bonus damage per consumed charge. */
  bossSlayerDamage: number;
  /** Safety Net mod: bonus damage and hits on the safety ball. */
  safetyNetBounceBonus: number;
  safetyNetBounceHits: number;
  /** Wide Paddle mod: bonus damage when the paddle is moving. */
  paddleChargeBonus: number;
  /** Minimum paddle speed that arms Charged Guard. */
  paddleChargeSpeed: number;
  /** Foresight mod: bonus damage on the marked block. */
  foresightMarkBonus: number;
  /** Multiball mod: faster lost-ball respawn in milliseconds; null when off. */
  multiballRelayMs: number | null;
  /** Quick Study mod: XP fraction gained per level-up and its cap. */
  quickStudyCompoundStep: number;
  quickStudyCompoundCap: number;
  /** Arcane Turret mod: aim at the lowest ball and refund cooldown on kills. */
  turretFocus: boolean;
  turretFocusRefund: number;
  /** Critical Strike mod: splash damage to one orthogonal neighbour. */
  critShatterDamage: number;
  /** Explosive Core mod: use the wider 3x3 blast. */
  explosiveCoreWide: boolean;
  /** Sticky Paddle mod: damage per 400 ms held and its cap. */
  stickyHoldDamageStep: number;
  stickyHoldMaxBonus: number;
  /** Giant Ball mod: splash damage to orthogonal neighbours on a kill. */
  giantBallCrushDamage: number;
  /** Overkill mod: also splash the diagonal crown. */
  overkillDeepCut: boolean;
  /** Overkill mod: diagonal splash damage. */
  overkillDeepCutDamage: number;
  /** Hot Streak: consecutive block hits required to trigger; 0 when not acquired. */
  hotStreakHits: number;
  /** Hot Streak: bonus ball damage while the buff is active. */
  hotStreakDamage: number;
  /** Hot Streak: buff duration in milliseconds. */
  hotStreakDurationMs: number;
  /** Overkill: maximum damage splashed to adjacent blocks; 0 when not acquired. */
  overkillMaxSplash: number;
  /** Shield Bash: paddle hits between shockwaves; null when not acquired. */
  shieldBashEvery: number | null;
  /** Shield Bash: shockwave damage. */
  shieldBashDamage: number;
  /** Shield Bash mod: extra damage on the bottom row (0 when off). */
  shieldBashBottomDamage: number;
  /** Shield Bash: number of bottom rows hit by the shockwave. */
  shieldBashRows: number;
  /** Conductor: fraction of laser level added as chain damage; 0 when not acquired. */
  conductorChainFactor: number;
  /** Extra damage against bosses. */
  bossDamageBonus: number;
  /** Multiplier applied to the base ball speed. */
  ballSpeedMultiplier: number;
  /** Global score multiplier. */
  scoreMultiplier: number;
}

// ---------------------------------------------------------------------------
// M1 — playable core contracts
// ---------------------------------------------------------------------------

/** Runtime phase of the run. */
export type HudPhase =
  | 'menu'
  | 'playing'
  | 'paused'
  | 'levelup'
  | 'tutorial'
  | 'cleared'
  | 'revive-offer'
  | 'run-complete'
  | 'defeat';

export type PerkKind = 'repeatable' | 'unique';

/** Catalog entry shown by the debug force-perk control. */
export interface PerkSummary {
  id: string;
  name: string;
  description: string;
  maxLevel: number;
  kind: PerkKind;
}

/** One of the three cards presented at level up. */
export interface PerkOffer extends PerkSummary {
  currentLevel: number;
  nextLevel: number;
}

/** An acquired perk, used by the HUD. */
export interface PerkState {
  id: string;
  name: string;
  level: number;
  maxLevel: number;
  /** Active evolution mod name, when this perk has one. */
  modName?: string;
}

/** One evolution choice offered alongside the three normal cards. */
export interface EvolutionOffer {
  id: string;
  name: string;
  description: string;
  parentId: string;
  parentName: string;
  parentLevel: number;
  tier: number;
  /** True when the parent perk is unique and the mod has a fixed value. */
  fixed: boolean;
}

export interface LaserHudState {
  acquired: boolean;
  ready: boolean;
  cooldownMs: number;
  remainingMs: number;
  /** Why the laser cannot fire, when blocked. */
  blocked?: 'stuck' | 'rule' | null;
}

/** Read-only phase card data for the phase select screen. */
export interface PhaseSelectInfo {
  id: string;
  name: string;
  /** Global ordinal: 0 tutorial, 1..18 campaign. */
  index: number;
  /** World id (`w1`, `w2`, `w3`). */
  worldId: string;
  worldIndex: number;
  worldName: string;
  worldNumeral: string;
  worldAccent: string;
  /** 1-based phase position inside its world; 0 for the tutorial. */
  worldPhaseIndex: number;
  worldPhaseCount: number;
  /** True for the last phase of a world. */
  isWorldFinal: boolean;
  /** True when the whole world is unlocked for this save. */
  worldUnlocked: boolean;
  /** True when the world's final phase has a recorded clear. */
  worldCleared: boolean;
  /** True for the tutorial phase that gates the campaign on a fresh save. */
  tutorial: boolean;
  unlocked: boolean;
  bestTimeMs: number | null;
  bestScore: number | null;
  attempts: number;
  clears: number;
  /** Short flavour line used by the new campaign screen. */
  tagline: string;
  /** Theme id used for the card art (`crystal`, `ruins`, ...). */
  themeId: string;
  /** CSS hex accent for the card. */
  accent: string;
  /** Human-readable content highlights, e.g. `Moving blocks`, `Boss: ...`. */
  features: readonly string[];
  /** Boss name for phases 4-6; null otherwise. */
  bossName: string | null;
  /** Number of waves in the phase. */
  waves: number;
  /** Wave names in order; used by the debug wave chooser. */
  waveNames?: readonly string[];
}

/** Epilogue and rank shown on the results screen. */
export interface EndingSummary {
  id: string;
  title: string;
  body: string;
  rank: 'S' | 'A' | 'B';
}

/** Final summary shown after a phase victory or defeat. */
export interface PhaseResult {
  phaseId: string;
  phaseName: string;
  phaseIndex: number;
  phaseCount: number;
  worldId?: string;
  worldName?: string;
  worldNumeral?: string;
  worldPhaseIndex?: number;
  worldPhaseCount?: number;
  isWorldFinal?: boolean;
  /** True when the result belongs to the tutorial phase. */
  tutorial?: boolean;
  victory: boolean;
  score: number;
  timeMs: number;
  level: number;
  perks: readonly PerkState[];
  bestScore: number | null;
  bestTimeMs: number | null;
  nextPhaseId: string | null;
  /** Epilogue/rank for boss and campaign endings; null when none. */
  ending?: EndingSummary | null;
  /** True when the result belongs to an Endless run. */
  endless?: boolean;
  /** Wave reached in the finished Endless run. */
  waveReached?: number;
  /** Best wave after recording the result. */
  bestWave?: number;
  /** Sparks awarded by this finished run. */
  sparksEarned?: number;
  /** Per-source Sparks actually added by this run, after the cap. */
  sparksBreakdown?: SparksBreakdown;
  /** Persisted Sparks after applying this result. */
  sparksTotal?: number;
}

/** Contextual tutorial coach marks shown only during the tutorial phase. */
export type TutorialStep = 'move' | 'specials';

export type TutorialPosition = 'bottom' | 'top' | 'center';

export interface TutorialState {
  step: TutorialStep;
  /** 1-based position in the tutorial steps. */
  stepIndex: number;
  stepCount: number;
  canSkip: boolean;
  /** Where the coach card is anchored; the game is paused while it is open. */
  position: TutorialPosition;
}

/** Minimal state required by the DOM HUD. Emitted only when it changes. */
export interface HudSnapshot {
  phase: HudPhase;
  phaseId: string;
  phaseName: string;
  phaseIndex: number;
  phaseCount: number;
  worldId?: string;
  worldName?: string;
  worldNumeral?: string;
  worldPhaseIndex?: number;
  worldPhaseCount?: number;
  isWorldFinal?: boolean;
  worldCleared?: boolean;
  waveId: string;
  waveName: string;
  /** 1-based index within the current phase. */
  waveIndex: number;
  waveCount: number;
  ballsActive: number;
  /** Milliseconds until a lost Multiball extra respawns; null when none. */
  ballRespawnMs: number | null;
  blocksRemaining: number;
  score: number;
  /** True while the ball is attached to the paddle waiting for launch. */
  ballStuck: boolean;
  level: number;
  xp: number;
  xpToNext: number;
  perks: readonly PerkState[];
  /** Null until Prism Laser is acquired. */
  laser: LaserHudState | null;
  seed: number;
  elapsedMs: number;
  bestScore: number | null;
  bestTimeMs: number | null;
  soundEnabled: boolean;
  musicEnabled: boolean;
  screenShakeEnabled: boolean;
  /** True once the campaign has been cleared at least once. */
  campaignComplete: boolean;
  /** Endless unlocks only after the campaign is complete. */
  endlessUnlocked: boolean;
  /** Persisted Sparks available in the Workshop. */
  sparks?: number;
  /** Sparks earned so far in the active run, before persistence. */
  runSparks?: number;
  /** Perks available to this save (starters plus bought unlocks). */
  perksUnlocked?: number;
  /** Total perks in the fixed catalog. */
  perksTotal?: number;
  /** Perk mods owned in this save. */
  modsUnlocked?: number;
  /** Total perk mods in the fixed catalog. */
  modsTotal?: number;
  /** True when at least one locked perk can be bought with the current Sparks. */
  workshopReady?: boolean;
  /** Non-null only while the results screen is open. */
  result: PhaseResult | null;
  /** True while the active phase is the tutorial. */
  isTutorial?: boolean;
  /** Contextual coach marks for the tutorial phase; null outside it. */
  tutorial?: TutorialState | null;
  /** Boss health for the current wave; optional until integrated. */
  boss?: { name: string; hp: number; maxHp: number; phase: number } | null;
  /** Boss Slayer mod progress; null when the mod is not active. */
  bossSlayer?: {
    armed: boolean;
    progress: number;
    every: number;
    damage: number;
  } | null;
  /** Active wave challenge; optional until integrated. */
  rule?: {
    kind: 'timeLimit' | 'noLaser' | 'noMultiball' | 'gust';
    remainingMs: number | null;
  } | null;
  /** Secondary active rule for waves that combine two challenges. */
  extraRule?: {
    kind: 'timeLimit' | 'noLaser' | 'noMultiball' | 'gust';
    remainingMs: number | null;
  } | null;
  /** Multiplier block buff; optional until integrated. */
  multiplier?: { xpFactor: number; scoreFactor: number; remainingMs: number } | null;
  /** Consecutive-block combo; optional until integrated. */
  combo?: { count: number; multiplier: number } | null;
  /** Wave intro text; optional until integrated. */
  waveIntro?: string | null;
  /** True when the one-per-run rewarded revive offer was already shown. */
  adReviveUsed?: boolean;
  /** True while the active run is Endless mode. */
  endless?: boolean;
  /** Persisted best wave for the HUD. */
  endlessBestWave?: number;
  /** Persisted best score for the HUD. */
  endlessBestScore?: number;
}

/** Result of one XP grant, including overflow and queued level ups. */
export interface XpGain {
  baseAmount: number;
  gained: number;
  level: number;
  xp: number;
  xpToNext: number;
  levelsGained: number;
  pendingLevelUps: number;
}

/** Result of choosing or force-granting a perk or evolution mod. */
export interface PerkChoice {
  perk: PerkState;
  /** Set when the choice was an evolution mod. */
  mod?: EvolutionOffer;
  modifiers: RunModifiers;
  pendingLevelUps: number;
  /** Extra balls to spawn when gameplay resumes (Multiball / Second Wind). */
  spawnedBalls: number;
}

/** Optional per-run progression tuning. */
export interface RunStartOptions {
  /**
   * XP required for the first level. The tutorial uses a shorter bar so the
   * first perk arrives after a few blocks; campaign and Endless omit it.
   */
  readonly firstLevelXp?: number;
  /** Multiplier applied on top of every paddle-width perk. */
  readonly paddleWidthMultiplier?: number;
  /** Radians per second the ball turns toward the last remaining block. */
  readonly lastBlockMagnetTurnRate?: number;
  /** Perk mods owned in the meta; they still need to be chosen in-run. */
  readonly unlockedModIds?: Iterable<string>;
}

/**
 * Pure progression contract implemented by S2. The game owns when XP is
 * granted and when the level-up overlay is shown; this service owns the curve,
 * offers, choices and derived modifiers.
 */
export interface ProgressionService {
  readonly seed: number;
  readonly level: number;
  readonly xp: number;
  readonly xpToNext: number;
  readonly pendingLevelUps: number;
  readonly modifiers: RunModifiers;
  readonly perks: readonly PerkState[];

  startRun(
    seed: number,
    unlockedPerkIds?: Iterable<string>,
    options?: RunStartOptions,
  ): void;
  reset(): void;
  /** Applies the Quick Study multiplier and queues level ups. */
  addXp(baseAmount: number): XpGain;
  /** Generates the next three-card offer; call only when pendingLevelUps > 0. */
  takeOffers(): readonly PerkOffer[];
  /** Eligible evolution mods for the current level-up, in stable order. */
  takeEvolutionOffers(): readonly EvolutionOffer[];
  choosePerk(perkId: string): PerkChoice;
  /** Chooses an evolution mod and consumes the level-up. */
  chooseEvolution(modId: string): PerkChoice;
  /** Debug-only: grants one level without consuming a queued level up. */
  grantPerk(perkId: string): PerkChoice;
  /** Debug-only: activates a mod without consuming a queued level up. */
  grantMod(modId: string): PerkChoice;
  getCatalog(): readonly PerkSummary[];
}

/** Mutable feel values exposed by the ?debug=1 panel. */
export interface SimTuning {
  /** Multiplier applied to the wave base speed. 1 = normal. */
  ballSpeedScale: number;
  paddleWidth: number;
  paddleMaxSpeed: number;
  ballRadius: number;
  paddleMaxAngleDeg: number;
  fixedStepHz: number;
}

export interface TestWaveInfo {
  id: string;
  name: string;
}

/**
 * Commands the DOM UI may send to the game. Implemented by BlockBreakerGame.
 * The UI never mutates simulation state directly.
 */
export interface GameCommands {
  /** Starts the run at the selected test wave, or wave 1. */
  startRun(): void;
  /** Starts a fresh Endless run at wave 1. */
  startEndless(): void;
  /** Returns the persisted Endless statistics. */
  getEndlessStats(): EndlessStats;
  /** Returns the persisted Sparks and perk unlock state for the Workshop. */
  getMetaState(): MetaState;
  /** Buys one perk unlock with Sparks and persists it on success. */
  purchasePerkUnlock(id: string): MetaPurchaseResult;
  pause(): void;
  resume(): void;
  togglePause(): void;
  /** Restarts the current wave with a fresh paddle/ball state. */
  restartWave(): void;
  /** Debug-only: advances to the next wave, finishing the phase on the last. */
  debugNextWave(): void;
  /** Restarts the whole run from wave 1 with reset XP/perks. */
  restartRun(): void;
  /** Advances from a cleared wave to the next one. */
  nextWave(): void;
  /**
   * Selects a provisional starting wave and resets to the menu with it
   * loaded. The caller starts the run with startRun().
   */
  setTestWave(waveId: string): void;
  getTestWaves(): readonly TestWaveInfo[];
  getHudState(): HudSnapshot;
  /** Chooses a card from the current level-up offer. */
  choosePerk(perkId: string): void;
  /** Chooses an evolution mod from the current level-up offer. */
  chooseEvolution(modId: string): void;
  fireLaser(): void;
  getPerkCatalog(): readonly PerkSummary[];
  getTuning(): SimTuning;
  /** Applies and clamps the provided values, then emits tuning:changed. */
  setTuning(patch: Partial<SimTuning>): void;
  resetTuning(): void;
  /** Debug-only: adds one ball, respecting the 8-ball cap. */
  spawnBall(): void;
  /** Debug-only: fires one projectile for collision/feel testing. */
  fireTestProjectile(): void;
  /** Debug-only: grants one perk level and applies its effect immediately. */
  debugGrantPerk(perkId: string): void;
  /** Debug-only: grants XP, triggering queued level ups. */
  debugAddXp(amount: number): void;
  /** Debug-only: adds Sparks to the persisted meta progression. */
  debugAddSparks(amount: number): void;
  /** Debug-only: awards Sparks to the active run and refreshes the HUD. */
  debugAwardRunSparks(amount: number, reason: SparksReason): void;
  /** Debug-only: ends the current run in defeat immediately. */
  debugDefeat(): void;
  /** Debug-only: ends the current phase in victory immediately. */
  debugVictory(): void;

  // M3 — phases, save and results
  /** Starts a specific content phase, optionally at a debug wave index. */
  startPhase(phaseId: string, startWaveIndex?: number): void;
  /** Acknowledges the open tutorial coach mark and resumes/advances it. */
  acknowledgeTutorial(): void;
  /** Completes the tutorial immediately and unlocks level 1. */
  skipTutorial(): void;
  /** Retries the current phase from wave 1 (results screen). */
  restartPhase(): void;
  /** Moves from a victory result to the next unlocked phase. */
  nextPhase(): void;
  /** Returns to the menu/phase selection state. */
  returnToMenu(): void;
  /** Accepts the one-per-run rewarded ad revive offer on defeat. */
  acceptAdRevive(): void;
  /** Declines the rewarded ad revive offer and finishes the run. */
  declineAdRevive(): void;
  getPhaseSelectInfo(): readonly PhaseSelectInfo[];
  setSound(enabled: boolean): void;
  /** Toggles the ambient music loop without touching SFX. */
  setMusic(enabled: boolean): void;
  /** Toggles camera shake feedback. */
  setScreenShake(enabled: boolean): void;
  /** Debug-only: clears the persisted save and resets unlock progress. */
  resetSave(): Promise<void>;
}
