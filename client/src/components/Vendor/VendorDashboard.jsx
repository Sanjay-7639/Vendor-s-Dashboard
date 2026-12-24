import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import DashboardLayout from '../Layout/DashboardLayout';
import { useAuth } from '../../context/AuthContext';
import PrintableVendorStatement from './PrintableVendorStatement';
import api from '../../services/api';
import {
  Milk, Scale, Printer, Sun, Moon, Award, Wallet, ArrowUpRight, Sunrise, Sunset
} from 'lucide-react';

const fmtINR = (val) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(Number(val) || 0);

const fadeUp = (delay = 0) => ({
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.2, delay },
});

function StatCard({ iconComponent, label, value, sub, color, delay }) {
  const IconComponent = iconComponent;
  return (
    <motion.div
      {...fadeUp(delay)}
      whileHover={{ y: -2, boxShadow: '0 8px 22px rgba(0,0,0,0.06)' }}
      style={{
        background: '#ffffff', borderRadius: 16, padding: '18px 20px',
        border: '1px solid #e2e8f0', boxShadow: '0 2px 10px rgba(0,0,0,0.03)',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <span style={{ fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.6px', color: '#64748b' }}>
          {label}
        </span>
        <div style={{
          width: 34, height: 34, borderRadius: 10,
          background: `${color}15`, color,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <IconComponent size={18} />
        </div>
      </div>
      <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#0f172a', lineHeight: 1.1 }}>{value}</div>
      {sub && <div style={{ fontSize: '0.74rem', color: '#64748b', marginTop: 6 }}>{sub}</div>}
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
      api.get('/cattle-feed').catch(() => ({ data: [] })),
    ]).then(([recRes, feedRes]) => {
      setRecords(Array.isArray(recRes.data) ? recRes.data : []);
      setCattleFeeds(Array.isArray(feedRes.data) ? feedRes.data : []);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, [user]);

  const metrics = useMemo(() => {
    const todayIso = new Date().toISOString().split('T')[0];
    let todayQty = 0;
    let todayAmQty = 0;
    let todayPmQty = 0;
    let totalLitres = 0;
    let grossEarnings = 0;
    let fatSum = 0;
    let snfSum = 0;

    for (const r of records) {
      const q = Number(r.quantity || 0);
      const p = Number(r.totalPrice || 0);
      totalLitres += q;
      grossEarnings += p;
      fatSum += Number(r.fat || 0);
      snfSum += Number(r.snf || 0);
      const rIso = new Date(r.date).toISOString().split('T')[0];
      if (rIso === todayIso) {
        todayQty += q;
        if (r.shift === 'MORNING') todayAmQty += q;
        else todayPmQty += q;
      }
    }

    const feedTotal = cattleFeeds.reduce((a, f) => a + Number(f.totalPrice || 0), 0);
    const netPayable = grossEarnings - feedTotal;
    const count = records.length;

    return {
      todayQty,
      todayAmQty,
      todayPmQty,
      totalLitres,
      grossEarnings,
      feedTotal,
      netPayable,
      avgFat: count ? (fatSum / count).toFixed(2) : '0.00',
      avgSnf: count ? (snfSum / count).toFixed(2) : '0.00',
      avgRate: totalLitres > 0 ? grossEarnings / totalLitres : 0,
      count,
    };
  }, [records, cattleFeeds]);

  const recentRecords = records.slice(0, 6);

  return (
    <DashboardLayout title="My Dashboard">
      <div className="screen-only">
        {/* Welcome & Quick Links */}
        <motion.div {...fadeUp(0)} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 18 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800, color: '#0f172a' }}>
              Welcome, {user?.name || 'Vendor'}
            </h2>
            <p style={{ margin: '3px 0 0', fontSize: '0.82rem', color: '#64748b' }}>
              Vendor ID: <strong>{user?.userId || '—'}</strong> • Strictly Read-Only Account Summary
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Link
              to="/vendor/payments"
              style={{
                textDecoration: 'none', padding: '9px 14px', borderRadius: 10,
                background: '#f0fdf4', color: '#15803d', border: '1px solid #bbf7d0',
                fontSize: '0.8rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 5,
              }}
            >
              <Wallet size={14} /> My Payments
            </Link>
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

        {/* Stat Cards (Responsive .stat-grid) */}
        <div className="stat-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14, marginBottom: 16 }}>
          <StatCard
            iconComponent={Milk}
            label="Today's Collection"
            value={`${metrics.todayQty.toFixed(2)} L`}
            sub={`AM: ${metrics.todayAmQty.toFixed(1)} L • PM: ${metrics.todayPmQty.toFixed(1)} L`}
            color="#16A34A"
            delay={0.02}
          />
          <StatCard
            iconComponent={Sunrise}
            label="All-Time Milk Supplied"
            value={`${metrics.totalLitres.toFixed(2)} L`}
            sub={`${metrics.count} verified deliveries`}
            color="#0284c7"
            delay={0.06}
          />
          <StatCard
            iconComponent={Scale}
            label="Avg Quality & Rate"
            value={`${metrics.avgFat}% / ${metrics.avgSnf}%`}
            sub={`FAT / SNF • Avg ${fmtINR(metrics.avgRate)}/L`}
            color="#F59E0B"
            delay={0.1}
          />
          <StatCard
            iconComponent={Wallet}
            label="Estimated Net Balance"
            value={fmtINR(metrics.netPayable)}
            sub={`Gross ${fmtINR(metrics.grossEarnings)} − Feed ${fmtINR(metrics.feedTotal)}`}
            color="#15803D"
            delay={0.14}
          />
        </div>

        {/* Today Shift Highlight */}
        <div className="two-col-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 20 }}>
          <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 14, padding: '14px 18px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Sunrise size={20} color="#b45309" />
              <div>
                <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#92400e', textTransform: 'uppercase' }}>Morning Shift Today</div>
                <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#78350f' }}>{metrics.todayAmQty.toFixed(2)} L</div>
              </div>
            </div>
            <Award size={18} color="#d97706" />
          </div>
          <div style={{ background: '#f0f9ff', border: '1px solid #bae6fd', borderRadius: 14, padding: '14px 18px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Sunset size={20} color="#0369a1" />
              <div>
                <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#075985', textTransform: 'uppercase' }}>Evening Shift Today</div>
                <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0c4a6e' }}>{metrics.todayPmQty.toFixed(2)} L</div>
              </div>
            </div>
            <Milk size={18} color="#0284c7" />
          </div>
        </div>

        {/* Recent Collections Preview */}
        <motion.div
          {...fadeUp(0.18)}
          style={{
            background: '#ffffff', borderRadius: 18, border: '1px solid #e2e8f0',
            boxShadow: '0 2px 10px rgba(0,0,0,0.03)', overflow: 'hidden',
          }}
        >
          <div style={{
            padding: '16px 20px', borderBottom: '1px solid #f1f5f9',
            display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8,
          }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: '#0f172a' }}>Recent Milk Deliveries</h3>
              <p style={{ margin: '2px 0 0', fontSize: '0.76rem', color: '#64748b' }}>
                Showing latest {recentRecords.length} of {records.length} deliveries
              </p>
            </div>
            <Link
              to="/vendor/deliveries"
              style={{
                fontSize: '0.8rem', fontWeight: 700, color: '#16A34A',
                textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 4,
              }}
            >
              View All My Collections <ArrowUpRight size={14} />
            </Link>
          </div>

          <div className="data-table-wrap">
            {loading ? (
              <div style={{ padding: 40, textAlign: 'center', color: '#94a3b8' }}>Loading your collections...</div>
            ) : recentRecords.length === 0 ? (
              <div style={{ padding: 40, textAlign: 'center', color: '#94a3b8' }}>
                No collection records recorded yet.
              </div>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    {['Date & Time', 'Shift', 'Quantity (L)', 'FAT %', 'SNF %', 'Amount (₹)'].map((h) => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {recentRecords.map((record, i) => (
                    <tr key={record.id || i}>
                      <td>
                        <div style={{ fontWeight: 700, fontSize: '0.84rem', color: '#0f172a' }}>
                          {new Date(record.date).toLocaleDateString('en-IN')}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                          {new Date(record.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </td>
                      <td>
                        <span className="badge-pill" style={{
                          background: record.shift === 'MORNING' ? '#fef3c7' : '#e0f2fe',
                          color: record.shift === 'MORNING' ? '#b45309' : '#0369a1',
                        }}>
                          {record.shift === 'MORNING' ? <Sun size={12} /> : <Moon size={12} />}
                          {record.shift === 'MORNING' ? 'Morning' : 'Evening'}
                        </span>
                      </td>
                      <td style={{ fontWeight: 700, color: '#0284c7' }}>{Number(record.quantity || 0).toFixed(2)} L</td>
                      <td style={{ fontWeight: 600, color: '#d97706' }}>{Number(record.fat || 0).toFixed(2)}%</td>
                      <td style={{ color: '#475569' }}>{Number(record.snf || 0).toFixed(2)}%</td>
                      <td style={{ fontWeight: 800, color: '#16A34A' }}>{fmtINR(record.totalPrice)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </motion.div>
      </div>

      <PrintableVendorStatement user={user} records={records} cattleFeeds={cattleFeeds} title="Vendor Milk Collection Statement" />
    </DashboardLayout>
  );
}
