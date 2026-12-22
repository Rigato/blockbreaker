# Mobile HTML5 Platforms — Yandex Games, Y8, Lagged, Playgama + Clean

**Updated:** 2026-12-21
**Scope:** reusable, game-agnostic platform guide for mobile HTML5 builds:
Yandex Games, Y8, Lagged, Playgama (bridge) and clean/mock. Part 1 can be
reused by any game; Part 2 holds the specifics of the current game (Bricklike)
and is kept in sync with the repository.

Reading policy: this file is a living spec read **on demand, by section**. Open
only the portal section for the target you are building or debugging. Do not
read official docs during ordinary work; fetch them only when creating,
updating or debugging an adapter (§3).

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
- The game's own contract messages are `level_started`, `level_paused`,
  `level_resumed`, `level_completed` and `level_failed` (with `{ world, level }`
  payload). **Audited mapping in `BridgeAdapter.sendMessage`:** the adapter
  forwards every `PlatformMessage` unchanged to
  `bridge.platform.sendMessage(message, payload ?? {})`; it does not rewrite
  `level_*` into `gameplay_started`/`gameplay_stopped`.
  - `game_ready` matches the Bridge message directly (Playgama platform bridge:
    `gameService.gameReady()`).
  - On the Playgama platform bridge, all other messages go to
    `gameService.sendMessage(String(message), payload)` literally; the portal
    receives `level_started` / `level_paused` / `level_resumed` /
    `level_completed` / `level_failed` as-is. `gameplay_started` /
    `gameplay_stopped` are accepted aliases in the Bridge runtime but Bricklike
    does not emit them.
  - Host bridges inside the runtime translate `level_started`/`level_resumed`
    to gameplay start and `level_paused`/`level_completed`/`level_failed` to
    gameplay stop for SDKs that define those calls (e.g. Yandex
    `GameplayAPI.start/stop`, Poki `gameplayStart/Stop`). This translation
    happens inside the Bridge runtime, not in our adapter.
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

> Project-specific contract for the Bricklike repository. Part 1 above is the
> reusable reference for any other mobile HTML5 game of the author. Published
> versions and portal status live in the [`README.md`](../README.md); the
> history of superseded docs lives in [`docs/old/`](old/) and `docs/archive/`.

## 4. Targets & build commands

One source tree, six build targets. The target is resolved at build/resolve
time by `BUILD_TARGET` (env) or a matching Vite `mode` (`bridge`, `clean`,
`yandex`, `y8`, `lagged`, `mock`), via the alias `@boot-target` in
`vite.config.ts`; gameplay never branches on platform identity.

| Target | Build command | Output | Boot module / SDK | Default |
|---|---|---|---|---|
| `bridge` | `npm run build:bridge` | `dist/` | `platformBootBridge.ts` — vendored Playgama Bridge 2.4.4 | `npm run build`, `vite build`, `npm run preview` |
| `clean` | `npm run build:clean` | `dist-clean/` | `platformBootClean.ts` — `CleanAdapter`, no SDK | `preview:clean` |
| `yandex` | `npm run build:yandex` | `dist-yandex/` | `platformBootYandex.ts` — relative `./sdk.js` + `YaGames.init()` | — |
| `y8` | `npm run build:y8` | `dist-y8/` | `platformBootY8.ts` — CDN `y8.min.js` + `y8.sdk().init(...)` | — |
| `lagged` | `npm run build:lagged` | `dist-lagged/` | `platformBootLagged.ts` — CDN `lagged.js` + `LaggedAPI.init(...)` | — |
| `mock` | `node scripts/build.mjs --mock` (no npm script) | `dist-mock/` | `platformBootMock.ts` — `FallbackAdapter` only | `npm run dev` (`vite dev`) |

- **Defaults:** `npm run dev` resolves to `mock` (no portal SDK, no network
  needed, no ads, in-memory storage for the session). A plain `vite build` and
  `npm run preview` resolve to `bridge`. `npm run build` runs `tsc -b` once and
  builds `bridge` + `clean` (two targets). `npm run preview` serves `dist/`
  (bridge); `npm run preview:clean` serves `dist-clean/`.
