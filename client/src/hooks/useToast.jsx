import { useState, useCallback } from 'react';

/**
 * useToast — lightweight toast notification hook
 *
 * Usage:
 *   const { toast, showToast } = useToast();
 *   showToast('Vendor created!', 'success');
 *   // in JSX: <Toast toast={toast} />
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

/**
 * Toast — inline component to render the toast notification
 */
export function Toast({ toast }) {
  if (!toast) return null;

  const colors = {
    success: { bg: '#dcfce7', color: '#15803d', border: '#bbf7d0' },
    error:   { bg: '#fee2e2', color: '#dc2626', border: '#fecaca' },
    info:    { bg: '#dbeafe', color: '#1d4ed8', border: '#bfdbfe' },
    warning: { bg: '#fef3c7', color: '#b45309', border: '#fde68a' },
  };
  const c = colors[toast.type] || colors.info;
  const icons = { success: '✅', error: '❌', info: 'ℹ️', warning: '⚠️' };

  return (
    <div style={{
      position: 'fixed', bottom: 28, right: 28, zIndex: 9999,
      background: c.bg, color: c.color,
      border: `1px solid ${c.border}`,
      borderRadius: 14, padding: '14px 20px',
      fontWeight: 600, fontSize: '0.875rem',
      boxShadow: '0 10px 40px rgba(0,0,0,0.15)',
      display: 'flex', alignItems: 'center', gap: 10,
      maxWidth: 400,
      animation: 'slideUp 0.3s ease',
    }}>
      <span style={{ fontSize: '1.1rem' }}>{icons[toast.type]}</span>
      {toast.message}
    </div>
  );
}
