# Status de publicação — Bricklike

Versão publicada: **`0.8.1`** no **itch.io** e na **Playgama** (catálogo, fora do sandbox)  
Build: **`0.8.1`** (patch de ads publicado; sem tag ou GitHub Release)
Y8: **`0.8.0`** enviada; **aguardando resposta** do portal
CrazyGames: **`0.8.0` clean** enviada e **recusada**; sem motivo específico; pedir feedback antes de reenviar
Atualizado em: 2026-11-28  
Responsável pela submissão: **usuário (manual)**

Este arquivo é o registro de publicação. O `0.1.0-mvp` foi a primeira versão
publicada no itch.io; ele foi substituído manualmente pela `0.5.1`. A `0.5.1`
também está no sandbox da Playgama e foi submetida ao CrazyGames em 2026-11-11.
A `0.6.1` foi publicada manualmente no **itch.io** e no **sandbox da Playgama**
em 2026-11-12; o responsável fez testes básicos e considerou tudo ok. Nenhuma
tag ou GitHub Release foi criada.

A **0.8.1** é a linha atual, com Mundos II/III, save v3, tutorial
simplificado/assistido, Giant Ball maior, cor da bola por dano, pierce, builds
**bridge × clean** e a correção de ads. A `0.8.1` foi publicada no **itch.io** e
na **Playgama** (catálogo, fora do sandbox) em **2026-11-28**. A `0.8.0` fica
como build anterior; a `0.7.1` havia sido reprovada na auto-certificação por SDK
2.4.1 e a `0.7.2` (Bridge 2.4.4) ficou local. O Y8 recebeu a `0.8.0` e ainda não
respondeu. A CrazyGames recusou a `0.8.0` clean sem detalhar o motivo. Nenhuma
tag ou GitHub Release foi criada.

## Atualização 2026-11-28 — 0.8.1 (ads)

- **Causa raiz:** o rewarded revive armava um timeout de 15 s a partir do
  pedido; um criativo de 15–30 s resolvia `failed` enquanto ainda estava aberto.
  O listener era removido e o `rewarded` posterior era ignorado. O Menu dos
  results também não consultava o rewarded recente e pedia um interstitial.
- **Correção:** 15 s para abrir e 180 s com o anúncio aberto; janela de 500 ms
  para `closed → rewarded`; consulta a `advertisement.rewardedState`; lock de
  anúncio em andamento; `lastAdFinishedAt` único com cooldown de 60 s para
  wave, results, pause e rewarded; `AdOverlay` com safety de 300 s;
  `CrazyGamesAdapter` re-arma o timeout em `adStarted`.
- **Gates:** 447 testes / 37 arquivos; 48 E2E; conteúdo 19 fases / 71 ondas /
  2.781 blocos / 9.392 XP; bridge config ok; pacote bridge 20 arquivos
  (1.546.174 bytes) e clean 17 arquivos (1.431.541 bytes).
- **Publicação:** `0.8.1` bridge publicada no **itch.io** e na **Playgama** em
  2026-11-28; GitHub Pages com o mesmo bridge. Y8 segue na `0.8.0` e a
  CrazyGames segue recusada com a `0.8.0` clean.

## Atualização 2026-11-27 — 0.8.0 publicada

- **itch.io:** `0.8.0` bridge publicada em 2026-11-27.
- **Playgama:** `0.8.0` bridge publicada no catálogo, fora do sandbox.
- **Y8:** `0.8.0` enviada; aguardando resposta do portal.
- **CrazyGames:** `0.8.0` clean enviada e recusada, sem motivo específico. Não
  reenviar sem pedir feedback detalhado ao suporte.
- **GameFlare:** continua bloqueado por acesso; a `0.8.1` não foi enviada.
- **Tag/release:** nenhuma criada.

## Atualização 2026-11-26 — 0.8.0 bridge × clean

- O build agora tem **dois targets**: `bridge` (Playgama/Y8/Lagged/itch) e
  `clean` (CrazyGames Basic/Kongregate). O clean não contém runtime/config da
  Playgama nem o SDK nativo do CrazyGames.
- O clean usa **browser storage** com fallback para memória, **sem ads** e com
  pausa por `visibilitychange`/`blur`; o bridge continua igual.
- `npm run build` gera `dist/` e `dist-clean/`; `npm run package` gera
  `release/blockbreaker-web.zip` e `release/blockbreaker-web-clean.zip` com
  manifestos separados.
- O GitHub Pages continua publicando o **bridge** (`dist/`). O ZIP para o
  CrazyGames é sempre o **clean**.
