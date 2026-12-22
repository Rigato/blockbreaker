# QA — Bricklike

**Atualizado:** 2026-12-22  
**Escopo:** como validar o jogo e o pacote. Comandos e critérios atuais; o
protocolo longo de performance e o playtest antigo ficam em
[`archive/qa/`](archive/qa/).

## 1. Gates automáticos

| Gate | Comando | Referência |
|---|---|---|
| TypeScript | `npm run typecheck` | 0 erros |
| Unitários | `npm test` | 559 testes / 42 arquivos |
| Conteúdo | `npm run validate:content` | 19 fases / 71 ondas / 2.781 blocos / 9.392 XP; 17 perks + 19 mods |
| Bridge config | `node scripts/validate-bridge-config.mjs` | schema 2.4.4, sem URLs externas |
| Build | `npm run build` | `dist/` + `dist-clean/` |
| E2E | `npm run test:e2e` | 49 testes: bridge desktop, mobile e clean |
| Pacote | `npm run package` | bridge 20 arquivos / clean 17 |

Os testes unitários cobrem simulação, progressão, perks/mods, save, conteúdo,
plataforma, ads, bridge/clean e UI. O E2E cobre boot, tutorial, campanha, Endless, mapas,
Workshop, evolução, ads, revive, layout, storage e clean.

## 2. Camadas de teste

- **Simulação:** colisões, pierce, blocos, elementos, chefes, física e passo
  fixo de 120 Hz.
- **Conteúdo:** `validate-content` verifica fases, ondas, blocos, XP,
  dificuldade não-regressiva, chefes, IDs únicos de perks/mods, pais de mods,
  custos e tiers.
- **Plataforma:** adapters bridge/clean/mock, storage, ads, eventos e timeouts.
- **UI/E2E:** fluxo real no navegador, incluindo iframe/clean e mobile.
- **Pacote:** `package.mjs` valida allowlist do bridge e proíbe
  Playgama e termos de outros portais no clean.

## 3. QA manual por run

Antes de release, testar em build recém-gerada:

- [ ] Tutorial: coach marks, skip, paddle 2×, ímã do último bloco, primeira perk.
- [ ] Campanha: fases 1, 4, 6, 12 e 18; chefe, timer, `noLaser`, `noMultiball`,
  `gust`, belt/rail/press.
- [ ] Endless: ondas 1, 5, 10 e 20+; recorde e results sem Next.
- [ ] Save: reload preserva `unlockedPhase`, Sparks, unlocks e settings;
  `?resetSave=1` limpa.
- [ ] Pause: P, settings, retomar; relógio não conta pause/level-up/ads.
- [ ] Ads: tutorial sem ads; interstitial no múltiplo de 3; rewarded revive;
  Menu após rewarded não toca outro ad; cooldown de 60 s.
- [ ] Workshop 0.9: árvore Starters/T1–T4, subnós ligados, Tree/List,
  Affordable, compra de perk e mod, mod de perk bloqueada pede o pai.
- [ ] Evolução 0.9: slot abaixo dos 3 cards, setas, tecla 4, consome o level-up,
  trava os outros mods da base e mostra o mod no popover de perks.
- [ ] Save 0.9: save 0.8 com Momentum devolve 35 Sparks uma vez, mantém os IDs
  reclassificados e não duplica o refund no reload.
- [ ] Clean: sem requests a Playgama/SDKs de portal, sem botão de ad, storage
  persistindo, aviso de fallback quando aplicável.
- [ ] Layout: 320×568, 390×844, 430×932, 907×510, 1216×684, 1280×720 e
  1920×1080; portrait, safe area, sem scrollbar.
- [ ] Desktop/mouse: jogar uma fase com mouse (mover para controlar o paddle,
  clicar para lançar, clicar card e pause), alvos de clique confortáveis e
  janela escalando bem; requisito do Y8 (~89% do tráfego é desktop).
