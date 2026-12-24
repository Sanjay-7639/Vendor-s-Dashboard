import { useState, useCallback } from 'react';

/**
 * useToast — lightweight toast notification hook
 */
const useToast = (duration = 3000) => {
  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type, id: Date.now() });
    setTimeout(() => setToast(null), duration);
  }, [duration]);

  const clearToast = useCallback(() => setToast(null), []);

  return { toast, showToast, clearToast };
};

export default useToast;