- **Resolution order** (`src/boot/buildTarget.ts`): explicit `BUILD_TARGET` >
  matching Vite mode > default (`dev` → `mock`; `build`/`preview` → `bridge`).
  `mock` is dev-only and cannot be packaged.
- **SDK isolation at build time:** `scripts/build.mjs` never leaves Playgama
  public assets in non-bridge targets (`stripSdkAssets` deletes
  `playgama-bridge.js`, `playgama-bridge-config.json` and
  `licenses/playgama-bridge-LICENSE.txt` and fails if any Playgama-named file
  remains).
- Vite uses `base: './'`, `assetsDir: 'assets'`, `target: 'es2020'`, no
  sourcemaps, and an `outDir` per target (`src/boot/buildTarget.ts`).

## 5. Packaging

`scripts/package.mjs` validates each `dist*` directory, creates the ZIP with the
system `zip`, verifies its listing and integrity with `unzip`, and writes the
manifest with the ZIP SHA-256.

| Target | Package command | ZIP (in `release/`) | Manifest | Source |
|---|---|---|---|---|
| `bridge` | `npm run package:bridge` | `blockbreaker-web.zip` | `manifest.json` | `dist/` |
| `clean` | `npm run package:clean` | `blockbreaker-web-clean.zip` | `manifest-clean.json` | `dist-clean/` |
| `yandex` | `npm run package:yandex` | `blockbreaker-web-yandex.zip` | `manifest-yandex.json` | `dist-yandex/` |
| `y8` | `npm run package:y8` | `blockbreaker-web-y8.zip` | `manifest-y8.json` | `dist-y8/` |
| `lagged` | `npm run package:lagged` | `blockbreaker-web-lagged.zip` | `manifest-lagged.json` | `dist-lagged/` |
| `mock` | rejected (`--target mock` fails as dev-only) | — | — | `dist-mock/` |

- **Aggregates:** `npm run package` packages `bridge` + `clean` (same as
  `--target all`). `npm run package:all` packages all five
  (`bridge,clean,yandex,y8,lagged`, i.e. `--target bridge,clean,yandex,y8,lagged`);
  when more than one target is selected `release/` is cleared first so the
  manifest/ZIP set stays consistent. A single-target run only replaces its own
  ZIP and manifest. **Warning:** any multi-target run — including
  `npm run package` (`bridge` + `clean`) — wipes the entire `release/`
  directory first, deleting ZIPs/manifests of other targets that happen to be
  there; move or back up other targets' artifacts before packaging a different
  target set (see §12).
- **Required IDs (fail-closed):**
  - `yandex`: none — the SDK is loaded from the host as relative `./sdk.js`.
  - `y8`: `VITE_Y8_APP_ID` and `VITE_Y8_GAME_ID`.
  - `lagged`: `VITE_LAGGED_DEV_ID` and `VITE_LAGGED_PUB_ID`.
  - `y8`/`lagged` packaging fails **before touching `release/`** if any required
    value is missing or empty. At runtime missing IDs make boot degrade to the
    fallback adapter (game playable, no ads); the packaging gate prevents
    shipping such a fallback build. Set the variables in the environment or
    `.env` (see `.env.example`) and rebuild with `npm run build:<target>`.
- **ZIP root layout:** `index.html` at the root; relative assets under
  `assets/`; `bridge` only also carries `playgama-bridge.js` and
  `playgama-bridge-config.json` at the root (plus Playgama license). No
  portal-specific tags are injected into `index.html`.
