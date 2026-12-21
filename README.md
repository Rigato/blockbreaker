# Bricklike

Portrait block breaker with roguelite progression. The repository, package, live
URL and ZIP keep the technical slug `blockbreaker`. The game is built with
Phaser 3.90, strict TypeScript, Vite 8, Vitest and Playwright.

**Live:** itch.io and Playgama at `0.9.0` · **GitHub Pages:** bridge `0.9.1` · **Local:** `0.10.0` (push pendente)

## Estado atual

| Item | Valor |
|---|---|
| Versão | `0.10.0` (local no branch de trabalho; push para a `main` pendente) |
| Publicado | `0.9.0` no itch.io e Playgama (bridge) |
| Y8 | `0.8.0` em análise; o ZIP `y8` depende de `VITE_Y8_APP_ID`/`VITE_Y8_GAME_ID` |
| Lagged | pendente; o ZIP `lagged` depende de `VITE_LAGGED_DEV_ID`/`VITE_LAGGED_PUB_ID` |
| CrazyGames | `0.8.0` clean recusada; a `0.9.1` clean não foi enviada |
| GitHub Pages | bridge `0.9.1` |
| Ads na Playgama | rewarded revive real e Menu pós-rewarded validados na `0.8.1` (2026-11-28) |
| Gates | 599 unit / 43 arquivos; 49 E2E; conteúdo 19 fases / 71 ondas / 2.781 blocos / 9.392 XP |
| Targets | 6: `bridge`, `clean`, `yandex`, `y8`, `lagged` e `mock` (dev) |
| Próximo passo | push da `0.10.0`; configurar os IDs Y8/Lagged e gerar os ZIPs; validar a `0.9.1` no Pages; decidir o envio da `0.9.1` clean ao CrazyGames |

Nenhuma tag ou GitHub Release foi criada. O estado detalhado de publicação,
riscos e próximos passos vive aqui; não há handoff versionado.

## Conteúdo

- **3 mundos:** I · Crystal Vale, II · Neon Lattice, III · Rustwake.
- **18 fases + tutorial:** 69 ondas de campanha / 71 com tutorial.
- **17 blocos, 10 elementos, 9 chefes, 17 perks + 19 mods.**
- **Endless** abre no clear da fase 6.
- **Save v3:** `unlockedPhase` 0..18; a run ativa não é salva.

## Comandos

```bash
npm ci
npm run typecheck
npm test                 # 599 unit / 43 arquivos
npm run validate:content
node scripts/validate-bridge-config.mjs
npm run dev              # mock (padrão do dev)
npm run build            # dist/ (bridge) + dist-clean/ (clean)
npm run test:e2e         # bridge 4173 + mobile + clean 4174
npm run package          # bridge + clean: 2 ZIPs + manifestos
npm run package:all      # 5 ZIPs + manifestos (bridge, clean, yandex, y8, lagged)
```

Comandos por target: `build:bridge`, `build:clean`, `build:yandex`,
`build:y8`, `build:lagged`; `package:bridge`, `package:clean`,
`package:yandex`, `package:y8`, `package:lagged`; `preview` (bridge),
`preview:clean`. `package:y8` e `package:lagged` exigem os IDs no ambiente
(veja `.env.example`); `mock` é só dev e não é empacotável.

## Documentos

`AGENTS.md` é o contrato operacional para agentes e não entra na contagem
abaixo. Os documentos vivos são seis (mais `docs/archive/` e `docs/old/`, que
não são vivos):

| Documento | Use para | Leitura |
|---|---|---|
| [`docs/GDD.md`](docs/GDD.md) | design atual: regras, sistemas, conteúdo, economia | sob demanda, por seção |
| [`docs/platforms-mobile.md`](docs/platforms-mobile.md) | build, portais, SDK multi-target, ads, packaging, release, store | sob demanda, por seção |
| [`docs/QA.md`](docs/QA.md) | gates, playtest, devices, performance | ao testar |
| [`CHANGELOG.md`](CHANGELOG.md) | o que mudou por versão | busca, não leitura integral |
| [`docs/DECISIONS.md`](docs/DECISIONS.md) | por que uma decisão foi tomada | quando houver dúvida |
| [`docs/archive/`](docs/archive/README.md) | material histórico | nunca como fonte |
| [`docs/old/`](docs/old/adaptador-multi-sdk-para-plataformas-web.md) | spec superseded (rascunho multi-SDK) | nunca como fonte |

Regras de leitura para agentes:

1. Leia `AGENTS.md` e este README primeiro.
2. Para design/gameplay, abra apenas a seção relevante do GDD.
3. Para build/portal/release, abra apenas a seção relevante de
   `docs/platforms-mobile.md`.
4. Para testes, use `QA.md`.
5. Para histórico ou “por que assim?”, busque em `CHANGELOG.md` e
   `DECISIONS.md`.
6. `docs/archive/` e `docs/old/` não são fontes de verdade.

O GDD e o guia de plataformas (`docs/platforms-mobile.md`) são sempre **o
estado atual**. O “original” de kickoff é o primeiro commit/tag, não um segundo
arquivo. O histórico fica no git, no CHANGELOG, em `docs/archive/` e em
`docs/old/` (specs superseded).

## Estrutura

```text
src/            jogo (Phaser, simulação, UI, plataforma)
tests/          unitários e Playwright
docs/           GDD, platforms-mobile, QA, DECISIONS, archive, old
scripts/        build, package, validação de conteúdo e perf
public/         runtime vendorizado, config e assets do jogo
store/          assets de loja (não são docs de gestão)
dist/           build bridge
dist-clean/     build clean
dist-yandex/    build yandex
dist-y8/        build y8
dist-lagged/    build lagged
dist-mock/      build mock (dev)
release/        ZIPs + manifestos (gerados, não commitados)
```

## Builds

| Target | SDK | Destino | Saída |
|---|---|---|---|
| `bridge` | Playgama Bridge 2.4.4 local | Playgama, itch.io | `dist/` + `blockbreaker-web.zip` (`manifest.json`) |
| `clean` | nenhum | CrazyGames Basic, Kongregate | `dist-clean/` + `blockbreaker-web-clean.zip` (`manifest-clean.json`) |
| `yandex` | Yandex SDK `./sdk.js` (host) | Yandex Games | `dist-yandex/` + `blockbreaker-web-yandex.zip` (`manifest-yandex.json`) |
| `y8` | Y8 SDK via CDN (`y8.min.js`) | Y8 | `dist-y8/` + `blockbreaker-web-y8.zip` (`manifest-y8.json`) |
| `lagged` | Lagged SDK via CDN (`lagged.js`) | Lagged | `dist-lagged/` + `blockbreaker-web-lagged.zip` (`manifest-lagged.json`) |
| `mock` | nenhum (fallback) | dev (`npm run dev`) | `dist-mock/`, não empacotável |

**Nunca** envie um ZIP ao portal errado: `bridge` é só para Playgama/itch.io,
`clean` só para CrazyGames Basic/Kongregate, `yandex` só para Yandex Games,
`y8` só para Y8 e `lagged` só para Lagged. O clean não contém Playgama,
SDK/strings do CrazyGames nem ads; cada target tem sua própria lista de termos
proibidos e allowlist de hosts (ver `docs/platforms-mobile.md`).

## Licença e créditos

O código do jogo é do projeto. Phaser, Silkscreen e Playgama Bridge mantêm suas
licenças em `public/licenses/` e nos notices do repositório.
