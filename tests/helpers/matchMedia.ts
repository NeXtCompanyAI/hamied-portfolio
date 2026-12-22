import { vi } from 'vitest';

type Listener = (event: MediaQueryListEvent) => void;

export interface MatchMediaController {
  /** Change the reported OS preference without notifying listeners. */
  setMatches(matches: boolean): void;
  /** Change the reported OS preference and notify every listener. */
  emit(matches: boolean): void;
}

/**
 * Installs a controllable `window.matchMedia` stub for the
 * `(prefers-color-scheme: dark)` query. jsdom does not implement matchMedia.
 */
export function installMatchMedia(initialMatches: boolean): MatchMediaController {
  let matches = initialMatches;
  const listeners = new Set<Listener>();

  const query: MediaQueryList = {
    get matches() {
      return matches;
    },
    media: '(prefers-color-scheme: dark)',
    onchange: null,
    addEventListener: (_type: string, listener: Listener) => {
      listeners.add(listener);
    },
    removeEventListener: (_type: string, listener: Listener) => {
      listeners.delete(listener);
    },
    addListener: (listener: Listener) => {
      listeners.add(listener);
    },
    removeListener: (listener: Listener) => {
      listeners.delete(listener);
    },
    dispatchEvent: () => false,
  } as unknown as MediaQueryList;

  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => query),
  );

  return {
    setMatches(next: boolean) {
      matches = next;
    },
    emit(next: boolean) {
      matches = next;
      for (const listener of listeners) {
        listener({ matches: next, media: query.media } as MediaQueryListEvent);
      }
    },
  };
}
