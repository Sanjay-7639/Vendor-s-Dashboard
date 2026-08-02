import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import DashboardLayout from '../Layout/DashboardLayout';
import { useAuth } from '../../context/AuthContext';
import useApi from '../../hooks/useApi';
import { getVendors } from '../../services/vendorService';
import { getSupervisors } from '../../services/vendorService';
import { getRoutes } from '../../services/routeService';
import { createVendor } from '../../services/vendorService';
import useToast, { Toast } from '../../hooks/useToast';

const fadeUp = (delay = 0) => ({
  initial: { opacity: 0, y: 24 },
  animate: { opacity: 1, y: 0 },
  transition: { type: 'spring', stiffness: 300, damping: 28, delay },
});

function StatCard({ icon, label, value, color, sub, delay }) {
  return (
    <motion.div
      {...fadeUp(delay)}
      whileHover={{ y: -4, boxShadow: '0 10px 30px rgba(0,0,0,0.1)' }}
      style={{
        background: 'white', borderRadius: 18, padding: '22px 24px',
        border: `1px solid ${color}22`,
        boxShadow: '0 2px 8px rgba(0,0,0,0.04)',
        transition: 'box-shadow 0.2s',
      }}
    >
      <div style={{
        width: 46, height: 46, borderRadius: 13,
        background: `${color}18`,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: '1.4rem', marginBottom: 14,
      }}>{icon}</div>
      <div style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.8px', color: '#94a3b8', marginBottom: 6 }}>{label}</div>
      <div style={{ fontSize: '1.9rem', fontWeight: 800, color: '#0f172a', lineHeight: 1 }}>{value}</div>
      {sub && <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: 5 }}>{sub}</div>}
    </motion.div>
  );
}

