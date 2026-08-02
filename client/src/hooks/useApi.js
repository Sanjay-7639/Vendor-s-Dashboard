import { useState, useEffect, useCallback } from 'react';
import { useLocation } from 'react-router-dom';

/**
 * useApi — generic data fetching hook
 * @param {Function} fn     - async function returning axios response
 * @param {Array}    deps   - dependency array (triggers refetch)
 * @param {boolean}  eager  - fetch immediately (default: true)
 *
 * Usage:
 *   const { data, loading, error, refetch } = useApi(() => getVendors(), []);
 *
 * Note: automatically refetches on route change so every page navigation
 * loads fresh data regardless of React Router's component reuse.
 */
const useApi = (fn, deps = [], eager = true, initialData = []) => {
  const [data,    setData]    = useState(initialData);
  const [loading, setLoading] = useState(eager);
  const [error,   setError]   = useState(null);

  // Track location so navigating to the same component always re-fetches
  const { pathname } = useLocation();

  const fetch = useCallback(async (...args) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fn(...args);
      setData(res.data ?? initialData);
      return res.data;
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Request failed';
      setError(msg);
      return null;
    } finally {
      setLoading(false);
    }
  }, deps); // eslint-disable-line

  useEffect(() => {
    if (eager) fetch();
  }, [pathname, ...deps]); // eslint-disable-line

  return { data: data ?? initialData, loading, error, refetch: fetch };
};

export default useApi;
