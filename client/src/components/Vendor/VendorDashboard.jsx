import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import DashboardLayout from '../Layout/DashboardLayout';
import { useAuth } from '../../context/AuthContext';
import PrintableVendorStatement from './PrintableVendorStatement';
import api from '../../services/api';
import {
  Package, Milk, Scale, DollarSign, Printer, Sun, Moon,
  Calendar, Award, CheckCircle2
} from 'lucide-react';

const fadeUp = (delay = 0) => ({
  initial: { opacity: 0, y: 24 },
  animate: { opacity: 1, y: 0 },
  transition: { type: 'spring', stiffness: 300, damping: 28, delay },
});

function StatCard({ icon: Icon, label, value, sub, color, delay }) {
  return (
    <motion.div
      {...fadeUp(delay)}
      whileHover={{ y: -4, boxShadow: '0 12px 32px rgba(0,0,0,0.08)' }}
      style={{
        background: '#ffffff', borderRadius: 20, padding: '22px 24px',
        border: '1px solid #e2e8f0', boxShadow: '0 4px 16px rgba(0,0,0,0.03)',
      }}
    >
      <div style={{
        width: 46, height: 46, borderRadius: 14,
        background: `${color}15`, color: color,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        marginBottom: 14,
      }}>
        <Icon size={24} />
      </div>
      <div style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.8px', color: '#64748b', marginBottom: 6 }}>{label}</div>
      <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#0f172a', lineHeight: 1 }}>{value}</div>
      {sub && <div style={{ fontSize: '0.75rem', color: '#10b981', marginTop: 6, fontWeight: 600 }}>{sub}</div>}
    </motion.div>
  );
}

export default function VendorDashboard() {
  const { user } = useAuth();
  const [records, setRecords] = useState([]);
  const [cattleFeeds, setCattleFeeds] = useState([]);
  const [loading, setLoading] = useState(true);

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

  const totalDeliveries = records.length;
  const avgFat = records.length ? (records.reduce((a, r) => a + (r.fat || 0), 0) / records.length).toFixed(2) : '0.00';
  const avgSnf = records.length ? (records.reduce((a, r) => a + (r.snf || 8.5), 0) / records.length).toFixed(2) : '0.00';
  const totalEarnings = records.reduce((a, r) => a + (r.totalPrice || 0), 0).toFixed(2);
  const totalLitres = records.reduce((a, r) => a + (r.quantity || 0), 0).toFixed(2);

  const handlePrint = () => {
    window.print();
  };

  return (
    <DashboardLayout title="My Dashboard">
      
      {/* On-screen view */}
      <div className="screen-only">
        {/* Stat Cards */}
        <div className="stat-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(5,1fr)', gap: 16, marginBottom: 28 }}>
          <StatCard icon={Package} label="Total Deliveries" value={totalDeliveries} color="#059669" delay={0} />
          <StatCard icon={Milk} label="Total Litres" value={`${totalLitres} Litres`} color="#0284c7" delay={0.05} />
          <StatCard icon={Scale} label="Average Fat Percentage" value={`${avgFat}%`} sub="Quality Standard Met" color="#d97706" delay={0.1} />
          <StatCard icon={Award} label="Average Solid-Not-Fat Percentage" value={`${avgSnf}%`} sub="Solid-Not-Fat Standard" color="#0891b2" delay={0.15} />
          <StatCard icon={DollarSign} label="Total Earnings" value={`₹${totalEarnings}`} color="#7c3aed" delay={0.2} />
        </div>

        {/* Collection History Table Card */}
        <motion.div
          {...fadeUp(0.25)}
          style={{
            background: '#ffffff', borderRadius: 20, border: '1px solid #e2e8f0',
            boxShadow: '0 4px 16px rgba(0,0,0,0.04)', overflow: 'hidden',
          }}
        >
          <div style={{
            padding: '20px 26px', borderBottom: '1px solid #f1f5f9',
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: '#0f172a' }}>Collection History</h3>
              <p style={{ margin: '3px 0 0', fontSize: '0.78rem', color: '#64748b' }}>{records.length} total delivery entries recorded</p>
            </div>
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={handlePrint}
              className="btn-primary"
              style={{ padding: '10px 20px', fontSize: '0.85rem' }}
            >
              <Printer size={16} /> Print Official Statement
            </motion.button>
          </div>

          <div className="data-table-wrap" style={{ overflowX: 'auto' }}>
            {loading ? (
              <div style={{ padding: '50px', textAlign: 'center', color: '#94a3b8' }}>
                Loading delivery history...
              </div>
            ) : records.length === 0 ? (
              <div style={{ padding: '50px', textAlign: 'center', color: '#94a3b8' }}>
                <Milk size={36} style={{ marginBottom: 10, opacity: 0.4 }} />
                <p style={{ fontWeight: 700, color: '#0f172a' }}>No collection records yet</p>
                <p style={{ fontSize: '0.85rem' }}>Your supervisor will post entries here</p>
              </div>
            ) : (
              <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    {['Date & Time', 'Shift', 'Quantity (Litres)', 'Fat Percentage', 'Solid-Not-Fat Percentage', 'Total Amount'].map(h => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {records.map((record, i) => (
                    <tr key={record.id || i}>
                      <td style={{ padding: '14px 22px' }}>
                        <div style={{ fontWeight: 700, fontSize: '0.85rem', color: '#0f172a' }}>{new Date(record.date).toLocaleDateString('en-IN')}</div>
                        <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 2 }}>{new Date(record.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
                      </td>
                      <td>
                        <span className="badge-pill" style={{
                          background: record.shift === 'MORNING' ? '#fef3c7' : '#f3e8ff',
                          color: record.shift === 'MORNING' ? '#b45309' : '#6b21a8',
                        }}>
                          {record.shift === 'MORNING' ? <Sun size={12} /> : <Moon size={12} />}
                          {record.shift === 'MORNING' ? 'Morning' : 'Evening'}
                        </span>
                      </td>
                      <td style={{ fontWeight: 700, color: '#0284c7' }}>{(record.quantity || 0).toFixed(2)} L</td>
                      <td style={{ fontWeight: 600, color: '#d97706' }}>{(record.fat || 0).toFixed(2)}%</td>
                      <td style={{ color: '#475569' }}>{(record.snf || 8.5).toFixed(2)}%</td>
                      <td style={{ fontWeight: 800, fontSize: '0.95rem', color: '#059669' }}>
                        ₹{(record.totalPrice || 0).toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </motion.div>
      </div>

      {/* Print-only Official Statement Container */}
      <PrintableVendorStatement user={user} records={records} cattleFeeds={cattleFeeds} title="Vendor Milk Collection Statement" />

    </DashboardLayout>
  );
}
