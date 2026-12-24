import StatCard from '../Common/StatCard';
import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import DashboardLayout from '../Layout/DashboardLayout';
import { useAuth } from '../../context/AuthContext';
import PrintableVendorStatement from './PrintableVendorStatement';
import api from '../../services/api';
import {
  Milk, Scale, Printer, Sun, Moon, Wallet, ArrowUpRight, Sunrise
} from 'lucide-react';

const fmtINR = (val) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(Number(val) || 0);

const fadeUp = (delay = 0) => ({
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.2, delay },
});

export default function VendorDashboard() {
  const { user } = useAuth();
  const [records, setRecords] = useState([]);
  const [cattleFeeds, setCattleFeeds] = useState([]);
  const [loading, setLoading] = useState(true);

  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (!user?.id) return;
    const controller = new AbortController();
    const options = { signal: controller.signal };
    Promise.all([
      api.get(`/records/vendor/${user.id}`, options),
      api.get('/cattle-feed', options),
    ]).then(([recRes, feedRes]) => {
      if (controller.signal.aborted) return;
      if (!Array.isArray(recRes.data) || !Array.isArray(feedRes.data)) throw Error('Invalid records');
      setRecords(recRes.data);
      setCattleFeeds(feedRes.data);
    }).catch(() => { if (!controller.signal.aborted) setFailed(true); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [user?.id, attempt]);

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

  if (loading) return <div className="dairy-notice" role="status">Loading your collections…</div>;
  if (failed) return <div className="dairy-notice" role="alert">Your collection or deduction records could not be loaded. <button onClick={() => {
    setFailed(false);
    setLoading(true);
    retry(n => n + 1);
  }}>Try again</button></div>;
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
              Vendor ID: <strong>{user?.userId || '—'}</strong>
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
        <div className="dairy-metrics" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14, marginBottom: 16 }}>
          <StatCard
            iconComponent={Milk}
            label="Today’s milk"
            value={`${metrics.todayQty.toFixed(2)} L`}
            sub={`AM ${metrics.todayAmQty.toFixed(2)} L · PM ${metrics.todayPmQty.toFixed(2)} L`}
            color="#16A34A"
            delay={0.02}
          />
          <StatCard
            iconComponent={Sunrise}
            label="Total supplied"
            value={`${metrics.totalLitres.toFixed(2)} L`}
            sub={`${metrics.count} verified deliveries`}
            color="#0284c7"
            delay={0.06}
          />
          <StatCard
            iconComponent={Scale}
            label="Average FAT / SNF"
            value={`${metrics.avgFat}% / ${metrics.avgSnf}%`}
            sub={`Average rate ${fmtINR(metrics.avgRate)}/L`}
            color="#F59E0B"
            delay={0.1}
          />
          <StatCard
            iconComponent={Wallet}
            label="Estimated balance"
            value={fmtINR(metrics.netPayable)}
            sub={`Gross ${fmtINR(metrics.grossEarnings)} − Feed ${fmtINR(metrics.feedTotal)}`}
            color="#15803D"
            delay={0.14}
          />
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
