# Platform Spec — Bricklike

**Atualizado:** 2026-11-28  
**Escopo:** build, plataforma, portais, release e store. O design do jogo vive
em [`GDD.md`](GDD.md); o estado atual de versões vive no
[`README.md`](../README.md).

## 1. Builds

Um código-fonte, dois targets. O target é resolvido no build por
`BUILD_TARGET`/`mode` e pelo alias `@boot-target`; não é runtime.

| Target | SDK | Destino | Saída |
|---|---|---|---|
| `bridge` | Playgama Bridge **2.4.4** local (`public/playgama-bridge.js`) | Playgama, Y8, Lagged, itch.io (`mock`) | `dist/` + `release/blockbreaker-web.zip` |
| `clean` | nenhum | CrazyGames Basic, Kongregate | `dist-clean/` + `release/blockbreaker-web-clean.zip` |

- `dist/` é o padrão do GitHub Pages e do `npm run preview`.
- **Nunca** envie o bridge ao CrazyGames nem o clean à Playgama/Y8/Lagged/itch.
- O clean não contém runtime/config da Playgama, SDK/strings do CrazyGames nem
  botões/ads; save/settings usam `BrowserStorage` com fallback para memória.

### Comandos

```bash
npm ci
npm run typecheck
npm test
npm run validate:content
node scripts/validate-bridge-config.mjs
npm run build            # dist/ + dist-clean/
npm run package          # dois ZIPs + manifestos
npm run test:e2e         # bridge 4173 + mobile + clean 4174
```

Por target: `build:bridge`, `build:clean`, `package:bridge`, `package:clean`,
`preview`, `preview:clean`.

`npm run build` roda `tsc -b` uma vez e dois builds Vite. `npm run package`
gera dois manifestos; os hashes mudam a cada rebuild, confirme em
`release/manifest.json` e `release/manifest-clean.json`.

## 2. Boot e contrato de plataforma

`src/boot/platformBoot.ts` exporta o boot escolhido pelo alias:

- `platformBootBridge.ts`: carrega o runtime vendorizado, inicializa a Bridge
  com timeout e cai para fallback se falhar; no host CrazyGames usa o adapter
  nativo.
- `platformBootClean.ts`: `CleanAdapter` + `BrowserStorage`, sem SDK.
- `PlatformService` é o mesmo nos dois targets; o gameplay nunca pergunta a
  plataforma.

| Método/evento | Bridge | Clean | Regra |
|---|---|---|---|
| `init()` | `bridge.initialize()` com timeout de 10 s | resolve imediato | adblocker não pode travar o boot |
| `sendMessage('game_ready')` | Bridge, 1× | no-op | só no primeiro frame jogável |
| `gameplay_started/stopped` | Bridge | no-op | marcar gameplay real |
| `storage.get/set/delete` | Bridge | `localStorage` com try/catch | arrays de mesmo tamanho; chave ausente = default |
| `onPauseChanged` | `pause_state_changed` + visibility | visibility/blur/focus | pausar áudio/gameplay |
| `isRewardedSupported` | live do SDK | `false` | esconder botão quando `false` |
| `showInterstitial` | estado `closed`/`failed` | `skipped` | nunca travar transição |
| `showRewarded` | só paga em `rewarded` | `skipped` | nunca pagar em `closed` |

## 3. Ads

### Política de produto

- Tutorial sem ads.
- Campanha: interstitial só com próxima onda e onda limpa múltipla de 3.
- Endless: interstitial a cada 4 ondas.
- Rewarded revive: 1× por run, opcional, com caminho sem ad; coexiste com
  Second Chance.
- Resultados/pause não tocam ad se qualquer ad terminou nos últimos 60 s.
- Clean: sem ads e sem revive por anúncio.

### Ciclo de vida técnico

- **Rewarded:** recompensa só no estado `rewarded`; `closed` sem `rewarded` não
  paga.
- **Timeout:** 15 s para abrir; depois de `opened`, 180 s de segurança. Um
  criativo de 15–30 s não pode resolver `failed` aberto.
- **Ordem:** se `closed` chegar antes de `rewarded`, o adapter espera 500 ms e
  consulta `advertisement.rewardedState` antes de decidir.
- **Cooldown:** todo ad concluído grava `lastAdFinishedAt`; nenhum outro começa
  nos 60 s seguintes. Wave, results, pause e rewarded compartilham o gate.
- **Lock:** `adBusy` no `Game` e `adInFlight` no adapter; uma segunda chamada
  retorna `skipped`/`failed`.
- **Overlay:** `AdOverlay` tem safety de 300 s e só some com
  `ad:state finished`.
- O Bridge também aplica `minimumDelayBetweenInterstitial: 60`, mas ele só vale
  entre interstitials; o gate do jogo é a autoridade cross-type.

### Config da Bridge

`public/playgama-bridge-config.json` vai na raiz do ZIP bridge:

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

- Na Playgama, analytics da plataforma continuam; fora dela, desligados.
- Sem logo/loading da Playgama, sem banners, sem URLs externas no config.
- `initialInterstitialDelay: 0` evita perder o primeiro ad em fases curtas.

