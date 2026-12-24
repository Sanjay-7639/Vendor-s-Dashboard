import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import api from '../../services/api';
import DashboardLayout from '../Layout/DashboardLayout';
import MemberRecordsModal from '../Supervisor/MemberRecordsModal';
import {
  Package, Users, Search, Filter, Plus, Trash2, Printer,
  FileText, Calendar, DollarSign, ShoppingBag, Navigation, MapPin, RefreshCw,
  AlertCircle, CheckCircle2, X, ChevronDown, UserCheck
} from 'lucide-react';

export default function AdminCattleFeed() {
  const [feeds, setFeeds] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [routes, setRoutes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedRoute, setSelectedRoute] = useState('ALL');
  const [selectedCompany, setSelectedCompany] = useState('ALL');

  // Modal State for viewing individual member's records
  const [selectedMember, setSelectedMember] = useState(null);

  // Add Feed Modal State
  const [showAddModal, setShowAddModal] = useState(false);
  const [vendorSearch, setVendorSearch] = useState('');
  const [isVendorDropdownOpen, setIsVendorDropdownOpen] = useState(false);
  const [addForm, setAddForm] = useState({
    vendorId: '',
    company: '',
    quantity: '',
    unitPrice: '',
    notes: '',
    date: new Date().toISOString().split('T')[0]
  });
  const [addLoading, setAddLoading] = useState(false);
  const [toastMsg, setToastMsg] = useState({ text: '', ok: true });

  const loadData = async () => {
    setLoading(true);
    try {
      const [feedRes, vendorRes, routeRes] = await Promise.all([
        api.get('/cattle-feed'),
        api.get('/vendors'),
        api.get('/routes')
      ]);
      setFeeds(Array.isArray(feedRes.data) ? feedRes.data : []);
      setVendors(Array.isArray(vendorRes.data) ? vendorRes.data : []);
      setRoutes(Array.isArray(routeRes.data) ? routeRes.data : []);
    } catch (err) {
      console.error('Error loading cattle feed data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(loadData, 0);
    return () => clearTimeout(timer);
  }, []);

  const showToast = (text, ok = true) => {
    setToastMsg({ text, ok });
    setTimeout(() => setToastMsg({ text: '', ok: true }), 4000);
  };

  const handleAddFeed = async (e) => {
    e.preventDefault();
    if (!addForm.vendorId) {
      showToast('Please select a vendor from the list', false);
      return;
    }
    setAddLoading(true);
    try {
      await api.post('/cattle-feed', {
        vendorId: addForm.vendorId,
        company: addForm.company,
        quantity: parseFloat(addForm.quantity),
        unitPrice: parseFloat(addForm.unitPrice),
        notes: addForm.notes,
        date: addForm.date
      });
      showToast('✅ Cattle Feed entry created successfully!');
      setAddForm({ vendorId: '', company: '', quantity: '', unitPrice: '', notes: '', date: new Date().toISOString().split('T')[0] });
      setVendorSearch('');
      setShowAddModal(false);
      loadData();
    } catch (err) {
      showToast(err.response?.data?.message || 'Error creating cattle feed entry', false);
    } finally {
      setAddLoading(false);
    }
  };

  const handleDeleteFeed = async (id, vendorName, company) => {
    if (!window.confirm(`Are you sure you want to delete cattle feed entry for ${vendorName} (${company})?`)) return;
    try {
      await api.delete(`/cattle-feed/${id}`);
      showToast(`Deleted cattle feed record for ${vendorName}`);
      loadData();
    } catch {
      showToast('Error deleting cattle feed entry', false);
    }
  };

  // Companies / Brands list for dropdown
  const uniqueCompanies = Array.from(new Set(feeds.map(f => f.company).filter(Boolean)));

  // Filtered feeds list
  const filteredFeeds = feeds.filter(f => {
    const vName = f.vendor?.name || '';
    const vMemberId = f.vendor?.memberId || f.vendor?.userId || '';
    const vCode = f.vendor?.userId || '';
    const company = f.company || '';
    const notes = f.notes || '';

    const matchesSearch =
      vName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      vMemberId.toLowerCase().includes(searchTerm.toLowerCase()) ||
      vCode.toLowerCase().includes(searchTerm.toLowerCase()) ||
      company.toLowerCase().includes(searchTerm.toLowerCase()) ||
      notes.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesRoute = selectedRoute === 'ALL' || f.vendor?.route?.id === selectedRoute || f.vendor?.route?.name === selectedRoute;
    const matchesCompany = selectedCompany === 'ALL' || f.company === selectedCompany;

    return matchesSearch && matchesRoute && matchesCompany;
  });

  // Calculate summary stats
  const totalBags = filteredFeeds.reduce((acc, f) => acc + (f.quantity || 0), 0);
  const totalDeductions = filteredFeeds.reduce((acc, f) => acc + (f.totalPrice || 0), 0);
  const uniqueVendorsCount = new Set(filteredFeeds.map(f => f.vendorId)).size;

  // Filter vendors for add modal
  const filteredModalVendors = vendors.filter(v => {
    const search = vendorSearch.toLowerCase();
    const name = (v.name || '').toLowerCase();
    const memberId = (v.memberId || v.userId || '').toLowerCase();
    const code = (v.userId || '').toLowerCase();
    return name.includes(search) || memberId.includes(search) || code.includes(search);
  });

  return (
    <DashboardLayout title="Cattle Feed Tracking & Distribution">
      {/* Toast Notification */}
      <AnimatePresence>
        {toastMsg.text && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            style={{
              position: 'fixed', top: 20, right: 20, zIndex: 1000,
              background: toastMsg.ok ? '#047857' : '#b91c1c', color: 'white',
              padding: '12px 20px', borderRadius: 12, fontWeight: 700,
              boxShadow: '0 10px 25px rgba(0,0,0,0.2)', display: 'flex', alignItems: 'center', gap: 10
            }}
          >
            {toastMsg.ok ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
            <span>{toastMsg.text}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Container */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
        
        {/* Top Action Bar & Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.4rem', fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 10 }}>
              <Package size={26} color="#059669" /> Cattle Feed Load & Vendor Tracker
            </h2>
            <p style={{ margin: '4px 0 0', fontSize: '0.85rem', color: '#64748b' }}>
              Full audit trail of cattle feed distribution, inventory load, and vendor salary deductions.
            </p>
          </div>

          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={loadData}
              style={{
                padding: '10px 16px', background: '#ffffff', border: '1px solid #cbd5e1',
                borderRadius: 12, fontWeight: 700, fontSize: '0.85rem', color: '#475569',
                cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6,
                boxShadow: '0 2px 6px rgba(0,0,0,0.04)'
              }}
            >
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} /> Refresh Data
            </motion.button>

            <motion.button
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => setShowAddModal(true)}
              style={{
                padding: '10px 20px', background: 'linear-gradient(135deg, #059669, #047857)',
                color: 'white', border: 'none', borderRadius: 12, fontWeight: 800,
                fontSize: '0.88rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8,
                boxShadow: '0 4px 14px rgba(5, 150, 105, 0.35)'
              }}
            >
              <Plus size={18} /> Record Cattle Feed Purchase
            </motion.button>
          </div>
        </div>

        {/* Analytics Summary Cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 190px), 1fr))', gap: 16 }}>
          <div style={{ background: '#ffffff', borderRadius: 20, padding: 20, border: '1px solid #e2e8f0', boxShadow: '0 4px 16px rgba(0,0,0,0.03)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#059669', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Total Feed Load Sold</span>
              <div style={{ width: 36, height: 36, borderRadius: 10, background: '#ecfdf5', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#059669' }}>
                <ShoppingBag size={20} />
              </div>
            </div>
            <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#064e3b' }}>{totalBags.toFixed(1)} Bags</div>
            <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: 4 }}>Across {filteredFeeds.length} purchase transactions</div>
          </div>

          <div style={{ background: '#ffffff', borderRadius: 20, padding: 20, border: '1px solid #e2e8f0', boxShadow: '0 4px 16px rgba(0,0,0,0.03)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#b91c1c', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Total Deductions</span>
              <div style={{ width: 36, height: 36, borderRadius: 10, background: '#fef2f2', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#dc2626' }}>
                <DollarSign size={20} />
              </div>
            </div>
            <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#991b1b' }}>₹{totalDeductions.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
            <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: 4 }}>Deducted from member milk statements</div>
          </div>

          <div style={{ background: '#ffffff', borderRadius: 20, padding: 20, border: '1px solid #e2e8f0', boxShadow: '0 4px 16px rgba(0,0,0,0.03)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#0284c7', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Vendors Tracked</span>
              <div style={{ width: 36, height: 36, borderRadius: 10, background: '#f0f9ff', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#0284c7' }}>
                <Users size={20} />
              </div>
            </div>
            <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#0369a1' }}>{uniqueVendorsCount} Members</div>
            <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: 4 }}>Active feed buyers</div>
          </div>

          <div style={{ background: '#ffffff', borderRadius: 20, padding: 20, border: '1px solid #e2e8f0', boxShadow: '0 4px 16px rgba(0,0,0,0.03)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#d97706', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Feed Brands / Companies</span>
              <div style={{ width: 36, height: 36, borderRadius: 10, background: '#fffbeb', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#d97706' }}>
                <Package size={20} />
              </div>
            </div>
            <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#78350f' }}>{uniqueCompanies.length} Brands</div>
            <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: 4 }}>{uniqueCompanies.join(', ') || 'No brands yet'}</div>
          </div>
        </div>

        {/* Filter Controls & Search */}
        <div style={{ background: '#ffffff', borderRadius: 20, padding: 18, border: '1px solid #e2e8f0', display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap', boxShadow: '0 4px 16px rgba(0,0,0,0.02)' }}>
          {/* Search Box */}
          <div style={{ flex: 1, minWidth: 260, position: 'relative' }}>
            <Search size={18} style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
            <input
              type="text"
              placeholder="Search by Vendor Name, Member ID, Route, Feed Company..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="form-input"
              style={{ paddingLeft: 42, background: '#f8fafc' }}
            />
          </div>

          {/* Route Filter */}
          <div style={{ minWidth: 200, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Navigation size={18} color="#059669" />
            <select
              value={selectedRoute}
              onChange={e => setSelectedRoute(e.target.value)}
              className="form-input"
              style={{ cursor: 'pointer', background: '#f8fafc' }}
            >
              <option value="ALL">All Collection Routes</option>
              {routes.map(r => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </select>
          </div>

          {/* Company Filter */}
          <div style={{ minWidth: 200, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Package size={18} color="#d97706" />
            <select
              value={selectedCompany}
              onChange={e => setSelectedCompany(e.target.value)}
              className="form-input"
              style={{ cursor: 'pointer', background: '#f8fafc' }}
            >
              <option value="ALL">All Feed Companies / Brands</option>
              {uniqueCompanies.map(c => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Cattle Feed Load & Vendor Distribution Table */}
        <div style={{ background: '#ffffff', borderRadius: 20, border: '1px solid #e2e8f0', overflow: 'hidden', boxShadow: '0 4px 20px rgba(0,0,0,0.03)' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: '#f8fafc', borderBottom: '1.5px solid #e2e8f0' }}>
                <th style={{ padding: '14px 20px', textAlign: 'left', fontSize: '0.74rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>Purchase Date</th>
                <th style={{ padding: '14px 20px', textAlign: 'left', fontSize: '0.74rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>Vendor / Member</th>
                <th style={{ padding: '14px 20px', textAlign: 'left', fontSize: '0.74rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>Route</th>
                <th style={{ padding: '14px 20px', textAlign: 'left', fontSize: '0.74rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>Feed Brand / Company</th>
                <th style={{ padding: '14px 20px', textAlign: 'center', fontSize: '0.74rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>Quantity</th>
                <th style={{ padding: '14px 20px', textAlign: 'right', fontSize: '0.74rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>Unit Price (₹)</th>
                <th style={{ padding: '14px 20px', textAlign: 'right', fontSize: '0.74rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>Total Deduction (₹)</th>
                <th style={{ padding: '14px 20px', textAlign: 'center', fontSize: '0.74rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="8" style={{ padding: 40, textAlign: 'center', color: '#94a3b8' }}>
                    Loading cattle feed tracking records...
                  </td>
                </tr>
              ) : filteredFeeds.length === 0 ? (
                <tr>
                  <td colSpan="8" style={{ padding: 50, textAlign: 'center', color: '#94a3b8' }}>
                    <Package size={36} style={{ marginBottom: 10, opacity: 0.4 }} />
                    <div style={{ fontSize: '0.95rem', fontWeight: 700 }}>No cattle feed purchases recorded matching your filter.</div>
                  </td>
                </tr>
              ) : (
                filteredFeeds.map((feed) => {
                  const vendor = feed.vendor || {};
                  const memberIdStr = vendor.memberId || vendor.userId || 'N/A';
                  return (
                    <tr key={feed.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '14px 20px' }}>
                        <div style={{ fontWeight: 700, fontSize: '0.85rem', color: '#0f172a' }}>
                          {new Date(feed.date).toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric' })}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: 2 }}>
                          {new Date(feed.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </td>

                      <td style={{ padding: '14px 20px' }}>
                        <div style={{ fontWeight: 800, fontSize: '0.9rem', color: '#0f172a', display: 'flex', alignItems: 'center', gap: 8 }}>
                          {vendor.name || 'Unknown Vendor'}
                          <span style={{ background: '#ecfdf5', color: '#047857', padding: '2px 8px', borderRadius: 99, fontSize: '0.72rem', fontWeight: 800 }}>
                            ID: {memberIdStr}
                          </span>
                        </div>
                        <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 2 }}>
                          Code: {vendor.userId}
                        </div>
                      </td>

                      <td style={{ padding: '14px 20px' }}>
                        <span style={{ background: '#f0f9ff', color: '#0284c7', padding: '4px 12px', borderRadius: 99, fontSize: '0.78rem', fontWeight: 700 }}>
                          {vendor.route?.name || 'Unassigned Route'}
                        </span>
                      </td>

                      <td style={{ padding: '14px 20px' }}>
                        <div style={{ fontWeight: 800, color: '#78350f', fontSize: '0.88rem' }}>
                          {feed.company}
                        </div>
                        {feed.notes && (
                          <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: 2 }}>
                            Note: {feed.notes}
                          </div>
                        )}
                      </td>

                      <td style={{ padding: '14px 20px', textAlign: 'center' }}>
                        <span style={{ background: '#fffbeb', color: '#b45309', padding: '4px 12px', borderRadius: 99, fontSize: '0.85rem', fontWeight: 800 }}>
                          {feed.quantity} Bags
                        </span>
                      </td>

                      <td style={{ padding: '14px 20px', textAlign: 'right', fontWeight: 700, color: '#475569', fontSize: '0.88rem' }}>
                        ₹{(feed.unitPrice || 0).toFixed(2)}
                      </td>

                      <td style={{ padding: '14px 20px', textAlign: 'right', fontWeight: 800, color: '#b91c1c', fontSize: '0.95rem' }}>
                        - ₹{(feed.totalPrice || 0).toFixed(2)}
                      </td>

                      <td style={{ padding: '14px 20px', textAlign: 'center' }}>
                        <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
                          <motion.button
                            whileHover={{ scale: 1.05 }}
                            whileTap={{ scale: 0.95 }}
                            onClick={() => setSelectedMember(vendor)}
                            style={{
                              padding: '6px 12px', background: '#ecfdf5', color: '#047857',
                              border: '1px solid #a7f3d0', borderRadius: 8, fontSize: '0.75rem',
                              fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4
                            }}
                            title="View member statement & full history"
                          >
                            <FileText size={14} /> Member Statement
                          </motion.button>

                          <motion.button
                            whileHover={{ scale: 1.05 }}
                            whileTap={{ scale: 0.95 }}
                            onClick={() => handleDeleteFeed(feed.id, vendor.name, feed.company)}
                            style={{
                              padding: '6px 10px', background: '#fee2e2', color: '#dc2626',
                              border: 'none', borderRadius: 8, cursor: 'pointer'
                            }}
                            title="Delete entry"
                          >
                            <Trash2 size={14} />
                          </motion.button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

      </div>

      {/* Add Cattle Feed Purchase Modal for Admin */}
      <AnimatePresence>
        {showAddModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowAddModal(false)}
            style={{
              position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.65)',
              backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center',
              justifyContent: 'center', zIndex: 500, padding: 20
            }}
          >
            <motion.div
              initial={{ scale: 0.92, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.92, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              style={{
                background: '#ffffff', borderRadius: 24, width: '100%', maxWidth: 540,
                padding: 28, boxShadow: '0 25px 60px -15px rgba(0,0,0,0.3)', border: '1px solid #dcfce7'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
                <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 10 }}>
                  <Package size={22} color="#059669" /> Issue Cattle Feed to Vendor
                </h3>
                <button onClick={() => setShowAddModal(false)} style={{ background: '#f1f5f9', border: 'none', borderRadius: 10, width: 32, height: 32, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleAddFeed} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                
                {/* Vendor Selector Search */}
                <div style={{ position: 'relative' }}>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: '#059669', textTransform: 'uppercase', marginBottom: 6 }}>
                    Select Vendor / Member *
                  </label>
                  <div className="form-input-wrapper" onClick={() => setIsVendorDropdownOpen(true)}>
                    <input
                      required
                      type="text"
                      placeholder="Search member by Name or Member ID..."
                      value={vendorSearch}
                      onChange={e => {
                        setVendorSearch(e.target.value);
                        setIsVendorDropdownOpen(true);
                      }}
                      className="form-input"
                    />
                    <ChevronDown size={18} style={{ position: 'absolute', right: 14, color: '#94a3b8', pointerEvents: 'none' }} />
                  </div>

                  {isVendorDropdownOpen && (
                    <div style={{
                      position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 10,
                      background: 'white', borderRadius: 12, border: '1px solid #cbd5e1',
                      maxHeight: 180, overflowY: 'auto', boxShadow: '0 10px 25px rgba(0,0,0,0.1)', marginTop: 4
                    }}>
                      {filteredModalVendors.length === 0 ? (
                        <div style={{ padding: 12, fontSize: '0.85rem', color: '#94a3b8', textAlign: 'center' }}>No vendors found</div>
                      ) : (
                        filteredModalVendors.map(v => {
                          const mId = v.memberId || v.userId || 'N/A';
                          return (
                            <div
                              key={v.id}
                              onClick={() => {
                                setAddForm({ ...addForm, vendorId: v.id });
                                setVendorSearch(`${v.name} (Member ID: ${mId})`);
                                setIsVendorDropdownOpen(false);
                              }}
                              style={{
                                padding: '10px 14px', borderBottom: '1px solid #f1f5f9', cursor: 'pointer',
                                fontSize: '0.85rem', fontWeight: 600, display: 'flex', justifyContent: 'space-between'
                              }}
                            >
                              <span>{v.name}</span>
                              <span style={{ color: '#059669', fontWeight: 700 }}>ID: {mId} ({v.route?.name || 'No Route'})</span>
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>

                {/* Brand / Company */}
                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: '#059669', textTransform: 'uppercase', marginBottom: 6 }}>
                    Feed Brand / Company *
                  </label>
                  <input
                    required
                    type="text"
                    placeholder="e.g. Amul Cattle Feed / Suguna Feed"
                    value={addForm.company}
                    onChange={e => setAddForm({ ...addForm, company: e.target.value })}
                    className="form-input"
                  />
                </div>

                {/* Quantity and Unit Price */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: '#059669', textTransform: 'uppercase', marginBottom: 6 }}>
                      Quantity (Bags) *
                    </label>
                    <input
                      required
                      type="number"
                      step="0.5"
                      min="0.5"
                      placeholder="e.g. 2"
                      value={addForm.quantity}
                      onChange={e => setAddForm({ ...addForm, quantity: e.target.value })}
                      className="form-input"
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: '#059669', textTransform: 'uppercase', marginBottom: 6 }}>
                      Unit Price (₹/bag) *
                    </label>
                    <input
                      required
                      type="number"
                      step="1"
                      min="1"
                      placeholder="e.g. 810"
                      value={addForm.unitPrice}
                      onChange={e => setAddForm({ ...addForm, unitPrice: e.target.value })}
                      className="form-input"
                    />
                  </div>
                </div>

                {/* Total Preview */}
                {addForm.quantity && addForm.unitPrice && (
                  <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', padding: 12, borderRadius: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#166534' }}>Calculated Total Deduction:</span>
                    <span style={{ fontSize: '1.1rem', fontWeight: 800, color: '#052e16' }}>₹{(parseFloat(addForm.quantity) * parseFloat(addForm.unitPrice)).toFixed(2)}</span>
                  </div>
                )}

                {/* Date & Notes */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.5fr', gap: 14 }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: '#059669', textTransform: 'uppercase', marginBottom: 6 }}>
                      Date
                    </label>
                    <input
                      type="date"
                      value={addForm.date}
                      onChange={e => setAddForm({ ...addForm, date: e.target.value })}
                      className="form-input"
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: '#059669', textTransform: 'uppercase', marginBottom: 6 }}>
                      Notes / Invoice No.
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Inv #1042"
                      value={addForm.notes}
                      onChange={e => setAddForm({ ...addForm, notes: e.target.value })}
                      className="form-input"
                    />
                  </div>
                </div>

                <motion.button
                  type="submit"
                  whileTap={{ scale: 0.98 }}
                  disabled={addLoading}
                  className="btn-primary"
                  style={{ marginTop: 8, padding: 14, fontSize: '0.95rem' }}
                >
                  {addLoading ? 'Saving Entry...' : 'Save & Deduct from Vendor'}
                </motion.button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Member Records Modal when clicking "Member Statement" */}
      {selectedMember && (
        <MemberRecordsModal
          vendor={selectedMember}
          onClose={() => setSelectedMember(null)}
        />
      )}
    </DashboardLayout>
  );
}