- **Validation rules:** `index.html` present at root; bridge config present for
  `bridge`; no Playgama asset names in any non-bridge target; file limits
  (`bridge` ≤1 000 files / ≤250 MB; `clean` and portal targets ≤1 500 files /
  ≤50 MB uncompressed and compressed; `clean` warns above 20 MB compressed);
  paths without leading `/`, `..`, `\` or length >240; text assets (≤8 MB) have
  no absolute `/...` `src`/`href`/`url()`/import paths, no protocol-relative
  URLs, and only allowed hosts (§7) and no forbidden terms (§6). Entries in the
  ZIP must match `dist*` exactly and pass `unzip -t`.
- **Manifest fields:** `name`, `version` (from `package.json`), `target`,
  `createdAt`, `zip`, `bytes`, `sha256`, `fileCount`, `uncompressedBytes`,
  `maxPathLength`, `paths`.
- **Checksum confirmation:** because every rebuild changes the minified bundle,
  hashes change on each build/package. Confirm `version`, `fileCount`, path
  list and `sha256` in the matching `release/manifest*.json` (and re-run
  `npm run build` before packaging if the `dist*` folder is stale). The package
  script requires the system `zip` and `unzip` commands.

## 6. Per-ZIP isolation rules

**Golden rule:** a ZIP for one portal never contains the SDK, runtime, config,
loader or portal strings of another portal. Bridge and clean are not
interchangeable either: bridge → Playgama/itch.io; clean → Kongregate;
each SDK target → its own portal.

`scripts/package.mjs` enforces this independently of `scripts/build.mjs` by
scanning text/code assets for `forbiddenTerms` per target (vendored files listed
in `vendorFiles` are exempt; only `bridge` has one).

| Target | `forbiddenTerms` (case-insensitive regex) |
|---|---|
| `bridge` | none |
| `clean` | `/playgama/i`, `/sdk\.crazygames\.com/i`, `/crazygames\.com/i`, `/1001juegos\.com/i` |
| `yandex` | `/playgama/i`, `/crazygames/i`, `/laggedapi/i`, `/lagged\.com/i`, `/y8sdk/i`, `/y8\.com/i` |
| `y8` | `/playgama/i`, `/crazygames/i`, `/ysdk/i`, `/yandex/i`, `/laggedapi/i`, `/lagged\.com/i` |
| `lagged` | `/playgama/i`, `/crazygames/i`, `/ysdk/i`, `/yandex/i`, `/y8sdk/i`, `/y8\.com/i` |
| `mock` | not packaged (dev-only) |

- Non-bridge targets also set `forbidPlaygamaAssets: true`, which rejects any
  asset file whose name matches `/playgama/i` (the build already strips the
  three Playgama public files).
- Bridge and portal targets select their boot module at resolve time through
  `@boot-target`, so another portal's loader is not present in the bundle in
  the first place; the package scan is the independent safety net.
- `tests/packageTargets.test.ts` covers the forbidden-term isolation and host
  allowlists for every target.

## 7. Host allowlist

Only the active target's official SDK script may be loaded externally, and
`index.html` never gets injected portal tags. Each target validates every URL
found in text/code assets (`src`/`href`/CSS `url()`/imports are also checked
separately, see §5). `w3.org` (SVG `xmlns`) and `phaser.io` are allowed in all
targets for technical reasons, not as portal endpoints.

| Target | `allowedHosts` | Oversized / extra justification |
|---|---|---|
| `bridge` | `bridge.playgama.com`, `sdk.crazygames.com`, `www.w3.org`, `phaser.io` | Playgama Bridge/config may reference `bridge.playgama.com`; CrazyGames' own SDK is loaded only on its host by the bridge build safety net; no localhost since this build is not previewed as a portal package |
| `clean` | `www.w3.org`, `phaser.io` | SDK-free build: no portal host at all |
| `yandex` | `localhost`, `127.0.0.1`, `games.yandex.<tld>`, `yandex.<tld>` (TLDs: ru, com, com.tr, kz, by, ua, uz, az, am, ge, kg, md, tj, tm, ee, lv, lt, fr, fi, pl), `www.w3.org`, `phaser.io` | SDK is relative `./sdk.js` on the host; Yandex domains stay allowed for portal-host references/preview; local preview hosts let a built package be inspected with `npm run preview` |
| `y8` | `localhost`, `127.0.0.1`, `y8.com`, `www.y8.com`, `html5.y8.com`, `cdn.y8.com`, `www.w3.org`, `phaser.io` | Y8 game pages plus the CDN that serves `y8.min.js` (`https://cdn.y8.com/minimal-sdk/2-0/y8.min.js`); local preview hosts for package inspection |
| `lagged` | `localhost`, `127.0.0.1`, `lagged.com`, `www.lagged.com`, `www.w3.org`, `phaser.io` | Lagged game pages plus the CDN that serves `lagged.js` (`https://lagged.com/api/rev-share/lagged.js`); local preview hosts for package inspection |
| `mock` | not packaged | dev-only |

