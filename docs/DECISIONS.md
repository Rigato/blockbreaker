# Decisions — Bricklike

Registro append-only de decisões que não são óbvias pelo código. Cada entrada
tem contexto, decisão e consequência. Não reescreva entradas antigas; se mudar
de ideia, adicione uma nova.

## 2026-12-22 — Remover CrazyGames como alvo mobile

**Contexto:** o Bricklike é um jogo mobile portrait; a build clean `0.8.0` foi
recusada pelo CrazyGames, a revisão do portal é lenta e o CrazyGames foca
jogos desktop.
**Decisão:** CrazyGames deixa de ser alvo de submissão para jogos mobile como
o Bricklike; `CrazyGamesAdapter` e a detecção nativa no boot bridge foram
removidos; o target `clean` permanece para o Kongregate; o conjunto de portais
por jogo será escolhido pelo perfil (mobile vs desktop).
**Consequência:** `clean` é Kongregate-only; `bridge` segue para
Playgama/itch.io; o bridge vendorizado mantém suporte a hosts CrazyGames sem
compromisso de submissão; a pendência de envio da `0.9.1` clean ao CrazyGames
é encerrada.

## 2026-12-21 — Multi-SDK via `PlatformService`, não a interface da spec

**Contexto:** a spec multi-SDK (`docs/old/adaptador-multi-sdk-para-plataformas-web.md`)
propunha `IPlatformSDK` em `src/sdk/` com `showRewarded(): Promise<boolean>` e
`saveData`/`loadData` síncronos. O projeto já tinha `PlatformService` em
`src/game/contracts.ts`, maduro e testado, com resultados tipados e storage
assíncrono.
**Decisão:** estender `PlatformService`/`src/platform` com `YandexAdapter`,
`Y8Adapter` e `LaggedAdapter` e boots por target, mantendo `game_ready`/
`level_*` e `StorageService` assíncrono. O `boolean` do rewarded perde a
distinção `rewarded | closed | failed | skipped`, e storage síncrono é errado
para cloud assíncrono.
**Consequência:** gameplay continua sem `if (platform)` e há um único contrato
de plataforma; a spec antiga fica superseded em `docs/old/`.

## 2026-12-21 — 5 targets de build, isolamento por ZIP e IDs obrigatórios

**Contexto:** cada portal tem SDK/host próprio e não aceita SDK/runtime de
outro; um build que cai no fallback por falta de ID passaria despercebido.
**Decisão:** targets `bridge`, `clean`, `yandex`, `y8` e `lagged` (mais `mock`
só para dev), cada um com boot/outDir próprios; `package:all` gera os 5 ZIPs +
manifestos; cada target tem `forbiddenTerms` e `allowedHosts`; `package:y8` e
`package:lagged` falham sem `VITE_*` IDs; `--target mock` é rejeitado; `yandex`
não precisa de IDs (`./sdk.js` relativo ao host).
**Consequência:** um ZIP de portal nunca contém SDK/strings de outro; o envio
ao portal errado deixa de ser possível por artefato ambíguo.

## 2026-12-21 — `docs/PLATFORM.md` → `docs/platforms-mobile.md` + `docs/old/`

**Contexto:** a PLATFORM.md era específica do Bricklike, enquanto a spec
multi-SDK tinha partes reutilizáveis; duplicar guia genérico e especificidade
do jogo causaria divergência.
**Decisão:** renomear para `docs/platforms-mobile.md`, com Parte 1 genérica e
reutilizável e Parte 2 específica do Bricklike; mover a spec superseded para
`docs/old/`; manter o estado atual no README.
**Consequência:** outro jogo mobile HTML5 reutiliza a Parte 1; `docs/archive/`
e `docs/old/` não são fonte de verdade.

## 2026-12-21 — Lagged: `GEvents.reward` é a API atual de rewarded

**Contexto:** specs antigas citavam `VideoAds` em duas etapas, que não existe
mais na documentação oficial do Lagged.
**Decisão:** o adapter usa `LaggedAPI.APIAds.show(cb)` para interstitial e
`LaggedAPI.GEvents.reward(canShowReward, rewardSuccess)` para rewarded, com
checagem de disponibilidade do SDK e fallback `skipped`/`failed`.
**Consequência:** mudanças no adapter exigem consultar a doc oficial vigente;
não reintroduzir `VideoAds`.

## 2026-11-28 — Documentação em 6 documentos, sempre atual

**Contexto:** 23 documentos vivos, handoffs versionados e números duplicados
divergiam a cada release; agentes gastavam contexto lendo snapshots velhos.
**Decisão:** manter `README.md`, `docs/GDD.md`, `docs/PLATFORM.md`,
`docs/QA.md`, `CHANGELOG.md` e `docs/DECISIONS.md`. O README carrega o estado
atual; o GDD e a Platform Spec são sempre a versão atual, nunca um “original”
paralelo. Histórico vai para git/CHANGELOG/archive.
**Consequência:** não criar `handoff-vX.md`, `status.md`, `gap-analysis.md` ou
checklists versionados; promover uma seção a documento só quando ela passar do
teto combinado.

## 2026-11-28 — Ads: rewarded só em `rewarded`, cooldown único de 60 s

**Contexto:** rewarded de 15–30 s resolvia `failed` com o anúncio aberto; o Menu
dos results não consultava o rewarded e tocava outro ad em sequência.
**Decisão:** recompensa só no estado `rewarded`; 15 s para abrir e 180 s aberto;
janela de 500 ms para `closed → rewarded`; cooldown único de 60 s após qualquer
ad, incluindo wave, results, pause e rewarded; um ad por vez.
**Consequência:** se outro ad acabou de rodar, a oferta de revive é suprimida e
a run vai para results. É preferível perder a oferta a encadear anúncios.

