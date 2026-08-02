import { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import DashboardLayout from '../Layout/DashboardLayout';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import PendriveImportModal from '../Common/PendriveImportModal';
import MemberRecordsModal from './MemberRecordsModal';
import {
  Filter, Milk, Sun, Moon, Edit3, Trash2, Calendar,
  DollarSign, CheckCircle2, AlertCircle, Search, UserCheck, HardDrive, FileText
} from 'lucide-react';

const fadeUp = (d = 0) => ({
  initial: { opacity: 0, y: 20 },
  animate: { opacity: 1, y: 0 },
  transition: { type: 'spring', stiffness: 300, damping: 28, delay: d }
});

export default function CollectionHistory() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const [records, setRecords] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [filter, setFilter] = useState({ shift: 'ALL', vendorId: '', searchId: '' });
  const [loading, setLoading] = useState(true);
  const [editId, setEditId] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [msg, setMsg] = useState('');
  const [showPendriveModal, setShowPendriveModal] = useState(false);
  const [selectedMember, setSelectedMember] = useState(null);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [recsRes, vendsRes] = await Promise.all([
        api.get('/records').catch(() => ({ data: [] })),
        api.get('/vendors').catch(() => ({ data: [] })),
      ]);
      setRecords(Array.isArray(recsRes.data) ? recsRes.data : []);
      setVendors(Array.isArray(vendsRes.data) ? vendsRes.data : []);
    } catch (err) {
      console.error('Error loading history:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadAll(); }, [pathname]); // eslint-disable-line

  const handleDelete = async (id) => {
    if (!confirm('Delete this collection record?')) return;
    try {
      await api.delete(`/records/${id}`);
      setRecords(prev => prev.filter(r => r.id !== id));
      setMsg('Record deleted successfully.');
    } catch (err) {
      setMsg('Error deleting record.');
    }
  };

  const handleEdit = async (e) => {
    e.preventDefault();
    try {
      await api.put(`/records/${editId}`, {
        quantity: parseFloat(editForm.quantity),
        fat: parseFloat(editForm.fat),
        snf: parseFloat(editForm.snf) || 8.5
      });
      setEditId(null);
      loadAll();
      setMsg('Record updated successfully.');
    } catch (err) {
      setMsg('Error updating record.');
    }
  };

  // Filter records by shift, selected vendor ID, or search string
  const filtered = records.filter(r => {
    if (filter.shift !== 'ALL' && r.shift !== filter.shift) return false;
    if (filter.vendorId && r.vendorId !== filter.vendorId) return false;
    if (filter.searchId) {
      const vend = vendors.find(v => v.id === r.vendorId);
      const query = filter.searchId.toLowerCase().trim();
      const matchUserId = vend?.userId?.toLowerCase().includes(query);
      const matchName = vend?.name?.toLowerCase().includes(query);
      if (!matchUserId && !matchName) return false;
    }
    return true;
  });

  const getVendor = (id) => vendors.find(v => v.id === id);

  return (
    <DashboardLayout title="Milk Collection History">
      
      {/* Spacious Filter Toolbar */}
      <motion.div
        {...fadeUp(0)}
        style={{
          background: '#ffffff',
          borderRadius: 20,
          border: '1px solid #e2e8f0',
          padding: '20px 28px',
          marginBottom: 24,
          display: 'flex',
          gap: 18,
          alignItems: 'center',
          flexWrap: 'wrap',
          boxShadow: '0 4px 16px -4px rgba(0,0,0,0.03)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#059669', fontWeight: 800, fontSize: '0.9rem', marginRight: 4 }}>
          <Filter size={18} /> Filters:
        </div>
        
        {/* Shift Filter Dropdown */}
        <div>
          <select
            value={filter.shift}
            onChange={e => setFilter({ ...filter, shift: e.target.value })}
            className="form-input"
            style={{ cursor: 'pointer', minWidth: 160, fontWeight: 600 }}
          >
            <option value="ALL">All Shifts</option>
            <option value="MORNING">Morning Shift</option>
            <option value="EVENING">Evening Shift</option>
          </select>
        </div>

        {/* Vendor Dropdown (Formatted by Vendor ID) */}
        <div>
          <select
            value={filter.vendorId}
            onChange={e => setFilter({ ...filter, vendorId: e.target.value })}
            className="form-input"
            style={{ cursor: 'pointer', minWidth: 240, fontWeight: 600 }}
          >
            <option value="">All Vendors (Member ID & Name)</option>
            {vendors.map(v => (
              <option key={v.id} value={v.id}>
                {v.name} — Member ID: {v.memberId || v.userId}
              </option>
            ))}
          </select>
        </div>

        {/* Quick Search by Vendor ID */}
        <div className="form-input-wrapper" style={{ width: 220 }}>
          <input
            type="text"
            placeholder="Search Vendor ID..."
            value={filter.searchId}
            onChange={e => setFilter({ ...filter, searchId: e.target.value })}
            className="form-input form-input-with-icon"
            style={{ fontSize: '0.85rem' }}
          />
          <Search className="form-input-icon" size={16} />
        </div>

        {/* USB Pendrive Import Button */}
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => setShowPendriveModal(true)}
          style={{
            padding: '10px 18px',
            background: 'linear-gradient(135deg, #0284c7, #0369a1)',
            color: 'white',
            border: 'none',
            borderRadius: 12,
            fontWeight: 800,
            fontSize: '0.82rem',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            boxShadow: '0 4px 12px rgba(2, 132, 199, 0.25)',
          }}
        >
          <HardDrive size={16} /> Import from Pendrive
        </motion.button>

        {/* Total Badge */}
        <span className="badge-pill" style={{ marginLeft: 'auto', background: '#ecfdf5', color: '#047857', border: '1px solid #a7f3d0', padding: '10px 18px', fontSize: '0.82rem', fontWeight: 700 }}>
          Showing {filtered.length} record{filtered.length !== 1 ? 's' : ''}
        </span>
      </motion.div>

      {msg && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          style={{ padding: '14px 20px', borderRadius: 14, marginBottom: 20, background: '#ecfdf5', color: '#047857', fontWeight: 600, fontSize: '0.9rem', border: '1px solid #a7f3d0', display: 'flex', alignItems: 'center', gap: 10 }}
        >
          <CheckCircle2 size={18} /> {msg}
        </motion.div>
      )}

      {/* Clean Spacious Data Table Card */}
      <motion.div
        {...fadeUp(0.1)}
        style={{ background: '#ffffff', borderRadius: 24, border: '1px solid #e2e8f0', overflow: 'hidden', boxShadow: '0 4px 20px -4px rgba(0,0,0,0.04)' }}
      >
        <table className="data-table">
          <thead>
            <tr>
              {['Date & Time', 'Vendor (ID & Name)', 'Shift', 'Quantity (L)', 'Fat %', 'SNF %', 'Total Amount', 'Actions'].map(h => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="8" style={{ padding: '60px', textAlign: 'center', color: '#94a3b8', fontSize: '0.95rem' }}>Loading collection records...</td></tr>
            ) : filtered.length === 0 ? (
              <tr><td colSpan="8" style={{ padding: '60px', textAlign: 'center', color: '#94a3b8' }}>
                <Milk size={40} style={{ marginBottom: 12, opacity: 0.4 }} />
                <div style={{ fontSize: '0.95rem', fontWeight: 600, color: '#64748b' }}>No collection records found for the selected filter.</div>
              </td></tr>
            ) : filtered.map((r, i) => {
              const vend = getVendor(r.vendorId);
              return (
                <motion.tr key={r.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.03 }}>
                  <td style={{ padding: '18px 24px' }}>
                    <div style={{ fontWeight: 800, fontSize: '0.88rem', color: '#0f172a' }}>{new Date(r.date).toLocaleDateString('en-IN')}</div>
                    <div style={{ fontSize: '0.76rem', color: '#64748b', marginTop: 3, fontWeight: 500 }}>{new Date(r.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
                  </td>
                  <td style={{ padding: '18px 24px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span className="badge-pill" style={{ background: '#f1f5f9', color: '#0f172a', border: '1.5px solid #cbd5e1', fontFamily: 'monospace', fontSize: '0.78rem', fontWeight: 800, padding: '4px 10px' }}>
                        {vend?.userId || 'N/A'}
                      </span>
                      <span style={{ fontWeight: 700, color: '#0f172a', fontSize: '0.9rem' }}>
                        {vend?.name || 'Unknown'}
                      </span>
                    </div>
                  </td>
                  <td style={{ padding: '18px 24px' }}>
                    <span className="badge-pill" style={{ background: r.shift === 'MORNING' ? '#fef3c7' : '#f3e8ff', color: r.shift === 'MORNING' ? '#b45309' : '#6b21a8' }}>
                      {r.shift === 'MORNING' ? <Sun size={13} /> : <Moon size={13} />}
                      {r.shift === 'MORNING' ? 'Morning' : 'Evening'}
                    </span>
                  </td>
                  <td style={{ padding: '18px 24px', fontWeight: 800, color: '#0284c7', fontSize: '0.92rem' }}>
                    {(r.quantity || 0).toFixed(2)} L
                  </td>
                  <td style={{ padding: '18px 24px', fontWeight: 700, color: '#d97706', fontSize: '0.9rem' }}>
                    {(r.fat || 0).toFixed(2)}%
                  </td>
                  <td style={{ padding: '18px 24px', fontWeight: 700, color: '#0284c7', fontSize: '0.9rem' }}>
                    {(r.snf != null ? r.snf : 8.5).toFixed(2)}%
                  </td>
                  <td style={{ padding: '18px 24px', fontWeight: 800, color: '#059669', fontSize: '1.05rem' }}>
                    ₹{(r.totalPrice != null ? r.totalPrice : 0).toFixed(2)}
                  </td>
                  <td style={{ padding: '18px 24px' }}>
                    <div style={{ display: 'flex', gap: 8 }}>
                      {vend && (
                        <motion.button
                          whileTap={{ scale: 0.95 }}
                          onClick={() => setSelectedMember(vend)}
                          title="View individual member records & statement"
                          style={{ padding: '7px 12px', background: '#ecfdf5', color: '#047857', border: '1px solid #a7f3d0', borderRadius: 10, fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5 }}
                        >
                          <FileText size={14} /> Member
                        </motion.button>
                      )}
                      <motion.button
                        whileTap={{ scale: 0.95 }}
                        onClick={() => { setEditId(r.id); setEditForm({ quantity: r.quantity, fat: r.fat, snf: r.snf }); }}
                        style={{ padding: '7px 12px', background: '#e0f2fe', color: '#0369a1', border: 'none', borderRadius: 10, fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5 }}
                      >
                        <Edit3 size={14} /> Edit
                      </motion.button>
                      <motion.button
                        whileTap={{ scale: 0.95 }}
                        onClick={() => handleDelete(r.id)}
                        style={{ padding: '7px 12px', background: '#fee2e2', color: '#b91c1c', border: 'none', borderRadius: 10, fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5 }}
                      >
                        <Trash2 size={14} /> Delete
                      </motion.button>
                    </div>
                  </td>
                </motion.tr>
              );
            })}
          </tbody>
        </table>
      </motion.div>

      {/* Edit Record Modal */}
      {editId && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(6px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 200 }}>
          <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} style={{ background: 'white', borderRadius: 24, padding: 32, width: 420, boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)' }}>
            <h3 style={{ margin: '0 0 20px', color: '#0f172a', fontSize: '1.25rem', fontWeight: 800 }}>Edit Collection Entry</h3>
            <form onSubmit={handleEdit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {[['quantity', 'Quantity (Liters)'], ['fat', 'Fat %'], ['snf', 'SNF %']].map(([k, l]) => (
                <div key={k}>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#059669', textTransform: 'uppercase', marginBottom: 6 }}>{l}</label>
                  <input type="number" step="0.1" value={editForm[k] || ''} onChange={e => setEditForm({ ...editForm, [k]: e.target.value })} className="form-input" />
                </div>
              ))}
              <div style={{ display: 'flex', gap: 12, marginTop: 12 }}>
                <motion.button type="submit" whileTap={{ scale: 0.97 }} className="btn-primary" style={{ flex: 1 }}>Save Changes</motion.button>
                <button type="button" onClick={() => setEditId(null)} style={{ flex: 1, padding: '12px', background: '#f1f5f9', color: '#64748b', border: 'none', borderRadius: 12, fontWeight: 700, cursor: 'pointer' }}>Cancel</button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {/* USB Pendrive Import Modal */}
      <PendriveImportModal
        isOpen={showPendriveModal}
        onClose={() => setShowPendriveModal(false)}
        onImportSuccess={() => { loadAll(); setMsg('Pendrive records imported successfully!'); }}
      />

      {/* Individual Member Records Modal */}
      {selectedMember && (
        <MemberRecordsModal
          vendor={selectedMember}
          onClose={() => setSelectedMember(null)}
        />
      )}
    </DashboardLayout>
  );
}
