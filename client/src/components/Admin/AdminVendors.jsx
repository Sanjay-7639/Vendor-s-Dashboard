import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import DashboardLayout from '../Layout/DashboardLayout';
import useApi from '../../hooks/useApi';
import useToast from '../../hooks/useToast';
import { Toast } from '../Common/ToastBanner';
import {
  getVendors, createVendor, updateVendor,
  deleteVendor, toggleVendorStatus,
} from '../../services/vendorService';
import { getRoutes } from '../../services/routeService';
import { verifyIfsc } from '../../services/bankService';
import { resetPassword } from '../../services/authService';
import BankDetailsModal from './BankDetailsModal';
import MemberRecordsModal from '../Supervisor/MemberRecordsModal';

const fadeUp = (d = 0) => ({
  initial: { opacity: 0, y: 20 },
  animate: { opacity: 1, y: 0 },
  transition: { type: 'spring', stiffness: 300, damping: 28, delay: d },
});

/* ── Reusable modal shell ──────────────────────────────────────────────── */
function Modal({ title, onClose, children, width = 460 }) {
  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        onClick={onClose}
        style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          zIndex: 300, backdropFilter: 'blur(2px)',
        }}
      >
        <motion.div
          initial={{ scale: 0.88, opacity: 0, y: 20 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.88, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
          onClick={e => e.stopPropagation()}
          style={{
            background: 'white', borderRadius: 20, padding: 28,
            width, boxShadow: '0 30px 70px rgba(0,0,0,0.22)',
            border: '1px solid #dcfce7', maxHeight: '90vh', overflowY: 'auto',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: '#052e16' }}>{title}</h3>
            <button onClick={onClose} style={{ background: '#f1f5f9', border: 'none', borderRadius: 8, width: 30, height: 30, cursor: 'pointer', fontSize: '1rem', color: '#64748b', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>✕</button>
          </div>
          {children}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

/* ── Shared field style ────────────────────────────────────────────────── */
const fieldStyle = {
  width: '100%', padding: '10px 14px',
  border: '1.5px solid #dcfce7', borderRadius: 10,
  fontSize: '0.875rem', outline: 'none',
  fontFamily: 'inherit', boxSizing: 'border-box',
};
const labelStyle = {
  display: 'block', fontSize: '0.7rem', fontWeight: 700,
  color: '#16a34a', textTransform: 'uppercase',
  letterSpacing: '0.5px', marginBottom: 6,
};

const emptyForm = { userId: '', name: '', password: '', contact: '', address: '', routeId: '' };

/* ══════════════════════════════════════════════════════════════════════════ */
export default function AdminVendors() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const isAdmin = user.role === 'ADMIN';
  const { data: vendors = [], loading, refetch }       = useApi(getVendors, []);
  const { data: routes  = [] }                          = useApi(getRoutes, []);
  const { toast, showToast }                            = useToast();

  const [search,              setSearch]              = useState('');
  const [selectedRouteFilter, setSelectedRouteFilter] = useState('ALL');
  const [addModal,            setAddModal]            = useState(false);
  const [editItem,            setEditItem]            = useState(null);
  const [deleteItem,          setDeleteItem]          = useState(null);
  const [resetItem,           setResetItem]           = useState(null);
  const [bankModalItem,       setBankModalItem]       = useState(null);
  const [recordsVendor,       setRecordsVendor]       = useState(null);
  const [form,                setForm]                = useState(emptyForm);
  const [editInitialForm,     setEditInitialForm]     = useState(null);
  const [ifscRevertSnap,      setIfscRevertSnap]      = useState(null);
  const [newPass,             setNewPass]             = useState('');
  const [saving,              setSaving]              = useState(false);

  const filtered = (vendors || []).filter(v => {
    if (selectedRouteFilter !== 'ALL') {
      if (selectedRouteFilter === 'UNASSIGNED') {
        if (v.routeId || v.route?.id) return false;
      } else {
        if (v.routeId !== selectedRouteFilter && v.route?.id !== selectedRouteFilter && v.route?.name !== selectedRouteFilter) return false;
      }
    }
    if (search) {
      const q = search.toLowerCase();
      return (
        v.name?.toLowerCase().includes(q) ||
        v.userId?.toLowerCase().includes(q) ||
        v.memberId?.toString().toLowerCase().includes(q) ||
        v.contact?.toLowerCase().includes(q) ||
        v.route?.name?.toLowerCase().includes(q)
      );
    }
    return true;
  });

  /* ── Handlers ─────────────────────────────────────────────────────────── */
  const handleAdd = async (e) => {
    e.preventDefault(); setSaving(true);
    try {
      await createVendor({ ...form, role: 'VENDOR', routeId: form.routeId || undefined });
      showToast('✅ Vendor created!');
      setAddModal(false); setForm(emptyForm); refetch();
    } catch (err) {
      showToast(err.response?.data?.message || 'Error creating vendor', 'error');
    }
    setSaving(false);
  };

  const handleDelete = async () => {
    try {
      await deleteVendor(deleteItem.id);
      showToast('Vendor deleted.');
      setDeleteItem(null); refetch();
    } catch (err) {
      showToast(err.response?.data?.message || 'Error deleting vendor', 'error');
    }
  };

  const handleToggle = async (vendor) => {
    try {
      const res = await toggleVendorStatus(vendor.id);
      showToast(res.data?.message || 'Status updated.', 'info');
      refetch();
    } catch (err) {
      showToast(err.response?.data?.message || 'Error toggling status', 'error');
    }
  };

  const handleReset = async (e) => {
    e.preventDefault(); setSaving(true);
    try {
      await resetPassword(resetItem.id, newPass);
      showToast('✅ Password reset!');
      setResetItem(null); setNewPass('');
    } catch (err) {
      showToast(err.response?.data?.message || 'Error resetting password', 'error');
    }
    setSaving(false);
  };

  const openEdit = (v) => {
    setEditItem(v);
    setIfscRevertSnap(null);
    const loaded = {
      userId: v.userId || '',
      memberId: v.memberId || '',
      name: v.name || '',
      contact: v.contact || '',
      address: v.address || '',
      routeId: v.routeId || '',
      bankName: v.bankDetails?.bankName || '',
      accountNumber: v.bankDetails?.plainAccountNumber || '',
      ifscCode: v.bankDetails?.ifscCode || '',
      branch: v.bankDetails?.branch || '',
      district: v.bankDetails?.district || '',
      state: v.bankDetails?.state || '',
    };
    setForm(loaded);
    setEditInitialForm(loaded);
  };

  const handleEdit = async (e) => {
    e.preventDefault(); setSaving(true);
    try {
      await updateVendor(editItem.id, {
        userId: form.userId,
        memberId: form.memberId,
        name: form.name,
        contact: form.contact,
        address: form.address,
        routeId: form.routeId || undefined,
        bankDetails: {
          bankName: form.bankName,
          accountNumber: form.accountNumber,
          ifscCode: form.ifscCode,
          branch: form.branch,
          district: form.district,
          state: form.state,
        },
      });
      showToast('✅ Vendor details & bank info updated!');
      setEditItem(null); refetch();
    } catch (err) {
      showToast(err.response?.data?.message || 'Error updating vendor', 'error');
    }
    setSaving(false);
  };

  const verifyIfscInModal = async () => {
    if (!form.ifscCode) return;
    try {
      const prevBankSnap = {
        ifscCode: form.ifscCode,
        bankName: form.bankName,
        branch: form.branch,
        district: form.district,
        state: form.state,
      };
      const res = await verifyIfsc(form.ifscCode.trim().toUpperCase());
      const data = res.data;
      if (data?.valid) {
        setIfscRevertSnap(prevBankSnap);
        setForm(f => ({
          ...f,
          ifscCode: data.ifsc || f.ifscCode,
          bankName: data.bank || f.bankName,
          branch: data.branch || f.branch,
          district: data.district || f.district,
          state: data.state || f.state,
        }));
        showToast(
          data.rectifiedFrom
            ? `✅ Rectified IFSC ${data.rectifiedFrom} -> ${data.ifsc} (${data.bank})`
            : '✅ Bank details verified via IFSC!'
        );
      } else {
        showToast(data?.message || 'IFSC Code lookup failed', 'warning');
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Invalid IFSC code', 'warning');
    }
  };

  const revertIfscSnapshot = () => {
    if (!ifscRevertSnap) return;
    setForm(f => ({ ...f, ...ifscRevertSnap }));
    setIfscRevertSnap(null);
    showToast('↩ Reverted IFSC & auto-filled bank fields', 'info');
  };

  const revertEditForm = () => {
    if (!editInitialForm) return;
    setForm(editInitialForm);
    setIfscRevertSnap(null);
    showToast('↩ Reverted all unsaved edits back to saved profile', 'info');
  };

  /* ── Render ────────────────────────────────────────────────────────────── */
  return (
    <DashboardLayout title="Vendor Management">
      <Toast toast={toast} />

      {/* Header row */}
      <motion.div {...fadeUp(0)} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, flexWrap: 'wrap', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <input
            type="text" placeholder="🔍  Search vendors by name, code, phone..."
            value={search} onChange={e => setSearch(e.target.value)}
            style={{ padding: '10px 16px', border: '1.5px solid #dcfce7', borderRadius: 12, fontSize: '0.875rem', outline: 'none', width: 280, fontFamily: 'inherit', background: 'white' }}
          />

          {/* Route Filter Dropdown */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#16a34a', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Route:</span>
            <select
              value={selectedRouteFilter}
              onChange={e => setSelectedRouteFilter(e.target.value)}
              style={{
                padding: '10px 14px',
                border: '1.5px solid #dcfce7',
                borderRadius: 12,
                fontSize: '0.875rem',
                fontWeight: 700,
                color: '#052e16',
                outline: 'none',
                background: 'white',
                cursor: 'pointer',
              }}
            >
              <option value="ALL">🌐 All Routes ({vendors.length})</option>
              {routes.map(r => {
                const count = vendors.filter(v => v.routeId === r.id || v.route?.id === r.id || v.route?.name === r.name).length;
                return (
                  <option key={r.id} value={r.id}>
                    🗺️ {r.name} ({count})
                  </option>
                );
              })}
              <option value="UNASSIGNED">⚠️ Unassigned Route ({vendors.filter(v => !v.routeId && !v.route).length})</option>
            </select>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {isAdmin && <>
          <motion.button
            whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
            onClick={() => navigate('/admin/bank-bulk-update')}
            style={{ background: '#fffbeb', color: '#b45309', border: '1px solid #fde68a', borderRadius: 10, padding: '10px 18px', fontSize: '0.875rem', fontWeight: 700, cursor: 'pointer' }}
          >
            🏦 Bulk Account Update
          </motion.button>
          <motion.button
            whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
            onClick={() => navigate('/admin/vendors/bulk-import')}
            style={{ background: '#f0f9ff', color: '#0284c7', border: '1px solid #bae6fd', borderRadius: 10, padding: '10px 18px', fontSize: '0.875rem', fontWeight: 700, cursor: 'pointer' }}
          >
            📊 Bulk Import Vendors
          </motion.button>
          </>}
          <motion.button
            whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
            onClick={() => { setAddModal(true); setForm(emptyForm); }}
            style={{ background: 'linear-gradient(135deg,#16a34a,#15803d)', color: 'white', border: 'none', borderRadius: 10, padding: '10px 20px', fontSize: '0.875rem', fontWeight: 700, cursor: 'pointer', boxShadow: '0 4px 12px rgba(22,163,74,0.3)' }}
          >
            + Add Vendor
          </motion.button>
        </div>
      </motion.div>

      {/* Table */}
      <motion.div {...fadeUp(0.1)} style={{ background: 'white', borderRadius: 18, border: '1px solid #dcfce7', overflow: 'hidden', boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }}>
        <div style={{ padding: '16px 24px', borderBottom: '1px solid #f0fdf4', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <h3 style={{ margin: 0, fontWeight: 700, color: '#052e16' }}>
              {selectedRouteFilter === 'ALL'
                ? 'All Vendors'
                : selectedRouteFilter === 'UNASSIGNED'
                ? 'Unassigned Vendors'
                : `Vendors on Route: ${routes.find(r => r.id === selectedRouteFilter)?.name || selectedRouteFilter}`}
            </h3>

            {/* Quick Route Filter Pills */}
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button
                onClick={() => setSelectedRouteFilter('ALL')}
                style={{
                  padding: '4px 10px', borderRadius: 99, fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer',
                  border: selectedRouteFilter === 'ALL' ? '1.5px solid #16a34a' : '1px solid #e2e8f0',
                  background: selectedRouteFilter === 'ALL' ? '#dcfce7' : '#f8fafc',
                  color: selectedRouteFilter === 'ALL' ? '#166534' : '#64748b',
                }}
              >
                All ({vendors.length})
              </button>
              {routes.map(r => {
                const count = vendors.filter(v => v.routeId === r.id || v.route?.id === r.id || v.route?.name === r.name).length;
                return (
                  <button
                    key={r.id}
                    onClick={() => setSelectedRouteFilter(r.id)}
                    style={{
                      padding: '4px 10px', borderRadius: 99, fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer',
                      border: selectedRouteFilter === r.id ? '1.5px solid #6d28d9' : '1px solid #e2e8f0',
                      background: selectedRouteFilter === r.id ? '#ede9fe' : '#f8fafc',
                      color: selectedRouteFilter === r.id ? '#6d28d9' : '#64748b',
                    }}
                  >
                    🗺️ {r.name} ({count})
                  </button>
                );
              })}
            </div>
          </div>

          <span style={{ background: '#dcfce7', color: '#16a34a', padding: '4px 12px', borderRadius: 99, fontSize: '0.75rem', fontWeight: 700 }}>
            {filtered.length} {filtered.length === 1 ? 'vendor' : 'vendors'} showing
          </span>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: '#f8fffe' }}>
                {['Vendor Code', 'Member ID', 'Name', 'Phone', 'Route', 'Bank Details', 'Status', 'Actions'].map(h => (
                  <th key={h} style={{ padding: '12px 20px', textAlign: 'left', fontSize: '0.7rem', fontWeight: 700, color: '#86a98e', textTransform: 'uppercase', letterSpacing: '0.8px', borderBottom: '1px solid #dcfce7', whiteSpace: 'nowrap' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="8" style={{ padding: '50px', textAlign: 'center', color: '#86a98e' }}>⏳ Loading...</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan="8" style={{ padding: '50px', textAlign: 'center', color: '#86a98e' }}>
                  <div style={{ fontSize: '2.5rem', marginBottom: 10 }}>👥</div>
                  {search ? 'No vendors match your search.' : 'No vendors yet. Add one above.'}
                </td></tr>
              ) : filtered.map((v, i) => (
                <motion.tr
                  key={v.id}
                  initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: Math.min(i, 6) * 0.02 }}
                  style={{ borderBottom: '1px solid #f0fdf4' }}
                  onMouseEnter={e => e.currentTarget.style.background = '#f0fdf4'}
                  onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                >
                  <td style={{ padding: '14px 20px' }}>
                    <code style={{ background: '#dcfce7', color: '#166534', padding: '3px 10px', borderRadius: 6, fontSize: '0.8rem', fontWeight: 700 }}>{v.userId}</code>
                  </td>
                  <td style={{ padding: '14px 20px', fontWeight: 700, color: '#0284c7', fontSize: '0.85rem' }}>
                    {v.memberId || '—'}
                  </td>
                  <td style={{ padding: '14px 20px', fontWeight: 700, color: '#052e16', fontSize: '0.875rem' }}>{v.name}</td>
                  <td style={{ padding: '14px 20px', fontSize: '0.875rem', color: '#52525b', fontWeight: 600 }}>
                    {v.contact || <span style={{ color: '#cbd5e1' }}>—</span>}
                  </td>
                  <td style={{ padding: '14px 20px', fontSize: '0.875rem', color: '#52525b' }}>
                    {v.route?.name
                      ? <span style={{ background: '#ede9fe', color: '#6d28d9', padding: '3px 10px', borderRadius: 6, fontSize: '0.78rem', fontWeight: 600 }}>{v.route.name}</span>
                      : <span style={{ color: '#cbd5e1' }}>—</span>}
                  </td>
                  <td style={{ padding: '14px 20px', fontSize: '0.78rem' }}>
                    {v.bankDetails?.bankName ? (
                      <div>
                        <div style={{ fontWeight: 700, color: '#052e16' }}>{v.bankDetails.bankName}</div>
                        <div style={{ color: '#64748b', fontFamily: 'monospace' }}>{v.bankDetails.maskedAccountNumber}</div>
                      </div>
                    ) : (
                      <span style={{ color: '#f59e0b', fontWeight: 600 }}>⚠️ Bank Info Pending</span>
                    )}
                  </td>
                  <td style={{ padding: '14px 20px' }}>
                    <motion.button
                      whileTap={{ scale: 0.95 }}
                      disabled={!isAdmin}
                      onClick={() => handleToggle(v)}
                      title={isAdmin ? (v.isActive ? 'Click to deactivate' : 'Click to activate') : 'Account status'}
                      style={{
                        display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer',
                        background: v.isActive ? '#dcfce7' : '#fee2e2',
                        color: v.isActive ? '#16a34a' : '#dc2626',
                        padding: '4px 12px', borderRadius: 99, fontSize: '0.72rem', fontWeight: 700,
                        border: 'none',
                      }}
                    >
                      <span style={{ width: 5, height: 5, borderRadius: '50%', background: v.isActive ? '#16a34a' : '#dc2626', display: 'inline-block' }} />
                      {v.isActive ? 'Active' : 'Inactive'}
                    </motion.button>
                  </td>
                  <td style={{ padding: '14px 20px' }}>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <motion.button whileTap={{ scale: 0.95 }} onClick={() => setRecordsVendor(v)}
                        style={{ padding: '5px 12px', background: '#ecfdf5', color: '#047857', border: '1px solid #a7f3d0', borderRadius: 7, fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer' }}>
                        📜 Records
                      </motion.button>
                      <motion.button whileTap={{ scale: 0.95 }} onClick={() => openEdit(v)}
                        style={{ padding: '5px 12px', background: '#dbeafe', color: '#1e40af', border: 'none', borderRadius: 7, fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer' }}>
                        ✏️ Edit All
                      </motion.button>
                      <motion.button whileTap={{ scale: 0.95 }} onClick={() => { setResetItem(v); setNewPass(''); }}
                        style={{ padding: '5px 12px', background: '#fef3c7', color: '#b45309', border: 'none', borderRadius: 7, fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer' }}>
                        🔑 Reset
                      </motion.button>
                      {isAdmin && <motion.button whileTap={{ scale: 0.95 }} onClick={() => setDeleteItem(v)}
                        style={{ padding: '5px 12px', background: '#fee2e2', color: '#dc2626', border: 'none', borderRadius: 7, fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer' }}>
                        🗑
                      </motion.button>}
                    </div>
                  </td>
                </motion.tr>
              ))}
            </tbody>
          </table>
        </div>
      </motion.div>

      {/* ── Add Modal ─────────────────────────────────────────────────────── */}
      {addModal && (
        <Modal title="➕ Add Vendor" onClose={() => setAddModal(false)}>
          <form onSubmit={handleAdd} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {[
              ['userId',   'User ID *',   'e.g. vnd003',     'text'],
              ['name',     'Full Name *',  'Vendor Name',     'text'],
              ['password', 'Password *',   'Min 6 chars',     'password'],
              ['contact',  'Contact',      'Phone number',    'text'],
              ['address',  'Address',      'City, State',     'text'],
            ].map(([k, l, p, t]) => (
              <div key={k}>
                <label style={labelStyle}>{l}</label>
                <input
                  required={['userId','name','password'].includes(k)}
                  type={t} placeholder={p}
                  value={form[k] || ''}
                  onChange={e => setForm({ ...form, [k]: e.target.value })}
                  style={fieldStyle}
                />
              </div>
            ))}
            <div>
              <label style={labelStyle}>Assign Route (Optional)</label>
              <select
                value={form.routeId}
                onChange={e => setForm({ ...form, routeId: e.target.value })}
                style={{ ...fieldStyle, background: 'white', cursor: 'pointer' }}
              >
                <option value="">— No route —</option>
                {(routes || []).map(r => (
                  <option key={r.id} value={r.id}>{r.name}{r.supervisor ? ` (${r.supervisor.name})` : ''}</option>
                ))}
              </select>
            </div>
            <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
              <motion.button type="submit" whileTap={{ scale: 0.97 }} disabled={saving}
                style={{ flex: 1, padding: 12, background: 'linear-gradient(135deg,#16a34a,#15803d)', color: 'white', border: 'none', borderRadius: 10, fontWeight: 700, cursor: 'pointer' }}>
                {saving ? 'Creating...' : 'Create Vendor'}
              </motion.button>
              <button type="button" onClick={() => setAddModal(false)}
                style={{ flex: 1, padding: 12, background: '#f1f5f9', color: '#64748b', border: 'none', borderRadius: 10, fontWeight: 600, cursor: 'pointer' }}>
                Cancel
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* ── Comprehensive Edit Modal ────────────────────────────────────── */}
      {editItem && (
        <Modal title="✏️ Edit Vendor Profile & Bank Details" onClose={() => setEditItem(null)} width={540}>
          <form onSubmit={handleEdit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            
            {/* Account & Profile Header */}
            <div style={{ background: '#f8fafc', padding: 14, borderRadius: 14, border: '1px solid #e2e8f0' }}>
              <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#0284c7', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block', marginBottom: 10 }}>1. Identification</span>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={labelStyle}>Vendor Code (User ID)</label>
                  <input
                    type="text"
                    value={form.userId || ''}
                    onChange={e => setForm({ ...form, userId: e.target.value })}
                    style={{ ...fieldStyle, background: '#f1f5f9', fontWeight: 700, color: '#0f172a' }}
                  />
                </div>
                <div>
                  <label style={labelStyle}>Member ID</label>
                  <input
                    type="text"
                    value={form.memberId || ''}
                    onChange={e => setForm({ ...form, memberId: e.target.value })}
                    style={{ ...fieldStyle, fontWeight: 700, color: '#0284c7' }}
                  />
                </div>
              </div>
            </div>

            {/* Personal Details */}
            <div style={{ background: '#f8fafc', padding: 14, borderRadius: 14, border: '1px solid #e2e8f0' }}>
              <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#059669', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block', marginBottom: 10 }}>2. Personal Information</span>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div>
                  <label style={labelStyle}>Full Name *</label>
                  <input
                    required
                    type="text"
                    value={form.name || ''}
                    onChange={e => setForm({ ...form, name: e.target.value })}
                    style={fieldStyle}
                  />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div>
                    <label style={labelStyle}>Phone Number (Contact)</label>
                    <input
                      type="text"
                      placeholder="10-digit mobile"
                      value={form.contact || ''}
                      onChange={e => setForm({ ...form, contact: e.target.value })}
                      style={fieldStyle}
                    />
                  </div>
                  <div>
                    <label style={labelStyle}>Assigned Route</label>
                    <select
                      value={form.routeId}
                      onChange={e => setForm({ ...form, routeId: e.target.value })}
                      style={{ ...fieldStyle, background: 'white', cursor: 'pointer' }}
                    >
                      <option value="">— No route —</option>
                      {(routes || []).map(r => (
                        <option key={r.id} value={r.id}>{r.name}{r.supervisor ? ` (${r.supervisor.name})` : ''}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label style={labelStyle}>Address</label>
                  <input
                    type="text"
                    placeholder="Village, Town, City"
                    value={form.address || ''}
                    onChange={e => setForm({ ...form, address: e.target.value })}
                    style={fieldStyle}
                  />
                </div>
              </div>
            </div>

            {/* Bank Details Section */}
            <div style={{ background: '#f8fafc', padding: 14, borderRadius: 14, border: '1px solid #e2e8f0' }}>
              <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#6366f1', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block', marginBottom: 10 }}>3. Bank Account Information</span>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 8, alignItems: 'flex-end' }}>
                  <div>
                    <label style={labelStyle}>IFSC Code</label>
                    <input
                      type="text"
                      placeholder="e.g. SBIN0005943"
                      value={form.ifscCode || ''}
                      onChange={e => setForm({ ...form, ifscCode: e.target.value.toUpperCase() })}
                      style={{ ...fieldStyle, fontWeight: 700, letterSpacing: '1px' }}
                    />
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      onClick={verifyIfscInModal}
                      style={{ padding: '10px 14px', background: '#e0e7ff', color: '#4338ca', border: 'none', borderRadius: 10, fontSize: '0.78rem', fontWeight: 800, cursor: 'pointer' }}
                    >
                      🔍 Verify IFSC
                    </button>
                    {ifscRevertSnap && (
                      <button
                        type="button"
                        onClick={revertIfscSnapshot}
                        style={{ padding: '10px 12px', background: '#fffbeb', color: '#b45309', border: '1px solid #fde68a', borderRadius: 10, fontSize: '0.78rem', fontWeight: 800, cursor: 'pointer' }}
                      >
                        ↩ Revert IFSC
                      </button>
                    )}
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div>
                    <label style={labelStyle}>Bank Name</label>
                    <input
                      type="text"
                      placeholder="Bank Name"
                      value={form.bankName || ''}
                      onChange={e => setForm({ ...form, bankName: e.target.value })}
                      style={fieldStyle}
                    />
                  </div>
                  <div>
                    <label style={labelStyle}>Bank Account Number</label>
                    <input
                      type="text"
                      placeholder="9-18 digits"
                      value={form.accountNumber || ''}
                      onChange={e => setForm({ ...form, accountNumber: e.target.value })}
                      style={{ ...fieldStyle, fontFamily: 'monospace', fontWeight: 700 }}
                    />
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
                  <div>
                    <label style={labelStyle}>Branch</label>
                    <input
                      type="text"
                      value={form.branch || ''}
                      onChange={e => setForm({ ...form, branch: e.target.value })}
                      style={fieldStyle}
                    />
                  </div>
                  <div>
                    <label style={labelStyle}>District</label>
                    <input
                      type="text"
                      value={form.district || ''}
                      onChange={e => setForm({ ...form, district: e.target.value })}
                      style={fieldStyle}
                    />
                  </div>
                  <div>
                    <label style={labelStyle}>State</label>
                    <input
                      type="text"
                      value={form.state || ''}
                      onChange={e => setForm({ ...form, state: e.target.value })}
                      style={fieldStyle}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Buttons */}
            <div style={{ display: 'flex', gap: 10, marginTop: 6, flexWrap: 'wrap' }}>
              <motion.button type="submit" whileTap={{ scale: 0.97 }} disabled={saving}
                style={{ flex: 1, padding: 13, background: 'linear-gradient(135deg,#16a34a,#15803d)', color: 'white', border: 'none', borderRadius: 12, fontWeight: 800, fontSize: '0.9rem', cursor: 'pointer', boxShadow: '0 4px 12px rgba(22,163,74,0.3)' }}>
                {saving ? 'Saving Changes...' : 'Save All Vendor & Bank Changes'}
              </motion.button>
              {editInitialForm && JSON.stringify(form) !== JSON.stringify(editInitialForm) && (
                <button type="button" onClick={revertEditForm}
                  style={{ padding: '13px 16px', background: '#fffbeb', color: '#b45309', border: '1px solid #fde68a', borderRadius: 12, fontWeight: 700, cursor: 'pointer' }}>
                  ↩ Revert Changes
                </button>
              )}
              <button type="button" onClick={() => setEditItem(null)}
                style={{ padding: '13px 20px', background: '#f1f5f9', color: '#64748b', border: 'none', borderRadius: 12, fontWeight: 700, cursor: 'pointer' }}>
                Cancel
              </button>
            </div>

          </form>
        </Modal>
      )}

      {/* ── Reset Password Modal ──────────────────────────────────────────── */}
      {resetItem && (
        <Modal title="🔑 Reset Password" onClose={() => setResetItem(null)}>
          <form onSubmit={handleReset} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <p style={{ margin: '0 0 4px', color: '#64748b', fontSize: '0.875rem' }}>
              Reset password for <strong>{resetItem.name}</strong> ({resetItem.userId})
            </p>
            <div>
              <label style={{ ...labelStyle, color: '#b45309' }}>New Password</label>
              <input
                type="password" placeholder="Min 6 characters (blank = Password@123)"
                value={newPass} onChange={e => setNewPass(e.target.value)}
                style={{ ...fieldStyle, borderColor: '#fde68a' }}
              />
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <motion.button type="submit" whileTap={{ scale: 0.97 }} disabled={saving}
                style={{ flex: 1, padding: 12, background: 'linear-gradient(135deg,#f59e0b,#d97706)', color: 'white', border: 'none', borderRadius: 10, fontWeight: 700, cursor: 'pointer' }}>
                {saving ? 'Resetting...' : 'Reset Password'}
              </motion.button>
              <button type="button" onClick={() => setResetItem(null)}
                style={{ flex: 1, padding: 12, background: '#f1f5f9', color: '#64748b', border: 'none', borderRadius: 10, fontWeight: 600, cursor: 'pointer' }}>
                Cancel
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* ── Delete Confirm Modal ──────────────────────────────────────────── */}
      {deleteItem && (
        <Modal title="🗑 Delete Vendor" onClose={() => setDeleteItem(null)}>
          <div style={{ textAlign: 'center', padding: '10px 0' }}>
            <div style={{ fontSize: '3rem', marginBottom: 12 }}>⚠️</div>
            <p style={{ margin: '0 0 6px', fontWeight: 700, color: '#0f172a' }}>Delete "{deleteItem.name}"?</p>
            <p style={{ margin: '0 0 6px', color: '#64748b', fontSize: '0.85rem' }}>
              All daily records and bank details for this vendor will also be permanently removed.
            </p>
            <p style={{ margin: '0 0 22px', color: '#dc2626', fontSize: '0.8rem', fontWeight: 600 }}>This action cannot be undone.</p>
            <div style={{ display: 'flex', gap: 10 }}>
              <motion.button whileTap={{ scale: 0.97 }} onClick={handleDelete}
                style={{ flex: 1, padding: 12, background: 'linear-gradient(135deg,#dc2626,#b91c1c)', color: 'white', border: 'none', borderRadius: 10, fontWeight: 700, cursor: 'pointer' }}>
                Yes, Delete
              </motion.button>
              <button onClick={() => setDeleteItem(null)}
                style={{ flex: 1, padding: 12, background: '#f1f5f9', color: '#64748b', border: 'none', borderRadius: 10, fontWeight: 600, cursor: 'pointer' }}>
                Cancel
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* ── Bank Details Modal ────────────────────────────────────────────── */}
      {bankModalItem && (
        <BankDetailsModal targetUser={bankModalItem} onClose={() => setBankModalItem(null)} />
      )}

      {/* ── Member Records & Statement Modal ─────────────────────────────── */}
      {recordsVendor && (
        <MemberRecordsModal vendor={recordsVendor} onClose={() => setRecordsVendor(null)} />
      )}
    </DashboardLayout>
  );
}
