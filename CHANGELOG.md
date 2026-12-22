# Changelog — Bricklike

Formato: versão, data e mudanças de produto/build. O histórico detalhado de
design fica no git; os documentos antigos estão em `docs/archive/`.

## v0.11.0 — 2026-12-22

- CrazyGames removido como alvo de submissão mobile: `CrazyGamesAdapter`,
  detecção nativa no boot bridge e a identidade `crazygames` de
  `PlatformSource` foram removidos; o boot `bridge` sempre carrega o runtime
  Playgama vendorizado (que mantém suporte a hosts CrazyGames no runtime).
- `clean` passa a ser Kongregate-only; `forbiddenTerms` do clean e o host
  `sdk.crazygames.com` na allowlist do bridge permanecem como safety net.
- Docs (README, AGENTS, GDD, QA, platforms-mobile, DECISIONS, store) e aviso
  de tamanho do clean atualizados; package.json em `0.11.0`.
- Sem mudanças de gameplay. Gates: 559 unit / 42 arquivos.

## v0.10.0 — 2026-12-21

- Plataforma multi-SDK: adapters Yandex Games (`YandexAdapter`), Y8
  (`Y8Adapter`) e Lagged (`LaggedAdapter`) via contrato `PlatformService`;
  lifecycle, ads com timeouts/janela de 500 ms, storage com fallback de
  memória e allowlists de hosts por portal.
- Boot por target (`@boot-target`): `mock` vira o padrão do `npm run dev`;
  `vite build`/`preview` seguem `bridge`.
- Build/empacotamento dos targets de portal + mock: `dist-yandex/`,
  `dist-y8/`, `dist-lagged/`, `package:{yandex,y8,lagged}`; `package:all` gera
  os 5 ZIPs + manifestos; isolamento por ZIP (`forbiddenTerms` e `allowedHosts`
  por target); `package:y8`/`package:lagged` falham sem IDs no ambiente; `mock`
  é rejeitado no package.
- Docs: `docs/PLATFORM.md` vira `docs/platforms-mobile.md` (guia reutilizável +
  específicos do jogo); spec superseded em `docs/old/`; README, AGENTS, QA e
  DECISIONS atualizados, incluindo a regra de subagentes no AGENTS.md.
- Sem mudanças de gameplay. Gates: 599 unit / 43 arquivos.

## v0.9.1 — 2026-12-07

- HUD: o botão de perks sai do canto inferior esquerdo (área do paddle) e entra
  na barra superior, ao lado do pause; o popover abre ancorado na barra.
- Arcane Turret: só começa a atirar depois do lançamento explícito da bola na
  onda; o timer não acumula com a bola presa, como no Prism Laser.
- Gates: 470 unit / 38 arquivos; 49 E2E.

## v0.9.0 — 2026-11-28

- Catálogo base em 17 perks (10 starters + 7 unlocks) e 19 perk mods; total de
  925 Sparks, 370 só nos mains.
- Workshop em árvore por perk-base: Starters + Tiers 1–4, nós principais e
  subnós, detalhe fixo, toggle Tree/List e filtro Affordable.
- Mods são evoluções: comprados no Workshop, escolhidos no level-up, um ativo
  por perk por run; o slot consome o level-up e trava os outros ramos da base.
- Momentum removido; migração devolve 35 Sparks.
- Boss Slayer vira mod de Power Ball com cargas visíveis e persistentes.
- Laser Focus, Overcharge e Conductor viram mods do Prism Laser; IDs antigos
  preservados.
- Save v3 mantido; `meta.unlocks` aceita perks e mods.
- Gates: 468 unit / 38 arquivos; 49 E2E; conteúdo 19 fases / 71 ondas / 2.781
  blocos / 9.392 XP.
- Publicado no itch.io e na Playgama em 2026-11-29 (bridge `0.9.0`); GitHub
  Pages também em bridge `0.9.0`. Y8 e CrazyGames seguem nas versões anteriores.

## v0.8.1 — 2026-11-28

- Corrige o rewarded revive na Playgama: 15 s para abrir, 180 s com o anúncio
  aberto, janela de 500 ms para `closed → rewarded` e consulta a
  `advertisement.rewardedState`.
- Cooldown único de 60 s para qualquer ad (wave, results, pause, rewarded);
  Menu após rewarded não toca outro anúncio.