## 4. Portais

**Versões publicadas e status atual ficam no [`README.md`](../README.md).**
A tabela abaixo é o contrato de build/requisitos.

| Portal | Build | Requisitos críticos |
|---|---|---|
| **Playgama** | bridge | `game_ready`, save via SDK, ≥1 interstitial em pausa natural; review 3–5 dias; rejeita arte 100% IA sem refino |
| **Y8.com** | bridge | SDK Y8 encapsulado na Bridge; jogo + vídeo contínuo; rejeições repetidas geram cooldown 6h→5d |
| **Lagged** | bridge | SDK encapsulado; exige AdSense Publisher ID no cadastro; conferir requisitos de store no painel |
| **itch.io** | bridge (`mock`) | Mobile Friendly; fullscreen; iframe HTML5 só com doações; capa 16:9 ou 2:3 |
| **CrazyGames Basic** | clean | ≤50 MB inicial (≤20 MB home mobile), ≤1.500 arquivos; QA manual; 7–21 dias/≥500 plays; 3 capas, preview, descrição ≥100 palavras; sem SDK/ads externos |
| **Kongregate** | clean | aprovação de conta dev; proíbe SDK de ads terceiros/contas próprias; screenshots, instruções, classificação etária e declaração de IA |
| **GameFlare** | bridge | conta bloqueada por login; não enviar até desbloquear |

Regras universais: `index.html` na raiz, paths relativos, inglês, sem requests
externos, sem botão próprio de fullscreen, sem links externos, áudio destravado
no primeiro gesto, safe area, DPR 1 em mobile low-memory.

## 5. Release

Nenhuma tag/release sem aprovação explícita. O processo é manual.

1. Rodar a bateria completa (`typecheck`, `test`, `validate:content`, bridge
   config, `build`, `test:e2e`, `package`).
2. Teste humano: tutorial, campanha, Endless, ads, save, pause, clean e portal.
3. Revisar assets de store da versão (os antigos são 0.6.1; o Y8 é 0.8.0).
4. Subir o ZIP no portal certo (bridge × clean).
5. Repetir o teste no iframe/QA do portal, incluindo rewarded real na Playgama.
6. Registrar versão, data e resultado no README/CHANGELOG.
7. Só depois de aprovação: tag/release.

## 6. Store assets

| Asset | Dimensão | Uso |
|---|---|---|
| Capa 16:9 | 1920×1080 | CrazyGames, itch.io, Y8 Landscape Promo |
| Capa 2:3 | 800×1200 | CrazyGames |
| Capa 1:1 | 800×800 | CrazyGames |
| Capa portrait | 1080×1920 | Playgama, Y8 Portrait Promo |
| Screenshots | 390×844 | itch.io/Playgama (9) |
| Y8 Standard | 760×570 (6) | Y8 |
| Y8 Widescreen | 1280×720 (6) | Y8 |
| Y8 Landscape Promo | 1920×1080 (3) | Y8 |
| Y8 Portrait Promo | 1080×1920 (3) | Y8 |
| Y8 Game Card | 760×570 (3) | Y8 |
| Y8 gameplay video | 1280×720, ≥15 s, contínuo | Y8 (o preview editado não serve) |

O conjunto `store/y8/` é da 0.8.0 (6 standard, 6 widescreen, 3 landscape promo,
3 portrait promo, 3 game cards e vídeo de ~30 s). Capas/screenshots/previews
antigos de `store/covers/`, `store/screenshots/` e `store/video/` são da 0.6.1
e precisam de regeneração/revisão antes de reutilizar.

## 7. Store copy (inglês)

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

## 8. Armadilhas conhecidas

- Bridge × clean: o clean não pode conter strings/arquivos da Playgama ou do
  CrazyGames; o package valida isso.
- Playgama: o runtime externo pode emitir `closed` antes de `rewarded`; a janela
  de 500 ms e o `rewardedState` existem por isso.
- Rewarded de 15–30 s: timeout curto é bug; o adapter separa abrir (15 s) de
  aberto (180 s).
- Y8: vídeo tem que ser gameplay contínuo; o preview editado é rejeitado.
- CrazyGames: o shell portrait é intencional; reenvio sem feedback específico
  tende a repetir a recusa.
- iframe: se `localStorage` for bloqueado, o clean cai para memória e mostra o
  aviso de storage.
- Hash de ZIP muda a cada rebuild; confirme no manifesto.

## 9. Referências oficiais

- Playgama Bridge: <https://wiki.playgama.com/playgama/bridge-sdk/api.md> ·
  <https://github.com/playgama/bridge>
- Playgama ads: <https://wiki.playgama.com/playgama/bridge-sdk/api/advertisement/rewarded.md>
- Y8: <https://developer.y8.com/>
- Lagged: <https://lagged.dev/signup>
- itch.io: <https://itch.io/docs/creators/html5>
- CrazyGames: <https://docs.crazygames.com/requirements/technical/>
- Kongregate: <https://blog.kongregate.com/hc/en-us/articles/44205164389005>
