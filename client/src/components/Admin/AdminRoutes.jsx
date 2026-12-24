import { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import DashboardLayout from '../Layout/DashboardLayout';

const fadeUp = (d=0) => ({ initial:{opacity:0,y:20}, animate:{opacity:1,y:0}, transition:{type:'spring',stiffness:300,damping:28,delay:d} });

function Modal({ title, onClose, children }) {
  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity:0 }} animate={{ opacity:1 }} exit={{ opacity:0 }}
        onClick={onClose}
        style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.45)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:300, backdropFilter:'blur(2px)' }}
      >
        <motion.div
          initial={{ scale:0.88, opacity:0, y:20 }}
          animate={{ scale:1, opacity:1, y:0 }}
          exit={{ scale:0.88, opacity:0 }}
          transition={{ type:'spring', stiffness:420, damping:32 }}
          onClick={e => e.stopPropagation()}
          style={{ background:'white', borderRadius:20, padding:28, width:420, boxShadow:'0 30px 70px rgba(0,0,0,0.22)', border:'1px solid #dcfce7' }}
        >
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:20 }}>
            <h3 style={{ margin:0, fontSize:'1.05rem', fontWeight:800, color:'#052e16' }}>{title}</h3>
            <button onClick={onClose} style={{ background:'#f1f5f9', border:'none', borderRadius:8, width:30, height:30, cursor:'pointer', fontSize:'1rem', color:'#64748b', display:'flex', alignItems:'center', justifyContent:'center' }}>✕</button>
          </div>
          {children}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