- Lock de anúncio em andamento no Bridge e no CrazyGames; `AdOverlay` com safety
  de 300 s; CrazyGames re-arma timeout em `adStarted`.
- Publicado no itch.io e na Playgama. Gates: 447 unit / 48 E2E.
- Validado na Playgama: rewarded revive real paga e o Menu pós-rewarded não
  toca outro anúncio.

## v0.8.0 — 2026-11-27

- Dois targets de build: `dist/` (bridge, Playgama 2.4.4 local) e `dist-clean/`
  (clean, sem Playgama, sem SDK/strings do CrazyGames, sem ads).
- Boot por alias `@boot-target`; `CleanAdapter` + `BrowserStorage` com fallback
  para memória; pausa por `visibilitychange`/blur/focus.
- `npm run package` gera dois ZIPs + manifestos; package valida allowlist do
  bridge e proíbe termos do CrazyGames/Playgama no clean.
- Conjunto Y8 0.8.0 (6 standard, 6 widescreen, 3 landscape promo, 3 portrait
  promo, 3 game cards e vídeo contínuo).
- Publicado no itch.io e na Playgama. Gates: 440 unit / 46 E2E.

## v0.7.2 — 2026-11-26

- Playgama Bridge 2.4.4 e runtime vendorizado.
- Correção do ímã do último bloco do tutorial: giro adaptativo 3,5→20 rad/s
  evita órbita estável.
- Jogo aceito e publicado na Playgama; build em auto-certificação.

## v0.7.1 — 2026-11-24

- Tutorial simplificado: 2 ondas, 12 blocos, 15 XP, 1 level up, 2 coach marks,
  paddle 2× e ímã do último bloco.
- Giant Ball +40% de raio por nível (máx. +80%); bola colorida por dano
  (branco→amarelo→laranja→vermelho→roxo).
- Pierce: hit direto com excesso ≥1 atravessa; igual/menor quica; só bola.
- Gates: 428 unit / 43 E2E.

## v0.7.0 — 2026-11-16

- Mundos II · Neon Lattice e III · Rustwake: 18 fases / 71 ondas; 8 blocos e 3
  elementos novos; 6 chefes; save v3.
- Overlap de velocidade entre mundos e hard cap de 1.100 para rails; mapas por
  mundo com pílulas I/II/III e debug de ondas.
- Gates: 419 unit / 43 E2E.

## v0.6.1 — 2026-11-12

- Tier 4: Overkill (100), Shield Bash (110), Conductor (120); catálogo em 22
  perks e 12 unlocks em quatro tiers.
- Economia de Sparks por onda/combo/chefe/clear/first clear, teto 250 e
  anti-farm; chip/toast no HUD e breakdown nos results.
- Workshop como card de progressão; save v2 inalterado.
- Publicado no itch.io e no sandbox da Playgama. Gates: 396 unit / 37 E2E.

## v0.6.0 — 2026-11-12

- Metaprogressão horizontal: 10 starters, 9 unlocks, Sparks e Workshop.
- Perks reworkadas: Momentum, Bombardier, Boss Slayer e Hot Streak.
- Save v2 com `meta: { sparks, unlocks }`; ofertas filtram perks bloqueadas.
- Gates: 375 unit / 36 E2E.

## v0.5.1 — 2026-11-11

- Tutorial jogável/pulável com gate do level 1, coach marks e skip.
- Campanha em 20 ondas (2/3/3/3/4/5); edge assist do toque; gate explícito do
  laser; nova política de ads; aviso de storage; side art desktop.
- Publicado no itch.io/Playgama. Gates: 329 unit / 31 E2E.

## v0.4.0 — 2026-11-10

- Redesign visual dos blocos, menu Campaign/Endless, fundo animado, seleção de
  fases temática, settings, HUD compacto, How to Play/About Us.
- Interstitials e rewarded revive 1×/run; `campaignComplete`.

## v0.3.0 — 2026-11-09

- Modo Endless: fase infinita, velocidade 660→1100, 4→12 linhas, chefe a cada 5
  ondas, save `endless`, results próprios.

## v0.2.0 — 2026-11-08

- Campanha de 6 fases/21 ondas, 9 blocos, 7 elementos, 3 chefes, 19 perks,
  desafios, zoom de layout, encerramentos e save 1..6.

## v0.1.0-mvp — 2026-11-08

- Primeira build publicada no itch.io: 3 fases × 3 ondas, 3 blocos, 11 perks,
  sem chefes.