- O conjunto de store do **Y8.com** foi gerado da 0.8.0: 6 standard 760×570,
  6 widescreen 1280×720, 3 landscape promo 1920×1080, 3 portrait promo
  1080×1920, 3 game cards 760×570 e 1 vídeo contínuo 1280×720 (29,97 s). Ver
  [`store/y8/`](../../store/y8/README.md) e a
  [`spec de assets de store`](../store-assets-spec.md).
- Nada foi publicado, tagueado ou enviado a portal por esta sessão; o upload e
  a tag continuam manuais e dependem de aprovação.

### Gates da 0.8.0

| Gate | Resultado |
|---|---|
| `npm run typecheck` | ✅ |
| `npm test` | ✅ 440 testes / 37 arquivos |
| `npm run validate:content` | ✅ 19 fases / 71 ondas / 2.781 blocos / 9.392 XP |
| Bridge config | ✅ schema 2.4.4, sem logo/analytics, sem URLs externas |
| `npm run build` | ✅ `dist/` (bridge) + `dist-clean/` (clean) |
| `npm run test:e2e` | ✅ 46 testes (bridge + mobile + clean) |
| `npm run package` | ✅ bridge 20 arquivos / clean 17 arquivos |

O bridge está em `release/blockbreaker-web.zip` + `release/manifest.json`; o
clean em `release/blockbreaker-web-clean.zip` + `release/manifest-clean.json`.
Confirme os hashes nos manifestos antes de qualquer upload.

## Atualização 2026-11-26 — Playgama e 0.7.2

- A auto-certificação da Playgama reprovou a `0.7.1` por **SDK desatualizado**:
  o jogo inicializava com Bridge **2.4.1** e a plataforma exige **2.4.4**.
- A **0.7.2** atualiza `@playgama/bridge` para **2.4.4**, substitui o runtime
  vendorizado `public/playgama-bridge.js` e revalida o schema da config.
- A mesma versão corrige o **ímã do último bloco** do tutorial: a bola podia
  entrar numa órbita estável e nunca atingir o bloco. A taxa de giro agora
  aumenta perto do alvo; há teste de regressão.
- O upload da `0.7.2` na Playgama continua **manual** e depende da
  auto-certificação do portal. Nada foi publicado, tagueado ou lançado por esta
  sessão.

### Gates da 0.7.2

| Gate | Resultado |
|---|---|
| `npm run typecheck` | ✅ |
| `npm test` | ✅ 431 testes / 35 arquivos |
| `npm run validate:content` | ✅ 19 fases / 71 ondas / 2.781 blocos / 9.392 XP |
| Bridge config | ✅ schema 2.4.4, sem logo/analytics, sem URLs externas |
| `npm run build` | ✅ |
| `npm run test:e2e` | ✅ 43 testes / 12 spec files |
| `npm run package` | ✅ 20 arquivos, 1.545.956 bytes, SHA-256 `aa5d2af2…91d3` |

O ZIP 0.7.2 está em `release/blockbreaker-web.zip`; o hash completo está em
`release/manifest.json`.

## Estado em 2026-11-12

- **itch.io:** `0.6.1` publicada manualmente. A `0.5.1` fica como build
  anterior; a `0.1.0-mvp` é histórica.
- **Playgama:** `0.6.1` no **sandbox**; precisa cumprir milestones de
  retenção/qualidade antes da publicação no catálogo.
- **CrazyGames:** a `0.3.0` foi **reprovada** por “abaixo dos padrões de
  qualidade”. A `0.4.0` foi reenviada como nova submissão e **reprovada de novo
  com a mesma mensagem genérica**, sem detalhamento. A `0.5.1` foi submetida em
  2026-11-11; a submissão está **pausada/bloqueada até 2026-11-26**. Diagnóstico
  e canais de suporte em [`crazygames-review.md`](crazygames-review.md) e
  [`../research/crazygames-feedback.md`](../research/crazygames-feedback.md).
- **Orientação:** o formulário do CrazyGames só permite configurar **Mobile
  orientation**; o Bricklike está como **PORTRAIT**. O desktop é assumido
  landscape pelo portal. Não existe campo para declarar portrait no PC.
- **GameFlare:** conta criada, mas acesso bloqueado; suporte acionado e **sem
  resposta**. A `0.6.1` não foi publicada lá.
- **GitHub Pages:** acompanha a `main`; a `0.6.1` aparece no build de review
  após o push desta fase.
- **ZIP 0.6.1:** local, 20 arquivos, 1.514.492 bytes (~1.482 KiB), SHA-256
  `3f3c409845aaa090ccada04435c47298db0e994ec76821b7f59e741009ee49f8`
  (pode mudar no build final; confirme em `release/manifest.json`).

## O que a 0.6.1 entrega

- **Tier 4:** Overkill (100 Sparks), Shield Bash (110) e Conductor (120,
  requer Prism Laser) levam o catálogo a **22 perks**: 10 starters e 12
  unlocks em quatro tiers.