- [ ] Áudio: primeiro gesto, mute em background/ad, retomada.
- [ ] Console/Network: sem erro, 404 ou request externo inesperado.

## 4. Devices

Mínimo antes de portal:

- 2 Android/Chrome (um de entrada/4 GB se possível);
- 1 iPhone/Safari;
- 1 desktop Chrome/Edge (incluindo uma fase jogada com mouse/teclado);
- 1 iframe no QA do portal (Playgama/Kongregate).

Registrar modelo, OS, browser, DPR, memória e resultado. O bot de QA não
substitui jogador.

## 5. Playtest humano

Protocolo para validar diversão, ritmo e balance:

- **Amostra:** 5 pessoas que nunca jogaram a build; 3 runs por pessoa; sessão de
  25–35 min.
- **Facilitador:** não ensina controles; só observa, cronometra e pergunta.
- **Métricas por run:** tempo até o primeiro lançamento, duração, resultado,
  ondas, level ups, perks oferecidas/escolhidas, mortes, retries, ads vistos,
  intenção de repetir (1–5) e comentários. Template:
  [`qa/run-log-template.csv`](qa/run-log-template.csv).
- **Metas iniciais:** tutorial ≤90 s e skip compreendido; 4/5 completam a fase 1
  em ≤3 tentativas; run de 120–300 s com 3–5 level ups; ≥3 arquétipos de perk;
  nenhuma perk dominando >70% das ofertas; primeiro unlock em 1–2 runs.
- **Perguntas:** controle/edge assist, clareza de XP/perk, poder crescente,
  tutorial, ads, Workshop e o que mudaria primeiro.

O rewarded real e o Menu pós-rewarded foram validados na Playgama com a 0.8.1
(2026-11-28). O playtest da 0.9.1 deve incluir a árvore do Workshop, a escolha
de evolução e a regra de um mod ativo por perk.

## 6. Performance

Protocolo detalhado e histórico em
[`archive/qa/performance-testing.md`](archive/qa/performance-testing.md).
Resumo operacional:

```bash
npm run build
npm run preview
node scripts/perf-smoke.mjs --base-url http://127.0.0.1:4173 --cpu 4 --duration 30
```

Critérios de PASS em CPU 4× nos seis viewports:

| Métrica | PASS | WARN | FAIL |
|---|---:|---:|---:|
| Boot | ≤5 s | 5–15 s | >15 s |
| FPS médio | ≥55 | 45–54,9 | <45 |
| p95 frame time | ≤20 ms | 20–25 ms | >25 ms |
| 1% low FPS | ≥30 | 20–29,9 | <20 |
| Heap pós-GC | ≤300 MB | 300–500 MB | >500 MB |
| Erros/404 | 0 | — | qualquer |

Em CPU 6×, aceitar FPS médio ≥45 e p95 ≤25 ms como WARN investigável. Headless/
SwiftShader não serve como aprovação; registrar hardware, browser, viewport e
DPR.

## 7. Critério de release

1. Todos os gates automáticos verdes.
2. QA manual do checklist acima, incluindo build bridge e clean.
3. Teste no iframe/QA do portal de destino.
4. Rewarded real validado no portal com ads.
5. Assets de store da versão revisados.
6. Sem P0/P1 aberto; P2 documentado como risco.
7. Aprovação humana explícita para upload, tag ou release.

> **Aviso `release/`:** `npm run package` (`bridge` + `clean`) e
> `npm run package:all` apagam todo o conteúdo de `release/` antes de gerar os
> ZIPs, derrubando artefatos de outros targets que estejam lá. Antes de rodar
> package de outro conjunto de targets, mova/proteja os ZIPs e manifestos
> existentes; para restaurar, re-zipe do `dist-<target>/` intacto e confira o
> `sha256` contra o manifesto (ou re-build + package do target com os IDs).
> Detalhes em `docs/platforms-mobile.md` §12.
