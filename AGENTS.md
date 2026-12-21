# AGENTS.md — Bricklike

## Contexto

- Leia `README.md` primeiro: estado atual, comandos, mapa dos documentos e
  política de leitura. Ele é o handoff.
- Consulte `docs/GDD.md`, `docs/platforms-mobile.md` e `docs/QA.md` por
  seção, sob demanda; não carregue o documento inteiro sem necessidade.
- `docs/archive/` e `docs/old/` são histórico/superseded e read-only: não leia
  por padrão e não use como fonte.

## Documentação

A estrutura canônica é fixa: `README.md`, `docs/GDD.md`,
`docs/platforms-mobile.md`, `docs/QA.md`, `CHANGELOG.md` e `docs/DECISIONS.md`.

- Cada informação tem um dono: estado atual no README, design no GDD,
  plataforma no platforms-mobile, testes no QA, histórico no CHANGELOG e o
  porquê no DECISIONS. Não duplique.
- Não crie handoff, status, gap analysis, checklist ou spec versionados.
- Atualize README/CHANGELOG/DECISIONS quando a mudança exigir.
- Se uma seção crescer demais, proponha a promoção a documento antes de criar
  um arquivo novo.

## Comandos

- Bateria: `npm run typecheck`, `npm test`, `npm run validate:content`,
  `node scripts/validate-bridge-config.mjs`, `npm run build`,
  `npm run test:e2e`, `npm run package`.
- Rode a bateria completa antes de mudanças em gameplay, save, conteúdo ou
  plataforma.
- `npm run build` gera `dist/` (bridge) e `dist-clean/` (clean); por portal há
  `build:yandex`, `build:y8` e `build:lagged` (6 targets com o `mock` de dev).
  `npm run package` gera os ZIPs bridge + clean; `npm run package:all` gera os
  5 ZIPs + manifestos.

## Invariantes

- Plataforma sempre via `PlatformService`; nunca `if (platform)` no gameplay.
- Storage sempre via `StorageService`; `localStorage` direto só em
  `src/storage/BrowserStorage.ts`.
- Simulação em 120 Hz; não altere o passo fixo por conveniência de renderer/UI.
- Ads com fallback; rewarded só paga no estado `rewarded`; cooldown único de
  60 s; clean sem ads.
- Save v3; a run ativa não é salva.

## Aprovação

- Não publique em portal/store (itch.io, Playgama, Y8, CrazyGames, Kongregate,
  Lagged, GameFlare) nem crie tag/release sem aprovação explícita.
- GitHub Pages é a superfície de teste, não uma publicação de portal. O push de
  fim de trabalho na `main` atualiza o Pages; isso não conta como publicar nos
  portais.
- Não altere schema de save, `PlatformService`, catálogo de perks ou economia
  sem aprovação explícita.
- Não regenere ou substitua assets de loja sem revisão humana.
- Cada portal recebe só o seu ZIP: CrazyGames Basic e Kongregate recebem o
  **clean**; Playgama e itch.io recebem o **bridge**; Yandex Games recebe o
  **yandex**; Y8 recebe o **y8**; Lagged recebe o **lagged**. Nunca envie um
  ZIP ao portal errado (ex.: bridge ao CrazyGames, clean à Playgama/Y8/Lagged/
  itch, ou o ZIP de um SDK a outro portal). `package:y8` e `package:lagged`
  falham sem os IDs no ambiente.

## Fluxo

- Atualize `README.md` (estado atual), `CHANGELOG.md` e `docs/DECISIONS.md`
  quando a mudança exigir.
- UI e metadata em inglês; respostas ao usuário em português.
- Agente principal: ao fim de um trabalho, rode a bateria aplicável e **sempre**
  faça commit e push na `main`, salvo instrução explícita do usuário em
  contrário.
- No checkout principal, antes do push final, rode `npm run build` e
  `npm run package` e confirme os dois targets (`dist/` bridge e `dist-clean/`
  clean) e os dois ZIPs/manifestos na versão corrente. Build feito só no
  worktree não conta como entrega: `/tmp/opencode` pode desaparecer e o checkout
  principal fica com artefatos velhos.
- Subagentes: use os subagentes conforme configurados no sistema (opencode) —
  cada tipo (coder, debugger, explorer, verifier) tem seu próprio modelo
  pré-configurado; não especifique modelos manualmente nos dispatches, salvo
  quando o usuário pedir um modelo diferente no prompt. Sessões orquestradoras
  não implementam código nem executam testes diretamente: sempre delegam aos
  subagentes. Worktrees em `/tmp/opencode`; **nunca** façam merge/push na `main`
  — devolvem o trabalho ao agente principal.
