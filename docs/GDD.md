# GDD — Bricklike

**Atualizado:** 2026-11-28  
**Escopo:** design atual do jogo. Histórico de versões vive em
[`CHANGELOG.md`](../CHANGELOG.md); decisões e o porquê vivem em
[`DECISIONS.md`](DECISIONS.md).

Este documento descreve o que o jogo é hoje. O GDD escrito no kickoff é a v1
deste mesmo arquivo; não existe um “GDD original” separado.

## 1. Invariantes

1. **Portrait**, mobile-first; desktop usa shell portrait centralizado, sem
   letterbox. O campo não vira landscape.
2. **Simulação a 120 Hz**, com passo fixo; renderer e input não mudam a física.
3. **Sem `if (platform)` no gameplay.** Tudo passa por `PlatformService`.
4. **Sem `localStorage` direto.** O único acesso é `BrowserStorage`.
5. **Save v3** (`bb.save`): `unlockedPhase` 0..18; a run ativa não é salva.
6. **Pierce:** hit direto da bola com `dano − HP atual ≥ 1` atravessa; igual ou
   menor quica. Só a bola.
7. **Plated:** dano de ferramenta −1 (mínimo 1); dano direto de bola é cheio.
8. **Phased:** armado ignora dano; exposto recebe dano normal.
9. **Relay:** enquanto houver relay vivo, gates/movers/rotors/presses funcionam;
   ao destruir o último, os elementos desligam na onda.
