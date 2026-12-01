import { useState, useCallback } from 'react';

export function useSubmit(action) {
  const [loading, setLoading] = useState(false);

  const run = useCallback(
    async (...args) => {
      if (loading) return;
      setLoading(true);
      try {
        return await action(...args);
      } finally {
        setLoading(false);
      }
    },
    [action, loading]
  );

  return { run, loading };
}
