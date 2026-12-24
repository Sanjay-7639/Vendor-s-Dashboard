import { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import DashboardLayout from '../Layout/DashboardLayout';
import useToast from '../../hooks/useToast';
import { Toast } from '../Common/ToastBanner';
import { getAuditLogs } from '../../services/reportService';

const fadeUp = (d = 0) => ({ initial: { opacity: 0, y: 20 }, animate: { opacity: 1, y: 0 }, transition: { type: 'spring', stiffness: 300, damping: 28, delay: d } });

const ACTION_COLORS = {
  CREATE:     { bg: '#dcfce7', color: '#16a34a' },
  UPDATE:     { bg: '#dbeafe', color: '#1d4ed8' },
  DELETE:     { bg: '#fee2e2', color: '#dc2626' },
  ACTIVATE:   { bg: '#dcfce7', color: '#059669' },
  DEACTIVATE: { bg: '#fef3c7', color: '#d97706' },
  SYNC:       { bg: '#f3e8ff', color: '#7c3aed' },
  RESET:      { bg: '#fef3c7', color: '#b45309' },
  LOGIN:      { bg: '#e0f2fe', color: '#0284c7' },
};

function getActionColor(action) {
  const keyword = Object.keys(ACTION_COLORS).find(k => action?.includes(k));
  return ACTION_COLORS[keyword] || { bg: '#f1f5f9', color: '#64748b' };
}

export default function AdminAuditLog() {
  const { toast, showToast } = useToast();
  const [logs,    setLogs]    = useState([]);
  const [total,   setTotal]   = useState(0);
  const [loading, setLoading] = useState(false);
  const [page,    setPage]    = useState(1);
  const [filter,  setFilter]  = useState({ action: '', entity: '', page: 1, limit: 50 });

  const loadLogs = useCallback(async (f = filter) => {
    setLoading(true);
    try {
      const params = { ...f };
      if (!params.action) delete params.action;
      if (!params.entity) delete params.entity;
      const r = await getAuditLogs(params);
      setLogs(r.data.logs || []);
      setTotal(r.data.total || 0);
    } catch {
      showToast('Failed to load audit logs', 'error');
    }
    setLoading(false);
  }, [filter, showToast]);

  // Load on first render
  useEffect(() => {
    const timer = setTimeout(loadLogs, 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleFilter = () => { setPage(1); loadLogs({ ...filter, page: 1 }); };
  const handlePage   = (p) => { setPage(p); loadLogs({ ...filter, page: p }); };

  const fmtDate = (d) => d ? new Date(d).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';

  const totalPages = Math.ceil(total / filter.limit);

  return (
    <DashboardLayout title="Audit Log">
      <Toast toast={toast} />

      {/* Filters */}
      <motion.div {...fadeUp(0)} style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 22, flexWrap: 'wrap' }}>
        {[
          { key: 'action', placeholder: 'Filter by action (e.g. CREATE_VENDOR)' },
          { key: 'entity', placeholder: 'Filter by entity (e.g. User, Route)' },
        ].map(f => (
          <input key={f.key} placeholder={f.placeholder} value={filter[f.key]}
            onChange={e => setFilter(v => ({ ...v, [f.key]: e.target.value }))}
            style={{ padding: '10px 14px', border: '1.5px solid #e2e8f0', borderRadius: 10, fontSize: '0.8rem', outline: 'none', fontFamily: 'inherit', width: 280 }} />
        ))}
        <motion.button whileTap={{ scale: 0.96 }} onClick={handleFilter}
          style={{ padding: '10px 20px', background: 'linear-gradient(135deg,#16a34a,#15803d)', color: 'white', border: 'none', borderRadius: 10, fontWeight: 700, fontSize: '0.875rem', cursor: 'pointer' }}>
          🔍 Search
        </motion.button>
        <button onClick={() => { setFilter({ action: '', entity: '', page: 1, limit: 50 }); loadLogs({ action: '', entity: '', page: 1, limit: 50 }); }}
          style={{ padding: '10px 18px', background: '#f1f5f9', color: '#64748b', border: '1px solid #e2e8f0', borderRadius: 10, fontWeight: 600, fontSize: '0.875rem', cursor: 'pointer' }}>
          Clear
        </button>
        <span style={{ marginLeft: 'auto', fontSize: '0.8rem', color: '#94a3b8' }}>{total.toLocaleString()} log entries</span>
      </motion.div>

      {/* Table */}
      <motion.div {...fadeUp(0.1)} className="data-table-wrap" style={{ background: 'white', borderRadius: 18, border: '1px solid #e2e8f0', boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: '#f8fffe' }}>
              {['Time (IST)', 'User', 'Role', 'Action', 'Entity', 'Entity ID', 'IP Address'].map(h => (
                <th key={h} style={{ padding: '12px 18px', textAlign: 'left', fontSize: '0.68rem', fontWeight: 700, color: '#86a98e', textTransform: 'uppercase', letterSpacing: '0.8px', borderBottom: '1px solid #e2e8f0', whiteSpace: 'nowrap' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="7" style={{ padding: '50px', textAlign: 'center', color: '#94a3b8' }}>⏳ Loading logs…</td></tr>
            ) : logs.length === 0 ? (
              <tr><td colSpan="7" style={{ padding: '60px', textAlign: 'center', color: '#94a3b8' }}>
                <div style={{ fontSize: '2.5rem', marginBottom: 10 }}>📋</div>
                No audit logs match your query. Try adjusting your filters or load logs.
                <br /><br />
                <button onClick={() => loadLogs()} style={{ padding: '10px 20px', background: '#dcfce7', color: '#15803d', border: 'none', borderRadius: 10, fontWeight: 700, cursor: 'pointer' }}>Load Logs</button>
              </td></tr>
            ) : logs.map((log, i) => {
              const c = getActionColor(log.action);
              return (
                <motion.tr key={log.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: Math.min(i, 6) * 0.02 }}
                  style={{ borderBottom: '1px solid #f8fafc' }}
                  onMouseEnter={e => e.currentTarget.style.background = '#f8fffe'}
                  onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                  <td style={{ padding: '11px 18px', fontSize: '0.78rem', color: '#64748b', whiteSpace: 'nowrap' }}>{fmtDate(log.createdAt)}</td>
                  <td style={{ padding: '11px 18px' }}>
                    <div style={{ fontWeight: 700, fontSize: '0.82rem', color: '#0f172a' }}>{log.user?.name || '—'}</div>
                    <div style={{ fontSize: '0.7rem', color: '#94a3b8' }}>{log.user?.userId}</div>
                  </td>
                  <td style={{ padding: '11px 18px' }}>
                    <span style={{ background: '#f1f5f9', color: '#475569', padding: '3px 10px', borderRadius: 99, fontSize: '0.68rem', fontWeight: 700 }}>{log.role}</span>
                  </td>
                  <td style={{ padding: '11px 18px' }}>
                    <span style={{ background: c.bg, color: c.color, padding: '4px 10px', borderRadius: 8, fontSize: '0.7rem', fontWeight: 700, fontFamily: 'monospace' }}>{log.action}</span>
                  </td>
                  <td style={{ padding: '11px 18px', fontSize: '0.8rem', color: '#475569' }}>{log.entity || '—'}</td>
                  <td style={{ padding: '11px 18px' }}>
                    <code style={{ fontSize: '0.7rem', color: '#64748b', background: '#f8fafc', padding: '2px 6px', borderRadius: 4 }}>{log.entityId?.slice(0, 10) || '—'}</code>
                  </td>
                  <td style={{ padding: '11px 18px', fontSize: '0.75rem', color: '#94a3b8', fontFamily: 'monospace' }}>{log.ipAddress || '—'}</td>
                </motion.tr>
              );
            })}
          </tbody>
        </table>

        {/* Pagination */}
        {totalPages > 1 && (
          <div style={{ display: 'flex', justifyContent: 'center', gap: 8, padding: '16px 20px', borderTop: '1px solid #f1f5f9' }}>
            <button onClick={() => handlePage(Math.max(1, page - 1))} disabled={page === 1}
              style={{ padding: '8px 16px', border: '1px solid #e2e8f0', borderRadius: 8, background: page === 1 ? '#f8fafc' : 'white', cursor: page === 1 ? 'default' : 'pointer', fontWeight: 600, color: '#64748b' }}>← Prev</button>
            <span style={{ padding: '8px 14px', fontSize: '0.875rem', color: '#64748b' }}>Page {page} of {totalPages}</span>
            <button onClick={() => handlePage(Math.min(totalPages, page + 1))} disabled={page === totalPages}
              style={{ padding: '8px 16px', border: '1px solid #e2e8f0', borderRadius: 8, background: page === totalPages ? '#f8fafc' : 'white', cursor: page === totalPages ? 'default' : 'pointer', fontWeight: 600, color: '#64748b' }}>Next →</button>
          </div>
        )}
      </motion.div>
    </DashboardLayout>
  );
}