- **Overkill:** o dano excedente de um hit direto vira splash de até 2 nos
  quatro vizinhos ortogonais; não encadeia e não nasce de explosão/link.
- **Shield Bash:** a cada 8 acertos no paddle, 1 de dano nas duas linhas mais
  baixas; a onda não dispara Overkill.
- **Conductor:** cada alvo do laser encadeia uma vez para um vizinho ainda não
  atingido, com 50% do dano (mínimo 1).
- **Economia de Sparks:** onda `1 + floor(blocos/12)`, combo +1 em 5/10/15
  (máx. +3 por onda), chefe +3, clear +6 e first clear +6 extra; teto de
  **250 por run**.
- **Anti-farm:** onda/combo/chefe pagam no máximo uma vez por onda por run;
  reiniciar uma onda já premiada suprime essas recompensas na tentativa nova.
- **HUD:** chip de Sparks da run com pulso e toast `+N Sparks · motivo`.
- **Results:** `+X Sparks · total Y` com breakdown por waves, bosses, clear,
  first clear e combo.
- **Workshop:** card de progressão com ícone, saldo, badge **Ready**,
  `X / 22 unlocked`, `N left` e barra; diálogo com quatro tiers e 12 cards.
- **Save v2 inalterado:** nenhum campo novo; ofertas continuam filtrando perks
  bloqueadas; sem bônus permanentes, ads por Sparks, loot box ou compra de
  vantagem.
- **Gates:** 396 testes em 32 arquivos; 37 E2E em 10 spec files; ZIP 0.6.1 com
  20 arquivos e 1.514.492 bytes.

### O que a 0.6.0 entregou (build anterior)

- **Perks reworkadas:** Momentum, Bombardier, Boss Slayer e Hot Streak
  substituem Combo Master, Bomb Ball, Boss Bane e Swift Ball.
- **Pool inicial de 10 perks:** Multiball, Wide Paddle, Power Ball, Quick Study,
  Arcane Turret, Giant Ball, Safety Net, Prism Laser, Foresight e Critical
  Strike.
- **9 unlocks:** Second Chance (12), Explosive Core (15), Sticky Paddle (18),
  Momentum (35), Bombardier (40), Boss Slayer (45), Laser Focus (65),
  Overcharge (65) e Hot Streak (75).
- **Sparks:** +1 por onda, +3 por chefe e +5 na primeira conclusão de fase,
  com teto de 30 por run; Endless com +1 por onda e +3 a cada 5 ondas.
- **Workshop:** strip no menu, cards por tier, compra, saldo, badge e feedback;
  a compra persiste e atualiza o menu.
- **Save v2:** `meta: { sparks, unlocks }`; saves v1 migram sem perder
  progresso de campanha ou Endless.
- **Ofertas:** perks bloqueadas nunca aparecem; as compradas entram na pool.
- **Results:** `+X Sparks · total Y`.
- **Sem poder permanente:** o meta desbloqueia perks, não atributos; sem ads,
  loot box ou compra de vantagem.

### O que a 0.5.1 entrega (build publicada)

- **Tutorial** jogável e pulável: fase 0 `tutorial`, 2 ondas (`tutw1`,
  `tutw2`), 16 blocos, 32 XP e 2 level ups.
- **Gate do level 1** em save novo (`unlockedPhase` 0..6; 0 = tutorial);
  saves antigos com `unlockedPhase >= 1` continuam válidos.
- **Campanha** com 6 fases e **20 ondas** (2/3/3/3/4/5); com tutorial, **7 cards
  e 22 ondas**. Totais: **743 blocos / 1.809 XP**; campanha pura: **727 / 1.777**.
- **Controles touch** com drag relativo 1:1 e ganho até 2,2×; **laser** com
  lançamento explícito; **ads** com a política de 60 s; **side art** desktop.
- A `0.6.1` substituiu a `0.5.1` no itch.io e no sandbox da Playgama em
  2026-11-12; a `0.5.1` fica como build anterior.

## Gates da 0.6.1

| Gate | Resultado |
|---|---|
| `npm run typecheck` | ✅ sem erros |
| `npm test` | ✅ 396 testes em 32 arquivos |
| `npm run validate:content` | ✅ 7 níveis, 22 ondas, 743 blocos, 1.809 XP |
| Bridge config | ✅ schema 2.4.1, sem logo/analytics, sem URLs externas |
| `npm run test:e2e` | ✅ 37 testes em 10 spec files |
| `npm run build` | ✅ |
| `npm run package` | ✅ 20 arquivos, 1.514.492 bytes, SHA acima |

