# Mobile HTML5 Platforms — Yandex Games, Y8, Lagged, Playgama + Clean

**Updated:** 2026-12-21
**Scope:** reusable, game-agnostic platform guide for mobile HTML5 builds:
Yandex Games, Y8, Lagged, Playgama (bridge) and clean/mock. Part 1 can be
reused by any game; Part 2 holds the specifics of the current game (Bricklike)
and is completed at the end of the migration.

Reading policy: this file is a living spec read **on demand, by section**. Open
only the portal section for the target you are building or debugging. Do not
read official docs during ordinary work; fetch them only when creating,
updating or debugging an adapter (§3). Part 2 is a skeleton until Onda 4.

---

# Part 1 — Generic platform guide

## 1. Principles & architecture

1. **Game decoupled from SDKs via one platform contract.** Gameplay never
   references `ysdk`, `y8`, `LaggedAPI` or `bridge` and never branches on
   platform identity. Everything goes through one contract. (Bricklike:
   `PlatformService` in `src/game/contracts.ts`; portal adapters in
   `src/platform/`.)
2. **Adapters per portal, selection at build time.** A single target key (env
   `BUILD_TARGET` or equivalent Vite mode) picks the boot module and bundle at
   resolve time; never `if (platform)` in gameplay and never rely on runtime
   SDK sniffing. (Bricklike: `BUILD_TARGET` + alias `@boot-target`, one boot
   module per target.)
3. **Ads never reject the Promise.** `showInterstitial` resolves to
   `shown | skipped | failed`; `showRewarded` resolves to
   `rewarded | closed | failed | skipped`. Every SDK call inside an adapter is
   wrapped in try/catch, unexpected thenable rejections are swallowed, and every
   request settles exactly once (`AdSettlement` pattern in
   `src/platform/adTiming.ts`).
4. **Ad timeouts are part of the contract.** Opening a creative: 15 s; once an
   interstitial is on screen: 90 s; once a rewarded is on screen: 180 s;
   rewarded grace after `closed` waiting for a late `rewarded`: 500 ms. A
   15–30 s creative must never resolve `failed` while it is still open.
5. **Single in-flight lock.** One ad at a time per adapter; a second request
   resolves `skipped`. One 60 s cooldown after any finished ad is owned by the
   **game**, not the SDK; it is the cross-type authority (the Bridge's own
   delay only covers interstitials).
6. **Audio and gameplay guards.** Before any ad, and on
   `visibilitychange`/`window.blur`, pause gameplay and mute 100% of audio;
   restore on close/error/focus. AudioContext unlocks on the first user
   gesture.
7. **Lifecycle.** Send `game_ready` once, as soon as the first interactive
   screen renders; mark real gameplay with start/stop messages on transitions
   (not on menus, level-up cards or pause overlays unless the portal defines it
   that way). SDKs without lifecycle events treat these as no-ops/debug trace.
8. **Storage.** `localStorage` is always wrapped in try/catch with an in-memory
   fallback; a blocked iframe must keep the game playable and expose an honest
   storage status/hint. Arrays of equal length for key/value writes.
9. **No external CDNs or requests.** Bundle fonts/libs/assets locally. The sole
   exception is the official `<script>` of the active target's SDK. Clean
   builds contain no portal runtime or SDK strings at all.
10. **Packaging rules.** Vite `base: './'`, relative paths, `index.html` at
    the ZIP root, no own fullscreen button, no external links. Load the SDK at
    runtime from the boot module; `index.html` stays clean (no injected portal
    tags). Mobile CSS basics: `user-select: none`, `touch-action: none`,
    `overflow: hidden`, `contextmenu` blocked; gameplay must also be
    comfortable with mouse/desktop.
11. **Boot never hangs.** SDK load and init run under a timeout (10 s default);
    any missing script, missing env ID, timeout or init failure degrades to the
    fallback adapter (game playable, in-memory storage, no ads).

### Contract surface (shape)