## 2026-11-28 — 0.9.0: remover Momentum e reclassificar Boss Slayer

**Contexto:** o dano da bola é inteiro (1–4) contra blocos de 1–5 HP; o bônus
máximo de +15% do Momentum não muda o número de toques contra nenhum bloco e o
XP (+30% condicional) perde para Quick Study (+40% incondicional). Boss Slayer
era um contador secreto que resetava por onda e só pagava em hit de bola no
chefe.
**Decisão:** remover `momentum` (refund único de 35 ✦) e retirar `boss_slayer`
do catálogo base. Boss Slayer vira mod de Power Ball: cargas visíveis, máx. 2,
persistentes entre ondas, +3 (+1 por nível de Power Ball acima de 1, máx. +5),
consumidas só por hit direto de bola no chefe.
**Consequência:** o catálogo base fica com 17 perks; o refund precisa rodar antes
do `sanitizeMeta` e ser persistido no load. O mod preserva a fantasia de chefe
sem a carga invisível que resetava sem pagar.

## 2026-11-28 — 0.9.0: mods são evoluções, um ativo por perk

**Contexto:** os três modificadores do Prism Laser ocupavam o pool normal e
criavam assimetria (nenhuma outra perk tinha mods); auto-aplicar compras
transformaria a meta em poder permanente, contra a decisão de 2026-11-12.
**Decisão:** classe de 19 mods comprada no Workshop; cada mod é oferecido no
level-up quando a perk-base está no nível ≥1, consome o level-up e trava os
outros mods da mesma base até o fim da run. Não há auto-apply nem stacking.
Workshop vira árvore por perk-base com toggle Tree/List; save v3 guarda IDs de
perks e mods no mesmo array.
**Consequência:** um jogador pode comprar todos os mods e ainda escolher um por
base por run; o custo de level-up preserva a decisão. A árvore agrupa por base
para que o subnó fique ao lado da perk que modifica; o tier do mod é preço, não
posição. Comprar um mod de perk bloqueada falha com `requires`.

## 2026-11-27 — Bridge × clean

**Contexto:** CrazyGames Basic não aceita SDK/ads externos; Playgama/Y8/Lagged/
itch usam a Bridge.
**Decisão:** dois targets do mesmo código: `dist/` bridge e `dist-clean/` clean.
O clean não contém Playgama, SDK/strings do CrazyGames nem ads; storage é
`localStorage` com fallback para memória.
**Consequência:** dois ZIPs e manifestos; package valida cada target. Nunca
enviar o bridge ao CrazyGames nem o clean à Playgama/Y8/Lagged/itch.

## 2026-11-27 — Sem tag/release sem aprovação

**Contexto:** builds locais e publicações manuais em vários portais.
**Decisão:** tag, GitHub Release e upload em portal só após teste humano e
aprovação explícita do dono.
**Consequência:** push para `main` publica GitHub Pages, mas não itch.io,
Playgama, Y8 ou CrazyGames.

## 2026-11-26 — Playgama Bridge 2.4.4 vendorizado

**Contexto:** a auto-certificação da Playgama reprovou a 0.7.1 por SDK 2.4.1 e
não pode haver request ao CDN no boot.
**Decisão:** usar 2.4.4 com runtime local `./playgama-bridge.js` e config na
raiz do ZIP bridge; validar schema em gate.
**Consequência:** atualizações de SDK exigem trocar o runtime vendorizado e
repetir a auto-certificação.

## 2026-11-24 — Pierce como regra base

**Contexto:** o jogo precisava de mais poder sem aumentar ameaça.
**Decisão:** hit direto da bola que destrói um bloco com excesso ≥1 atravessa;
igual/menor quica. Só a bola; ferramentas, chefe e elementos não perfuram;
`phased` blindado bloqueia.
**Consequência:** Overkill coexiste e fica em observação; se dominar, separar o
splash para o caso em que a bola quica.

## 2026-11-16 — Três mundos de seis fases e save v3

**Contexto:** a campanha do Mundo I estava fechada e havia espaço para mais
conteúdo sem mudar o modelo ordinal.
**Decisão:** Mundos II/III com 6 fases cada; save v3 com `unlockedPhase` 0..18;
overlap de velocidade entre mundos; Endless abre no clear da fase 6.
**Consequência:** remapear/reordenar fases no meio custa migração; o modelo
ordinal é load-bearing.

## 2026-11-12 — Metaprogressão horizontal

**Contexto:** dar retenção sem transformar o jogo em grind ou pay-to-win.
**Decisão:** Sparks desbloqueiam perks no Workshop; sem bônus permanentes de
atributos, sem ads por Sparks, sem loot box ou compra de vantagem.
**Consequência:** economia e catálogo são fechados; mudanças exigem aprovação.

## 2026-11-11 — Sem letterbox/desktop layout

**Contexto:** o jogo é portrait e o iframe desktop é landscape; a decisão foi
não fazer moldura/letterbox nesta linha.
**Decisão:** shell portrait centralizado, side art procedural no desktop.
**Consequência:** legibilidade em iframe desktop é risco residual; reabrir só
com decisão explícita.

## 2026-11-08 — Escopo inicial do MVP

**Contexto:** primeira build publicável.
**Decisão:** portrait, block breaker clássico + perks, campanha curta, sem
chefes no MVP; stack Phaser/TypeScript/Vite.
**Consequência:** chefes, Endless, mundos e meta vieram depois, sem mudar o
núcleo de controle.
