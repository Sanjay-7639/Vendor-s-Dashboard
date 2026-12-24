import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import DashboardLayout from '../Layout/DashboardLayout';
import useApi from '../../hooks/useApi';
import useToast from '../../hooks/useToast';
import { Toast } from '../Common/ToastBanner';
import { getSupervisors, createSupervisor, updateSupervisor, deleteSupervisor } from '../../services/vendorService';
import { resetPassword } from '../../services/authService';

const fadeUp = (d = 0) => ({ initial: { opacity: 0, y: 20 }, animate: { opacity: 1, y: 0 }, transition: { type: 'spring', stiffness: 300, damping: 28, delay: d } });

function Modal({ title, onClose, children }) {
  return (
    <AnimatePresence>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        onClick={onClose}
        style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 300, backdropFilter: 'blur(2px)' }}>
        <motion.div initial={{ scale: 0.88, opacity: 0, y: 20 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.88, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
          onClick={e => e.stopPropagation()}
          style={{ background: 'white', borderRadius: 20, padding: 28, width: 440, boxShadow: '0 30px 70px rgba(0,0,0,0.22)', border: '1px solid #dcfce7' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: '#052e16' }}>{title}</h3>
            <button onClick={onClose} style={{ background: '#f1f5f9', border: 'none', borderRadius: 8, width: 30, height: 30, cursor: 'pointer', fontSize: '1rem', color: '#64748b' }}>✕</button>
          </div>
          {children}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

const emptyForm = { userId: '', name: '', password: '', contact: '', address: '' };

export default function AdminSupervisors() {
  const { data: supervisors = [], loading, refetch } = useApi(getSupervisors, []);
  const { toast, showToast } = useToast();

  const [addModal,    setAddModal]    = useState(false);
  const [editItem,    setEditItem]    = useState(null);
  const [deleteItem,  setDeleteItem]  = useState(null);
  const [resetItem,   setResetItem]   = useState(null);
  const [form,        setForm]        = useState(emptyForm);
  const [newPass,     setNewPass]     = useState('');
  const [saving,      setSaving]      = useState(false);
  const [search,      setSearch]      = useState('');

  const safeSupervisors = Array.isArray(supervisors) ? supervisors : [];

  const filtered = safeSupervisors.filter(s =>
    s.name?.toLowerCase().includes(search.toLowerCase()) ||
    s.userId?.toLowerCase().includes(search.toLowerCase())
  );

  const handleAdd = async (e) => {
    e.preventDefault(); setSaving(true);
    try {
      await createSupervisor(form);
      showToast('✅ Supervisor created!'); setAddModal(false); setForm(emptyForm); refetch();
    } catch (err) {
      showToast(err.response?.data?.message || 'Error creating supervisor', 'error');
    }
    setSaving(false);
  };

  const handleEdit = async (e) => {
    e.preventDefault(); setSaving(true);
    try {
      await updateSupervisor(editItem.id, { name: form.name, contact: form.contact, address: form.address });
      showToast('✅ Supervisor updated!'); setEditItem(null); refetch();
    } catch (err) {
      showToast(err.response?.data?.message || 'Error updating', 'error');
    }
    setSaving(false);
  };

  const handleDelete = async () => {
    try {
      await deleteSupervisor(deleteItem.id);
      showToast('Supervisor deleted.'); setDeleteItem(null); refetch();
    } catch (err) {
      showToast(err.response?.data?.message || 'Error deleting', 'error');
    }
  };

  const handleReset = async (e) => {
    e.preventDefault(); setSaving(true);
    try {
      await resetPassword(resetItem.id, newPass);
      showToast('✅ Password reset!'); setResetItem(null); setNewPass('');
    } catch (err) {
      showToast(err.response?.data?.message || 'Error resetting password', 'error');
    }
    setSaving(false);
  };

  const openEdit = (s) => { setEditItem(s); setForm({ ...emptyForm, name: s.name, contact: s.contact || '', address: s.address || '' }); };

  return (
    <DashboardLayout title="Supervisor Management">
      <Toast toast={toast} />

      {/* Header */}
      <motion.div {...fadeUp(0)} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 24 }}>
        <input type="text" placeholder="🔍  Search supervisors..." value={search} onChange={e => setSearch(e.target.value)}
          style={{ padding: '10px 16px', border: '1.5px solid #dcfce7', borderRadius: 12, fontSize: '0.875rem', outline: 'none', width: 280, fontFamily: 'inherit', background: 'white' }} />
        <motion.button whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
          onClick={() => { setAddModal(true); setForm(emptyForm); }}
          style={{ background: 'linear-gradient(135deg,#16a34a,#15803d)', color: 'white', border: 'none', borderRadius: 10, padding: '10px 20px', fontSize: '0.875rem', fontWeight: 700, cursor: 'pointer', boxShadow: '0 4px 12px rgba(22,163,74,0.3)' }}>
          + Add Supervisor
        </motion.button>
      </motion.div>

      {/* Table */}
      <motion.div {...fadeUp(0.1)} style={{ background: 'white', borderRadius: 18, border: '1px solid #dcfce7', overflow: 'hidden', boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }}>
        <div style={{ padding: '16px 24px', borderBottom: '1px solid #f0fdf4', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0, fontWeight: 700, color: '#052e16' }}>All Supervisors</h3>
          <span style={{ background: '#dcfce7', color: '#16a34a', padding: '4px 12px', borderRadius: 99, fontSize: '0.75rem', fontWeight: 700 }}>{filtered.length} supervisors</span>
        </div>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: '#f8fffe' }}>
              {['User ID', 'Name', 'Contact', 'Routes Managed', 'Status', 'Actions'].map(h => (
                <th key={h} style={{ padding: '12px 20px', textAlign: 'left', fontSize: '0.7rem', fontWeight: 700, color: '#86a98e', textTransform: 'uppercase', letterSpacing: '0.8px', borderBottom: '1px solid #dcfce7' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="6" style={{ padding: '50px', textAlign: 'center', color: '#86a98e' }}>⏳ Loading...</td></tr>
            ) : filtered.length === 0 ? (
              <tr><td colSpan="6" style={{ padding: '50px', textAlign: 'center', color: '#86a98e' }}>
                <div style={{ fontSize: '2.5rem', marginBottom: 10 }}>👷</div>
                {search ? 'No supervisors match your search.' : 'No supervisors yet.'}
              </td></tr>
            ) : filtered.map((s, i) => (
              <motion.tr key={s.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: Math.min(i, 6) * 0.02 }}
                style={{ borderBottom: '1px solid #f0fdf4' }}
                onMouseEnter={e => e.currentTarget.style.background = '#f0fdf4'}
                onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                <td style={{ padding: '14px 20px' }}><code style={{ background: '#dcfce7', color: '#166534', padding: '3px 10px', borderRadius: 6, fontSize: '0.8rem', fontWeight: 700 }}>{s.userId}</code></td>
                <td style={{ padding: '14px 20px', fontWeight: 700, color: '#052e16', fontSize: '0.875rem' }}>{s.name}</td>
                <td style={{ padding: '14px 20px', fontSize: '0.875rem', color: '#52525b' }}>{s.contact || <span style={{ color: '#cbd5e1' }}>—</span>}</td>
                <td style={{ padding: '14px 20px' }}>
                  <span style={{ background: '#dbeafe', color: '#1e40af', padding: '4px 10px', borderRadius: 99, fontSize: '0.72rem', fontWeight: 700 }}>
                    {s.supervisedRoutes?.length || 0} route{s.supervisedRoutes?.length !== 1 ? 's' : ''}
                  </span>
                </td>
                <td style={{ padding: '14px 20px' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, background: s.isActive ? '#dcfce7' : '#fee2e2', color: s.isActive ? '#16a34a' : '#dc2626', padding: '4px 12px', borderRadius: 99, fontSize: '0.72rem', fontWeight: 700 }}>
                    <span style={{ width: 5, height: 5, borderRadius: '50%', background: s.isActive ? '#16a34a' : '#dc2626', display: 'inline-block' }} />
                    {s.isActive ? 'Active' : 'Inactive'}
                  </span>
                </td>
                <td style={{ padding: '14px 20px' }}>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <motion.button whileTap={{ scale: 0.95 }} onClick={() => openEdit(s)}
                      style={{ padding: '5px 12px', background: '#dbeafe', color: '#1e40af', border: 'none', borderRadius: 7, fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer' }}>✏️ Edit</motion.button>
                    <motion.button whileTap={{ scale: 0.95 }} onClick={() => { setResetItem(s); setNewPass(''); }}
                      style={{ padding: '5px 12px', background: '#fef3c7', color: '#b45309', border: 'none', borderRadius: 7, fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer' }}>🔑 Reset</motion.button>
                    <motion.button whileTap={{ scale: 0.95 }} onClick={() => setDeleteItem(s)}
                      style={{ padding: '5px 12px', background: '#fee2e2', color: '#dc2626', border: 'none', borderRadius: 7, fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer' }}>🗑</motion.button>
                  </div>
                </td>
              </motion.tr>
            ))}
          </tbody>
        </table>
      </motion.div>

      {/* Add Modal */}
      {addModal && (
        <Modal title="➕ Add Supervisor" onClose={() => setAddModal(false)}>
          <form onSubmit={handleAdd} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {[['userId','User ID *','e.g. sup03'],['name','Full Name *','Supervisor Name'],['password','Password *','Min 6 chars'],['contact','Contact','Phone number'],['address','Address','City, State']].map(([k, l, p]) => (
              <div key={k}>
                <label style={{ display: 'block', fontSize: '0.7rem', fontWeight: 700, color: '#16a34a', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 6 }}>{l}</label>
                <input required={k === 'userId' || k === 'name' || k === 'password'} type={k === 'password' ? 'password' : 'text'} placeholder={p} value={form[k] || ''} onChange={e => setForm({ ...form, [k]: e.target.value })}
                  style={{ width: '100%', padding: '10px 14px', border: '1.5px solid #dcfce7', borderRadius: 10, fontSize: '0.875rem', outline: 'none', fontFamily: 'inherit', boxSizing: 'border-box' }} />
              </div>
            ))}
            <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
              <motion.button type="submit" whileTap={{ scale: 0.97 }} disabled={saving}
                style={{ flex: 1, padding: 12, background: 'linear-gradient(135deg,#16a34a,#15803d)', color: 'white', border: 'none', borderRadius: 10, fontWeight: 700, cursor: 'pointer' }}>
                {saving ? 'Creating...' : 'Create'}
              </motion.button>
              <button type="button" onClick={() => setAddModal(false)}
                style={{ flex: 1, padding: 12, background: '#f1f5f9', color: '#64748b', border: 'none', borderRadius: 10, fontWeight: 600, cursor: 'pointer' }}>Cancel</button>
            </div>
          </form>
        </Modal>
      )}

      {/* Edit Modal */}
      {editItem && (
        <Modal title="✏️ Edit Supervisor" onClose={() => setEditItem(null)}>
          <form onSubmit={handleEdit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {[['name','Full Name *'],['contact','Contact'],['address','Address']].map(([k, l]) => (
              <div key={k}>
                <label style={{ display: 'block', fontSize: '0.7rem', fontWeight: 700, color: '#16a34a', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 6 }}>{l}</label>
                <input required={k === 'name'} type="text" value={form[k] || ''} onChange={e => setForm({ ...form, [k]: e.target.value })}
                  style={{ width: '100%', padding: '10px 14px', border: '1.5px solid #dcfce7', borderRadius: 10, fontSize: '0.875rem', outline: 'none', fontFamily: 'inherit', boxSizing: 'border-box' }} />
              </div>
            ))}
            <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
              <motion.button type="submit" whileTap={{ scale: 0.97 }} disabled={saving}
                style={{ flex: 1, padding: 12, background: 'linear-gradient(135deg,#16a34a,#15803d)', color: 'white', border: 'none', borderRadius: 10, fontWeight: 700, cursor: 'pointer' }}>
                {saving ? 'Saving...' : 'Save Changes'}
              </motion.button>
              <button type="button" onClick={() => setEditItem(null)}
                style={{ flex: 1, padding: 12, background: '#f1f5f9', color: '#64748b', border: 'none', borderRadius: 10, fontWeight: 600, cursor: 'pointer' }}>Cancel</button>
            </div>
          </form>
        </Modal>
      )}

      {/* Reset Password Modal */}
      {resetItem && (
        <Modal title="🔑 Reset Password" onClose={() => setResetItem(null)}>
          <form onSubmit={handleReset} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <p style={{ margin: '0 0 4px', color: '#64748b', fontSize: '0.875rem' }}>
              Reset password for <strong>{resetItem.name}</strong> ({resetItem.userId})
            </p>
            <div>
              <label style={{ display: 'block', fontSize: '0.7rem', fontWeight: 700, color: '#b45309', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 6 }}>New Password</label>
              <input type="password" placeholder="Min 6 characters (blank = Password@123)" value={newPass} onChange={e => setNewPass(e.target.value)}
                style={{ width: '100%', padding: '10px 14px', border: '1.5px solid #fde68a', borderRadius: 10, fontSize: '0.875rem', outline: 'none', fontFamily: 'inherit', boxSizing: 'border-box' }} />
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <motion.button type="submit" whileTap={{ scale: 0.97 }} disabled={saving}
                style={{ flex: 1, padding: 12, background: 'linear-gradient(135deg,#f59e0b,#d97706)', color: 'white', border: 'none', borderRadius: 10, fontWeight: 700, cursor: 'pointer' }}>
                {saving ? 'Resetting...' : 'Reset Password'}
              </motion.button>
              <button type="button" onClick={() => setResetItem(null)}
                style={{ flex: 1, padding: 12, background: '#f1f5f9', color: '#64748b', border: 'none', borderRadius: 10, fontWeight: 600, cursor: 'pointer' }}>Cancel</button>
            </div>
          </form>
        </Modal>
      )}

      {/* Delete Modal */}
      {deleteItem && (
        <Modal title="🗑 Delete Supervisor" onClose={() => setDeleteItem(null)}>
          <div style={{ textAlign: 'center', padding: '10px 0' }}>
            <div style={{ fontSize: '3rem', marginBottom: 12 }}>⚠️</div>
            <p style={{ margin: '0 0 6px', fontWeight: 700, color: '#0f172a' }}>Delete "{deleteItem.name}"?</p>
            <p style={{ margin: '0 0 22px', color: '#64748b', fontSize: '0.85rem' }}>This supervisor will be removed. Their routes will be unassigned.</p>
            <div style={{ display: 'flex', gap: 10 }}>
              <motion.button whileTap={{ scale: 0.97 }} onClick={handleDelete}
                style={{ flex: 1, padding: 12, background: 'linear-gradient(135deg,#dc2626,#b91c1c)', color: 'white', border: 'none', borderRadius: 10, fontWeight: 700, cursor: 'pointer' }}>Yes, Delete</motion.button>
              <button onClick={() => setDeleteItem(null)}
                style={{ flex: 1, padding: 12, background: '#f1f5f9', color: '#64748b', border: 'none', borderRadius: 10, fontWeight: 600, cursor: 'pointer' }}>Cancel</button>
            </div>
          </div>
        </Modal>
      )}
    </DashboardLayout>
  );
}