Gates históricos da 0.6.0: 375 testes em 31 arquivos, 36 E2E em 10 spec files e
ZIP de 20 arquivos/1.513.834 bytes
(`1fed8ff154821c209713b64635ab5660845994b6ec1146efdc1a71bab83bcedd`).
Gates históricos da 0.5.1: 329 testes em 29 arquivos, 31 E2E em 9 spec files e
ZIP de 20 arquivos/1.508.491 bytes
(`f63d19341492aaa3b2378d262baac87f103e71daf00ec674972e531f832209ce`).

## Playgama sandbox — amostra pequena

Números do sandbox da 0.4.0, registrados sem conclusão de qualidade/retenção:

- **17/100 qualifying plays**.
- Avg play time **5:42** contra meta **5:00**.
- Ad shows/play **1,70** contra meta **0,30**.
- **116 launches**, **31 plays**, **5m45s**, **3/2 likes**.

A amostra é pequena demais para concluir qualidade ou retenção. O jogo foi
aceito e publicado na Playgama; medir novamente a política de ads e a retenção
com a `0.8.1` já publicada no catálogo.

## Modo Endless

- Run infinita separada da campanha, com velocidade 660→1100, linhas 4→12 e
  chefes a cada 5 ondas.
- Save v2 guarda `endless: { bestWave, bestScore, runs }`.
- Desbloqueado ao concluir a campanha (fase 6); o tutorial não conta.
- Publicado na `0.4.0` do itch.io e no sandbox da Playgama; permanece na `0.6.1`.

## Portais

| Portal | Versão | Status | URL pública | Data | Observação |
|---|---|---|---|---|---|
| itch.io | **0.8.1** | **publicado** | — | 2026-11-28 | bridge; correção de ads publicada; `0.8.0` anterior |
| Playgama | **0.8.1** | **publicado** | — | 2026-11-28 | catálogo, fora do sandbox; validar o rewarded real na build nova |
| Y8.com | **0.8.0** | **em análise** | — | — | enviada; aguardando resposta do portal |
| CrazyGames Basic | 0.8.0 clean | **recusado** | — | 2026-11-27 | recusa sem motivo específico; pedir feedback antes de reenviar |
| GameFlare | 0.8.1 (não publicada) | **bloqueado** | — | — | sem resposta do suporte sobre login |

### CrazyGames — como pedir detalhes e reenviar

Fonte: <https://docs.crazygames.com/faq/> e
[`../research/crazygames-feedback.md`](../research/crazygames-feedback.md).

- A `0.4.0` foi reenviada como **nova submissão** e recusada novamente com a
  mesma mensagem genérica. Não há relatório público de QA; o caminho é o
  **Support do Developer Portal** (<https://developer.crazygames.com/support>)
  ou **technical-support@crazygames.com**.
- A `0.5.1` foi submetida em 2026-11-11; a pausa venceu em **2026-11-26**. A
  `0.8.0` **clean** foi enviada e recusada sem motivo específico. Não reenviar a
  mesma build: abrir um ticket no Support/technical-support citando a submissão
  da 0.8.0 e pedir o requisito exato que falhou.
- O dono decidiu **não fazer moldura/letterbox desktop**. A próxima tentativa
  deve usar teste humano e assets atualizados.
- Não criar conta duplicada nem abrir tickets repetidos.

## Checklist rápido pós-0.6.1

- [x] Teste básico humano da 0.6.1 concluído pelo responsável; tudo ok.
- [ ] ZIP 0.6.1 conferido contra `release/manifest.json` e hash registrado.
- [x] Assets de loja regenerados para a 0.6.1; revisão humana antes de reutilizar em portal.
- [ ] Título **Bricklike** consistente.
- [ ] Descrição, controles e tags revisados para Tier 4 + economia de Sparks +
      Workshop.
- [x] Publicar 0.6.1 manualmente no itch.io e no sandbox da Playgama.
- [ ] CrazyGames: `0.8.0` clean recusada; pedir feedback específico antes de reenviar.
- [ ] Resolver GameFlare com o suporte.
- [ ] Acompanhar milestones da Playgama com amostra maior.
- [ ] Nenhum portal recebeu URL com `?debug=1` ou `?resetSave=1`.
- [ ] Testar 907×510 e 1920×1080 além do mobile.
- [ ] Revive rewarded e interstitials testados em ambiente real de portal.

## Acompanhamento pós-launch

- Registrar plays/feedback aos 7 dias no itch.io e na Playgama.
- Y8: acompanhar a review e registrar a resposta.
- CrazyGames: obter feedback específico e decidir se há nova tentativa; se for
  aprovado, avaliar 7 dias/500 plays.
- Não iniciar Full Launch, Poki, GameDistribution ou Famobi sem decisão.
- Revalidar regras dos portais antes de cada novo upload.
- Só criar tag/release depois de aprovação humana.
