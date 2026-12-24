import { useState, useEffect, useMemo } from 'react';
import { motion } from 'framer-motion';
import DashboardLayout from '../Layout/DashboardLayout';
import { useAuth } from '../../context/AuthContext';
import PrintableVendorStatement from './PrintableVendorStatement';
import api from '../../services/api';
import {
  BarChart3, Milk, DollarSign, Printer, Search, Sun, Moon, FileSpreadsheet, ChevronLeft, ChevronRight
} from 'lucide-react';

const fmtINR = (val) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(Number(val) || 0);

const fadeUp = (d = 0) => ({
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.2, delay: d },
});

export default function MyDeliveries() {
  const { user } = useAuth();
  const [records, setRecords] = useState([]);
  const [cattleFeeds, setCattleFeeds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [shiftFilter, setShiftFilter] = useState('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 25;

  useEffect(() => {
    if (!user?.id) return;
    Promise.all([
      api.get(`/records/vendor/${user.id}`).catch(() => ({ data: [] })),
      api.get('/cattle-feed').catch(() => ({ data: [] })),
    ]).then(([recRes, feedRes]) => {
      setRecords(Array.isArray(recRes.data) ? recRes.data : []);
      setCattleFeeds(Array.isArray(feedRes.data) ? feedRes.data : []);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, [user]);

  const filtered = useMemo(() => {
    return records.filter((r) => {
      if (shiftFilter !== 'ALL' && r.shift !== shiftFilter) return false;
      const dObj = new Date(r.date);
      if (dateFrom && dObj < new Date(dateFrom)) return false;
      if (dateTo && dObj > new Date(dateTo + 'T23:59:59')) return false;
      if (search) {
        const dStr = dObj.toLocaleDateString('en-IN');
        if (!dStr.includes(search.trim()) && !r.shift.toLowerCase().includes(search.trim().toLowerCase())) return false;
      }
      return true;
    });
  }, [records, shiftFilter, dateFrom, dateTo, search]);

  const totalLitres = filtered.reduce((a, r) => a + (r.quantity || 0), 0);
  const totalEarnings = filtered.reduce((a, r) => a + (r.totalPrice || 0), 0);
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const handleExportCSV = () => {
    if (filtered.length === 0) return;
    const csvRows = [
      ['Date', 'Shift', 'Quantity (L)', 'FAT %', 'SNF %', 'Amount (INR)'],
      ...filtered.map((r) => [
        new Date(r.date).toLocaleDateString('en-IN'),
        r.shift,
        Number(r.quantity || 0).toFixed(2),
        Number(r.fat || 0).toFixed(2),
        Number(r.snf || 0).toFixed(2),
        Number(r.totalPrice || 0).toFixed(2),
      ]),
    ];
    const blob = new Blob([csvRows.map((x) => x.join(',')).join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `my_collections_${user?.userId || 'vendor'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <DashboardLayout title="My Collections">
      <div className="screen-only">
        {/* Stats */}
        <div className="stat-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16, marginBottom: 18 }}>
          {[
            { iconComponent: BarChart3, label: 'Matching Deliveries', value: filtered.length, color: '#16A34A' },
            { iconComponent: Milk, label: 'Total Milk Supplied', value: `${totalLitres.toFixed(2)} L`, color: '#0284c7' },
            { iconComponent: DollarSign, label: 'Gross Value', value: fmtINR(totalEarnings), color: '#15803D' },
          ].map((s, i) => {
            const IconComponent = s.iconComponent;
            return (
              <motion.div
                key={s.label}
                {...fadeUp(i * 0.05)}
                style={{
                  background: 'white', borderRadius: 16, padding: '18px 20px',
                  border: '1px solid #e2e8f0', boxShadow: '0 2px 10px rgba(0,0,0,0.03)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <span style={{ fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', color: '#64748b' }}>{s.label}</span>
                  <div style={{ width: 32, height: 32, borderRadius: 9, background: `${s.color}15`, color: s.color, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <IconComponent size={17} />
                  </div>
                </div>
                <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#0f172a' }}>{s.value}</div>
              </motion.div>
            );
          })}
        </div>

        {/* Filters & Actions Bar */}
        <motion.div
          {...fadeUp(0.12)}
          style={{
            background: 'white', borderRadius: 14, border: '1px solid #e2e8f0',
            padding: '14px 18px', marginBottom: 18, display: 'flex', gap: 12,
            alignItems: 'flex-end', flexWrap: 'wrap',
          }}
        >
          <div style={{ minWidth: 190, flex: '1 1 190px' }}>
            <label style={{ display: 'block', fontSize: '0.68rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: 4 }}>Search Date / Shift</label>
            <div style={{ position: 'relative' }}>
              <Search size={14} color="#94a3b8" style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)' }} />
              <input
                type="text"
                placeholder="e.g. 21/12/2026"
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                className="form-input"
                style={{ paddingLeft: 32 }}
              />
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.68rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: 4 }}>From</label>
            <input type="date" value={dateFrom} onChange={(e) => { setDateFrom(e.target.value); setPage(1); }} className="form-input" style={{ width: 150 }} />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.68rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: 4 }}>To</label>
            <input type="date" value={dateTo} onChange={(e) => { setDateTo(e.target.value); setPage(1); }} className="form-input" style={{ width: 150 }} />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.68rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: 4 }}>Shift</label>
            <select value={shiftFilter} onChange={(e) => { setShiftFilter(e.target.value); setPage(1); }} className="form-input" style={{ width: 140 }}>
              <option value="ALL">All Shifts</option>
              <option value="MORNING">Morning Shift</option>
              <option value="EVENING">Evening Shift</option>
            </select>
          </div>

          <div style={{ display: 'flex', gap: 8, marginLeft: 'auto', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={handleExportCSV}
              style={{
                padding: '9px 14px', borderRadius: 10, border: '1px solid #cbd5e1',
                background: 'white', color: '#0f172a', fontWeight: 700, fontSize: '0.8rem',
                cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6,
              }}
            >
              <FileSpreadsheet size={15} /> CSV
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="btn-primary"
              style={{ padding: '9px 16px', fontSize: '0.8rem' }}
            >
              <Printer size={15} /> Print Statement
            </button>
          </div>
        </motion.div>

        {/* Table */}
        <motion.div
          {...fadeUp(0.16)}
          style={{
            background: 'white', borderRadius: 16, border: '1px solid #e2e8f0',
            overflow: 'hidden',
          }}
        >
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  {['Date & Time', 'Shift', 'Quantity (L)', 'Fat %', 'SNF %', 'Amount (₹)'].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan="6" style={{ padding: 40, textAlign: 'center', color: '#94a3b8' }}>Loading delivery records...</td></tr>
                ) : paged.length === 0 ? (
                  <tr><td colSpan="6" style={{ padding: 40, textAlign: 'center', color: '#94a3b8' }}>No matching delivery records found.</td></tr>
                ) : paged.map((r, i) => (
                  <tr key={r.id || i}>
                    <td>
                      <div style={{ fontWeight: 700, fontSize: '0.84rem', color: '#0f172a' }}>{new Date(r.date).toLocaleDateString('en-IN')}</div>
                      <div style={{ fontSize: '0.72rem', color: '#64748b' }}>{new Date(r.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
                    </td>
                    <td>
                      <span className="badge-pill" style={{
                        background: r.shift === 'MORNING' ? '#fef3c7' : '#e0f2fe',
                        color: r.shift === 'MORNING' ? '#b45309' : '#0369a1',
                      }}>
                        {r.shift === 'MORNING' ? <Sun size={12} /> : <Moon size={12} />}
                        {r.shift === 'MORNING' ? 'Morning' : 'Evening'}
                      </span>
                    </td>
                    <td style={{ fontWeight: 700, color: '#0284c7' }}>{Number(r.quantity || 0).toFixed(2)} L</td>
                    <td style={{ fontWeight: 600, color: '#d97706' }}>{Number(r.fat || 0).toFixed(2)}%</td>
                    <td style={{ color: '#475569' }}>{Number(r.snf || 0).toFixed(2)}%</td>
                    <td style={{ fontWeight: 800, color: '#16A34A' }}>{fmtINR(r.totalPrice)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {filtered.length > PAGE_SIZE && (
            <div style={{
              padding: '12px 20px', borderTop: '1px solid #f1f5f9',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8rem', color: '#475569',
            }}>
              <span>Page {page} of {totalPages}</span>
              <div style={{ display: 'flex', gap: 6 }}>
                <button type="button" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}
                  style={{ padding: '6px 10px', borderRadius: 8, border: '1px solid #e2e8f0', background: 'white', cursor: page <= 1 ? 'not-allowed' : 'pointer' }}>
                  <ChevronLeft size={14} />
                </button>
                <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  style={{ padding: '6px 10px', borderRadius: 8, border: '1px solid #e2e8f0', background: 'white', cursor: page >= totalPages ? 'not-allowed' : 'pointer' }}>
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}
        </motion.div>
      </div>

      <PrintableVendorStatement user={user} records={filtered} cattleFeeds={cattleFeeds} title="Vendor Milk Delivery Statement" />
    </DashboardLayout>
  );
}
