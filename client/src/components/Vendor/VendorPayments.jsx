import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Wallet, Package, Building2, Calendar, Milk, ArrowUpRight, Printer } from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import PrintableVendorStatement from './PrintableVendorStatement';

const fmtINR = (n) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(Number(n) || 0);

export default function VendorPayments() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [records, setRecords] = useState([]);
  const [cattleFeeds, setCattleFeeds] = useState([]);
  const [bank, setBank] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user?.id) return;
    Promise.all([
      api.get(`/records/vendor/${user.id}`).catch(() => ({ data: [] })),
      api.get('/cattle-feed').catch(() => ({ data: [] })),
      api.get('/bank').catch(() => ({ data: null })),
    ]).then(([recRes, feedRes, bankRes]) => {
      setRecords(Array.isArray(recRes.data) ? recRes.data : []);
      setCattleFeeds(Array.isArray(feedRes.data) ? feedRes.data : []);
      setBank(bankRes.data || null);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, [user]);

  const grossEarnings = records.reduce((a, r) => a + (r.totalPrice || 0), 0);
  const totalLitres = records.reduce((a, r) => a + (r.quantity || 0), 0);
  const feedTotal = cattleFeeds.reduce((a, f) => a + (f.totalPrice || 0), 0);
  const netPayable = grossEarnings - feedTotal;

  // Current 10-day cycle summary
  const now = new Date();
  const dom = now.getDate();
  const cycleStartDay = dom <= 10 ? 1 : dom <= 20 ? 11 : 21;
  const cycleEndDay = dom <= 10 ? 10 : dom <= 20 ? 20 : new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const cycleStart = new Date(now.getFullYear(), now.getMonth(), cycleStartDay);
  const cycleEnd = new Date(now.getFullYear(), now.getMonth(), cycleEndDay, 23, 59, 59);
  const cycleRecords = records.filter((r) => {
    const d = new Date(r.date);
    return d >= cycleStart && d <= cycleEnd;
  });
  const cycleEarnings = cycleRecords.reduce((a, r) => a + (r.totalPrice || 0), 0);

  const maskedAccount = bank?.accountNumber
    ? `XXXXXX${String(bank.accountNumber).slice(-4)}`
    : 'Not linked';

  return (
    <>
      <div className="screen-only" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        {/* Summary Cards */}
        <div className="stat-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 16 }}>
          <div style={{ background: 'white', borderRadius: 16, padding: 20, border: '1px solid #e2e8f0' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#16a34a', fontSize: '0.74rem', fontWeight: 700, textTransform: 'uppercase' }}>
              <Milk size={15} /> Gross Milk Earnings
            </div>
            <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#0f172a', marginTop: 8 }}>{fmtINR(grossEarnings)}</div>
            <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: 4 }}>{totalLitres.toFixed(2)} Litres ({records.length} deliveries)</div>
          </div>

          <div style={{ background: 'white', borderRadius: 16, padding: 20, border: '1px solid #e2e8f0' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#f59e0b', fontSize: '0.74rem', fontWeight: 700, textTransform: 'uppercase' }}>
              <Package size={15} /> Cattle Feed Deductions
            </div>
            <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#b45309', marginTop: 8 }}>{fmtINR(feedTotal)}</div>
            <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: 4 }}>{cattleFeeds.length} feed record(s)</div>
          </div>

          <div style={{ background: '#f0fdf4', borderRadius: 16, padding: 20, border: '1px solid #bbf7d0' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#15803d', fontSize: '0.74rem', fontWeight: 700, textTransform: 'uppercase' }}>
              <Wallet size={15} /> Estimated Net Balance
            </div>
            <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#15803d', marginTop: 8 }}>{fmtINR(netPayable)}</div>
            <div style={{ fontSize: '0.78rem', color: '#166534', marginTop: 4 }}>Gross earnings minus feed deductions</div>
          </div>

          <div style={{ background: 'white', borderRadius: 16, padding: 20, border: '1px solid #e2e8f0' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#3b82f6', fontSize: '0.74rem', fontWeight: 700, textTransform: 'uppercase' }}>
              <Calendar size={15} /> Current 10-Day Cycle
            </div>
            <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#0f172a', marginTop: 8 }}>{fmtINR(cycleEarnings)}</div>
            <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: 4 }}>
              {cycleStart.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })} – {cycleEnd.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })} ({cycleRecords.length} entries)
            </div>
          </div>
        </div>

        {/* Linked Bank Settlement Account Card */}
        <div style={{ background: 'white', borderRadius: 16, padding: 20, border: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div style={{ width: 44, height: 44, borderRadius: 12, background: '#ecfdf5', color: '#16a34a', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Building2 size={22} />
            </div>
            <div>
              <div style={{ fontWeight: 800, color: '#0f172a', fontSize: '0.95rem' }}>Settlement Bank Account (Read-Only)</div>
              <div style={{ fontSize: '0.82rem', color: '#64748b', marginTop: 2 }}>
                {bank?.bankName || 'Pending'} · A/C: <code style={{ fontWeight: 700 }}>{maskedAccount}</code> · IFSC: <code style={{ fontWeight: 700 }}>{bank?.ifscCode || '—'}</code>
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button
              type="button"
              onClick={() => navigate('/vendor/bank')}
              style={{ padding: '9px 14px', borderRadius: 10, border: '1px solid #cbd5e1', background: 'white', color: '#0f172a', fontWeight: 700, fontSize: '0.82rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}
            >
              View Bank Details <ArrowUpRight size={14} />
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="btn-primary"
              style={{ padding: '9px 16px', fontSize: '0.82rem' }}
            >
              <Printer size={15} /> Print Statement
            </button>
          </div>
        </div>

        {/* Cattle Feed Deductions Breakdown */}
        <div style={{ background: 'white', borderRadius: 16, border: '1px solid #e2e8f0', overflow: 'hidden' }}>
          <div style={{ padding: '16px 22px', borderBottom: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: '#0f172a' }}>Cattle Feed &amp; Deductions</h3>
              <p style={{ margin: '2px 0 0', fontSize: '0.78rem', color: '#64748b' }}>Read-only ledger of feed bags issued to your account</p>
            </div>
          </div>
          <div className="data-table-wrap">
            {loading ? (
              <div style={{ padding: 36, textAlign: 'center', color: '#94a3b8' }}>Loading payment &amp; deduction records...</div>
            ) : cattleFeeds.length === 0 ? (
              <div style={{ padding: 36, textAlign: 'center', color: '#64748b', fontSize: '0.85rem' }}>
                No cattle feed deductions recorded for your account.
              </div>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Feed Brand / Company</th>
                    <th>Quantity (Bags/kg)</th>
                    <th>Unit Price</th>
                    <th>Total Deduction</th>
                  </tr>
                </thead>
                <tbody>
                  {cattleFeeds.map((f) => (
                    <tr key={f.id}>
                      <td style={{ fontWeight: 600 }}>{new Date(f.date).toLocaleDateString('en-IN')}</td>
                      <td>{f.company}</td>
                      <td>{f.quantity}</td>
                      <td>{fmtINR(f.unitPrice)}</td>
                      <td style={{ fontWeight: 800, color: '#b45309' }}>{fmtINR(f.totalPrice)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      <PrintableVendorStatement user={user} records={records} cattleFeeds={cattleFeeds} title="Vendor Settlement & Payment Summary" />
    </>
  );
}
