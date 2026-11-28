# AGENTS.md — Bricklike

## Contexto

- Leia `README.md` primeiro: estado atual, comandos, mapa dos documentos e
  política de leitura. Ele é o handoff.
- Consulte `docs/GDD.md`, `docs/PLATFORM.md` e `docs/QA.md` por seção, sob
  demanda; não carregue o documento inteiro sem necessidade.
- `docs/archive/` é histórico e read-only: não leia por padrão e não use como
  fonte.
- Documentos são sempre o estado atual. Não crie handoff, status ou gap analysis
  versionados; o histórico fica no git e no `CHANGELOG.md`.

## Comandos

- Bateria: `npm run typecheck`, `npm test`, `npm run validate:content`,
  `node scripts/validate-bridge-config.mjs`, `npm run build`,
  `npm run test:e2e`, `npm run package`.
- Rode a bateria completa antes de mudanças em gameplay, save, conteúdo ou
  plataforma.
- `npm run build` gera **dois** targets: `dist/` (bridge) e `dist-clean/`
  (clean). `npm run package` gera `blockbreaker-web.zip` e
  `blockbreaker-web-clean.zip` + manifestos.

## Invariantes

- Plataforma sempre via `PlatformService`; nunca `if (platform)` no gameplay.
- Storage sempre via `StorageService`; `localStorage` direto só em
  `src/storage/BrowserStorage.ts`.
- Simulação em 120 Hz; não altere o passo fixo por conveniência de renderer/UI.
- Ads com fallback; rewarded só paga no estado `rewarded`; cooldown único de
  60 s; clean sem ads.
- Save v3; a run ativa não é salva.

## Aprovação

- Não publique, não crie tag/release nem altere schema de save,
  `PlatformService`, catálogo de perks ou economia sem aprovação explícita.
- Não regenere ou substitua assets de loja sem revisão humana.
- CrazyGames Basic e Kongregate recebem o ZIP **clean**; Playgama, Y8, Lagged e
  itch.io recebem o **bridge**. Nunca envie o bridge ao CrazyGames nem o clean
  à Playgama/Y8/Lagged/itch.

## Fluxo

- Atualize `README.md` (estado atual), `CHANGELOG.md` e `docs/DECISIONS.md`
  quando a mudança exigir.
- UI e metadata em inglês; respostas ao usuário em português.
- Subagentes: `opencode-go/deepseek-v4.1-flash#high`; worktrees em
  `/tmp/opencode`; sem merge/push na `main`.