- Validation lives in `scripts/package.mjs` (`extractUrls` + `allowedHosts`);
  URL extraction runs on code extensions (`.html`, `.htm`, `.css`, `.js`,
  `.mjs`, `.json`, `.svg`) while other text extensions only get the
  forbidden-term/path checks. Tests: `tests/packageTargets.test.ts`.
- The Bridge config itself is additionally validated by
  `node scripts/validate-bridge-config.mjs` (schema 2.4.4, no external URLs).

## 8. Store assets & copy

Published versions and portal status are in [`README.md`](../README.md); the
table below is the asset contract.

| Asset | Dimensions | Use |
|---|---|---|
| Cover 16:9 | 1920×1080 | itch.io, Y8 Landscape Promo |
| Cover 2:3 | 800×1200 | itch.io |
| Cover 1:1 | 800×800 | spare (historically CrazyGames) |
| Portrait cover | 1080×1920 | Playgama, Y8 Portrait Promo |
| Screenshots | 390×844 | itch.io/Playgama (9) |
| Y8 Standard | 760×570 (6) | Y8 |
| Y8 Widescreen | 1280×720 (6) | Y8 |
| Y8 Landscape Promo | 1920×1080 (3) | Y8 |
| Y8 Portrait Promo | 1080×1920 (3) | Y8 |
| Y8 Game Card | 760×570 (3) | Y8 |
| Y8 gameplay video | 1280×720, ≥15 s, continuous | Y8 (an edited preview is rejected) |

Current asset state: the `store/y8/` set is from 0.8.0 (6 standard, 6
widescreen, 3 landscape promo, 3 portrait promo, 3 game cards and a ~30 s
continuous gameplay video). Older covers/screenshots/previews in
`store/covers/`, `store/screenshots/` and `store/video/` are from 0.6.1 and need
regeneration/review before reuse.

### Store copy (English)

**Short description**

```text
A fast portrait block breaker with roguelite perks. Smash three worlds, stack ridiculous combos and topple nine bosses. Free in your browser.
```

**Long description**

```text
Bricklike is a fast, portrait brick breaker with roguelite perks. Break bricks, earn XP and choose one of three random perks at every level-up. Stack multiball, giant balls, lasers and explosive hits until the whole screen melts.

Start with a short, skippable tutorial, then blast through 19 levels and 71 waves across three worlds: Crystal Vale, Neon Lattice and Rustwake. Each world ends with three bosses — nine in total — each with its own attack pattern.

What's inside:
- 17 brick types, including explosive, regenerative, moving, linked, phased and plated bricks.
- 10 stage elements: walls, obstacles, deflectors, portals, movers, rotors, gates, presses, belts and rails.
- 17 perks and 19 perk mods, from Multiball and Giant Ball to Overkill,
  Shield Bash, Laser Focus and Conductor.
- Endless mode: infinite waves, rising speed and a boss every five waves.
- Sparks and the Workshop: unlock 7 extra perks and 19 perk mods between runs. Mods are chosen in the level-up, one per base perk per run; no paid advantages and no permanent stat boosts.

Clear the first world to unlock Endless. Runs last a few minutes, progress saves on your device, and there is no account or download. Play with touch, mouse or keyboard. Free in your browser.
```

**Controls**

```text
Touch
- Drag left or right to move the paddle. The drag is 1:1 in the center and speeds up near the side edges so you can reach the wall.
- Tap to launch the ball.
- Tap a perk card to pick it.
- Tap the laser button when Prism Laser is ready.
- Tap pause for settings, restart or menu.

Mouse
- Move the mouse to steer the paddle; click to launch the ball.
- Click a perk card to pick it.
- Click pause for settings, restart or menu.

Keyboard
- ← / →: move the paddle.
- V: launch the ball.
- Space / E: fire Prism Laser when the perk is active.
- P: pause or resume.
- 1 / 2 / 3: pick a perk card.

Workshop
- Open the Workshop card in the main menu and spend Sparks on the perk/mod tree. A mod still has to be chosen in the level-up.
```

## 9. Project platform contract, boot & ads