10. **Ads:** rewarded só paga em `rewarded`; cooldown único de 60 s após
    qualquer ad; clean sem ads. Detalhes técnicos em
    [`platforms-mobile.md`](platforms-mobile.md#9-project-platform-contract-boot--ads).
11. **Economia:** sem ads/loot box/compra de vantagem; Sparks só jogando; teto
    de 250 por run.

## 2. Visão e pilares

Block breaker arcade clássico + progressão roguelite em sessões curtas. O
jogador move o rebatedor, controla a trajetória e destrói formações; blocos dão
XP e cada level-up pausa a run para escolher 1 entre 3 perks.

Pilares:

- sensação e controles de block breaker clássico;
- evolução perceptível dentro da run;
- rejogabilidade por builds e sinergias;
- chefes que testam a build;
- habilidade manual no início, poder crescente no fim;
- clareza para público mais velho: texto legível, física previsível, pouco ruído.

## 3. Loop

1. Tutorial curto e pulável: mover, lançar, quebrar e escolher a primeira perk.
2. Mover o paddle, controlar ângulo e procurar corredores/aberturas.
3. Quebrar blocos comuns e especiais; interagir com elementos da fase.
4. Ganhar XP; ao subir de nível, pausar e escolher 1 de 3 perks.
5. Limpar todos os blocos (e o chefe, quando houver) para avançar.
6. Concluir a fase, ganhar Sparks e desbloquear a próxima.
7. Gastar Sparks no Workshop para liberar perks e mods nas próximas runs.

Derrota: nenhuma bola ativa ou `timeLimit` zerado. Vitória: limpar todas as
ondas previstas, incluindo o chefe.

## 4. Controles

- **Toque:** drag relativo 1:1 no centro; nos 22% externos o ganho cresce até
  2,2× para alcançar a borda sem gesto do navegador. Tap lança.
- **Mouse:** absoluto; clique lança.
- **Teclado:** setas/A-D movem; `V` lança; `Espaço`/`E` dispara laser; `P`
  pausa; `1/2/3` escolhem perk.
- **Sticky Paddle:** prende a bola; tap solta; soltura automática após 2,5 s.
- **Prism Laser:** exige lançamento explícito na onda e uma bola solta; reset
  bloqueia até o jogador lançar. HUD mostra “Launch the ball first”.
- **Arcane Turret:** o primeiro disparo também só acontece depois do lançamento
  explícito da bola; o timer não acumula enquanto ela está presa.
- **Zoom de layout:** escala de blocos/elementos/chefe (0,68–1,0), não de
  câmera; input do paddle não muda.

## 5. Modos e campanha

| Mundo | Fases | Ondas | Velocidade | Chefes |
|---|---|---:|---|---|
| I · Crystal Vale | 1–6 | 20 | 616–780 | Frost Sentinel, Ember Warden, Void Herald |
| II · Neon Lattice | 7–12 | 22 | 640–896 | Nullframe Warden, Maglev Dreadnought, Lattice Hierophant |
| III · Rustwake | 13–18 | 27 | 700–920 | Boiler Matron, The Riveter, The Last Engine |

- Tutorial: 2 ondas, 12 blocos, 15 XP, 1 level up, 2 coach marks, paddle 2× e
  ímã do último bloco.
- Campanha pura: 18 fases / 69 ondas; com tutorial: 19 / 71.
- Velocidades têm overlap entre mundos; teto por mundo 780/900/920; hard cap
  de 1.100 para boosts em jogo.
- Cada fase termina em results; a vitória desbloqueia a seguinte.
- **Endless:** run infinita, velocidade 660→1100, 4→12 linhas, chefe a cada 5
  ondas (`40 + wave × 6` de HP), sem vitória. Abre no clear da fase 6; não
  desbloqueia campanha.
- **Mapas:** um mapa-trilha por mundo; tutorial e nó ∞ só no Mundo I.

## 6. Blocos

17 tipos. `hp`, `score` e `behavior` são a fonte; arte e pips comunicam
resistência sem depender só de cor.

| id | HP | Score | Comportamento |
|---|---:|---:|---|
| `crystal` | 1 | 10 | básico |
| `stone` | 2 | 20 | básico resistente |
| `obsidian` | 3 | 30 | básico com runas |
| `explosive` | 2 | 25 | explode em 1 célula (2 de dano, profundidade 3) |
| `regenerative` | 3 | 30 | +1 HP a cada 3,5 s; timer reinicia ao levar dano |
| `moving` | 2 | 20 | oscila ±0,22 célula, período 2,4 s |
| `multiplier` | 1 | 30 | ativa XP/score ×2 por 6 s |
| `generator` | 3 | 40 | cria `crystal` adjacente a cada 5 s, até 3 |
| `linked` | 2 | 20 | dano propaga 1 aos membros do grupo |
| `alloy` | 4 | 40 | resistente, sem comportamento especial |
| `bastion` | 5 | 50 | muito resistente, sem comportamento especial |
| `entangled` | 3 | 35 | espelha 1 de dano ao par uma vez |
| `relay` | 2 | 25 | alimenta gates/movers/rotors/presses enquanto vivo |
| `phased` | 3 | 35 | alterna armado (imune) / exposto |
| `plated` | 4 | 40 | dano de ferramenta −1 (mín. 1) |
| `fused` | 3 | 30 | grupo de link, como `linked` |
| `splitting` | 2 | 20 | ao morrer, gera blocos menores |

XP por bloco = HP máximo. Introdução gradual: básicos nas fases 1–3; moving/
explosive/regenerative na 4; multiplier/linked na 5; todos + generator na 6.

## 7. Elementos

10 tipos, em coordenadas de célula:

| kind | Comportamento |
|---|---|
| `wall` | parede indestrutível; bloqueia bola, projéteis e laser |
| `obstacle` | obstáculo indestrutível, arte distinta |
| `deflector` | segmento diagonal que reflete pela normal |
| `portal` | par que teleporta a bola preservando velocidade; cooldown 300 ms |
| `mover` | AABB oscilante horizontal/vertical |
| `rotor` | segmento girando; micro-passos ≤8 px |
| `gate` | parede que abre/fecha em ciclo; só colide fechada |
| `press` | AABB vertical que comprime/empurra |
| `belt` | gira o vetor preservando o módulo |
| `rail` | acelera a bola até o hard cap de 1.100 |

Deflector/rotor refletem pela normal; laser/projéteis são bloqueados por wall/
obstacle; portais não os afetam.

## 8. Chefes

9 chefes, 3 por mundo. Padrões: `sentinel`, `warden`, `void`, `spread`,
`charger`, `aimed`, `matron`, `riveter`, `engine`.

- Onda limpa só quando todos os blocos **e** o chefe caem.
- Chefe tem 3 fases internas (66%/33% de HP); intervalo entre ataques cai 15%
  por fase.
- Shards descem e aplicam corrosão: −6% de largura do paddle por stack, até 3,
  até o fim da onda.
- Bola, laser, projétil, explosão e bomba causam dano ao chefe.

## 9. Progressão, perks e economia

- XP: cada bloco dá XP igual ao HP máximo. Curva normal `8 / 20 / 26 / 33 / 39 /
  46…` (base `20 + 10 × (level − 1)`, multiplicador 0,65, desconto de nível 1).
- Level up pausa a run; 3 cards distintos, sem reroll; fallback `Arcane
  Insight` (+XP) preenche a oferta.
- Catálogo base: **17 perks** = 10 starters + 7 unlocks. Níveis e
  pré-requisitos continuam por perk.
- Starters: Multiball, Wide Paddle, Power Ball, Quick Study, Arcane Turret,
  Giant Ball, Safety Net, Prism Laser, Foresight, Critical Strike.
- Unlocks: T1 Second Chance (12), Explosive Core (15), Sticky Paddle (18);
  T2 Bombardier (40); T3 Hot Streak (75); T4 Overkill (100), Shield Bash (110).
- **19 perk mods** completam o catálogo; todo main tem ao menos um subnó.
  Prism Laser tem três ramos (Laser Focus, Overcharge, Conductor); Power Ball
  carrega Boss Slayer. Mods custam 8–62 ✦ e o catálogo total fica em 925 ✦
  (370 ✦ só nos mains).
- **Mods são evoluções, não upgrades automáticos:** são comprados no Workshop,
  mas só entram em jogo quando escolhidos no level-up. O slot de evolução fica
  abaixo dos 3 cards e consome o level-up; não sobe o nível da perk-base.
- **Um mod ativo por perk por run:** escolher Laser Focus trava Overcharge e
  Conductor até o fim da run. Mods de outras perks continuam elegíveis. A base
  precisa estar no nível ≥ 1 na run e o mod precisa estar comprado.
- Boss Slayer é o mod de Power Ball: a cada 10 blocos destruídos arma uma carga
  (máx. 2, persiste entre ondas); o próximo hit direto de bola no chefe causa +3,
  +1 por nível de Power Ball acima de 1 (máx. +5). HUD mostra progresso/carga.
- Workshop: árvore agrupada por perk-base, não por tier de preço. Faixa Starters
  (10 mains + 12 mods) e Tiers 1–4 (7 mains + 7 mods), com toggle Tree/List e
  detalhe fixo. Compra determinística; mods de perk bloqueada mostram o requisito.
- Sparks: onda `1 + floor(blocos/12)`; combo +1 em 5/10/15 (máx. +3/onda);
  chefe +3; clear +6; first clear +6 extra; teto 250/run; anti-farm por onda.
- Save v3; `meta.unlocks` guarda IDs de perks e mods. A migração remove
  `momentum` e devolve 35 ✦; os IDs de Boss Slayer e dos mods do laser são
  preservados.
- Sem poder permanente: meta desbloqueia conteúdo (perks e mods); mods ainda
  custam um level-up e só valem na run em que forem escolhidos.

## 10. Tutorial

- 2 ondas: `tutw1` com 4 blocos de 1 HP (primeira perk em 3 kills), `tutw2`
  com 1 HP, 2 HP e um explosivo.
- 12 blocos, 15 XP, 1 level up; `tutorialFirstLevelXp = 3`; depois volta à
  curva normal.
- Paddle 2×; ímã do último bloco com anel/tether e giro adaptativo 3,5→20 rad/s.
- 2 coach marks pausados: mover/lançar e blocos especiais; **Continue** e
  **Skip tutorial** em contraste alto.
- Concluir ou pular libera o level 1 em save novo.

## 11. Ads e monetização

- Jogo gratuito; receita só de publicidade. Sem compras, loot box, cosméticos
  pagos ou vantagem paga.
- Tutorial sem ads. Campanha: interstitial só quando há próxima onda e a onda
  limpa é múltipla de 3. Endless: a cada 4 ondas.
- Rewarded revive: 1× por run, opcional, com caminho sem ad; coexiste com Second
  Chance (2 revives por run, um de cada).
- Rewarded só paga no estado `rewarded`; 15 s para abrir, 180 s aberto; janela
  de 500 ms para `closed → rewarded`.
- Cooldown único de 60 s após qualquer ad (wave, results, pause, rewarded);
  nenhum ad começa com outro aberto.
- Clean (CrazyGames Basic/Kongregate): sem ads e sem revive por anúncio.

## 12. Direção visual e sonora

- Pixel art 2D colorida, blocos temáticos por material, leitura por facetas,
  pips, cracks e bisel.
- Bola por dano: branco → amarelo → laranja → vermelho → roxo, com glow/rastro;
  buffs temporários não trocam a cor.
- Giant Ball: +40% de raio por nível, máx. 2 (+80%).
- 6 temas procedurais no Mundo I + paletas próprias nos Mundos II/III; chefes
  procedurais.
- Áudio eletrônico acelerado, SFX sintetizados em WebAudio, sem samples
  licenciados; reduced motion e budgets de partículas respeitados.
- HUD do campo: pause e perks ficam na barra superior, fora da faixa de
  movimento do paddle; o laser segue contextual no canto inferior direito.

## 13. Fora de escopo

Bônus permanentes de atributos (mods são escolhas de run e custam level-up),
leaderboards, conquistas, cosméticos, reroll, Mundo IV, localização, landscape
jogável, letterbox desktop, editor de fases, backend/cloud save, Full Launch
automático.

## 14. Fonte de conteúdo

Tabelas completas de fases, ondas, blocos e elementos vivem em `src/content/`.
`npm run validate:content` é a fonte das contagens; não duplique números no GDD.
