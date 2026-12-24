import { useState, useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import DashboardLayout from '../Layout/DashboardLayout';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import PendriveImportModal from '../Common/PendriveImportModal';
import MemberRecordsModal from './MemberRecordsModal';
import {
  Milk, Droplets, Sun, Moon, Plus, UserPlus, CheckCircle2,
  AlertCircle, MapPin, Users, Scale, ShieldCheck, HardDrive, Search, X, ChevronDown, FileText
} from 'lucide-react';

const fadeUp = (delay = 0) => ({
  initial: { opacity: 0, y: 20 },
  animate: { opacity: 1, y: 0 },
  transition: { type: 'spring', stiffness: 300, damping: 28, delay },
});

export default function SupervisorDashboard() {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const [vendors, setVendors] = useState([]);
  const [form, setForm] = useState({ vendorId: '', quantity: '', fat: '', snf: '', shift: 'MORNING' });
  const [vendorSearch, setVendorSearch] = useState('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [selectedMember, setSelectedMember] = useState(null);
  const dropdownRef = useRef(null);

  const [message, setMessage] = useState({ text: '', ok: true });
  const [loading, setLoading] = useState(false);
  const [fetchingVendors, setFetchingVendors] = useState(true);
  const [showPendriveModal, setShowPendriveModal] = useState(false);
  
  const [showCreateVendor, setShowCreateVendor] = useState(false);
  const [vendorForm, setVendorForm] = useState({ userId: '', name: '', password: '' });
  const [vendorMsg, setVendorMsg] = useState({ text: '', ok: true });
  const [vendorLoading, setVendorLoading] = useState(false);
  const [assignedRoutes, setAssignedRoutes] = useState([]);

  const loadVendors = async () => {
    setFetchingVendors(true);
    try {
      const [vendRes, routeRes] = await Promise.all([
        api.get('/vendors'),
        api.get('/routes').catch(() => ({ data: [] }))
      ]);
      const vData = vendRes.data;
      setVendors(Array.isArray(vData) ? vData : []);

      const allRoutes = Array.isArray(routeRes.data) ? routeRes.data : [];
      if (user?.role === 'SUPERVISOR') {
        const myR = allRoutes.filter(r => r.supervisorId === user?.id || r.supervisor?.id === user?.id || r.supervisor?.userId === user?.userId);
        setAssignedRoutes(myR);
      } else {
        setAssignedRoutes(allRoutes);
      }
    } catch (err) {
      console.error('Failed to load vendors:', err);
      setVendors([]);
    } finally {
      setFetchingVendors(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(loadVendors, 0);
    return () => clearTimeout(timer);
  }, [pathname]); // eslint-disable-line

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleCreateVendor = async (e) => {
    e.preventDefault();
    setVendorLoading(true);
    setVendorMsg({ text: '', ok: true });
    try {
      await api.post('/vendors', { ...vendorForm, role: 'VENDOR' });
      setVendorMsg({ text: 'Vendor created successfully!', ok: true });
      setVendorForm({ userId: '', name: '', password: '' });
      setShowCreateVendor(false);
      loadVendors();
    } catch (err) {
      setVendorMsg({ text: err.response?.data?.message || 'Failed to create vendor', ok: false });
    } finally {
      setVendorLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setMessage({ text: '', ok: true });

    let selectedVendorId = form.vendorId;
    if (!selectedVendorId && vendorSearch) {
      const match = vendors.find(v =>
        v.name?.toLowerCase().trim() === vendorSearch.toLowerCase().trim() ||
        (v.memberId && v.memberId.toString().toLowerCase().trim() === vendorSearch.toLowerCase().trim()) ||
        v.userId?.toLowerCase().trim() === vendorSearch.toLowerCase().trim()
      );
      if (match) {
        selectedVendorId = match.id;
        setForm(prev => ({ ...prev, vendorId: match.id }));
      }
    }

    if (!selectedVendorId) {
      setMessage({ text: 'Please select a valid vendor by entering their name', ok: false });
      setLoading(false);
      return;
    }

    try {
      const res = await api.post('/records', {
        vendorId: selectedVendorId,
        quantity: parseFloat(form.quantity),
        fat: parseFloat(form.fat),
        snf: parseFloat(form.snf) || 8.5,
        shift: form.shift,
      });

      setMessage({ text: `Record submitted successfully! Total: ₹${res.data.totalPrice?.toFixed(2)}`, ok: true });
      setForm({ vendorId: '', quantity: '', fat: '', snf: '', shift: 'MORNING' });
      setVendorSearch('');
      setIsDropdownOpen(false);
    } catch (err) {
      setMessage({ text: err.response?.data?.message || 'Network error submitting record', ok: false });
    } finally {
      setLoading(false);
    }
  };

  const filteredVendors = vendors.filter(v => {
    if (!vendorSearch || form.vendorId) return true;
    const q = vendorSearch.toLowerCase().trim();
    return (
      v.name?.toLowerCase().includes(q) ||
      (v.memberId && v.memberId.toString().toLowerCase().includes(q)) ||
      v.userId?.toLowerCase().includes(q)
    );
  });

  return (
    <DashboardLayout title={user?.role === 'ADMIN' ? 'Milk collection entry' : 'Collection desk'}>
      <div className="two-col-grid" style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1.2fr) minmax(0,0.8fr)', gap: 24 }}>

        {/* Entry Form Card */}
        <motion.div
          {...fadeUp(0)}
          style={{
            background: '#ffffff',
            borderRadius: 20,
            border: '1px solid #e2e8f0',
            boxShadow: '0 4px 20px -5px rgba(0,0,0,0.05)',
            overflow: 'hidden',
          }}
        >
          <div style={{
            padding: '22px 26px',
            borderBottom: '1px solid rgba(255,255,255,0.1)',
            background: 'linear-gradient(135deg, #064e3b, #022c22)',
            color: 'white',
            display: 'flex',
            alignItems: 'center',
            justify: 'space-between',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <div style={{
                width: 44, height: 44, borderRadius: 14,
                background: 'rgba(16,185,129,0.2)', color: '#34d399',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <Milk size={24} />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: '#ffffff' }}>
                  Daily Collection Entry
                </h3>
                <p style={{ margin: '3px 0 0', fontSize: '0.78rem', color: '#a7f3d0' }}>
                  Record milk volume, fat %, SNF and shift rate calculations
                </p>
              </div>
            </div>

            <motion.button
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => setShowPendriveModal(true)}
              style={{
                padding: '9px 16px',
                background: 'linear-gradient(135deg, #0284c7, #0369a1)',
                color: 'white',
                border: 'none',
                borderRadius: 12,
                fontWeight: 800,
                fontSize: '0.8rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                boxShadow: '0 4px 12px rgba(0,0,0,0.2)',
              }}
            >
              <HardDrive size={16} /> USB Pendrive Import
            </motion.button>
          </div>

          <div style={{ padding: 26 }}>
            {message.text && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                style={{
                  marginBottom: 18, padding: '12px 16px', borderRadius: 12,
                  background: message.ok ? '#ecfdf5' : '#fef2f2',
                  color: message.ok ? '#047857' : '#b91c1c',
                  fontSize: '0.875rem', fontWeight: 600,
                  border: `1px solid ${message.ok ? '#a7f3d0' : '#fecaca'}`,
                  display: 'flex', alignItems: 'center', gap: 10,
                }}
              >
                {message.ok ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
                <span>{message.text}</span>
              </motion.div>
            )}

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#059669', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 8 }}>
                  Select Vendor (Enter Name or Member ID)
                </label>
                <div ref={dropdownRef} style={{ position: 'relative' }}>
                  <div className="form-input-wrapper">
                    <input
                      type="text"
                      required
                      placeholder="Type vendor name..."
                      value={vendorSearch}
                      onFocus={() => setIsDropdownOpen(true)}
                      onChange={(e) => {
                        const val = e.target.value;
                        setVendorSearch(val);
                        setIsDropdownOpen(true);
                        const selected = vendors.find(v => v.id === form.vendorId);
                        if (selected && selected.name !== val) {
                          setForm(prev => ({ ...prev, vendorId: '' }));
                        }
                      }}
                      className="form-input form-input-with-icon"
                      style={{ paddingRight: vendorSearch ? 36 : 14, fontWeight: form.vendorId ? 700 : 400 }}
                    />
                    <Search className="form-input-icon" size={18} />
                    {vendorSearch ? (
                      <button
                        type="button"
                        onClick={() => {
                          setVendorSearch('');
                          setForm(prev => ({ ...prev, vendorId: '' }));
                          setIsDropdownOpen(true);
                        }}
                        style={{
                          position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)',
                          background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8',
                          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 2
                        }}
                      >
                        <X size={16} />
                      </button>
                    ) : (
                      <ChevronDown
                        size={16}
                        onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                        style={{
                          position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)',
                          cursor: 'pointer', color: '#94a3b8'
                        }}
                      />
                    )}
                  </div>

                  {/* Dropdown Options List showing Member ID and Name */}
                  {isDropdownOpen && (
                    <div
                      style={{
                        position: 'absolute', top: '100%', left: 0, right: 0, marginTop: 6,
                        maxHeight: 240, overflowY: 'auto', background: '#ffffff',
                        borderRadius: 12, border: '1.5px solid #10b981',
                        boxShadow: '0 12px 30px -5px rgba(0,0,0,0.15)', zIndex: 100,
                      }}
                    >
                      {filteredVendors.length === 0 ? (
                        <div style={{ padding: '14px 16px', color: '#94a3b8', fontSize: '0.85rem', textAlign: 'center' }}>
                          No vendor matching "{vendorSearch}"
                        </div>
                      ) : (
                        filteredVendors.map(v => {
                          const isSelected = form.vendorId === v.id;
                          const memberIdStr = v.memberId || v.userId;
                          return (
                            <div
                              key={v.id}
                              onClick={() => {
                                setForm(prev => ({ ...prev, vendorId: v.id }));
                                setVendorSearch(`${v.name} (Member ID: ${memberIdStr})`);
                                setIsDropdownOpen(false);
                              }}
                              style={{
                                padding: '10px 14px',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                background: isSelected ? '#ecfdf5' : '#ffffff',
                                borderBottom: '1px solid #f1f5f9',
                                transition: 'background 0.15s ease',
                              }}
                              onMouseEnter={(e) => { if (!isSelected) e.currentTarget.style.background = '#f8fafc'; }}
                              onMouseLeave={(e) => { if (!isSelected) e.currentTarget.style.background = '#ffffff'; }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <div style={{
                                  width: 32, height: 32, borderRadius: '50%',
                                  background: isSelected ? '#059669' : 'linear-gradient(135deg, #10b981, #059669)',
                                  color: 'white', fontWeight: 800, fontSize: '0.8rem',
                                  display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                                }}>
                                  {v.name?.charAt(0)?.toUpperCase()}
                                </div>
                                <div>
                                  <div style={{ fontWeight: 700, fontSize: '0.875rem', color: '#0f172a' }}>
                                    {v.name}
                                  </div>
                                  <div style={{ fontSize: '0.75rem', color: '#059669', fontWeight: 600 }}>
                                    Member ID: <span style={{ background: '#dcfce7', padding: '1px 6px', borderRadius: 4, color: '#166534', fontWeight: 700 }}>{memberIdStr}</span>
                                  </div>
                                </div>
                              </div>
                              {v.route?.name && (
                                <span style={{ fontSize: '0.72rem', background: '#f1f5f9', color: '#475569', padding: '2px 8px', borderRadius: 6, fontWeight: 600 }}>
                                  {v.route.name}
                                </span>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#059669', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 8 }}>
                    Quantity (Liters)
                  </label>
                  <div className="form-input-wrapper">
                    <input
                      required
                      type="number"
                      step="0.1"
                      min="0.1"
                      placeholder="e.g. 15.5"
                      value={form.quantity}
                      onChange={e => setForm({...form, quantity: e.target.value})}
                      className="form-input form-input-with-icon"
                    />
                    <Droplets className="form-input-icon" size={18} />
                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#059669', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 8 }}>
                    Fat %
                  </label>
                  <div className="form-input-wrapper">
                    <input
                      required
                      type="number"
                      step="0.1"
                      min="0.1"
                      placeholder="e.g. 4.2"
                      value={form.fat}
                      onChange={e => setForm({...form, fat: e.target.value})}
                      className="form-input form-input-with-icon"
                    />
                    <Scale className="form-input-icon" size={18} />
                  </div>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#059669', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 8 }}>
                    SNF % (optional)
                  </label>
                  <div className="form-input-wrapper">
                    <input
                      type="number"
                      step="0.1"
                      placeholder="8.5"
                      value={form.snf}
                      onChange={e => setForm({...form, snf: e.target.value})}
                      className="form-input form-input-with-icon"
                    />
                    <Scale className="form-input-icon" size={18} />
                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#059669', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 8 }}>
                    Shift
                  </label>
                  <div className="form-input-wrapper">
                    <select
                      value={form.shift}
                      onChange={e => setForm({...form, shift: e.target.value})}
                      className="form-input form-input-with-icon"
                      style={{ cursor: 'pointer', appearance: 'auto' }}
                    >
                      <option value="MORNING">Morning Shift</option>
                      <option value="EVENING">Evening Shift</option>
                    </select>
                    {form.shift === 'MORNING' ? <Sun className="form-input-icon" size={18} /> : <Moon className="form-input-icon" size={18} />}
                  </div>
                </div>
              </div>

              <motion.button
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.98 }}
                type="submit"
                disabled={loading}
                className="btn-primary"
                style={{ marginTop: 8, padding: '14px', fontSize: '0.95rem' }}
              >
                {loading ? 'Submitting Record...' : (
                  <>
                    <Plus size={18} /> Submit Collection Record
                  </>
                )}
              </motion.button>
            </form>
          </div>
        </motion.div>

        {/* Vendors List Side Card */}
        <motion.div
          {...fadeUp(0.1)}
          style={{
            background: '#ffffff',
            borderRadius: 20,
            border: '1px solid #e2e8f0',
            boxShadow: '0 4px 20px -5px rgba(0,0,0,0.05)',
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <div style={{ padding: '20px 24px', borderBottom: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: '#0f172a' }}>
                Vendor Roster
              </h3>
              <p style={{ margin: '3px 0 0', fontSize: '0.78rem', color: '#64748b' }}>
                {vendors.length} vendors registered
              </p>
            </div>
            <span className="badge-pill" style={{ background: assignedRoutes.length > 0 ? '#ecfdf5' : '#fef2f2', color: assignedRoutes.length > 0 ? '#047857' : '#b91c1c', border: `1px solid ${assignedRoutes.length > 0 ? '#a7f3d0' : '#fecaca'}` }}>
              <MapPin size={12} /> {assignedRoutes.length > 0 ? `Assigned: ${assignedRoutes.map(r => r.name).join(', ')}` : 'No Route Assigned'}
            </span>
          </div>

          <div style={{ padding: '16px 20px', flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
            {fetchingVendors ? (
              <div style={{ padding: '40px 0', textAlign: 'center', color: '#94a3b8', fontSize: '0.85rem' }}>
                Loading vendors...
              </div>
            ) : vendors.length === 0 ? (
              <div style={{ padding: '40px 0', textAlign: 'center', color: '#94a3b8' }}>
                <Users size={32} style={{ marginBottom: 8, opacity: 0.5 }} />
                <div>No vendors found. Create one below!</div>
              </div>
            ) : vendors.map((v, i) => {
              const isSelected = form.vendorId === v.id;
              const memberIdStr = v.memberId || v.userId;
              return (
                <motion.div
                  key={v.id}
                  initial={{ opacity: 0, x: 16 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.03 }}
                  onClick={() => {
                    setForm(prev => ({ ...prev, vendorId: v.id }));
                    setVendorSearch(`${v.name} (Member ID: ${memberIdStr})`);
                    setIsDropdownOpen(false);
                  }}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px',
                    background: isSelected ? '#ecfdf5' : '#f8fafc',
                    borderRadius: 12,
                    border: isSelected ? '2px solid #10b981' : '1px solid #e2e8f0',
                    cursor: 'pointer',
                    boxShadow: isSelected ? '0 4px 12px rgba(16, 185, 129, 0.15)' : 'none',
                    transition: 'all 0.15s ease'
                  }}
                >
                  <div style={{
                    width: 36, height: 36, borderRadius: '50%',
                    background: 'linear-gradient(135deg, #10b981, #059669)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    color: 'white', fontWeight: 800, fontSize: '0.85rem', flexShrink: 0,
                  }}>
                    {v.name?.charAt(0)?.toUpperCase()}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: '0.875rem', color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {v.name}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: '#059669', fontWeight: 600 }}>
                      Member ID: <span style={{ fontWeight: 700, color: '#047857' }}>{memberIdStr}</span>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <motion.button
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedMember(v);
                      }}
                      title="View individual member records & statement"
                      style={{
                        padding: '5px 9px',
                        background: '#ecfdf5',
                        color: '#047857',
                        border: '1px solid #a7f3d0',
                        borderRadius: 8,
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 4
                      }}
                    >
                      <FileText size={12} /> Records
                    </motion.button>
                    <span className="badge-pill" style={{ background: isSelected ? '#10b981' : '#d1fae5', color: isSelected ? '#ffffff' : '#065f46', fontSize: '0.68rem', fontWeight: 700 }}>
                      {isSelected ? 'Selected' : 'Active'}
                    </span>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </motion.div>

      </div>

      {/* Quick Add Vendor Panel */}
      <motion.div {...fadeUp(0.2)} style={{ marginTop: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <div style={{ fontSize: '1rem', fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 8 }}>
            <UserPlus size={18} color="#059669" /> Create New Vendor Profile
          </div>
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => setShowCreateVendor(!showCreateVendor)}
            style={{
              background: showCreateVendor ? '#fee2e2' : 'linear-gradient(135deg, #10b981, #059669)',
              color: showCreateVendor ? '#b91c1c' : 'white',
              border: 'none', borderRadius: 10, padding: '8px 18px',
              fontSize: '0.85rem', fontWeight: 700, cursor: 'pointer',
              display: 'flex', alignItems: 'center', gap: 6,
            }}
          >
            {showCreateVendor ? 'Cancel' : <><Plus size={16} /> Add Vendor</>}
          </motion.button>
        </div>

        {vendorMsg.text && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            style={{
              padding: '10px 16px', borderRadius: 10, marginBottom: 14,
              fontWeight: 600, fontSize: '0.875rem',
              background: vendorMsg.ok ? '#ecfdf5' : '#fef2f2',
              color: vendorMsg.ok ? '#047857' : '#b91c1c',
              border: `1px solid ${vendorMsg.ok ? '#a7f3d0' : '#fecaca'}`,
            }}
          >
            {vendorMsg.text}
          </motion.div>
        )}

        {showCreateVendor && (
          <motion.form
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            onSubmit={handleCreateVendor}
            style={{
              background: '#ffffff', borderRadius: 16, border: '1px solid #e2e8f0',
              padding: 22, display: 'grid', gridTemplateColumns: '1fr 1fr 1fr auto',
              gap: 14, alignItems: 'flex-end', boxShadow: '0 4px 16px rgba(0,0,0,0.04)',
            }}
          >
            <div>
              <label style={{ display: 'block', fontSize: '0.7rem', fontWeight: 700, color: '#059669', textTransform: 'uppercase', marginBottom: 6 }}>
                User ID
              </label>
              <input
                required
                type="text"
                placeholder="e.g. vnd003"
                value={vendorForm.userId}
                onChange={e => setVendorForm({ ...vendorForm, userId: e.target.value })}
                className="form-input"
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.7rem', fontWeight: 700, color: '#059669', textTransform: 'uppercase', marginBottom: 6 }}>
                Full Name
              </label>
              <input
                required
                type="text"
                placeholder="Jane Doe"
                value={vendorForm.name}
                onChange={e => setVendorForm({ ...vendorForm, name: e.target.value })}
                className="form-input"
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.7rem', fontWeight: 700, color: '#059669', textTransform: 'uppercase', marginBottom: 6 }}>
                Password
              </label>
              <input
                required
                type="password"
                placeholder="Min 6 characters"
                value={vendorForm.password}
                onChange={e => setVendorForm({ ...vendorForm, password: e.target.value })}
                className="form-input"
              />
            </div>
            <motion.button
              type="submit"
              whileTap={{ scale: 0.97 }}
              disabled={vendorLoading}
              className="btn-primary"
              style={{ height: '44px' }}
            >
              {vendorLoading ? 'Creating...' : 'Create Vendor'}
            </motion.button>
          </motion.form>
        )}
      </motion.div>

      {/* USB Pendrive Import Modal */}
      <PendriveImportModal
        isOpen={showPendriveModal}
        onClose={() => setShowPendriveModal(false)}
        onImportSuccess={() => {
          setMessage({ text: 'Records successfully imported from USB Pendrive!', ok: true });
          loadVendors();
        }}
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
