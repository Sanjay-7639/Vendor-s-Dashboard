import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Milk, Users, Navigation, Wallet, Radio, Calendar, Sunrise, Sunset,
  Plus, ArrowUpRight, TrendingUp, CheckCircle2, AlertCircle
} from 'lucide-react';
import DashboardLayout from '../Layout/DashboardLayout';
import useApi from '../../hooks/useApi';
import { getDashboardSummary } from '../../services/recordService';
import { createVendor } from '../../services/vendorService';
import useToast from '../../hooks/useToast';
import { Toast } from '../Common/ToastBanner';

const fmtINR = (val) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(Number(val) || 0);

const fmtNum = (val, dec = 1) => Number(val || 0).toFixed(dec);

const fadeUp = (delay = 0) => ({
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.22, delay },
});

function StatCard({ iconComponent, label, value, color, sub, delay }) {
  const IconComponent = iconComponent;
  return (
    <motion.div
      {...fadeUp(delay)}
      whileHover={{ y: -2, boxShadow: '0 8px 24px rgba(0,0,0,0.06)' }}
      style={{
        background: 'white',
        borderRadius: 16,
        padding: '18px 20px',
        border: '1px solid #e2e8f0',
        boxShadow: '0 1px 4px rgba(0,0,0,0.03)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
        <span style={{ fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.6px', color: '#64748b' }}>
          {label}
        </span>
        <div style={{
          width: 34, height: 34, borderRadius: 10,
          background: `${color}14`, color,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <IconComponent size={17} />
        </div>
      </div>
      <div style={{ fontSize: '1.55rem', fontWeight: 800, color: '#0f172a', lineHeight: 1.1 }}>{value}</div>
      {sub && <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 6 }}>{sub}</div>}
    </motion.div>
  );
}

export default function AdminDashboard() {
  const { toast, showToast } = useToast();
  const { data: summary, loading, refetch: refetchSummary } = useApi(getDashboardSummary, []);

  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ userId: '', name: '', password: '' });
  const [saving, setSaving] = useState(false);

  const handleAddVendor = async (e) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      await createVendor({ ...form, role: 'VENDOR' });
      showToast('Vendor created! Visit Vendors to assign route and bank details.');
      setForm({ userId: '', name: '', password: '' });
      setShowAdd(false);
      refetchSummary();
    } catch (err) {
      showToast(err.response?.data?.message || 'Error creating vendor', 'error');
    } finally {
      setSaving(false);
    }
  };

  const today = summary?.today || {};
  const totals = summary?.totals || {};
  const settlement = summary?.settlementPeriod || {};
  const lastMcu = summary?.lastMcuSync;
  const dailyTrend = summary?.dailyTrend || [];
  const routeSummary = summary?.routeSummary || [];
  const recentRecords = summary?.recentRecords || [];

  const maxTrendLitres = Math.max(...dailyTrend.map((d) => d.totalLitres || 0), 1);
  const maxRouteQty = Math.max(...routeSummary.map((r) => r.quantity || 0), 1);

  return (
    <DashboardLayout title="Admin Overview">
      <Toast toast={toast} />

      {/* Top Action Bar */}
      <motion.div {...fadeUp(0)} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800, color: '#0f172a' }}>
            Dairy Operations &amp; Financial Summary
          </h2>
          <p style={{ margin: '3px 0 0', fontSize: '0.82rem', color: '#64748b' }}>
            Live PostgreSQL metrics across collection shifts, routes, and settlements
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <Link
            to="/admin/sync"
            style={{
              textDecoration: 'none', padding: '9px 15px', borderRadius: 10,
              background: '#f0fdf4', color: '#15803d', border: '1px solid #bbf7d0',
              fontSize: '0.82rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6,
            }}
          >
            <Radio size={15} /> MCU Sync Center
          </Link>
          <button
            onClick={() => setShowAdd(!showAdd)}
            className="btn-primary"
            style={{ padding: '9px 16px', fontSize: '0.82rem' }}
          >
            <Plus size={15} /> {showAdd ? 'Cancel' : 'Quick Add Vendor'}
          </button>
        </div>
      </motion.div>

      {/* Quick Add Vendor Collapsible Form */}
      {showAdd && (
        <motion.form
          initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
          onSubmit={handleAddVendor}
          style={{
            background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 14,
            padding: '16px 20px', marginBottom: 20,
            display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, alignItems: 'flex-end',
          }}
        >
          {[
            ['userId', 'Vendor ID / Code', 'e.g. 102031'],
            ['name', 'Vendor Name', 'Full Name'],
            ['password', 'Initial Password', '••••••'],
          ].map(([k, l, p]) => (
            <div key={k}>
              <label style={{ display: 'block', fontSize: '0.7rem', fontWeight: 700, color: '#15803d', textTransform: 'uppercase', marginBottom: 5 }}>
                {l} *
              </label>
              <input
                required
                type={k === 'password' ? 'password' : 'text'}
                placeholder={p}
                value={form[k]}
                onChange={(e) => setForm({ ...form, [k]: e.target.value })}
                className="form-input"
              />
            </div>
          ))}
          <button type="submit" disabled={saving} className="btn-primary" style={{ height: 42 }}>
            {saving ? 'Saving...' : 'Create Vendor'}
          </button>
        </motion.form>
      )}

      {/* Primary KPI Grid */}
      <div className="stat-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 16, marginBottom: 16 }}>
        <StatCard
          iconComponent={Milk}
          label="Today's Collection"
          value={loading ? '—' : `${fmtNum(today.quantity)} L`}
          sub={`${today.count || 0} entries • ${fmtINR(today.earnings)}`}
          color="#16A34A"
          delay={0.02}
        />
        <StatCard
          iconComponent={Sunrise}
          label="Morning / Evening Today"
          value={loading ? '—' : `${fmtNum(today.morningQuantity)} / ${fmtNum(today.eveningQuantity)} L`}
          sub={`AM: ${today.morningCount || 0} • PM: ${today.eveningCount || 0} shifts`}
          color="#F59E0B"
          delay={0.06}
        />
        <StatCard
          iconComponent={Users}
          label="Active Vendors"
          value={loading ? '—' : totals.activeVendors ?? 0}
          sub={`${totals.vendors ?? 0} total • ${totals.routes ?? 0} routes • ${totals.supervisors ?? 0} supervisors`}
          color="#3B82F6"
          delay={0.1}
        />
        <StatCard
          iconComponent={Wallet}
          label="Net Payable Balance"
          value={loading ? '—' : fmtINR(totals.netPayable)}
          sub={`Gross ${fmtINR(totals.grossEarnings)} − Feed ${fmtINR(totals.cattleFeedDeductions)}`}
          color="#15803D"
          delay={0.14}
        />
      </div>

      {/* Secondary Operations Strip */}
      <div className="stat-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 16, marginBottom: 24 }}>
        <StatCard
          iconComponent={Calendar}
          label="Current Settlement Cycle"
          value={loading ? '—' : (settlement.label || 'Active Cycle')}
          sub={`${fmtNum(settlement.quantity)} L • ${fmtINR(settlement.earnings)}`}
          color="#16A34A"
          delay={0.16}
        />
        <StatCard
          iconComponent={TrendingUp}
          label="All-Time Milk Volume"
          value={loading ? '—' : `${fmtNum(totals.totalMilkLitres)} L`}
          sub={`${totals.totalRecords ?? 0} verified collection records`}
          color="#0284c7"
          delay={0.18}
        />
        <StatCard
          iconComponent={Navigation}
          label="Avg Milk Quality"
          value={loading ? '—' : `${fmtNum(totals.avgFat, 2)}% FAT`}
          sub={`Avg SNF: ${fmtNum(totals.avgSnf, 2)}%`}
          color="#8b5cf6"
          delay={0.2}
        />
        <StatCard
          iconComponent={lastMcu?.lastSuccessfulSync ? CheckCircle2 : AlertCircle}
          label="Last MCU Sync"
          value={loading ? '—' : (lastMcu?.lastSuccessfulSync ? new Date(lastMcu.lastSuccessfulSync).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) : 'Not Synced')}
          sub={lastMcu ? `${lastMcu.name} (${lastMcu.ipAddress}) • ${lastMcu.autoSyncEnabled ? 'Auto' : 'Manual'}` : 'No DPU device configured'}
          color={lastMcu?.lastSuccessfulSync ? '#16A34A' : '#64748b'}
          delay={0.22}
        />
      </div>

      {/* Charts Row: Daily Morning vs Evening & Route Distribution */}
      <div className="chart-grid" style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 18, marginBottom: 24 }}>
        {/* 14-Day Collection Bar Chart */}
        <motion.div {...fadeUp(0.24)} style={{ background: 'white', borderRadius: 16, border: '1px solid #e2e8f0', padding: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 8 }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 800, color: '#0f172a' }}>Daily Collection Trend (Morning vs Evening)</h3>
              <p style={{ margin: '2px 0 0', fontSize: '0.75rem', color: '#64748b' }}>Actual milk volume in Litres across recent collection dates</p>
            </div>
            <div style={{ display: 'flex', gap: 12, fontSize: '0.72rem', fontWeight: 700, color: '#475569' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span style={{ width: 9, height: 9, borderRadius: 2, background: '#16A34A' }} /> Morning
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span style={{ width: 9, height: 9, borderRadius: 2, background: '#38bdf8' }} /> Evening
              </span>
            </div>
          </div>

          {dailyTrend.length === 0 ? (
            <div style={{ padding: '48px 16px', textAlign: 'center', color: '#94a3b8', fontSize: '0.85rem' }}>
              No collection trend data available yet.
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, height: 180, paddingTop: 12, overflowX: 'auto' }}>
              {dailyTrend.map((d) => {
                const amH = Math.max(4, Math.round((d.morningLitres / maxTrendLitres) * 130));
                const pmH = Math.max(4, Math.round((d.eveningLitres / maxTrendLitres) * 130));
                return (
                  <div key={d.date} title={`${d.label}: AM ${d.morningLitres}L | PM ${d.eveningLitres}L | ${fmtINR(d.earnings)}`}
                    style={{ flex: '1 0 36px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                    <div style={{ fontSize: '0.65rem', fontWeight: 700, color: '#475569' }}>{fmtNum(d.totalLitres, 0)}</div>
                    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 3, height: 132 }}>
                      <div style={{ width: 12, height: d.morningLitres > 0 ? amH : 2, background: '#16A34A', borderRadius: '4px 4px 0 0' }} />
                      <div style={{ width: 12, height: d.eveningLitres > 0 ? pmH : 2, background: '#38bdf8', borderRadius: '4px 4px 0 0' }} />
                    </div>
                    <div style={{ fontSize: '0.65rem', color: '#64748b', fontWeight: 600, whiteSpace: 'nowrap' }}>{d.label}</div>
                  </div>
                );
              })}
            </div>
          )}
        </motion.div>

        {/* Route-Wise Collection */}
        <motion.div {...fadeUp(0.26)} style={{ background: 'white', borderRadius: 16, border: '1px solid #e2e8f0', padding: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 800, color: '#0f172a' }}>Route Breakdown</h3>
            <Link to="/admin/routes" style={{ fontSize: '0.75rem', fontWeight: 700, color: '#16A34A', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
              Routes <ArrowUpRight size={13} />
            </Link>
          </div>
          {routeSummary.length === 0 ? (
            <div style={{ padding: '48px 16px', textAlign: 'center', color: '#94a3b8', fontSize: '0.85rem' }}>
              No route collections found.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {routeSummary.map((r) => {
                const pct = Math.min(100, Math.round((r.quantity / maxRouteQty) * 100));
                return (
                  <div key={r.route}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', fontWeight: 700, color: '#0f172a', marginBottom: 5 }}>
                      <span>{r.route}</span>
                      <span style={{ color: '#16A34A' }}>{fmtNum(r.quantity)} L</span>
                    </div>
                    <div style={{ height: 8, background: '#f1f5f9', borderRadius: 99, overflow: 'hidden' }}>
                      <div style={{ width: `${pct}%`, height: '100%', background: '#16A34A', borderRadius: 99 }} />
                    </div>
                    <div style={{ fontSize: '0.7rem', color: '#64748b', marginTop: 3 }}>
                      {r.count} deliveries • {fmtINR(r.earnings)}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </motion.div>
      </div>

      {/* Recent Collections Table */}
      <motion.div {...fadeUp(0.28)} style={{ background: 'white', borderRadius: 16, border: '1px solid #e2e8f0', overflow: 'hidden' }}>
        <div style={{ padding: '16px 20px', borderBottom: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 800, color: '#0f172a' }}>Recent Milk Collections</h3>
            <p style={{ margin: '2px 0 0', fontSize: '0.75rem', color: '#64748b' }}>Latest 8 milk intake entries across all routes</p>
          </div>
          <Link to="/supervisor/collection" style={{ fontSize: '0.78rem', fontWeight: 700, color: '#16A34A', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            View Full History <ArrowUpRight size={14} />
          </Link>
        </div>

        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                {['Date', 'Vendor', 'Route', 'Shift', 'Quantity (L)', 'FAT / SNF', 'Amount (₹)'].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {recentRecords.length === 0 ? (
                <tr>
                  <td colSpan="7" style={{ padding: 36, textAlign: 'center', color: '#94a3b8' }}>
                    {loading ? 'Loading dashboard records...' : 'No collection records found.'}
                  </td>
                </tr>
              ) : (
                recentRecords.map((r) => (
                  <tr key={r.id}>
                    <td style={{ fontSize: '0.82rem', color: '#475569' }}>
                      {new Date(r.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                    </td>
                    <td>
                      <div style={{ fontWeight: 700, color: '#0f172a', fontSize: '0.85rem' }}>{r.vendor?.name || 'Vendor'}</div>
                      <div style={{ fontSize: '0.72rem', color: '#64748b' }}>ID: {r.vendor?.userId || '—'}</div>
                    </td>
                    <td style={{ fontSize: '0.82rem', color: '#475569' }}>{r.vendor?.route?.name || 'Unassigned'}</td>
                    <td>
                      <span className="badge-pill" style={{
                        background: r.shift === 'MORNING' ? '#fef3c7' : '#e0f2fe',
                        color: r.shift === 'MORNING' ? '#b45309' : '#0369a1',
                      }}>
                        {r.shift}
                      </span>
                    </td>
                    <td style={{ fontWeight: 700, color: '#0f172a' }}>{fmtNum(r.quantity, 2)} L</td>
                    <td style={{ fontSize: '0.82rem', color: '#475569' }}>{fmtNum(r.fat, 1)}% / {fmtNum(r.snf, 1)}%</td>
                    <td style={{ fontWeight: 800, color: '#16A34A' }}>{fmtINR(r.totalPrice)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </motion.div>
    </DashboardLayout>
  );
}
