import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import DashboardLayout from '../Layout/DashboardLayout';
import { useAuth } from '../../context/AuthContext';
import PrintableVendorStatement from './PrintableVendorStatement';
import api from '../../services/api';
import {
  BarChart3, Milk, DollarSign, Printer, Search, Filter,
  Sun, Moon
} from 'lucide-react';

const fadeUp = (d = 0) => ({
  initial: { opacity: 0, y: 20 },
  animate: { opacity: 1, y: 0 },
  transition: { type: 'spring', stiffness: 300, damping: 28, delay: d }
});

export default function MyDeliveries() {
  const { user } = useAuth();
  const [records, setRecords] = useState([]);
  const [cattleFeeds, setCattleFeeds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [shiftFilter, setShiftFilter] = useState('ALL');
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (!user?.id) return;
    Promise.all([
      api.get(`/records/vendor/${user.id}`).catch(() => ({ data: [] })),
      api.get('/cattle-feed').catch(() => ({ data: [] }))
    ]).then(([recRes, feedRes]) => {
      setRecords(Array.isArray(recRes.data) ? recRes.data : []);
      setCattleFeeds(Array.isArray(feedRes.data) ? feedRes.data : []);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, [user]);

  const filtered = records.filter(r => {
    if (shiftFilter !== 'ALL' && r.shift !== shiftFilter) return false;
    if (search) {
      const d = new Date(r.date).toLocaleDateString('en-IN');
      if (!d.includes(search)) return false;
    }
    return true;
  });

  const totalLitres = filtered.reduce((a, r) => a + (r.quantity || 0), 0);
  const totalEarnings = filtered.reduce((a, r) => a + (r.totalPrice || 0), 0);

  const handlePrint = () => {
    window.print();
  };

  return (
    <DashboardLayout title="Reports">
      
      {/* On Screen Layout */}
      <div className="screen-only">
        {/* Stats */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 18, marginBottom: 24 }}>
          {[
            { icon: BarChart3, label: 'Filtered Records', value: filtered.length, color: '#059669' },
            { icon: Milk, label: 'Total Litres', value: `${totalLitres.toFixed(1)} L`, color: '#0284c7' },
            { icon: DollarSign, label: 'Total Earnings', value: `₹${totalEarnings.toFixed(2)}`, color: '#7c3aed' },
          ].map((s, i) => {
            const Icon = s.icon;
            return (
              <motion.div
                key={s.label}
                {...fadeUp(i * 0.07)}
                whileHover={{ y: -3, boxShadow: '0 8px 24px rgba(0,0,0,0.06)' }}
                style={{
                  background: 'white', borderRadius: 18, padding: '20px 22px',
                  border: '1px solid #e2e8f0', boxShadow: '0 4px 16px rgba(0,0,0,0.03)',
                }}
              >
                <div style={{
                  width: 42, height: 42, borderRadius: 12,
                  background: `${s.color}15`, color: s.color,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  marginBottom: 12,
                }}>
                  <Icon size={22} />
                </div>
                <div style={{ fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.8px', color: '#64748b', marginBottom: 5 }}>{s.label}</div>
                <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#0f172a', lineHeight: 1 }}>{s.value}</div>
              </motion.div>
            );
          })}
        </div>

        {/* Filters & Actions Bar */}
        <motion.div
          {...fadeUp(0.15)}
          style={{
            background: 'white', borderRadius: 16, border: '1px solid #e2e8f0',
            padding: '16px 22px', marginBottom: 20, display: 'flex', gap: 14,
            alignItems: 'center', flexWrap: 'wrap', boxShadow: '0 2px 10px rgba(0,0,0,0.03)',
          }}
        >
          <div className="form-input-wrapper" style={{ width: 260 }}>
            <input
              type="text"
              placeholder="Search date (e.g. 21/07/2026)"
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="form-input form-input-with-icon"
            />
            <Search className="form-input-icon" size={18} />
          </div>

          <select
            value={shiftFilter}
            onChange={e => setShiftFilter(e.target.value)}
            className="form-input"
            style={{ cursor: 'pointer', minWidth: 150 }}
          >
            <option value="ALL">All Shifts</option>
            <option value="MORNING">Morning Shift</option>
            <option value="EVENING">Evening Shift</option>
          </select>

          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={handlePrint}
            className="btn-primary"
            style={{ marginLeft: 'auto', padding: '10px 20px', fontSize: '0.85rem' }}
          >
            <Printer size={16} /> Print Records Statement
          </motion.button>
        </motion.div>

        {/* Table */}
        <motion.div
          {...fadeUp(0.2)}
          style={{
            background: 'white', borderRadius: 20, border: '1px solid #e2e8f0',
            overflow: 'hidden', boxShadow: '0 4px 16px rgba(0,0,0,0.04)',
          }}
        >
          <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                {['Date & Time', 'Shift', 'Quantity (L)', 'Fat %', 'SNF %', 'Amount'].map(h => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="6" style={{ padding: '50px', textAlign: 'center', color: '#94a3b8' }}>Loading delivery records...</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan="6" style={{ padding: '50px', textAlign: 'center', color: '#94a3b8' }}>
                  <Milk size={36} style={{ marginBottom: 10, opacity: 0.4 }} />
                  <div>No matching delivery records found.</div>
                </td></tr>
              ) : filtered.map((r, i) => (
                <tr key={r.id || i}>
                  <td style={{ padding: '14px 22px' }}>
                    <div style={{ fontWeight: 700, fontSize: '0.85rem', color: '#0f172a' }}>{new Date(r.date).toLocaleDateString('en-IN')}</div>
                    <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 2 }}>{new Date(r.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
                  </td>
                  <td>
                    <span className="badge-pill" style={{
                      background: r.shift === 'MORNING' ? '#fef3c7' : '#f3e8ff',
                      color: r.shift === 'MORNING' ? '#b45309' : '#6b21a8',
                    }}>
                      {r.shift === 'MORNING' ? <Sun size={12} /> : <Moon size={12} />}
                      {r.shift === 'MORNING' ? 'Morning' : 'Evening'}
                    </span>
                  </td>
                  <td style={{ fontWeight: 700, color: '#0284c7' }}>{(r.quantity || 0).toFixed(2)} L</td>
                  <td style={{ fontWeight: 600, color: '#d97706' }}>{(r.fat || 0).toFixed(2)}%</td>
                  <td style={{ color: '#475569' }}>{(r.snf || 8.5).toFixed(2)}%</td>
                  <td style={{ fontWeight: 800, fontSize: '0.95rem', color: '#059669' }}>
                    ₹{(r.totalPrice || 0).toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </motion.div>
      </div>

      {/* Printable Vendor Statement Component */}
      <PrintableVendorStatement user={user} records={filtered} cattleFeeds={cattleFeeds} title="Vendor Milk Delivery Statement" />

    </DashboardLayout>
  );
}