| Area | Contract | Notes |
|---|---|---|
| Identity/lang | `id`, `language` | Language from portal env when available, else `navigator.language`. |
| Lifecycle | `sendMessage(game_ready, ...)` | Start/stop mapped per portal; no-op for SDKs without events. |
| Ads | `ads.showInterstitial(placement)`, `ads.showRewarded(placement)` | Typed results, never reject; `isInterstitialSupported` / `isRewardedSupported` live from SDK. |
| Storage | `storage.get/set/delete` | Portal storage or `localStorage` with try/catch; memory fallback. |
| Pause/audio | `onPauseChanged`, `onAudioChanged` | Visibility/blur/focus for SDKs without events. |
| Diagnostics | `diagnostics` | `source`, `storageKind`, `initDurationMs`; boot result adds honest storage label. |

### Ad result semantics (canonical mapping)

| Portal event/status | Interstitial | Rewarded |
|---|---|---|
| Completed with ad shown | `shown` | `rewarded` (only on explicit reward) |
| Dismissed/closed early | `skipped` | `closed` (no reward) |
| No ad available / capped / not ready / ignored | `skipped` | `skipped` |
| Error, API missing, timeout, init failure | `failed` | `failed` |

---

## 2. Per-portal sections

### 2.1 Yandex Games (P1)

#### Script & init
- SDK script is **relative** and served by the Yandex host:
  `<script src="./sdk.js">`. Never vendor a local copy and never point at an
  external CDN.
- Boot injects the script at runtime, waits for `window.YaGames` under timeout,
  then calls `YaGames.init()` under timeout.
- ID/env vars: none. Test with `&debug-mode=16` in the game URL.

#### Lifecycle
- `game_ready` → `ysdk.features.LoadingAPI.ready()`.
- Start of real gameplay (`level_started` / `level_resumed`) →
  `ysdk.features.GameplayAPI.start()`.
- Pause, completion or failure (`level_paused`, `level_completed`,
  `level_failed`) → `ysdk.features.GameplayAPI.stop()`.
- All calls wrapped in try/catch; never block the game.

#### Ads
- Interstitial: `adv.showFullscreenAdv({ callbacks })`.
  - `onOpen` extends timeout to 90 s.
  - `onClose(true)` → `shown`; `onClose(false)` → `skipped`.
  - `onError` → `failed`.
- Rewarded: `adv.showRewardedVideo({ callbacks })`.
  - `onOpen` extends timeout to 180 s.
  - `onRewarded` → `rewarded`.
  - `onClose(true)` with no reward → `closed` after the 500 ms grace window
    (in case `onRewarded` fires late).
  - `onClose(false)` → `skipped` (after grace).
  - `onError` → `failed`.
- Audited nuance: `onClose` can also fire **after** an error. First callback
  wins in `AdSettlement`, so a late `onClose` cannot overwrite `failed`;
  choosing `skipped` vs `failed` in that race is non-blocking for the game.

#### Moderation & pitfalls
- Language via `ysdk.environment.i18n.lang` with fallback to
  `navigator.language`.
- Storage: `localStorage` with try/catch + memory fallback (`BrowserStorage`).
- SDK is not vendored and must stay `./sdk.js` relative.
- Loading/Gameplay API calls are mandatory for moderation readiness signals.

#### Device mix & debug
- Mobile-first audience; test `&debug-mode=16` on the Yandex console/host.
- Missing script/init failure falls back to the fallback adapter (no ads,
  memory storage).

---

### 2.2 Y8 (P2)

#### Script & init
- Script is **always the CDN**:
  `https://cdn.y8.com/minimal-sdk/2-0/y8.min.js`. **Never bundle a local copy**
  (portal rule).
- Wait for the `y8sdk.ready` event, with a race guard: if the script loaded
  before the listener (or `window.y8` already exists), call
  `y8.emitReadyEvent()` to re-announce readiness and poll/read `y8.sdk()`.
- Init: `y8.sdk().init({ appId, autoLogin: true }, { gameId, preloadAdBreaks:
  'auto', sound: 'on' })`.
- Env vars: `VITE_Y8_APP_ID`, `VITE_Y8_GAME_ID` (`.env`). If either is missing,
  boot logs a warning and uses the fallback adapter.

#### Lifecycle
- Ready/start/stop are no-ops (debug trace only): Y8 has no gameplay events.

#### Ads
- All ads go through `showAd({ type, name, beforeAd, afterAd, beforeReward,
  adViewed, adDismissed, adBreakDone })`.
