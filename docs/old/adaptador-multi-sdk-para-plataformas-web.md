# Spec: Multi-SDK Adapter (HTML5 / WebGL)

> **Para o Agente de IA:** Siga esta spec desde o planejamento. Todo jogo **DEVE** nascer desacoplado de SDKs e em conformidade com **Yandex Games**, **Y8**, **Lagged** e **Playgama**.

## 1. Regras de Arquitetura & Moderação (Obrigatórias)

* **Desacoplamento:** Nunca chamar `ysdk`, `y8`, `LaggedAPI` ou `bridge` fora de `src/sdk/adapters/`. O jogo usa apenas o singleton `PlatformSDK`.
* **Ciclo de Vida:** Aguardar `PlatformSDK.init()` no boot e chamar `PlatformSDK.gameReady()` assim que a primeira tela interativa renderizar.
* **Áudio & Foco:** Desbloquear `AudioContext` no 1º gesto; pausar gameplay e mutar 100% do áudio antes de qualquer anúncio e nos eventos `visibilitychange` / `window.blur` (restaurar no fechamento/erro/foco).
* **Anúncios Seguros:** `showInterstitial()` e `showRewarded()` **nunca** rejeitam a `Promise` (usar `resolve()` / `resolve(false)` em erro ou adblock). Exibir apenas em transições naturais (Game Over, troca de fase).
* **UI Mobile/Web:** CSS global (`html, body, canvas`) com `user-select: none; -webkit-user-select: none; touch-action: none; overflow: hidden;`. Bloquear `contextmenu` (`e.preventDefault()`). Garantir jogabilidade confortável também com mouse/desktop (exigido para Y8).
* **Storage & Rede:** Envolver `localStorage` em `try/catch` com fallback em memória. **Zero** links externos ou CDNs de fontes/libs de terceiros (empacotar assets localmente; exceção apenas para o `<script>` oficial do SDK do target).
* **Build (Vite):** `base: './'`, `index.html` na raiz do `.zip`, injetando apenas o `<script>` do `VITE_TARGET` ativo (`yandex`, `y8`, `lagged`, `playgama` ou `mock`).

## 2. Estrutura & Interface (`src/sdk/`)

```text
src/sdk/
├── IPlatformSDK.ts        # Interface única
├── PlatformSDK.ts         # Factory/Singleton via import.meta.env.VITE_TARGET
└── adapters/              # YandexAdapter.ts | Y8Adapter.ts | LaggedAdapter.ts | PlaygamaAdapter.ts | MockAdapter.ts
```

```ts
export interface IPlatformSDK {
  init(): Promise<void>;
  gameReady(): void;
  gameplayStart(): void;
  gameplayStop(): void;
  showInterstitial(): Promise<void>;
  showRewarded(): Promise<boolean>; // true = vídeo concluído
  getLanguage(): string;            // ex: 'en', 'pt', 'ru'
  saveData(key: string, value: string): void;
  loadData(key: string): string | null;
}
```

## 3. Mapeamento dos Adapters

| Target (`VITE_TARGET`) | Script no `index.html` | Init | Ready / Start / Stop | Interstitial / Rewarded | Notas Críticas |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`yandex`** *(P1)* | `<script src="/sdk.js">` *(relativo)* | `YaGames.init()` | `LoadingAPI.ready()` / `GameplayAPI.start()` / `.stop()` | `adv.showFullscreenAdv()` / `adv.showRewardedVideo()` | Detectar idioma via `environment.i18n.lang` (suportar `en` + `ru`). Testar com `&debug-mode=16`. |
| **`y8`** *(P2)* | `https://cdn.y8.com/minimal-sdk/2-0/y8.min.js` *(sempre CDN)* | Evento `y8sdk.ready` → `y8.sdk().init({ appId }, { gameId, preloadAdBreaks: 'auto', sound: 'on' })` | No-Op | Métodos de ads do `y8Sdk` *(checar doc ao implementar)* | `APP_ID` e `GAME_ID` via `.env`. Nunca empacotar cópia local do SDK. ~89% desktop. |
| **`lagged`** *(P3)* | `https://lagged.com/api/rev-share/lagged.js` | `LaggedAPI.init(DEV_ID, PUB_ID)` | No-Op | `APIAds.show(cb)` / `VideoAds` *(2 etapas)* | IDs via `.env`. Encapsular checagem de disponibilidade do `VideoAds` no adapter. ~80% mobile. |
| **`playgama`** *(Opc.)* | `./playgama-bridge.js` *(ou `@playgama/bridge`)* | `bridge.initialize()` | `platform.sendMessage('game_ready' \| 'gameplay_started' \| 'gameplay_stopped')` | `advertisement.showInterstitial()` / `.showRewarded()` | Escutar `interstitial_state_changed` e `rewarded_state_changed` para `opened`/`closed`/`rewarded`/`failed`. |
| **`mock`** *(Dev)* | Nenhum | `Promise.resolve()` | `console.debug` | Simula delay + `resolve(true)` | Padrão no `npm run dev`. |

## 4. Docs Oficiais (Fetch Sob Demanda)

> **Economia de Contexto:** Consulte estas URLs **apenas** ao criar um adapter, atualizar SDK ou depurar reprovação. Priorize `llms.txt` / `.md` e **nunca** altere `IPlatformSDK` por causa de uma plataforma.

* **Yandex:** `https://yandex.com/dev/games/doc/en/llms.txt` | `https://yandex.com/dev/games/doc/en/sdk.md`
* **Y8:** `https://docs.y8.com/sdk/intro/` | `https://github.com/Y8Games/y8-afp-ads-sdk-javascript`
* **Lagged:** `https://lagged.dev/sdk`
* **Playgama:** `https://wiki.playgama.com/playgama/bridge-sdk/getting-started` *(aceita `.md` no fim)* | `https://github.com/playgama/bridge` | MCP: `https://wiki.playgama.com/playgama/mcp`