# AGENTS.md — Bricklike

## Comandos

- Bateria: `npm run typecheck`, `npm test`, `npm run validate:content`,
  `node scripts/validate-bridge-config.mjs`, `npm run build`,
  `npm run test:e2e`, `npm run package`.
- Rode a bateria completa antes de mudanças em gameplay, save, conteúdo ou
  plataforma.
- `npm run build` gera **dois** targets: `dist/` (bridge) e `dist-clean/`
  (clean). `npm run package` gera `blockbreaker-web.zip` (bridge) e
  `blockbreaker-web-clean.zip` (clean) + manifestos.
- CrazyGames Basic e Kongregate recebem o ZIP **clean**; Playgama, Y8, Lagged e
  itch.io recebem o **bridge**. Nunca envie o bridge ao CrazyGames.

## Projeto

- `src/` jogo, `tests/` testes, `docs/` documentação.
- Stack: Phaser 3.90, TypeScript estrito, Vite 8, Vitest, Playwright,
  Playgama Bridge 2.4.4.

## Documentação

Padrão para este e futuros projetos: **6 documentos**, sempre no estado atual.
Histórico fica no git, no CHANGELOG e em `docs/archive/`.

| Documento | O que vai nele |
|---|---|
| `README.md` | pitch, comandos, estado atual (versão, portais, gates, próximo), mapa dos docs e política de leitura |
| `docs/GDD.md` | design atual: pilares, loop, regras, sistemas, conteúdo, progressão, economia, ads |
| `docs/PLATFORM.md` | build, portais, SDK, storage, ads, release, store assets e copy |
| `docs/QA.md` | gates, matriz de testes, playtest, devices, performance e critério de release |
| `CHANGELOG.md` | o que mudou por versão, append-only |
| `docs/DECISIONS.md` | decisões e o porquê, append-only |

Regras:

- Um documento por pergunta; não duplique fatos entre eles. Versão vem de
  `package.json`, contagens de `validate:content`, mecânica do código/testes.
- O GDD e a Platform Spec são sempre a versão atual. O “original” de kickoff é
  o primeiro commit/tag, não um arquivo paralelo.
- Proposta/ideia não implementada vive em `docs/archive/` com prazo; não vira
  documento vivo.
- Não crie handoff/status/gap-analysis versionados. O estado atual é o README.
- `docs/archive/` não é fonte de verdade e não deve ser lido por padrão.
- Se uma seção crescer demais, promova-a a documento; não crie documento antes
  da necessidade.

Leitura padrão para agentes:

1. `AGENTS.md` + `README.md`.
2. Design/gameplay: seção relevante de `docs/GDD.md`.
3. Build/portal/release: seção relevante de `docs/PLATFORM.md`.
4. Testes: `docs/QA.md`.
5. Histórico/decisões: `CHANGELOG.md` e `docs/DECISIONS.md` via busca.
6. `docs/archive/` nunca.

## Regras

- Não publique, não crie tag/release nem altere o schema de save,
  `PlatformService`, catálogo de perks ou economia sem aprovação.
- Preserve: sem `if (platform)` no gameplay, sem `localStorage` direto,
  simulação em 120 Hz, ads com fallback.
- UI e metadata em inglês; respostas ao usuário em português.
- Subagentes: `opencode-go/deepseek-v4.1-flash#high`; worktrees em
  `/tmp/opencode`; sem merge/push na `main`.
