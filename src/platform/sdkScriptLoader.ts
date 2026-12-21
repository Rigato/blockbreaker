export const SDK_POLL_INTERVAL_MS = 50;

/** Injects the SDK script at most once, reusing an existing tag. */
export function injectSdkScript(src: string): HTMLScriptElement | null {
  if (typeof document === 'undefined') return null;

  const existing = document.querySelector<HTMLScriptElement>(
    `script[src="${src}"]`,
  );
  if (existing) return existing;

  const script = document.createElement('script');
  script.src = src;
  script.async = true;

  const parent = document.head || document.body || document.documentElement;
  if (!parent) return null;
  parent.appendChild(script);
  return script;
}

export interface SdkGlobalLoadOptions<T> {
  src: string;
  timeoutMs: number;
  /** Reads the SDK global; returns undefined while the script is loading. */
  read: () => T | undefined;
}

/**
 * Injects the SDK script and resolves once `read()` returns the global. On a
 * script error or timeout it resolves to null instead of rejecting.
 */
export function loadSdkGlobal<T>(
  options: SdkGlobalLoadOptions<T>,
): Promise<T | null> {
  const immediate = options.read();
  if (immediate) return Promise.resolve(immediate);

  const script = injectSdkScript(options.src);
  if (!script) return Promise.resolve(null);

  return new Promise<T | null>((resolve) => {
    let settled = false;
    let poll: ReturnType<typeof setInterval> | undefined;
    let timeout: ReturnType<typeof setTimeout> | undefined;

    const finish = (sdk: T | null): void => {
      if (settled) return;
      settled = true;
      if (poll !== undefined) clearInterval(poll);
      if (timeout !== undefined) clearTimeout(timeout);
      script.removeEventListener('load', check);
      script.removeEventListener('error', onError);
      resolve(sdk);
    };

    const check = (): void => {
      const sdk = options.read();
      if (sdk) finish(sdk);
    };

    const onError = (): void => finish(null);

    script.addEventListener('load', check, { once: true });
    script.addEventListener('error', onError, { once: true });
    poll = setInterval(check, SDK_POLL_INTERVAL_MS);
    timeout = setTimeout(() => finish(null), options.timeoutMs);
    check();
  });
}
