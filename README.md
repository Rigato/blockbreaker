# Bricklike

Portrait block breaker with roguelite progression. The repository, package, live
URL and ZIP keep the technical slug `blockbreaker`. The game is built with
Phaser 3.90, strict TypeScript, Vite 8, Vitest and Playwright.

**Live:** itch.io and Playgama at `0.8.1` · **GitHub Pages:** bridge `0.9.0` (test build)

**Portals:** the `0.9.0` has no portal upload yet; use the Pages build for device testing.

## Estado atual

| Item | Valor |
|---|---|
| Versão | `0.9.0` |
| Publicado | `0.8.1` no itch.io e Playgama; a `0.9.0` é build de teste |
| Y8 | `0.8.0` em análise |
| CrazyGames | `0.8.0` clean recusada; a `0.8.1` clean não foi enviada |
| GitHub Pages | bridge `0.9.0` (test build) |
| Ads na Playgama | rewarded revive real e Menu pós-rewarded validados na `0.8.1` (2026-11-28) |
| Gates | 468 unit / 38 arquivos; 49 E2E; conteúdo 19 fases / 71 ondas / 2.781 blocos / 9.392 XP |
| Próximo passo | testar a árvore do Workshop, a evolução e a migração do save no celular; depois package e QA de portal |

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
npm test                 # 468 unit
npm run validate:content
node scripts/validate-bridge-config.mjs
npm run build            # dist/ (bridge) + dist-clean/ (clean)
npm run test:e2e         # bridge 4173 + mobile + clean 4174
npm run package          # dois ZIPs + manifestos
```

Comandos por target: `build:bridge`, `build:clean`, `package:bridge`,
`package:clean`, `preview`, `preview:clean`.

## Documentos

`AGENTS.md` é o contrato operacional para agentes e não entra na contagem
abaixo. Os documentos vivos são seis:

| Documento | Use para | Leitura |
|---|---|---|
| [`docs/GDD.md`](docs/GDD.md) | design atual: regras, sistemas, conteúdo, economia | sob demanda, por seção |
| [`docs/PLATFORM.md`](docs/PLATFORM.md) | build, portais, SDK, ads, release, store | sob demanda, por seção |
| [`docs/QA.md`](docs/QA.md) | gates, playtest, devices, performance | ao testar |
| [`CHANGELOG.md`](CHANGELOG.md) | o que mudou por versão | busca, não leitura integral |
| [`docs/DECISIONS.md`](docs/DECISIONS.md) | por que uma decisão foi tomada | quando houver dúvida |
| [`docs/archive/`](docs/archive/README.md) | material histórico | nunca como fonte |

Regras de leitura para agentes:

1. Leia `AGENTS.md` e este README primeiro.
2. Para design/gameplay, abra apenas a seção relevante do GDD.
3. Para build/portal/release, abra apenas a seção relevante de `PLATFORM.md`.
4. Para testes, use `QA.md`.
5. Para histórico ou “por que assim?”, busque em `CHANGELOG.md` e
   `DECISIONS.md`.
6. `docs/archive/` não é fonte de verdade.

O GDD e a Platform Spec são sempre **o estado atual**. O “original” de kickoff
é o primeiro commit/tag, não um segundo arquivo. O histórico fica no git e no
CHANGELOG.

## Estrutura

```text
src/            jogo (Phaser, simulação, UI, plataforma)
tests/          unitários e Playwright
docs/           GDD, PLATFORM, QA, DECISIONS, archive
scripts/        build, package, validação de conteúdo e perf
public/         runtime vendorizado, config e assets do jogo
store/          assets de loja (não são docs de gestão)
dist/           build bridge
dist-clean/     build clean
release/        ZIPs + manifestos (gerados, não commitados)
```

## Builds

| Target | SDK | Destino | Saída |
|---|---|---|---|
| `bridge` | Playgama Bridge 2.4.4 local | Playgama, Y8, Lagged, itch.io | `dist/` + `blockbreaker-web.zip` |
| `clean` | nenhum | CrazyGames Basic, Kongregate | `dist-clean/` + `blockbreaker-web-clean.zip` |

**Nunca** envie o bridge ao CrazyGames nem o clean à Playgama/Y8/Lagged/itch.
O clean não contém Playgama, SDK/strings do CrazyGames nem ads.

## Licença e créditos

O código do jogo é do projeto. Phaser, Silkscreen e Playgama Bridge mantêm suas
licenças em `public/licenses/` e nos notices do repositório.