- Placements/`type`: `start | pause | next | browse | reward`.
  Interstitial uses `type: 'next'`; rewarded uses `type: 'reward'`.
- Pause gameplay and mute audio in `beforeAd`; resume in `afterAd`.
- Interstitial: `beforeAd` extends timeout to 90 s; `afterAd` → `shown` (first
  callback wins); `adBreakDone` maps `breakStatus`:
  - `viewed` / `dismissed` → `shown`
  - `noAdPreloaded` / `frequencyCapped` / `notReady` / `ignored` → `skipped`
  - `timeout` / `error` / `other` (default) → `failed`
- Rewarded: `beforeAd` extends timeout to 180 s; `beforeReward(showAdFn)` calls
  `showAdFn()` (if missing/throws → `failed`); `adViewed` → `rewarded`;
  `adDismissed` → `closed`; `adBreakDone` maps `breakStatus`:
  - `viewed` → `rewarded`
  - `dismissed` → `closed`
  - `noAdPreloaded` / `frequencyCapped` / `notReady` / `ignored` → `skipped`
  - `timeout` / `error` / `other` → `failed`

#### Moderation & pitfalls
- **~89% desktop traffic**: comfortable mouse/desktop playability is an
  approval requirement, not optional.
- Never package the SDK locally.
- `getPlatformLocale()` is async and available (future language support).
- `y8sdk.ready` can fire before listeners attach; the `emitReadyEvent()`
  re-announce guard is required.

#### Device mix & debug
- Desktop-dominant; verify mouse controls, hover/click targets and window
  scaling, plus mobile touch.
- Missing IDs or blocked script → fallback adapter.

---

### 2.3 Lagged (P3)

#### Script & init
- Script: `https://lagged.com/api/rev-share/lagged.js`.
- Init: `LaggedAPI.init(devId, pubId)` (await if it returns a thenable).
- Env vars: `VITE_LAGGED_DEV_ID`, `VITE_LAGGED_PUB_ID` (`.env`). Missing IDs →
  fallback adapter.

#### Lifecycle
- Ready/start/stop are no-ops (debug trace only).

#### Ads
- Interstitial: `LaggedAPI.APIAds.show(cb)`. Single completion callback, no
  open event; the 90 s play watchdog covers the whole request (not a 15 s open
  window). Completion → `shown`; throw → `failed`.
- Rewarded: `LaggedAPI.GEvents.reward(canShowReward, rewardSuccess)`.
  - **Correction vs old specs:** the two-step `VideoAds` API cited in older
    specs **no longer exists** in the official Lagged docs; `GEvents.reward` is
    the current API.
  - Step 1 `canShowReward(success, showAdFn)`: `success === false` →
    `skipped`; `success === true` → call `showAdFn()` (missing/throw →
    `failed`) and arm the 180 s play timeout.
  - Step 2 `rewardSuccess(success)`: `true` → `rewarded`; `false` → `closed`
    (early close or failure — no reward in either case).
  - Initial request armed with the 15 s open timeout; request throw →
    `failed`.

#### Moderation & pitfalls
- ~80% mobile traffic; portrait/touch targets first.
- Wrap availability checks for `APIAds.show` / `GEvents.reward` in the adapter;
  unsupported APIs report `isSupported = false` and resolve `skipped`.

#### Device mix & debug
- Mobile-dominant; test touch drag/tap and safe areas.
- Missing IDs, blocked script or init failure → fallback adapter.

---

### 2.4 Playgama (bridge)

#### Script & init
- Runtime is **vendored**: `playgama-bridge.js` plus its JSON config ship in
  the ZIP root (from `public/`); loaded relative, never from a portal CDN.
- Boot loads the script (if not already global) under timeout then calls
  `bridge.initialize()` under timeout (10 s); any failure degrades to fallback
  (adblocker must not block boot).
- Config: no Playgama logo/loading, no banners, no external URLs; keep
  `minimumDelayBetweenInterstitial: 60` (bridge-level) and
  `initialInterstitialDelay: 0`.

#### Lifecycle
- `platform.sendMessage('game_ready')` once when the first playable screen
  renders.
- `platform.sendMessage('gameplay_started')` / `'gameplay_stopped'` on real
  gameplay transitions.
