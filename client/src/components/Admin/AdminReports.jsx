import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import DashboardLayout from '../Layout/DashboardLayout';

const fadeUp = (d=0) => ({ initial:{opacity:0,y:20}, animate:{opacity:1,y:0}, transition:{type:'spring',stiffness:300,damping:28,delay:d} });

export default function AdminReports() {
  const token = localStorage.getItem('token');
  const [records, setRecords] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      fetch('http://localhost:5000/api/records', { headers:{ Authorization:`Bearer ${token}` } }).then(r=>r.json()),
      fetch('http://localhost:5000/api/vendors', { headers:{ Authorization:`Bearer ${token}` } }).then(r=>r.json()),
    ]).then(([recs, vends]) => {
      setRecords(Array.isArray(recs) ? recs : []);
      setVendors(Array.isArray(vends) ? vends : []);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, []);

  const filtered = records.filter(r => {
    const d = new Date(r.date);
    if (dateFrom && d < new Date(dateFrom)) return false;
    if (dateTo && d > new Date(dateTo + 'T23:59:59')) return false;
    return true;
  });

  const totalLitres = filtered.reduce((a,r) => a+(r.quantity||0), 0);
  const totalEarnings = filtered.reduce((a,r) => a+(r.totalPrice||0), 0);
  const morningCount = filtered.filter(r=>r.shift==='MORNING').length;
  const eveningCount = filtered.filter(r=>r.shift==='EVENING').length;

  // Per-vendor summary
  const vendorMap = {};
  filtered.forEach(r => {
    if (!vendorMap[r.vendorId]) vendorMap[r.vendorId] = { litres:0, earnings:0, count:0 };
    vendorMap[r.vendorId].litres += r.quantity||0;
    vendorMap[r.vendorId].earnings += r.totalPrice||0;
    vendorMap[r.vendorId].count += 1;
  });

  const handleCSV = () => {
    const rows = [
      ['Date','Vendor','Shift','Quantity (L)','Fat %','SNF','Price (₹)'],
      ...filtered.map(r => {
        const v = vendors.find(v=>v.id===r.vendorId);
        return [new Date(r.date).toLocaleDateString('en-IN'), v?.name||r.vendorId, r.shift, r.quantity, r.fat, r.snf, r.totalPrice?.toFixed(2)];
      })
    ];
    const csv = rows.map(r=>r.join(',')).join('\n');
    const a = document.createElement('a');
    a.href = 'data:text/csv;charset=utf-8,' + encodeURIComponent(csv);
    a.download = `vendors_dairy_report_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
  };

  return (
    <DashboardLayout title="Reports & Analytics">
      {/* Filters */}
      <motion.div {...fadeUp(0)} style={{background:'white',borderRadius:16,border:'1px solid #dcfce7',padding:'18px 24px',marginBottom:24,display:'flex',gap:16,alignItems:'flex-end',flexWrap:'wrap',boxShadow:'0 2px 8px rgba(0,0,0,0.04)'}}>
        <div>
          <label style={{display:'block',fontSize:'0.7rem',fontWeight:700,color:'#16a34a',textTransform:'uppercase',letterSpacing:'0.5px',marginBottom:6}}>From Date</label>
          <input type="date" value={dateFrom} onChange={e=>setDateFrom(e.target.value)}
            style={{padding:'9px 14px',border:'1.5px solid #dcfce7',borderRadius:10,fontSize:'0.875rem',outline:'none',fontFamily:'inherit'}}/>
        </div>
        <div>
          <label style={{display:'block',fontSize:'0.7rem',fontWeight:700,color:'#16a34a',textTransform:'uppercase',letterSpacing:'0.5px',marginBottom:6}}>To Date</label>
          <input type="date" value={dateTo} onChange={e=>setDateTo(e.target.value)}
            style={{padding:'9px 14px',border:'1.5px solid #dcfce7',borderRadius:10,fontSize:'0.875rem',outline:'none',fontFamily:'inherit'}}/>
        </div>
        {(dateFrom||dateTo) && (
          <button onClick={()=>{setDateFrom('');setDateTo('');}} style={{padding:'9px 16px',background:'#fee2e2',color:'#ef4444',border:'1px solid #fecaca',borderRadius:10,fontWeight:600,cursor:'pointer',fontSize:'0.85rem'}}>✕ Clear</button>
        )}
        <motion.button whileHover={{scale:1.03}} whileTap={{scale:0.97}} onClick={handleCSV}
          style={{marginLeft:'auto',padding:'9px 20px',background:'linear-gradient(135deg,#16a34a,#15803d)',color:'white',border:'none',borderRadius:10,fontWeight:700,fontSize:'0.875rem',cursor:'pointer',boxShadow:'0 4px 12px rgba(22,163,74,0.3)'}}>
          ⬇ Export CSV
        </motion.button>
      </motion.div>

      {/* Summary stats */}
      <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:18,marginBottom:24}}>
        {[
          {icon:'📋',label:'Total Records',value:filtered.length,color:'#16a34a'},
          {icon:'🥛',label:'Total Litres',value:`${totalLitres.toFixed(1)} L`,color:'#0ea5e9'},
          {icon:'₹',label:'Total Earnings',value:`₹${totalEarnings.toFixed(2)}`,color:'#8b5cf6'},
          {icon:'☀️',label:'Morning / Evening',value:`${morningCount} / ${eveningCount}`,color:'#f59e0b'},
        ].map((s,i)=>(
          <motion.div key={s.label} {...fadeUp(i*0.06)} whileHover={{y:-3,boxShadow:'0 8px 24px rgba(0,0,0,0.09)'}}
            style={{background:'white',borderRadius:16,padding:'20px 22px',border:`1px solid ${s.color}22`,boxShadow:'0 2px 8px rgba(0,0,0,0.04)'}}>
            <div style={{width:42,height:42,borderRadius:12,background:`${s.color}18`,display:'flex',alignItems:'center',justifyContent:'center',fontSize:'1.3rem',marginBottom:12}}>{s.icon}</div>
            <div style={{fontSize:'0.7rem',fontWeight:700,textTransform:'uppercase',letterSpacing:'0.8px',color:'#94a3b8',marginBottom:5}}>{s.label}</div>
            <div style={{fontSize:'1.6rem',fontWeight:800,color:'#0f172a',lineHeight:1}}>{s.value}</div>
          </motion.div>
        ))}
      </div>

      {/* Per-vendor breakdown */}
      <motion.div {...fadeUp(0.25)} style={{background:'white',borderRadius:18,border:'1px solid #dcfce7',overflow:'hidden',boxShadow:'0 2px 8px rgba(0,0,0,0.04)'}}>
        <div style={{padding:'16px 24px',borderBottom:'1px solid #f0fdf4'}}>
          <h3 style={{margin:0,fontSize:'1rem',fontWeight:700,color:'#052e16'}}>Vendor-wise Summary</h3>
        </div>
        <table style={{width:'100%',borderCollapse:'collapse'}}>
          <thead>
            <tr style={{background:'#f8fffe'}}>
              {['Vendor','Total Entries','Litres Collected','Total Earnings'].map(h=>(
                <th key={h} style={{padding:'12px 22px',textAlign:'left',fontSize:'0.7rem',fontWeight:700,color:'#86a98e',textTransform:'uppercase',letterSpacing:'0.8px',borderBottom:'1px solid #dcfce7'}}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Object.keys(vendorMap).length === 0 ? (
              <tr><td colSpan="4" style={{padding:'40px',textAlign:'center',color:'#86a98e'}}>No records found for the selected range.</td></tr>
            ) : Object.entries(vendorMap).map(([vid,data],i)=>{
              const v = vendors.find(v=>v.id===vid);
              return (
                <motion.tr key={vid} initial={{opacity:0}} animate={{opacity:1}} transition={{delay:i*0.05}}
                  style={{borderBottom:'1px solid #f0fdf4'}}
                  onMouseEnter={e=>e.currentTarget.style.background='#f0fdf4'}
                  onMouseLeave={e=>e.currentTarget.style.background='transparent'}>
                  <td style={{padding:'14px 22px'}}>
                    <div style={{fontWeight:700,color:'#052e16',fontSize:'0.875rem'}}>{v?.name||'Unknown'}</div>
                    <div style={{fontSize:'0.72rem',color:'#86a98e'}}>{v?.userId}</div>
                  </td>
                  <td style={{padding:'14px 22px',fontWeight:700,color:'#0ea5e9'}}>{data.count}</td>
                  <td style={{padding:'14px 22px',fontWeight:700,color:'#16a34a'}}>{data.litres.toFixed(1)} L</td>
                  <td style={{padding:'14px 22px',fontWeight:800,color:'#052e16'}}>₹{data.earnings.toFixed(2)}</td>
                </motion.tr>
              );
            })}
          </tbody>
        </table>
      </motion.div>
    </DashboardLayout>
  );
}
