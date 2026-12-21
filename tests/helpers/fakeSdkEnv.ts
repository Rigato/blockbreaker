import type { StorageLike } from '../../src/storage/BrowserStorage';

export class FakeScriptElement extends EventTarget {
  src = '';
  async = false;
}

export class FakeDocument extends EventTarget {
  hidden = false;
  visibilityState: DocumentVisibilityState = 'visible';
  readonly scripts: FakeScriptElement[] = [];

  private readonly headNode = {
    appendChild: (script: FakeScriptElement): FakeScriptElement => {
      this.scripts.push(script);
      return script;
    },
  };

  get head(): { appendChild: (script: FakeScriptElement) => FakeScriptElement } {
    return this.headNode;
  }

  createElement(tagName: string): FakeScriptElement {
    if (tagName !== 'script') {
      throw new Error(`FakeDocument only creates script elements (got ${tagName})`);
    }
    return new FakeScriptElement();
  }

  querySelector<T = Element>(selector: string): T | null {
    const match = /^script\[src="(.*)"\]$/.exec(selector);
    if (!match) return null;
    const src = match[1];
    const found = this.scripts.find((script) => script.src === src) ?? null;
    return found as unknown as T | null;
  }

  setHidden(hidden: boolean): void {
    this.hidden = hidden;
    this.visibilityState = hidden ? 'hidden' : 'visible';
    this.dispatchEvent(new Event('visibilitychange'));
  }
}

export class FakeWindow extends EventTarget {}

export class FakeStorage implements StorageLike {
  readonly values = new Map<string, string>();

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }

  removeItem(key: string): void {
    this.values.delete(key);
  }
}

export interface FakeSdkEnv {
  window: FakeWindow;
  document: FakeDocument;
  setWindowProperty(name: string, value: unknown): void;
  loadScript(src?: string): FakeScriptElement | undefined;
  failScript(src?: string): FakeScriptElement | undefined;
  restore(): void;
}

/**
 * Installs minimal `window`/`document` fakes for SDK script loading tests.
 * `FakeDocument` only implements the subset the adapters touch.
 */
export function installFakeSdkEnv(): FakeSdkEnv {
  const fakeWindow = new FakeWindow();
  const fakeDocument = new FakeDocument();
  const originalWindow = (globalThis as { window?: unknown }).window;
  const originalDocument = (globalThis as { document?: unknown }).document;

  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    writable: true,
    value: fakeWindow,
  });
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    writable: true,
    value: fakeDocument,
  });

  const findScript = (src?: string): FakeScriptElement | undefined =>
    src === undefined
      ? fakeDocument.scripts.at(-1)
      : fakeDocument.scripts.find((script) => script.src === src);

  return {
    window: fakeWindow,
    document: fakeDocument,
    setWindowProperty(name: string, value: unknown): void {
      (fakeWindow as unknown as Record<string, unknown>)[name] = value;
    },
    loadScript(src?: string): FakeScriptElement | undefined {
      const script = findScript(src);
      script?.dispatchEvent(new Event('load'));
      return script;
    },
    failScript(src?: string): FakeScriptElement | undefined {
      const script = findScript(src);
      script?.dispatchEvent(new Event('error'));
      return script;
    },
    restore(): void {
      if (originalWindow === undefined) {
        Reflect.deleteProperty(globalThis, 'window');
      } else {
        Object.defineProperty(globalThis, 'window', {
          configurable: true,
          writable: true,
          value: originalWindow,
        });
      }
      if (originalDocument === undefined) {
        Reflect.deleteProperty(globalThis, 'document');
      } else {
        Object.defineProperty(globalThis, 'document', {
          configurable: true,
          writable: true,
          value: originalDocument,
        });
      }
    },
  };
}