export default function AdminRoutes() {
  const { pathname } = useLocation();
  const token = localStorage.getItem('token');
  const [routes, setRoutes] = useState([]);
  const [supervisors, setSupervisors] = useState([]);
  const [routeSummary, setRouteSummary] = useState([]);
  const [loading, setLoading] = useState(true);
  const [addModal, setAddModal] = useState(false);
  const [editRoute, setEditRoute] = useState(null);   // route object being edited
  const [deleteRoute, setDeleteRoute] = useState(null); // route to confirm delete
  const [form, setForm] = useState({ name:'', supervisorId:'' });
  const [msg, setMsg] = useState({ text:'', ok:true });
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    const [r, s, summary] = await Promise.all([
      fetch('/api/routes',              { headers:{ Authorization:`Bearer ${token}` } }).then(r=>r.json()).catch(()=>[]),
      fetch('/api/vendors/supervisors', { headers:{ Authorization:`Bearer ${token}` } }).then(r=>r.json()).catch(()=>[]),
      fetch('/api/routes/summary',      { headers:{ Authorization:`Bearer ${token}` } }).then(r=>r.json()).catch(()=>[]),
    ]);
    setRoutes(Array.isArray(r) ? r : []);
    setSupervisors(Array.isArray(s) ? s : []);
    setRouteSummary(Array.isArray(summary) ? summary : []);
    setLoading(false);
  };

  useEffect(() => { load(); }, [pathname]); // eslint-disable-line

  const showMsg = (text, ok=true) => { setMsg({text,ok}); setTimeout(()=>setMsg({text:'',ok:true}),3000); };

  const handleAdd = async (e) => {
    e.preventDefault(); setSaving(true);
    const res = await fetch('/api/routes', {
      method:'POST',
      headers:{ 'Content-Type':'application/json', Authorization:`Bearer ${token}` },
      body: JSON.stringify({ name:form.name, supervisorId:form.supervisorId||null }),
    });
    const d = await res.json();
    if (res.ok) { showMsg('✅ Centre created!'); setAddModal(false); setForm({name:'',supervisorId:''}); load(); }
    else showMsg(`Error: ${d.message}`, false);
    setSaving(false);
  };

  const handleEdit = async (e) => {
    e.preventDefault(); setSaving(true);
    const res = await fetch(`/api/routes/${editRoute.id}`, {
      method:'PUT',
      headers:{ 'Content-Type':'application/json', Authorization:`Bearer ${token}` },
      body: JSON.stringify({ name:form.name, supervisorId:form.supervisorId||null }),
    });
    const d = await res.json();
    if (res.ok) { showMsg('✅ Centre updated!'); setEditRoute(null); setForm({name:'',supervisorId:''}); load(); }
    else showMsg(`Error: ${d.message}`, false);
    setSaving(false);
  };

  const handleDelete = async () => {
    const res = await fetch(`/api/routes/${deleteRoute.id}`, {
      method:'DELETE',
      headers:{ Authorization:`Bearer ${token}` },
    });
    if (res.ok) { showMsg('Centre deleted.'); setDeleteRoute(null); load(); }
    else showMsg('Error deleting route.', false);
  };

  const openEdit = (r) => {
    setEditRoute(r);
    setForm({ name:r.name, supervisorId:r.supervisorId||'' });
  };

  return (
    <DashboardLayout title="Centre management">

      {/* Header */}
      <motion.div {...fadeUp(0)} style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:24 }}>
        <div>
          <p style={{ margin:0, fontSize:'0.85rem', color:'#86a98e' }}>{routes.length} route{routes.length!==1?'s':''} configured</p>
        </div>
        <motion.button whileHover={{ scale:1.03 }} whileTap={{ scale:0.97 }}
          onClick={() => { setAddModal(true); setForm({name:'',supervisorId:''}); }}
          style={{ background:'linear-gradient(135deg,#16a34a,#15803d)', color:'white', border:'none', borderRadius:10, padding:'10px 20px', fontSize:'0.875rem', fontWeight:700, cursor:'pointer', boxShadow:'0 4px 12px rgba(22,163,74,0.3)', display:'flex', alignItems:'center', gap:8 }}
        >
          <span style={{ fontSize:'1rem' }}>+</span> Add centre
        </motion.button>
      </motion.div>

      {/* Feedback message */}
      <AnimatePresence>
        {msg.text && (
          <motion.div initial={{ opacity:0, y:-8 }} animate={{ opacity:1, y:0 }} exit={{ opacity:0, height:0 }}
            style={{ padding:'10px 18px', borderRadius:10, marginBottom:16, fontWeight:600, fontSize:'0.875rem', background:msg.ok?'#dcfce7':'#fee2e2', color:msg.ok?'#14532d':'#991b1b', border:`1px solid ${msg.ok?'#bbf7d0':'#fecaca'}` }}>
            {msg.text}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Routes table */}
      <motion.div {...fadeUp(0.1)} style={{ background:'white', borderRadius:18, border:'1px solid #dcfce7', overflow:'hidden', boxShadow:'0 2px 8px rgba(0,0,0,0.04)' }}>
        <table style={{ width:'100%', borderCollapse:'collapse' }}>
          <thead>
            <tr style={{ background:'#f8fffe' }}>
              {['Centre name','Supervisor','Vendors','Status','Actions'].map(h => (
                <th key={h} style={{ padding:'13px 22px', textAlign:'left', fontSize:'0.7rem', fontWeight:700, color:'#86a98e', textTransform:'uppercase', letterSpacing:'0.8px', borderBottom:'1px solid #dcfce7' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="5" style={{ padding:'50px', textAlign:'center', color:'#86a98e' }}>
                <div style={{ fontSize:'2rem', marginBottom:8 }}>⏳</div> Loading routes...
              </td></tr>
            ) : routes.length === 0 ? (
              <tr><td colSpan="5" style={{ padding:'50px', textAlign:'center', color:'#86a98e' }}>
                <div style={{ fontSize:'2.5rem', marginBottom:12 }}>🗺</div>
                <div style={{ fontWeight:700, color:'#52525b', marginBottom:6 }}>No centres yet</div>
                <div style={{ fontSize:'0.85rem' }}>Click "Add centre" to create your first one.</div>
              </td></tr>
            ) : routes.map((r, i) => (
              <motion.tr key={r.id}
                initial={{ opacity:0 }} animate={{ opacity:1 }} transition={{ delay:i*0.05 }}
                style={{ borderBottom:'1px solid #f0fdf4' }}
                onMouseEnter={e => e.currentTarget.style.background='#f0fdf4'}
                onMouseLeave={e => e.currentTarget.style.background='transparent'}
              >
                <td style={{ padding:'16px 22px' }}>
                  <div style={{ display:'flex', alignItems:'center', gap:10 }}>
                    <div style={{ width:36, height:36, borderRadius:10, background:'rgba(22,163,74,0.12)', display:'flex', alignItems:'center', justifyContent:'center', fontSize:'1.1rem', flexShrink:0 }}>🗺</div>
                    <div style={{ fontWeight:700, color:'#052e16', fontSize:'0.9rem' }}>{r.centreLabel || r.name}</div>
                  </div>
                </td>
                <td style={{ padding:'16px 22px' }}>
                  {r.supervisor ? (
                    <div>
                      <div style={{ fontWeight:600, color:'#334155', fontSize:'0.875rem' }}>{r.supervisor.name}</div>
                      <div style={{ fontSize:'0.72rem', color:'#86a98e' }}>{r.supervisor.userId}</div>
                    </div>
                  ) : (
                    <span style={{ color:'#cbd5e1', fontSize:'0.85rem' }}>Unassigned</span>
                  )}
                </td>
                <td style={{ padding:'16px 22px' }}>
                  <span style={{ background:'#dbeafe', color:'#1e40af', padding:'4px 12px', borderRadius:99, fontSize:'0.72rem', fontWeight:700 }}>
                    {r._count?.vendors ?? 0} vendor{r._count?.vendors !== 1 ? 's' : ''}
                  </span>
                </td>
                <td style={{ padding:'16px 22px' }}>
                  <span style={{ display:'inline-flex', alignItems:'center', gap:5, background:'#dcfce7', color:'#16a34a', padding:'4px 12px', borderRadius:99, fontSize:'0.72rem', fontWeight:700 }}>
                    <span style={{ width:5, height:5, borderRadius:'50%', background:'#16a34a', display:'inline-block' }} />
                    Active
                  </span>
                </td>
                <td style={{ padding:'16px 22px' }}>
                  <div style={{ display:'flex', gap:8 }}>
                    <motion.button whileTap={{ scale:0.95 }} onClick={() => openEdit(r)}
                      style={{ padding:'6px 14px', background:'#dbeafe', color:'#1e40af', border:'none', borderRadius:8, fontSize:'0.78rem', fontWeight:700, cursor:'pointer' }}>
                      ✏️ Edit
                    </motion.button>
                    <motion.button whileTap={{ scale:0.95 }} onClick={() => setDeleteRoute(r)}
                      style={{ padding:'6px 14px', background:'#fee2e2', color:'#dc2626', border:'none', borderRadius:8, fontSize:'0.78rem', fontWeight:700, cursor:'pointer' }}>
                      🗑 Delete
                    </motion.button>
                  </div>
                </td>
              </motion.tr>
            ))}
          </tbody>
        </table>
      </motion.div>

      {/* ── Centre totals Section ── */}
      <motion.div {...fadeUp(0.2)} style={{ marginTop: 36 }}>
        <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:16 }}>
          <div style={{ width:4, height:22, background:'linear-gradient(#16a34a,#15803d)', borderRadius:99 }} />
          <h3 style={{ margin:0, fontSize:'1rem', fontWeight:800, color:'#052e16' }}>Centre totals</h3>
          <span style={{ fontSize:'0.72rem', color:'#86a98e', fontWeight:600 }}>— Aggregated milk collection data per route</span>
        </div>

        <div className="data-table-wrap" style={{ background:'white', borderRadius:18, border:'1px solid #dcfce7', overflow:'hidden', boxShadow:'0 2px 8px rgba(0,0,0,0.04)' }}>
          <table style={{ width:'100%', borderCollapse:'collapse' }}>
            <thead>
              <tr style={{ background:'#f0fdf4' }}>
                {['Centre name','Supervisor','Total Vendors','Total Deliveries','Total Litres','Avg Fat %','Avg SNF %','Total Earnings (₹)'].map(h => (
                  <th key={h} style={{ padding:'12px 18px', textAlign:'left', fontSize:'0.68rem', fontWeight:700, color:'#16a34a', textTransform:'uppercase', letterSpacing:'0.8px', borderBottom:'1.5px solid #dcfce7', whiteSpace:'nowrap' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="8" style={{ padding:'40px', textAlign:'center', color:'#86a98e' }}>Loading summary...</td></tr>
              ) : routeSummary.length === 0 ? (
                <tr><td colSpan="8" style={{ padding:'40px', textAlign:'center', color:'#86a98e' }}>
                  <div style={{ fontSize:'2rem', marginBottom:8 }}>📊</div>
                  No route data available yet.
                </td></tr>
              ) : (
                routeSummary.map((r) => (
                  <tr key={r.id}
                    style={{ borderBottom:'1px solid #f0fdf4', transition:'background 0.15s' }}
                    onMouseEnter={e => e.currentTarget.style.background='#f0fdf4'}
                    onMouseLeave={e => e.currentTarget.style.background='transparent'}
                  >
                    <td style={{ padding:'14px 18px', fontWeight:700, color:'#052e16', fontSize:'0.875rem' }}>
                      <div style={{ display:'flex', alignItems:'center', gap:8 }}>
                        <span>🗺</span> {r.centreLabel || r.name}
                      </div>
                    </td>
                    <td style={{ padding:'14px 18px', fontSize:'0.82rem', color:'#334155' }}>
                      {r.supervisor ? (
                        <div>
                          <div style={{ fontWeight:600 }}>{r.supervisor.name}</div>
                          <div style={{ fontSize:'0.72rem', color:'#86a98e' }}>{r.supervisor.userId}</div>
                        </div>
                      ) : <span style={{ color:'#cbd5e1' }}>Unassigned</span>}
                    </td>
                    <td style={{ padding:'14px 18px', textAlign:'center' }}>
                      <span style={{ background:'#dbeafe', color:'#1e40af', padding:'4px 12px', borderRadius:99, fontSize:'0.72rem', fontWeight:700 }}>
                        {r.totalVendors}
                      </span>
                    </td>
                    <td style={{ padding:'14px 18px', textAlign:'center', fontWeight:700, color:'#0f172a' }}>
                      {r.totalDeliveries}
                    </td>
                    <td style={{ padding:'14px 18px', textAlign:'right', fontWeight:700, color:'#0284c7' }}>
                      {r.totalLitres.toFixed(2)} L
                    </td>
                    <td style={{ padding:'14px 18px', textAlign:'right', fontWeight:600, color:'#d97706' }}>
                      {r.avgFat.toFixed(2)}%
                    </td>
                    <td style={{ padding:'14px 18px', textAlign:'right', fontWeight:600, color:'#0891b2' }}>
                      {r.avgSnf.toFixed(2)}%
                    </td>
                    <td style={{ padding:'14px 18px', textAlign:'right', fontWeight:800, color:'#059669', fontSize:'0.95rem' }}>
                      ₹{r.totalEarnings.toFixed(2)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {routeSummary.length > 1 && (
              <tfoot>
                <tr style={{ background:'#f0fdf4', borderTop:'2px solid #dcfce7' }}>
                  <td colSpan="3" style={{ padding:'12px 18px', fontWeight:800, color:'#052e16', fontSize:'0.82rem', textTransform:'uppercase', letterSpacing:'0.5px' }}>Grand Total</td>
                  <td style={{ padding:'12px 18px', textAlign:'center', fontWeight:800, color:'#0f172a' }}>
                    {routeSummary.reduce((s, r) => s + r.totalDeliveries, 0)}
                  </td>
                  <td style={{ padding:'12px 18px', textAlign:'right', fontWeight:800, color:'#0284c7' }}>
                    {routeSummary.reduce((s, r) => s + r.totalLitres, 0).toFixed(2)} L
                  </td>
                  <td style={{ padding:'12px 18px', textAlign:'right', fontWeight:800, color:'#d97706' }}>
                    {routeSummary.length > 0
                      ? (routeSummary.reduce((s, r) => s + r.avgFat, 0) / routeSummary.length).toFixed(2)
                      : '0.00'}%
                  </td>
                  <td style={{ padding:'12px 18px', textAlign:'right', fontWeight:800, color:'#0891b2' }}>
                    {routeSummary.length > 0
                      ? (routeSummary.reduce((s, r) => s + r.avgSnf, 0) / routeSummary.length).toFixed(2)
                      : '0.00'}%
                  </td>
                  <td style={{ padding:'12px 18px', textAlign:'right', fontWeight:800, color:'#059669', fontSize:'1rem' }}>
                    ₹{routeSummary.reduce((s, r) => s + r.totalEarnings, 0).toFixed(2)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </motion.div>

      {/* ── Add Modal ── */}
      {addModal && (
        <Modal title="➕ Add new centre" onClose={() => setAddModal(false)}>
          <form onSubmit={handleAdd} style={{ display:'flex', flexDirection:'column', gap:16 }}>
            <div>
              <label style={{ display:'block', fontSize:'0.7rem', fontWeight:700, color:'#16a34a', textTransform:'uppercase', letterSpacing:'0.5px', marginBottom:6 }}>Centre name *</label>
              <input required type="text" placeholder="e.g. K50" value={form.name} onChange={e=>setForm({...form,name:e.target.value})}
                style={{ width:'100%', padding:'11px 14px', border:'1.5px solid #dcfce7', borderRadius:10, fontSize:'0.875rem', outline:'none', fontFamily:'inherit', boxSizing:'border-box' }}
                onFocus={e=>e.target.style.borderColor='#16a34a'} onBlur={e=>e.target.style.borderColor='#dcfce7'}
              />
            </div>
            <div>
              <label style={{ display:'block', fontSize:'0.7rem', fontWeight:700, color:'#16a34a', textTransform:'uppercase', letterSpacing:'0.5px', marginBottom:6 }}>Assign Supervisor (Optional)</label>
              <select value={form.supervisorId} onChange={e=>setForm({...form,supervisorId:e.target.value})}
                style={{ width:'100%', padding:'11px 14px', border:'1.5px solid #dcfce7', borderRadius:10, fontSize:'0.875rem', outline:'none', fontFamily:'inherit', background:'white', cursor:'pointer', boxSizing:'border-box' }}>
                <option value="">— No supervisor —</option>
                {supervisors.map(s => <option key={s.id} value={s.id}>{s.name} ({s.userId})</option>)}
              </select>
            </div>
            <div style={{ display:'flex', gap:10, marginTop:4 }}>
              <motion.button type="submit" whileTap={{ scale:0.97 }} disabled={saving}
                style={{ flex:1, padding:'12px', background:'linear-gradient(135deg,#16a34a,#15803d)', color:'white', border:'none', borderRadius:10, fontWeight:700, cursor:'pointer', boxShadow:'0 4px 12px rgba(22,163,74,0.3)' }}>
                {saving ? 'Creating...' : 'Create centre'}
              </motion.button>
              <button type="button" onClick={() => setAddModal(false)}
                style={{ flex:1, padding:'12px', background:'#f1f5f9', color:'#64748b', border:'none', borderRadius:10, fontWeight:600, cursor:'pointer' }}>
                Cancel
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* ── Edit Modal ── */}
      {editRoute && (
        <Modal title="✏️ Edit centre" onClose={() => setEditRoute(null)}>
          <form onSubmit={handleEdit} style={{ display:'flex', flexDirection:'column', gap:16 }}>
            <div>
              <label style={{ display:'block', fontSize:'0.7rem', fontWeight:700, color:'#16a34a', textTransform:'uppercase', letterSpacing:'0.5px', marginBottom:6 }}>Centre name *</label>
              <input required type="text" value={form.name} onChange={e=>setForm({...form,name:e.target.value})}
                style={{ width:'100%', padding:'11px 14px', border:'1.5px solid #dcfce7', borderRadius:10, fontSize:'0.875rem', outline:'none', fontFamily:'inherit', boxSizing:'border-box' }}
                onFocus={e=>e.target.style.borderColor='#16a34a'} onBlur={e=>e.target.style.borderColor='#dcfce7'}
              />
            </div>
            <div>
              <label style={{ display:'block', fontSize:'0.7rem', fontWeight:700, color:'#16a34a', textTransform:'uppercase', letterSpacing:'0.5px', marginBottom:6 }}>Assign Supervisor</label>
              <select value={form.supervisorId} onChange={e=>setForm({...form,supervisorId:e.target.value})}
                style={{ width:'100%', padding:'11px 14px', border:'1.5px solid #dcfce7', borderRadius:10, fontSize:'0.875rem', outline:'none', fontFamily:'inherit', background:'white', cursor:'pointer', boxSizing:'border-box' }}>
                <option value="">— No supervisor —</option>
                {supervisors.map(s => <option key={s.id} value={s.id}>{s.name} ({s.userId})</option>)}
              </select>
            </div>
            <div style={{ display:'flex', gap:10, marginTop:4 }}>
              <motion.button type="submit" whileTap={{ scale:0.97 }} disabled={saving}
                style={{ flex:1, padding:'12px', background:'linear-gradient(135deg,#16a34a,#15803d)', color:'white', border:'none', borderRadius:10, fontWeight:700, cursor:'pointer', boxShadow:'0 4px 12px rgba(22,163,74,0.3)' }}>
                {saving ? 'Saving...' : 'Save Changes'}
              </motion.button>
              <button type="button" onClick={() => setEditRoute(null)}
                style={{ flex:1, padding:'12px', background:'#f1f5f9', color:'#64748b', border:'none', borderRadius:10, fontWeight:600, cursor:'pointer' }}>
                Cancel
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* ── Delete Confirm Modal ── */}
      {deleteRoute && (
        <Modal title="🗑 Delete centre" onClose={() => setDeleteRoute(null)}>
          <div style={{ textAlign:'center', padding:'10px 0 6px' }}>
            <div style={{ fontSize:'3rem', marginBottom:14 }}>⚠️</div>
            <p style={{ margin:'0 0 6px', fontWeight:700, color:'#0f172a', fontSize:'0.95rem' }}>
              Delete "{deleteRoute.name}"?
            </p>
            <p style={{ margin:'0 0 22px', color:'#64748b', fontSize:'0.85rem' }}>
              All vendors at this centre will be unassigned. This cannot be undone.
            </p>
            <div style={{ display:'flex', gap:10 }}>
              <motion.button whileTap={{ scale:0.97 }} onClick={handleDelete}
                style={{ flex:1, padding:'12px', background:'linear-gradient(135deg,#dc2626,#b91c1c)', color:'white', border:'none', borderRadius:10, fontWeight:700, cursor:'pointer', boxShadow:'0 4px 12px rgba(220,38,38,0.3)' }}>
                Yes, Delete
              </motion.button>
              <button onClick={() => setDeleteRoute(null)}
                style={{ flex:1, padding:'12px', background:'#f1f5f9', color:'#64748b', border:'none', borderRadius:10, fontWeight:600, cursor:'pointer' }}>
                Cancel
              </button>
            </div>
          </div>
        </Modal>
      )}
    </DashboardLayout>
  );
}