export default function AdminDashboard() {
  const { user }         = useAuth();
  const { toast, showToast } = useToast();

  // ── Data fetching via useApi ─────────────────────────────────────────────
  const { data: vendors     = [] } = useApi(getVendors, []);
  const { data: supervisors = [] } = useApi(getSupervisors, []);
  const { data: routes      = [] } = useApi(getRoutes, []);

  // ── Milk today (still uses raw fetch since recordService doesn't exist yet) ──
  const token = localStorage.getItem('token');
  const [totalMilkToday, setTotalMilkToday] = useState(0);
  const [recentRecords,  setRecentRecords]  = useState([]);

  useEffect(() => {
    fetch('http://localhost:5000/api/records', { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.json())
      .then(d => {
        if (Array.isArray(d)) {
          const today = new Date().toDateString();
          const todayRecords = d.filter(r => new Date(r.date).toDateString() === today);
          setTotalMilkToday(todayRecords.reduce((a, r) => a + (r.quantity || 0), 0));
          setRecentRecords(d.slice(0, 5));
        }
      })
      .catch(() => {});
  }, [token]);

  // ── Quick-add vendor form ────────────────────────────────────────────────
  const [showAdd, setShowAdd] = useState(false);
  const [form,    setForm]    = useState({ userId: '', name: '', password: '' });
  const [saving,  setSaving]  = useState(false);

  const { refetch: refetchVendors } = useApi(getVendors, [], false);

  const handleAddVendor = async (e) => {
    e.preventDefault(); setSaving(true);
    try {
      await createVendor({ ...form, role: 'VENDOR' });
      showToast('✅ Vendor created! Go to Vendor Management for full details.');
      setForm({ userId: '', name: '', password: '' });
      setShowAdd(false);
      refetchVendors();
    } catch (err) {
      showToast(err.response?.data?.message || 'Error creating vendor', 'error');
    }
    setSaving(false);
  };

  // ── Derived stats ────────────────────────────────────────────────────────
  const activeVendors   = (vendors     || []).filter(v => v.isActive).length;
  const activeRoutes    = (routes      || []).length;
  const activeSupervisors = (supervisors || []).filter(s => s.isActive).length;

  return (
    <DashboardLayout title="Admin Overview">
      <Toast toast={toast} />

      {/* ── Stats Row ─────────────────────────────────────────────────────── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 20, marginBottom: 28 }}>
        <StatCard
          icon="👥" label="Total Vendors"
          value={(vendors || []).length}
          sub={`${activeVendors} active`}
          color="#16a34a" delay={0}
        />
        <StatCard
          icon="🥛" label="Milk Today"
          value={`${totalMilkToday.toFixed(1)} L`}
          color="#0ea5e9" delay={0.07}
        />
        <StatCard
          icon="🗺" label="Routes"
          value={activeRoutes}
          color="#f59e0b" delay={0.14}
        />
        <StatCard
          icon="👷" label="Supervisors"
          value={(supervisors || []).length}
          sub={`${activeSupervisors} active`}
          color="#8b5cf6" delay={0.21}
        />
      </div>

      {/* ── Quick-Add Vendor Card ──────────────────────────────────────────── */}
      <motion.div
        {...fadeUp(0.25)}
        style={{ background: 'white', borderRadius: 18, border: '1px solid #dcfce7', boxShadow: '0 2px 8px rgba(0,0,0,0.04)', overflow: 'hidden', marginBottom: 24 }}
      >
        <div style={{ padding: '18px 24px', borderBottom: '1px solid #f0fdf4', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: '#052e16' }}>Quick Add Vendor</h3>
            <p style={{ margin: '3px 0 0', fontSize: '0.78rem', color: '#86a98e' }}>For full details (route, contact, etc.) visit Vendor Management</p>
          </div>
          <motion.button
            whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
            onClick={() => setShowAdd(!showAdd)}
            style={{
              background: showAdd ? '#fee2e2' : 'linear-gradient(135deg,#16a34a,#15803d)',
              color: showAdd ? '#ef4444' : 'white',
              border: 'none', borderRadius: 10, padding: '9px 18px',
              fontSize: '0.85rem', fontWeight: 700, cursor: 'pointer',
              boxShadow: showAdd ? 'none' : '0 4px 12px rgba(22,163,74,0.3)',
            }}
          >
            {showAdd ? '✕ Cancel' : '+ Add Vendor'}
          </motion.button>
        </div>

        {showAdd && (
          <motion.form
            initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}
            onSubmit={handleAddVendor}
            style={{ padding: '20px 24px', background: '#f0fdf4', display: 'grid', gridTemplateColumns: '1fr 1fr 1fr auto', gap: 12, alignItems: 'flex-end' }}
          >
            {[['userId', 'User ID', 'vnd003'], ['name', 'Full Name', 'John Doe'], ['password', 'Password', '••••••']].map(([k, l, p]) => (
              <div key={k}>
                <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#16a34a', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 6 }}>{l}</label>
                <input
                  required type={k === 'password' ? 'password' : 'text'} placeholder={p}
                  value={form[k]} onChange={e => setForm({ ...form, [k]: e.target.value })}
                  style={{ width: '100%', padding: '10px 14px', border: '1.5px solid #bbf7d0', borderRadius: 10, fontSize: '0.875rem', outline: 'none', fontFamily: 'inherit', boxSizing: 'border-box' }}
                />
              </div>
            ))}
            <motion.button type="submit" whileTap={{ scale: 0.97 }} disabled={saving}
              style={{ padding: '10px 18px', background: 'linear-gradient(135deg,#16a34a,#15803d)', color: 'white', border: 'none', borderRadius: 10, fontWeight: 700, fontSize: '0.875rem', cursor: 'pointer' }}>
              {saving ? '...' : 'Create'}
            </motion.button>
          </motion.form>
        )}
      </motion.div>

      {/* ── Vendor List ────────────────────────────────────────────────────── */}
      <motion.div
        {...fadeUp(0.3)}
        style={{ background: 'white', borderRadius: 18, border: '1px solid #dcfce7', boxShadow: '0 2px 8px rgba(0,0,0,0.04)', overflow: 'hidden' }}
      >
        <div style={{ padding: '18px 24px', borderBottom: '1px solid #f0fdf4', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: '#052e16' }}>All Vendors</h3>
          <span style={{ background: '#dcfce7', color: '#16a34a', padding: '4px 12px', borderRadius: 99, fontSize: '0.75rem', fontWeight: 700 }}>{(vendors || []).length} total</span>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: '#f8fffe' }}>
                {['Vendor ID', 'Name', 'Route', 'Status'].map(h => (
                  <th key={h} style={{ padding: '12px 24px', textAlign: 'left', fontSize: '0.72rem', fontWeight: 700, color: '#86a98e', textTransform: 'uppercase', letterSpacing: '0.8px', borderBottom: '1px solid #dcfce7' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(vendors || []).length === 0 ? (
                <tr><td colSpan="4" style={{ padding: '40px', textAlign: 'center', color: '#86a98e' }}>
                  <div style={{ fontSize: '2rem', marginBottom: 8 }}>👥</div>
                  No vendors yet. Add the first one above.
                </td></tr>
              ) : (vendors || []).map((v, i) => (
                <motion.tr
                  key={v.id}
                  initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.05 }}
                  style={{ borderBottom: '1px solid #f0fdf4', transition: 'background 0.15s' }}
                  onMouseEnter={e => e.currentTarget.style.background = '#f0fdf4'}
                  onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                >
                  <td style={{ padding: '14px 24px' }}>
                    <code style={{ background: '#dcfce7', color: '#166534', padding: '3px 10px', borderRadius: 6, fontSize: '0.8rem', fontWeight: 700 }}>{v.userId}</code>
                  </td>
                  <td style={{ padding: '14px 24px', fontWeight: 700, fontSize: '0.875rem', color: '#052e16' }}>{v.name}</td>
                  <td style={{ padding: '14px 24px', fontSize: '0.875rem', color: '#52525b' }}>
                    {v.route?.name
                      ? <span style={{ background: '#ede9fe', color: '#6d28d9', padding: '3px 10px', borderRadius: 6, fontSize: '0.78rem', fontWeight: 600 }}>{v.route.name}</span>
                      : <span style={{ color: '#cbd5e1' }}>Unassigned</span>}
                  </td>
                  <td style={{ padding: '14px 24px' }}>
                    <span style={{
                      display: 'inline-flex', alignItems: 'center', gap: 5,
                      background: v.isActive ? '#dcfce7' : '#fee2e2',
                      color:      v.isActive ? '#16a34a' : '#dc2626',
                      padding: '4px 10px', borderRadius: 99, fontSize: '0.72rem', fontWeight: 700
                    }}>
                      <span style={{ width: 5, height: 5, borderRadius: '50%', background: v.isActive ? '#16a34a' : '#dc2626', display: 'inline-block' }} />
                      {v.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                </motion.tr>
              ))}
            </tbody>
          </table>
        </div>
      </motion.div>
    </DashboardLayout>
  );
}
