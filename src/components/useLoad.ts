import { useCallback, useEffect, useState, useRef } from 'react';

export type Loaded<T> =
  | { state: 'loading' }
  | { state: 'ok'; data: T }
  | { state: 'error'; status: number; message: string };

// Load once on mount (and whenever `deps` change); reload() fetches again.
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[] = []): Loaded<T> & { reload: () => void; refresh: () => void } {
  const [v, setV] = useState<Loaded<T>>({ state: 'loading' });
  const [tick, setTick] = useState(0);
  const load = useRef(0);

  useEffect(() => {
    let alive = true;
    load.current += 1;
    fn()
      .then((data) => alive && setV({ state: 'ok', data }))
      .catch((e: { status?: number; message?: string }) =>
        alive && setV({ state: 'error', status: e?.status ?? 0, message: e?.message ?? 'error' }));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, ...deps]);

  const reload = useCallback(() => setTick((n) => n + 1), []);
  // a quiet re-read for what is already on screen: a failed one changes nothing, an equal one redraws nothing
  const latest = useRef(fn);
  latest.current = fn;
  const refresh = useCallback(() => {
    const asked = load.current;
    latest.current().then((data) => {
      if (load.current !== asked) return;      // reloaded, or another item was opened, meanwhile
      setV((o) => (o.state !== 'ok' || JSON.stringify(o.data) === JSON.stringify(data) ? o : { state: 'ok', data }));
    }, () => {});
  }, []);
  return { ...v, reload, refresh };
}

// Calls refresh while the page is looked at: every idle seconds, and every 3 s for two minutes after soon().
export function useFollow(refresh: () => void, idle = 15) {
  const until = useRef(0);
  const run = useRef(refresh);
  run.current = refresh;
  useEffect(() => {
    let last = Date.now();
    const timer = window.setInterval(() => {
      const now = Date.now();
      if (document.hidden || (now >= until.current && now - last < idle * 1000)) return;
      last = now;
      run.current();
    }, 3000);
    return () => window.clearInterval(timer);
  }, [idle]);
  return useCallback(() => { until.current = Date.now() + 120_000; }, []);
}
