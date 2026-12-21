import type { Unsubscribe } from '../game/contracts';

const NOOP_UNSUBSCRIBE: Unsubscribe = () => {
  // No platform events are available without an SDK.
};

export function noopUnsubscribe(): Unsubscribe {
  return NOOP_UNSUBSCRIBE;
}

export function browserLanguage(): string {
  if (typeof navigator === 'undefined') return 'en';
  return navigator.language || 'en';
}

export function documentIsHidden(): boolean {
  if (typeof document === 'undefined') return false;
  if (typeof document.hidden === 'boolean') return document.hidden;
  return document.visibilityState === 'hidden';
}

/**
 * Pause signal for SDKs without one: the page reports paused while hidden or
 * blurred and resumes when visibility/focus returns (CleanAdapter pattern).
 */
export function subscribePauseByVisibility(
  listener: (paused: boolean) => void,
): Unsubscribe {
  if (
    typeof document === 'undefined' ||
    typeof window === 'undefined' ||
    typeof document.addEventListener !== 'function' ||
    typeof window.addEventListener !== 'function'
  ) {
    return NOOP_UNSUBSCRIBE;
  }

  const onVisibility = (): void => listener(documentIsHidden());
  const onBlur = (): void => listener(true);
  const onFocus = (): void => listener(documentIsHidden());

  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('blur', onBlur);
  window.addEventListener('focus', onFocus);

  return () => {
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('blur', onBlur);
    window.removeEventListener('focus', onFocus);
  };
}

/** Reads a non-empty build-time env value (`import.meta.env`). */
export function readEnvValue(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function isThenable(value: unknown): value is PromiseLike<unknown> {
  if (
    value === null ||
    (typeof value !== 'object' && typeof value !== 'function')
  ) {
    return false;
  }
  return typeof (value as { then?: unknown }).then === 'function';
}

/** Attaches a rejection handler when an SDK call unexpectedly returns a promise. */
export function swallowThenableRejection(
  value: unknown,
  onRejected: () => void,
): void {
  if (!isThenable(value)) return;
  Promise.resolve(value).catch(() => onRejected());
}
