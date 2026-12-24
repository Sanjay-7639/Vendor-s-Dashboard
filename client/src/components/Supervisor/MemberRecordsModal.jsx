import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import api from '../../services/api';
import PrintableVendorStatement from '../Vendor/PrintableVendorStatement';
import {
  User, Milk, Droplets, Scale, DollarSign, Calendar,
  Printer, X, Sun, Moon, MapPin, Phone, Shield, Plus, Package, Trash2
} from 'lucide-react';

export default function MemberRecordsModal({ vendor, onClose }) {
  const [records, setRecords] = useState([]);
  const [cattleFeeds, setCattleFeeds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('COLLECTIONS'); // COLLECTIONS | CATTLE_FEED
  const [shiftFilter] = useState('ALL');

  // Add Cattle Feed Form state
  const [showAddFeed, setShowAddFeed] = useState(false);
  const [feedForm, setFeedForm] = useState({ company: '', quantity: '', unitPrice: '', notes: '' });
  const [feedLoading, setFeedLoading] = useState(false);
  const [, setFeedMsg] = useState({ text: '', ok: true });

  const vendorId = vendor?.id;
  const routeId = vendor?.routeId || vendor?.route?.id;
  const loadAllMemberData = useCallback(async () => {
    if (!vendorId) return;
    setLoading(true);
    try {
      const [recRes, feedRes] = await Promise.all([
        api.get('/records', { params: { vendorId, routeId } }),
        api.get('/cattle-feed', { params: { vendorId, routeId } }).catch(() => ({ data: [] }))
      ]);
      setRecords(Array.isArray(recRes.data) ? recRes.data : []);
      setCattleFeeds(Array.isArray(feedRes.data) ? feedRes.data : []);
    } catch (err) {
      console.error('Error fetching member records:', err);
      setRecords([]);
      setCattleFeeds([]);
    } finally {
      setLoading(false);
    }
  }, [vendorId, routeId]);

  useEffect(() => {
    const timer = setTimeout(loadAllMemberData, 0);
    return () => clearTimeout(timer);
  }, [loadAllMemberData]);

  const handleCreateFeed = async (e) => {
    e.preventDefault();
    setFeedLoading(true);
    setFeedMsg({ text: '', ok: true });
    try {
      await api.post('/cattle-feed', {
        vendorId: vendor.id, routeId,
        company: feedForm.company,
        quantity: parseFloat(feedForm.quantity),
        unitPrice: parseFloat(feedForm.unitPrice),
        notes: feedForm.notes
      });
      setFeedMsg({ text: '✅ Cattle feed entry added successfully!', ok: true });
      setFeedForm({ company: '', quantity: '', unitPrice: '', notes: '' });
      setShowAddFeed(false);
      loadAllMemberData();
    } catch (err) {
      setFeedMsg({ text: err.response?.data?.message || 'Error adding cattle feed', ok: false });
    } finally {
      setFeedLoading(false);
    }
  };

  const handleDeleteFeed = async (feedId) => {
    if (!window.confirm('Delete this cattle feed entry?')) return;
    try {
      await api.delete(`/cattle-feed/${feedId}`);
      loadAllMemberData();
    } catch {
      alert('Error deleting cattle feed entry');
    }
  };

  const filteredRecords = records.filter(r => {
    if (shiftFilter === 'ALL') return true;
    return r.shift === shiftFilter;
  });

  const totalLitres = filteredRecords.reduce((acc, r) => acc + (r.quantity || 0), 0);
  const grossAmount = filteredRecords.reduce((acc, r) => acc + (r.totalPrice || 0), 0);
  const totalCattleFeedDeductions = cattleFeeds.reduce((acc, f) => acc + (f.totalPrice || 0), 0);
  const netPayable = grossAmount - totalCattleFeedDeductions;

  const avgFat = filteredRecords.length
    ? (filteredRecords.reduce((acc, r) => acc + (r.fat || 0), 0) / filteredRecords.length).toFixed(2)
    : '0.00';
  const avgSnf = filteredRecords.length
    ? (filteredRecords.reduce((acc, r) => acc + (r.snf || 8.5), 0) / filteredRecords.length).toFixed(2)
    : '0.00';
  const avgRate = totalLitres > 0
    ? (grossAmount / totalLitres).toFixed(2)
    : '0.00';

  const memberIdStr = vendor?.memberId || vendor?.userId || 'N/A';

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(15, 23, 42, 0.65)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 300,
          padding: 20,
          overflowY: 'auto'
        }}
      >
        <motion.div
          initial={{ scale: 0.92, opacity: 0, y: 20 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.92, opacity: 0, y: 20 }}
          transition={{ type: 'spring', stiffness: 350, damping: 28 }}
          onClick={(e) => e.stopPropagation()}
          style={{
            background: '#ffffff',
            borderRadius: 24,
            width: '100%',
            maxWidth: 860,
            maxHeight: '90vh',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            boxShadow: '0 25px 60px -15px rgba(0, 0, 0, 0.3)',
            border: '1px solid #dcfce7'
          }}
        >
          {/* Header */}
          <div style={{
            padding: '22px 28px',
            background: 'linear-gradient(135deg, #064e3b, #022c22)',
            color: 'white',
            display: 'flex',
            justify: 'space-between',
            alignItems: 'center',
            flexShrink: 0
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <div style={{
                width: 46, height: 46, borderRadius: '50%',
                background: 'linear-gradient(135deg, #10b981, #059669)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontWeight: 800, fontSize: '1.1rem', color: 'white',
                boxShadow: '0 4px 12px rgba(16, 185, 129, 0.3)'
              }}>
                {vendor?.name?.charAt(0)?.toUpperCase()}
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800, color: '#ffffff' }}>
                    {vendor?.name}
                  </h3>
                  <span style={{
                    background: 'rgba(52, 211, 153, 0.2)', color: '#34d399',
                    padding: '2px 10px', borderRadius: 99, fontSize: '0.75rem', fontWeight: 800
                  }}>
                    Member ID: {memberIdStr}
                  </span>
                </div>
                <div style={{ fontSize: '0.8rem', color: '#a7f3d0', marginTop: 4, display: 'flex', gap: 12, alignItems: 'center' }}>
                  <span>Code: {vendor?.userId}</span>
                  {vendor?.route?.name && (
                    <span>• Route: {vendor.route.name}</span>
                  )}
                  {vendor?.contact && (
                    <span>• Phone: {vendor.contact}</span>
                  )}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <motion.button
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => window.print()}
                style={{
                  padding: '9px 16px',
                  background: 'linear-gradient(135deg, #10b981, #059669)',
                  color: 'white',
                  border: 'none',
                  borderRadius: 12,
                  fontWeight: 800,
                  fontSize: '0.82rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  boxShadow: '0 4px 14px rgba(16, 185, 129, 0.4)'
                }}
              >
                <Printer size={16} /> Print Member Statement
              </motion.button>
              <button
                onClick={onClose}
                style={{
                  background: 'rgba(255,255,255,0.15)',
                  border: 'none',
                  borderRadius: 10,
                  width: 34, height: 34,
                  cursor: 'pointer',
                  color: 'white',
                  display: 'flex',
                  alignItems: 'center',
                  justify: 'center'
                }}
              >
                <X size={20} />
              </button>
            </div>
          </div>

          {/* Body Content */}
          <div style={{ padding: '22px 28px', flex: '1 1 auto', minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 20 }}>
            
            {/* Stat Summary Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 12 }}>
              <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 16, padding: '12px 14px' }}>
                <div style={{ fontSize: '0.68rem', fontWeight: 800, color: '#166534', textTransform: 'uppercase', marginBottom: 2 }}>Total Volume</div>
                <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#052e16' }}>{totalLitres.toFixed(2)} L</div>
                <div style={{ fontSize: '0.7rem', color: '#15803d', marginTop: 2 }}>{filteredRecords.length} entries</div>
              </div>

              <div style={{ background: '#fffbeb', border: '1px solid #fef3c7', borderRadius: 16, padding: '12px 14px' }}>
                <div style={{ fontSize: '0.68rem', fontWeight: 800, color: '#b45309', textTransform: 'uppercase', marginBottom: 2 }}>Avg Fat / SNF</div>
                <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#78350f' }}>{avgFat}% / {avgSnf}%</div>
                <div style={{ fontSize: '0.7rem', color: '#b45309', marginTop: 2 }}>Avg rate ₹{avgRate}/L</div>
              </div>

              <div style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: 16, padding: '12px 14px' }}>
                <div style={{ fontSize: '0.68rem', fontWeight: 800, color: '#047857', textTransform: 'uppercase', marginBottom: 2 }}>Gross Milk Amt</div>
                <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#064e3b' }}>₹{grossAmount.toFixed(2)}</div>
                <div style={{ fontSize: '0.7rem', color: '#047857', marginTop: 2 }}>Total earnings</div>
              </div>

              <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 16, padding: '12px 14px' }}>
                <div style={{ fontSize: '0.68rem', fontWeight: 800, color: '#b91c1c', textTransform: 'uppercase', marginBottom: 2 }}>Cattle Feed Deductions</div>
                <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#991b1b' }}>- ₹{totalCattleFeedDeductions.toFixed(2)}</div>
                <div style={{ fontSize: '0.7rem', color: '#b91c1c', marginTop: 2 }}>{cattleFeeds.length} purchases</div>
              </div>

              <div style={{ background: '#f0f9ff', border: '1.5px solid #0284c7', borderRadius: 16, padding: '12px 14px' }}>
                <div style={{ fontSize: '0.68rem', fontWeight: 800, color: '#0284c7', textTransform: 'uppercase', marginBottom: 2 }}>Net Payable</div>
                <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0369a1' }}>₹{netPayable.toFixed(2)}</div>
                <div style={{ fontSize: '0.7rem', color: '#0284c7', marginTop: 2 }}>Final payout</div>
              </div>
            </div>

            {/* Navigation Tabs */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #e2e8f0', paddingBottom: 10 }}>
              <div style={{ display: 'flex', gap: 10 }}>
                <button
                  onClick={() => setActiveTab('COLLECTIONS')}
                  style={{
                    padding: '8px 18px',
                    borderRadius: 12,
                    fontSize: '0.85rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                    border: 'none',
                    background: activeTab === 'COLLECTIONS' ? 'linear-gradient(135deg, #059669, #047857)' : '#f1f5f9',
                    color: activeTab === 'COLLECTIONS' ? 'white' : '#64748b',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6
                  }}
                >
                  <Milk size={16} /> Daily Milk Collections ({records.length})
                </button>

                <button
                  onClick={() => setActiveTab('CATTLE_FEED')}
                  style={{
                    padding: '8px 18px',
                    borderRadius: 12,
                    fontSize: '0.85rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                    border: 'none',
                    background: activeTab === 'CATTLE_FEED' ? 'linear-gradient(135deg, #b45309, #92400e)' : '#f1f5f9',
                    color: activeTab === 'CATTLE_FEED' ? 'white' : '#64748b',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6
                  }}
                >
                  <Package size={16} /> Cattle Feed Deductions ({cattleFeeds.length})
                </button>
              </div>

              {activeTab === 'CATTLE_FEED' && (
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => setShowAddFeed(!showAddFeed)}
                  style={{
                    padding: '7px 14px',
                    background: 'linear-gradient(135deg, #b45309, #78350f)',
                    color: 'white',
                    border: 'none',
                    borderRadius: 10,
                    fontWeight: 700,
                    fontSize: '0.8rem',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 5
                  }}
                >
                  {showAddFeed ? 'Cancel' : <><Plus size={14} /> Add Cattle Feed</>}
                </motion.button>
              )}
            </div>

            {/* Cattle Feed Add Form */}
            {activeTab === 'CATTLE_FEED' && showAddFeed && (
              <motion.form
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                onSubmit={handleCreateFeed}
                style={{
                  background: '#fef3c7', borderRadius: 16, border: '1px solid #fde68a',
                  padding: 18, display: 'grid', gridTemplateColumns: '1.2fr 1fr 1fr auto',
                  gap: 12, alignItems: 'flex-end'
                }}
              >
                <div>
                  <label style={{ display: 'block', fontSize: '0.7rem', fontWeight: 800, color: '#b45309', textTransform: 'uppercase', marginBottom: 4 }}>
                    Feed Company / Brand *
                  </label>
                  <input
                    required
                    type="text"
                    placeholder="e.g. Amul Cattle Feed"
                    value={feedForm.company}
                    onChange={e => setFeedForm({ ...feedForm, company: e.target.value })}
                    style={{ width: '100%', padding: '9px 12px', border: '1px solid #fde68a', borderRadius: 8, fontSize: '0.85rem' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.7rem', fontWeight: 800, color: '#b45309', textTransform: 'uppercase', marginBottom: 4 }}>
                    Quantity (Bags) *
                  </label>
                  <input
                    required
                    type="number"
                    step="0.5"
                    min="0.5"
                    placeholder="e.g. 2"
                    value={feedForm.quantity}
                    onChange={e => setFeedForm({ ...feedForm, quantity: e.target.value })}
                    style={{ width: '100%', padding: '9px 12px', border: '1px solid #fde68a', borderRadius: 8, fontSize: '0.85rem' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.7rem', fontWeight: 800, color: '#b45309', textTransform: 'uppercase', marginBottom: 4 }}>
                    Price / Bag (₹) *
                  </label>
                  <input
                    required
                    type="number"
                    step="1"
                    min="1"
                    placeholder="e.g. 750"
                    value={feedForm.unitPrice}
                    onChange={e => setFeedForm({ ...feedForm, unitPrice: e.target.value })}
                    style={{ width: '100%', padding: '9px 12px', border: '1px solid #fde68a', borderRadius: 8, fontSize: '0.85rem' }}
                  />
                </div>

                <motion.button
                  type="submit"
                  whileTap={{ scale: 0.97 }}
                  disabled={feedLoading}
                  style={{
                    padding: '9px 18px', background: '#b45309', color: 'white', border: 'none',
                    borderRadius: 8, fontWeight: 800, fontSize: '0.82rem', cursor: 'pointer', height: '38px'
                  }}
                >
                  {feedLoading ? 'Saving...' : 'Add Feed Entry'}
                </motion.button>
              </motion.form>
            )}

            {/* TAB 1: Milk Collection Table */}
            {activeTab === 'COLLECTIONS' && (
              <div style={{
                background: 'white',
                borderRadius: 16,
                border: '1px solid #e2e8f0',
                maxHeight: '380px',
                overflowY: 'auto',
                boxShadow: 'inset 0 2px 4px rgba(0,0,0,0.02)'
              }}>
                <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0 }}>
                  <thead>
                    <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', position: 'sticky', top: 0, zIndex: 10 }}>
                      {['Date & Time', 'Shift', 'Quantity (L)', 'Fat %', 'SNF %', 'Rate (₹/L)', 'Amount (₹)'].map(h => (
                        <th key={h} style={{ padding: '12px 18px', textAlign: 'left', fontSize: '0.72rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px', background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr>
                        <td colSpan="6" style={{ padding: '40px', textAlign: 'center', color: '#94a3b8', fontSize: '0.88rem' }}>
                          Loading member records...
                        </td>
                      </tr>
                    ) : filteredRecords.length === 0 ? (
                      <tr>
                        <td colSpan="6" style={{ padding: '40px', textAlign: 'center', color: '#94a3b8' }}>
                          <Milk size={32} style={{ marginBottom: 8, opacity: 0.4 }} />
                          <div style={{ fontSize: '0.88rem', fontWeight: 600 }}>No collection records for this member yet.</div>
                        </td>
                      </tr>
                    ) : (
                      filteredRecords.map((r, idx) => {
                        const rowRate = (r.quantity && r.quantity > 0)
                          ? (r.totalPrice || 0) / r.quantity
                          : 0;
                        return (
                          <tr key={r.id || idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                            <td style={{ padding: '12px 18px', borderBottom: '1px solid #f1f5f9' }}>
                              <div style={{ fontWeight: 700, fontSize: '0.85rem', color: '#0f172a' }}>
                                {new Date(r.date).toLocaleDateString('en-IN')}
                              </div>
                              <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: 2 }}>
                                {new Date(r.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </div>
                            </td>
                            <td style={{ padding: '12px 18px', borderBottom: '1px solid #f1f5f9' }}>
                              <span style={{
                                padding: '3px 10px', borderRadius: 99, fontSize: '0.72rem', fontWeight: 700,
                                background: r.shift === 'MORNING' ? '#fef3c7' : '#f3e8ff',
                                color: r.shift === 'MORNING' ? '#b45309' : '#6b21a8'
                              }}>
                                {r.shift === 'MORNING' ? 'Morning' : 'Evening'}
                              </span>
                            </td>
                            <td style={{ padding: '12px 18px', fontWeight: 800, color: '#0284c7', fontSize: '0.88rem', borderBottom: '1px solid #f1f5f9' }}>
                              {(r.quantity || 0).toFixed(2)} L
                            </td>
                            <td style={{ padding: '12px 18px', fontWeight: 700, color: '#d97706', fontSize: '0.85rem', borderBottom: '1px solid #f1f5f9' }}>
                              {(r.fat || 0).toFixed(2)}%
                            </td>
                            <td style={{ padding: '12px 18px', fontWeight: 700, color: '#0284c7', fontSize: '0.85rem', borderBottom: '1px solid #f1f5f9' }}>
                              {(r.snf != null ? r.snf : 8.5).toFixed(2)}%
                            </td>
                            <td style={{ padding: '12px 18px', fontWeight: 700, color: '#7c3aed', fontSize: '0.88rem', borderBottom: '1px solid #f1f5f9' }}>
                              ₹{rowRate.toFixed(2)}/L
                            </td>
                            <td style={{ padding: '12px 18px', fontWeight: 800, color: '#059669', fontSize: '0.92rem', borderBottom: '1px solid #f1f5f9' }}>
                              ₹{(r.totalPrice || 0).toFixed(2)}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {/* TAB 2: Cattle Feed Deductions Table */}
            {activeTab === 'CATTLE_FEED' && (
              <div style={{
                background: 'white',
                borderRadius: 16,
                border: '1px solid #e2e8f0',
                maxHeight: '380px',
                overflowY: 'auto',
                boxShadow: 'inset 0 2px 4px rgba(0,0,0,0.02)'
              }}>
                <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0 }}>
                  <thead>
                    <tr style={{ background: '#fffbeb', borderBottom: '1px solid #fef3c7', position: 'sticky', top: 0, zIndex: 10 }}>
                      {['Date', 'Feed Brand / Company', 'Quantity (Bags)', 'Price / Bag (₹)', 'Deduction Amount (₹)', 'Action'].map(h => (
                        <th key={h} style={{ padding: '12px 18px', textAlign: 'left', fontSize: '0.72rem', fontWeight: 800, color: '#b45309', textTransform: 'uppercase', letterSpacing: '0.5px', background: '#fffbeb', borderBottom: '1px solid #fef3c7' }}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr>
                        <td colSpan="6" style={{ padding: '40px', textAlign: 'center', color: '#94a3b8', fontSize: '0.88rem' }}>
                          Loading cattle feed records...
                        </td>
                      </tr>
                    ) : cattleFeeds.length === 0 ? (
                      <tr>
                        <td colSpan="6" style={{ padding: '40px', textAlign: 'center', color: '#94a3b8' }}>
                          <Package size={32} style={{ marginBottom: 8, opacity: 0.4 }} />
                          <div style={{ fontSize: '0.88rem', fontWeight: 600 }}>No cattle feed purchases recorded for this member.</div>
                        </td>
                      </tr>
                    ) : (
                      cattleFeeds.map((f, idx) => (
                        <tr key={f.id || idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '12px 18px', fontWeight: 700, fontSize: '0.85rem', color: '#0f172a', borderBottom: '1px solid #f1f5f9' }}>
                            {new Date(f.date).toLocaleDateString('en-IN')}
                          </td>
                          <td style={{ padding: '12px 18px', fontWeight: 800, color: '#78350f', fontSize: '0.88rem', borderBottom: '1px solid #f1f5f9' }}>
                            {f.company}
                          </td>
                          <td style={{ padding: '12px 18px', fontWeight: 700, color: '#0369a1', fontSize: '0.88rem', borderBottom: '1px solid #f1f5f9' }}>
                            {f.quantity} Bags
                          </td>
                          <td style={{ padding: '12px 18px', fontWeight: 600, color: '#475569', fontSize: '0.85rem', borderBottom: '1px solid #f1f5f9' }}>
                            ₹{(f.unitPrice || 0).toFixed(2)}
                          </td>
                          <td style={{ padding: '12px 18px', fontWeight: 800, color: '#b91c1c', fontSize: '0.92rem', borderBottom: '1px solid #f1f5f9' }}>
                            - ₹{(f.totalPrice || 0).toFixed(2)}
                          </td>
                          <td style={{ padding: '12px 18px', borderBottom: '1px solid #f1f5f9' }}>
                            <button
                              onClick={() => handleDeleteFeed(f.id)}
                              style={{ padding: '5px 10px', background: '#fee2e2', color: '#dc2626', border: 'none', borderRadius: 8, cursor: 'pointer', fontSize: '0.75rem', fontWeight: 700 }}
                            >
                              <Trash2 size={13} />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

          </div>

          {/* Hidden Print Container */}
          <PrintableVendorStatement
            user={{
              name: vendor?.name,
              userId: vendor?.userId,
              memberId: memberIdStr,
              route: vendor?.route,
              contact: vendor?.contact
            }}
            records={records}
            cattleFeeds={cattleFeeds}
            title={`Milk Collection & Settlement Statement — ${vendor?.name}`}
          />
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
