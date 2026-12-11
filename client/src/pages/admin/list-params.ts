import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import type { z } from 'zod';

export function useListParams<S extends z.ZodType>(schema: S) {
  const [params, setParams] = useSearchParams();
  const parsed = schema.safeParse(Object.fromEntries(params));
  const query: z.infer<S> = parsed.success ? parsed.data : schema.parse({});

  const update = useCallback(
    (changes: Record<string, string | number | null>, { keepPage = false } = {}) => {
      setParams((prev) => {
        const next = new URLSearchParams(prev);
        if (!keepPage && !('page' in changes)) next.delete('page');
        for (const [key, value] of Object.entries(changes)) {
          if (value === null || value === '') next.delete(key);
          else next.set(key, String(value));
        }
        return next;
      });
    },
    [setParams],
  );

  return { query, params, update };
}

export function useDebouncedSearch(committed: string, onCommit: (value: string) => void) {
  const [value, setValue] = useState(committed);
  const [prevCommitted, setPrevCommitted] = useState(committed);

  if (committed !== prevCommitted) {
    setPrevCommitted(committed);
    if (committed !== value.trim()) setValue(committed);
  }

  useEffect(() => {
    const trimmed = value.trim();
    if (trimmed === committed) return;
    const timer = setTimeout(() => onCommit(trimmed), 300);
    return () => clearTimeout(timer);
  }, [value, committed, onCommit]);

  return [value, setValue] as const;
}
