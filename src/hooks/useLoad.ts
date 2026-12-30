import { useCallback, useEffect, useRef, useState } from 'react';

/** Loads data when the function changes (memoize it), keeping the last result while reloading. */
export function useLoad<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const current = ++latest.current;
    setLoading(true);
    try {
      const result = await load();
      if (current === latest.current) { setData(result); setError(''); }
    } catch (err) {
      if (current === latest.current) setError(err instanceof Error ? err.message : 'The data could not be loaded.');
    } finally {
      if (current === latest.current) setLoading(false);
    }
  }, [load]);

  useEffect(() => {
    void reload();
    return () => { latest.current++; };
  }, [reload]);

  return { data, setData, error, loading, reload };
}
