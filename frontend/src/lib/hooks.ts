import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, pollMs } from '../api/client';

export interface Loaded<T> {
  data?: T;
  error?: ApiError;
  loading: boolean;
  updatedAt?: Date;
  reload: () => void;
}

/** Fetches, then polls. Keeps the last good data if a refresh fails. */
export function useResource<T>(key: string | null, fetcher: () => Promise<T>): Loaded<T> {
  const [state, setState] = useState<{ key: string | null; data?: T; error?: ApiError; updatedAt?: Date }>({ key });
  const [tick, setTick] = useState(0);
  const fn = useRef(fetcher);
  fn.current = fetcher;

  useEffect(() => {
    if (key === null) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    const run = async () => {
      try {
        const data = await fn.current();
        if (live) setState({ key, data, updatedAt: new Date() });
      } catch (e) {
        const error = e instanceof ApiError ? e : new ApiError(e instanceof Error ? e.message : String(e));
        if (live) setState((s) => (s.key === key ? { ...s, error } : { key, error }));
      }
      if (live) timer = setTimeout(run, pollMs);
    };
    run();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [key, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  const current = state.key === key ? state : { key };
  return {
    data: (current as typeof state).data,
    error: (current as typeof state).error,
    updatedAt: (current as typeof state).updatedAt,
    loading: key !== null && !(current as typeof state).data && !(current as typeof state).error,
    reload,
  };
}

/** Minimal hash router: #/page?key=value */
export function useRoute() {
  const read = () => {
    const [path, query = ''] = window.location.hash.replace(/^#\/?/, '').split('?');
    return { page: path || 'dashboard', params: new URLSearchParams(query) };
  };
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const on = () => setRoute(read());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

export function go(page: string, params: Record<string, string> = {}) {
  const q = new URLSearchParams(params).toString();
  window.location.hash = `/${page}${q ? `?${q}` : ''}`;
}