- Storage through the Bridge store (arrays of equal length); pause via
  `pause_state_changed` plus visibility; audio via `audio_state_changed`.

#### Ads
- `advertisement.showInterstitial(placement)` and
  `advertisement.showRewarded(placement)`; listen to
  `interstitial_state_changed` / `rewarded_state_changed` for
  `opened` / `closed` / `rewarded` / `failed`.
- Rewarded pays **only** in state `rewarded`; `closed` without reward does not
  pay. The runtime may emit `closed` before `rewarded`: wait the 500 ms grace
  window and consult the adapter's rewarded state before settling.
- Open timeout 15 s, interstitial safety 90 s, rewarded safety 180 s; single
  in-flight lock; adapter resolves typed results.
- The game's 60 s cross-type cooldown is the authority; Bridge
  `minimumDelayBetweenInterstitial` only covers interstitials.

#### Moderation & pitfalls
- Clean builds must not contain any Playgama runtime/config/strings.
- Rewarded must be real on Playgama review; check state ordering above.
- No external requests from the config or runtime wrappers.

#### Device mix & debug
- Mixed desktop/mobile with many embedded hosts; verify inside the portal
  iframe, safe areas and pause/audio state events.

---

### 2.5 Clean (no SDK)

- No SDK, no `playgama-bridge.js`/config, no portal SDK names/strings in the
  bundle, no ads (interstitial/rewarded supported flags `false`, calls resolve
  `skipped`). Used for portals that require an SDK-free build.
- Storage: `localStorage` via try/catch with memory fallback; honest storage
  hint when persistence is blocked.
- Pause from `visibilitychange` / `blur` / `focus`; lifecycle messages are
  no-ops.
- Must not contain Playgama or other portal-specific strings; packaging validates
  this.

### 2.6 Mock (dev)

- Fallback adapter is the default for `npm run dev` (`vite dev` target
  `mock`): no portal SDK, no ads, in-memory storage for the session, debug
  trace, `bridgeFailed: false`.
- Used to develop gameplay/UI without network or portal accounts.

---

## 3. Official docs (fetch on demand)

> **Context economy:** fetch these URLs **only** when creating an adapter,
> updating an SDK version or debugging a portal rejection. Prefer
> `llms.txt` / `.md` endpoints, ask targeted questions, and **never** change
> the platform contract just because one portal has a quirk — adapt the adapter.

- **Yandex Games:** <https://yandex.com/dev/games/doc/en/llms.txt> ·
  <https://yandex.com/dev/games/doc/en/sdk.md>
- **Y8:** <https://docs.y8.com/sdk/intro/> ·
  <https://github.com/Y8Games/y8-afp-ads-sdk-javascript>
- **Lagged:** <https://lagged.dev/sdk>
- **Playgama:** <https://wiki.playgama.com/playgama/bridge-sdk/getting-started>
  (append `.md` for raw markdown) ·
  <https://github.com/playgama/bridge> ·
  MCP: <https://wiki.playgama.com/playgama/mcp>

---

# Part 2 — Specifics of the current game (Bricklike)

> Skeleton only. **Do not fill during the generic guide phase**; these blocks
> are completed in **Onda 4** with the final repository state. Part 1 above is
> the reusable reference for any other mobile HTML5 game of the author.

## 4. Targets & build commands

TODO(onda-4): table of targets and commands
(`build:bridge | clean | yandex | y8 | lagged`), output directories, target
key resolution, and preview/dev defaults for this repository.

## 5. Packaging

TODO(onda-4): ZIP and manifest per target, file naming, root layout
(`index.html`, vendored runtime/config where applicable), checksum/manifest
confirmation steps.

## 6. Per-ZIP isolation rules

TODO(onda-4): what is prohibited in each ZIP (e.g. bridge vs clean, SDK
strings/runtime isolation, allowed target-specific files), plus validation
scripts that enforce it in this repository.

## 7. Host allowlist

TODO(onda-4): per-target external host allowlist (only the official SDK script
host for SDK targets; none for clean), and the validation/check used.

## 8. Store assets & copy

TODO(onda-4): store asset list, sizes/counts per portal, current asset version
state, and English store copy — inherited from the current `PLATFORM.md`
sections during the Onda 4 merge/rename.