- `PlatformService` (`src/game/contracts.ts`) is the single platform boundary;
  adapters live in `src/platform/` (`BridgeAdapter`, `CleanAdapter`,
  `YandexAdapter`, `Y8Adapter`, `LaggedAdapter`, `FallbackAdapter`). Gameplay
  never branches on platform identity.
- Boot modules (`src/boot/platformBoot*.ts`) return a `BootResult`
  (`platform`, `elapsedMs`, `bridgeFailed`, `storagePersistent`,
  `storageLabel`, `buildTarget`) and degrade to the fallback adapter on missing
  script/IDs, timeout or init failure. The bridge boot always loads the
  vendored Playgama runtime, which internally handles its supported hosts.
- **Ads product policy (Bricklike):**
  - Tutorial has no ads.
  - Campaign: interstitial only when there is a next wave and the cleared wave
    is a multiple of 3.
  - Endless: interstitial every 4 waves.
  - Rewarded revive: once per run, optional, with a no-ad path; coexists with
    Second Chance.
  - Results/pause never trigger an ad if any ad finished in the last 60 s.
  - Clean: no ads and no ad revive.
- **Technical ad lifecycle (Bricklike):** rewarded pays only on state
  `rewarded`; `closed` without `rewarded` does not pay. Open timeout 15 s; once
  `opened`, safety is 180 s (interstitial 90 s). If `closed` arrives before
  `rewarded`, the adapter waits 500 ms and checks `advertisement.rewardedState`
  before deciding. Every finished ad records `lastAdFinishedAt`; the 60 s
  cooldown is the cross-type authority, and the Bridge's
  `minimumDelayBetweenInterstitial: 60` only covers interstitials. Locks:
  `adBusy` in `Game` and `adInFlight` in the adapter; `AdOverlay` has a 300 s
  safety and only leaves on `ad:state finished`.
- **Bridge config** (`public/playgama-bridge-config.json`, shipped at the root
  of the bridge ZIP only):

  ```json
  {
    "showFullLoadingLogo": false,
    "showLoadingText": true,
    "sendAnalyticsEvents": false,
    "game": { "adaptToSafeArea": true },
    "advertisement": {
      "minimumDelayBetweenInterstitial": 60,
      "initialInterstitialDelay": 0,
      "interstitial": { "placementFallback": "level_completed" },
      "rewarded": { "placementFallback": "extra_life" }
    }
  }
  ```

  No Playgama logo/loading screen, no banners, no external URLs;
  `initialInterstitialDelay: 0` avoids losing the first ad in short phases.
  `node scripts/validate-bridge-config.mjs` validates it.
- **Bridge × portal SDKs:** the bridge build carries the vendored Playgama
  runtime (whose vendor code still supports CrazyGames hosts without a
  submission commitment), while the clean build contains no Playgama or portal
  SDK/strings at all.

## 10. Portals & build requirements

Published versions and status are in [`README.md`](../README.md). The table is
the build/requirement contract per portal.

| Portal | Build / ZIP | Critical requirements |
|---|---|---|
| **Playgama** | bridge (`blockbreaker-web.zip`) | `game_ready`, save via SDK, ≥1 interstitial on a natural pause; review 3–5 days; rejects 100% AI art without refinement |
| **Y8.com** | y8 (`blockbreaker-web-y8.zip`) | Y8 SDK via CDN (never vendored), continuous gameplay video, comfortable desktop mouse playability (~89% desktop); repeated rejections trigger a 6 h → 5 d cooldown |
| **Lagged** | lagged (`blockbreaker-web-lagged.zip`) | `LaggedAPI` via CDN with dev/pub IDs; requires AdSense Publisher ID at signup; check store requirements in the dashboard |
| **itch.io** | bridge (`blockbreaker-web.zip`) | Mobile Friendly; fullscreen; HTML5 iframe donations only; cover 16:9 or 2:3 |
| **Kongregate** | clean (`blockbreaker-web-clean.zip`) | dev account approval; third-party ad SDKs/own accounts prohibited; screenshots, instructions, age rating and AI disclosure |
| **GameFlare** | bridge (`blockbreaker-web.zip`) | account blocked by login; do not submit until unblocked |

Universal rules: `index.html` at root, relative paths, English UI/metadata, no
external requests, no own fullscreen button, no external links, audio unlocked
on the first gesture, safe areas, DPR 1 on low-memory mobile. **Never send a
ZIP to the wrong portal** (bridge → Playgama/itch.io; clean → Kongregate;
yandex → Yandex Games; y8 → Y8; lagged → Lagged).

## 11. Release process

No tag or release without explicit approval. The process is manual.

1. Run the full battery (`typecheck`, `test`, `validate:content`, bridge
   config, `build`, `test:e2e`, `package`, plus the target-specific
   `build:<target>` / `package:<target>` or `package:all` needed for the
   portals being updated).
2. Human test: tutorial, campaign, Endless, ads, save, pause, clean, desktop/
   mouse playability and the portal target.
3. Review the store assets for the version (old covers/screenshots are 0.6.1;
   the Y8 set is 0.8.0).
4. Upload the ZIP to the correct portal (bridge / clean / yandex / y8 /
   lagged); check the matching manifest `sha256`/version.
5. Repeat the test in the portal iframe/QA, including real rewarded on
   Playgama and, where applicable, Yandex/Y8/Lagged.
6. Record version, date and result in `README.md`/`CHANGELOG.md`.
7. Only after approval: tag/release.

## 12. Known pitfalls

- Bridge × clean: the clean ZIP cannot contain Playgama/CrazyGames
  strings/files; packaging validates it.
- Bridge × portal SDKs: non-bridge builds strip Playgama public assets and
  every target has its own forbidden-term list; never cross-send ZIPs.
- Playgama: the external runtime may emit `closed` before `rewarded`; the
  500 ms grace window and `rewardedState` exist for that. Lifecycle messages
  are forwarded unchanged (`level_*`); do not assume our adapter emits
  `gameplay_started/stopped`.
- Rewarded of 15–30 s: a short timeout is a bug; the adapter separates open
  (15 s) from open-screen safety (180 s).
- Y8: the video must be continuous gameplay; an edited preview is rejected.
  The app/game IDs are mandatory at package time.
- Lagged: `GEvents.reward` is the current rewarded API; old specs' two-step
  `VideoAds` no longer exists.
- CrazyGames (historical, no longer a mobile target): the portrait shell is
  intentional; resubmitting without specific feedback tends to repeat the
  rejection. CrazyGames remains out of scope for mobile games like Bricklike.
- iframe: if `localStorage` is blocked, the clean build falls back to memory
  and shows the storage hint.
- ZIP hash changes on every rebuild; confirm it in the manifest.
- `release/` wipe on aggregate packaging: when more than one target is
  selected, `scripts/package.mjs` runs `rmSync(RELEASE_DIR, { recursive: true,
  force: true })` before writing ZIPs. Thus `npm run package` (target `all` =
  `bridge` + `clean`) and `npm run package:all` delete **all** of `release/`
  first, dropping ZIPs/manifests of targets not in that run (e.g. `yandex`,
  `y8`, `lagged` 0.10.0 were lost this way during 0.11.0). Before packaging a
  target set, move or back up the other targets' ZIPs/manifests out of
  `release/`; single-target runs (`package:<target>`) only replace their own
  files. To restore a dropped ZIP, re-zip from the intact `dist-<target>/` and
  confirm its `sha256` matches the saved manifest (or rebuild + package that
  target with its required IDs).

## 13. Official references

- Playgama Bridge: <https://wiki.playgama.com/playgama/bridge-sdk/api.md> ·
  <https://github.com/playgama/bridge>
- Playgama ads: <https://wiki.playgama.com/playgama/bridge-sdk/api/advertisement/rewarded.md>
- Yandex Games: <https://yandex.com/dev/games/doc/en/llms.txt>
- Y8: <https://developer.y8.com/>
- Lagged: <https://lagged.dev/signup>
- itch.io: <https://itch.io/docs/creators/html5>
- CrazyGames: <https://docs.crazygames.com/requirements/technical/>
- Kongregate: <https://blog.kongregate.com/hc/en-us/articles/44205164389005>

Superseded planning spec: [`docs/old/adaptador-multi-sdk-para-plataformas-web.md`](old/adaptador-multi-sdk-para-plataformas-web.md).
