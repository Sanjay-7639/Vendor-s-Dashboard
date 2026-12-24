import { createPortal, flushSync } from 'react-dom';
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { motion } from 'framer-motion';
import {
  FileSpreadsheet, Printer, Search, RefreshCw, Calendar, Users,
  Wallet, Navigation, Clock, ArrowUpDown, ChevronLeft, ChevronRight
} from 'lucide-react';
import DashboardLayout from '../Layout/DashboardLayout';
import {
  getShiftReport, getDailyReport, get10DayReport, getMonthlyReport,
  getPaymentReport, getCollectionReport, getOutstandingReport, getLedgerReport
} from '../../services/reportService';
import { getVendors } from '../../services/vendorService';
import useToast from '../../hooks/useToast';
import { Toast } from '../Common/ToastBanner';

const fmtINR = (v) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(Number(v) || 0);

const fmtDate = (d) =>
  d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

const TABS = [
  { id: 'shift',       label: 'Shift Reports',     icon: Clock },
  { id: 'daily',       label: 'Daily Reports',     icon: Calendar },
  { id: '10day',       label: '10-Day Reports',    icon: Wallet },
  { id: 'monthly',     label: 'Monthly Reports',   icon: Calendar },
  { id: 'payment',     label: 'Payment Reports',   icon: Wallet },
  { id: 'collection',  label: 'Route Collections', icon: Navigation },
  { id: 'outstanding', label: 'Outstanding Dues',  icon: Users },
  { id: 'vendor',      label: 'Vendor Ledger',     icon: Users },
];

const getDefaultDates = () => {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const today = [yyyy, mm, String(now.getDate()).padStart(2, '0')].join('-');
  const day = now.getDate();
  const cycleStartDay = day <= 10 ? '01' : day <= 20 ? '11' : '21';
  return {
    today,
    monthStart: `${yyyy}-${mm}-01`,
    cycleStart: `${yyyy}-${mm}-${cycleStartDay}`,
    year: String(yyyy),
    month: String(now.getMonth() + 1),
  };
};

export default function AdminReports({ routeId, defaultTab = 'shift' }) {
  const { toast, showToast } = useToast();
  const defaults = useMemo(() => getDefaultDates(), []);

  const [activeTab, setActiveTab] = useState(defaultTab);
  const [date, setDate] = useState(defaults.today);
  const [shift, setShift] = useState('MORNING');
  const [startDate, setStartDate] = useState(defaults.cycleStart);
  const [endDate, setEndDate] = useState(defaults.today);
  const [year, setYear] = useState(defaults.year);
  const [month, setMonth] = useState(defaults.month);
  const [selectedVendorId, setSelectedVendorId] = useState('');

  const [vendors, setVendors] = useState([]);
  const [reportData, setReportData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 25;
  const [printing, setPrinting] = useState(false);
  useEffect(() => {
    const prepare = () => flushSync(() => setPrinting(true));
    const reset = () => setPrinting(false);
    window.addEventListener('beforeprint', prepare);
    window.addEventListener('afterprint', reset);
    return () => {
      window.removeEventListener('beforeprint', prepare);
      window.removeEventListener('afterprint', reset);
    };
  }, []);

  // The vendor directory is only needed for the ledger.
  const needsDirectory = activeTab === 'vendor' && !vendors.length;
  useEffect(() => {
    if (!needsDirectory) return;
    let current = true;
    getVendors({ routeId, lookup: 1 }).then(({ data }) => {
      if (!current || !Array.isArray(data)) return;
      setVendors(data);
      setSelectedVendorId(id => id || data[0]?.id || '');
    }).catch(() => { if (current) showToast('Unable to load vendors', 'error'); });
    return () => { current = false; };
  }, [needsDirectory, showToast, routeId]);

  const request = useRef(null);
  const fetchReport = useCallback(async () => {
    const id = Symbol('report');
    request.current = id;
    setReportData(null);
    setLoading(true);
    setPage(1);
    try {
      let res;
      switch (activeTab) {
        case 'shift':
          res = await getShiftReport({ routeId, date, shift });
          break;
        case 'daily':
          res = await getDailyReport({ routeId, date });
          break;
        case '10day':
          res = await get10DayReport({ routeId, startDate });
          break;
        case 'monthly':
          res = await getMonthlyReport({ routeId, year, month });
          break;
        case 'payment':
          res = await getPaymentReport({ routeId, startDate, endDate });
          break;
        case 'collection':
          res = await getCollectionReport({ routeId, startDate, endDate });
          break;
        case 'outstanding':
          res = await getOutstandingReport({ routeId });
          break;
        case 'vendor':
          if (!selectedVendorId) {
            setReportData(null);
            setLoading(false);
            return;
          }
          res = await getLedgerReport(selectedVendorId, { routeId, startDate, endDate });
          break;
        default:
          res = { data: null };
      }
      if (id === request.current) setReportData(res.data);
    } catch (err) {
      if (id !== request.current) return;
      showToast(err.response?.data?.message || 'Error loading report', 'error');
      setReportData(null);
    } finally {
      if (id === request.current) setLoading(false);
    }
  }, [routeId, activeTab, date, shift, startDate, endDate, year, month, selectedVendorId, showToast, setPage, setReportData, setLoading]);

  useEffect(() => {
    const timer = setTimeout(fetchReport, 0);
    return () => {
      clearTimeout(timer);
      request.current = null;
    };
  }, [fetchReport]);

  // Normalize tabular rows + summary KPIs across report shapes
  const { columns, rawRows, summaryCards } = useMemo(() => {
    if (!reportData) {
      return { columns: [], rawRows: [], summaryCards: [] };
    }

    if (activeTab === 'shift' || activeTab === 'daily' || activeTab === '10day' || activeTab === 'monthly') {
      const recs = Array.isArray(reportData.records) ? reportData.records : [];
      const totalQty = activeTab === 'shift'
        ? reportData.summary?.totalQuantity || 0
        : activeTab === 'daily'
          ? reportData.summary?.total?.qty || 0
          : reportData.totalQty || 0;
      const totalEarn = activeTab === 'shift'
        ? reportData.summary?.totalEarnings || 0
        : activeTab === 'daily'
          ? reportData.summary?.total?.earn || 0
          : reportData.totalEarn || 0;

      const cards = [
        { label: 'Total Records', value: recs.length, color: '#16A34A' },
        { label: 'Total Volume', value: `${Number(totalQty).toFixed(2)} L`, color: '#0284c7' },
        { label: 'Gross Amount', value: fmtINR(totalEarn), color: '#15803D' },
      ];
      if (activeTab === 'daily' && reportData.summary) {
        cards.push({
          label: 'Morning / Evening Split',
          value: `${Number(reportData.summary.morning?.qty || 0).toFixed(1)} / ${Number(reportData.summary.evening?.qty || 0).toFixed(1)} L`,
          color: '#F59E0B',
        });
      } else if (activeTab === '10day') {
        cards.push({
          label: 'Settlement Window',
          value: `${fmtDate(reportData.startDate)} → ${fmtDate(reportData.endDate)}`,
          color: '#8b5cf6',
        });
      } else {
        const avgRate = totalQty > 0 ? totalEarn / totalQty : 0;
        cards.push({ label: 'Avg Rate / L', value: fmtINR(avgRate), color: '#F59E0B' });
      }

      return {
        columns: ['Date', 'Vendor ID', 'Vendor Name', 'Route', 'Shift', 'Qty (L)', 'FAT %', 'SNF %', 'Amount (₹)'],
        rawRows: recs.map((r) => ({
          id: r.id,
          sortKey: r.date,
          searchText: `${r.vendor?.name || ''} ${r.vendor?.userId || ''} ${r.vendor?.route?.name || ''} ${r.shift}`.toLowerCase(),
          cells: [
            fmtDate(r.date),
            r.vendor?.userId || '—',
            r.vendor?.name || '—',
            r.vendor?.route?.name || 'Unassigned',
            r.shift,
            Number(r.quantity || 0).toFixed(2),
            Number(r.fat || 0).toFixed(1),
            Number(r.snf || 0).toFixed(1),
            fmtINR(r.totalPrice),
          ],
        })),
        summaryCards: cards,
      };
    }

    if (activeTab === 'payment') {
      const list = Array.isArray(reportData) ? reportData : [];
      const totalQty = list.reduce((a, r) => a + (r.quantity || 0), 0);
      const totalPay = list.reduce((a, r) => a + (r.totalPayment || 0), 0);
      return {
        columns: ['Vendor ID', 'Vendor Name', 'Route', 'Entries', 'Milk Qty (L)', 'Payable Amount (₹)'],
        rawRows: list.map((r, idx) => ({
          id: r.vendor?.userId || idx,
          sortKey: r.totalPayment || 0,
          searchText: `${r.vendor?.name || ''} ${r.vendor?.userId || ''} ${r.vendor?.route?.name || ''}`.toLowerCase(),
          cells: [
            r.vendor?.userId || '—',
            r.vendor?.name || '—',
            r.vendor?.route?.name || 'Unassigned',
            r.records?.length || 0,
            Number(r.quantity || 0).toFixed(2),
            fmtINR(r.totalPayment),
          ],
        })),
        summaryCards: [
          { label: 'Vendors in Cycle', value: list.length, color: '#16A34A' },
          { label: 'Total Volume', value: `${totalQty.toFixed(2)} L`, color: '#0284c7' },
          { label: 'Total Payment', value: fmtINR(totalPay), color: '#15803D' },
          { label: 'Date Range', value: `${fmtDate(startDate)} – ${fmtDate(endDate)}`, color: '#F59E0B' },
        ],
      };
    }

    if (activeTab === 'collection') {
      const list = Array.isArray(reportData) ? reportData : [];
      const totalQty = list.reduce((a, r) => a + (r.quantity || 0), 0);
      const totalEarn = list.reduce((a, r) => a + (r.earnings || 0), 0);
      return {
        columns: ['Route Name', 'Active Vendors', 'Milk Collected (L)', 'Gross Value (₹)'],
        rawRows: list.map((r, idx) => ({
          id: r.route || idx,
          sortKey: r.quantity || 0,
          searchText: `${r.route || ''}`.toLowerCase(),
          cells: [
            r.route,
            r.vendorCount || 0,
            Number(r.quantity || 0).toFixed(2),
            fmtINR(r.earnings),
          ],
        })),
        summaryCards: [
          { label: 'Routes Active', value: list.length, color: '#16A34A' },
          { label: 'Total Milk', value: `${totalQty.toFixed(2)} L`, color: '#0284c7' },
          { label: 'Total Value', value: fmtINR(totalEarn), color: '#15803D' },
          { label: 'Period', value: `${fmtDate(startDate)} – ${fmtDate(endDate)}`, color: '#F59E0B' },
        ],
      };
    }

    if (activeTab === 'outstanding') {
      const list = Array.isArray(reportData) ? reportData : [];
      const gross = list.reduce((a, r) => a + (r.grossEarnings || 0), 0);
      const feed = list.reduce((a, r) => a + (r.feedDeductions || 0), 0);
      const net = list.reduce((a, r) => a + (r.totalDue || 0), 0);
      return {
        columns: ['Vendor ID', 'Vendor Name', 'Route', 'Last Delivery', 'Total Milk (L)', 'Gross (₹)', 'Feed Deductions (₹)', 'Net Payable (₹)'],
        rawRows: list.map((r) => ({
          id: r.id,
          sortKey: r.totalDue || 0,
          searchText: `${r.name || ''} ${r.userId || ''} ${r.routeName || ''}`.toLowerCase(),
          cells: [
            r.userId,
            r.name,
            r.routeName || 'Unassigned',
            fmtDate(r.lastRecord),
            Number(r.totalLitres || 0).toFixed(2),
            fmtINR(r.grossEarnings),
            fmtINR(r.feedDeductions),
            fmtINR(r.totalDue),
          ],
        })),
        summaryCards: [
          { label: 'Active Vendors', value: list.length, color: '#3B82F6' },
          { label: 'Gross Earnings', value: fmtINR(gross), color: '#16A34A' },
          { label: 'Cattle Feed Deductions', value: fmtINR(feed), color: '#F59E0B' },
          { label: 'Net Payable', value: fmtINR(net), color: '#15803D' },
        ],
      };
    }

    if (activeTab === 'vendor') {
      const ledger = Array.isArray(reportData.ledger) ? reportData.ledger : [];
      const totalQty = ledger.reduce((a, r) => a + (r.quantity || 0), 0);
      return {
        columns: ['Date', 'Shift', 'Qty (L)', 'FAT %', 'SNF %', 'Entry Amount (₹)', 'Running Total (₹)'],
        rawRows: ledger.map((r) => ({
          id: r.id,
          sortKey: r.date,
          searchText: `${r.shift} ${fmtDate(r.date)}`.toLowerCase(),
          cells: [
            fmtDate(r.date),
            r.shift,
            Number(r.quantity || 0).toFixed(2),
            Number(r.fat || 0).toFixed(1),
            Number(r.snf || 0).toFixed(1),
            fmtINR(r.totalPrice),
            fmtINR(r.runningTotal),
          ],
        })),
        summaryCards: [
          { label: 'Vendor', value: reportData.vendor ? `${reportData.vendor.userId} • ${reportData.vendor.name}` : '—', color: '#3B82F6' },
          { label: 'Deliveries', value: ledger.length, color: '#16A34A' },
          { label: 'Total Milk', value: `${totalQty.toFixed(2)} L`, color: '#0284c7' },
          { label: 'Ledger Balance', value: fmtINR(reportData.grandTotal || 0), color: '#15803D' },
        ],
      };
    }

    return { columns: [], rawRows: [], summaryCards: [] };
  }, [reportData, activeTab, startDate, endDate]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q ? rawRows.filter((r) => r.searchText.includes(q)) : [...rawRows];
    list.sort((a, b) => {
      if (a.sortKey < b.sortKey) return sortAsc ? -1 : 1;
      if (a.sortKey > b.sortKey) return sortAsc ? 1 : -1;
      return 0;
    });
    return list;
  }, [rawRows, search, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const pagedRows = filteredRows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const handleExportCSV = () => {
    if (filteredRows.length === 0) {
      showToast('No rows available to export.', 'error');
      return;
    }
    const escapeCell = (val) => `"${String(val).replace(/"/g, '""')}"`;
    const csvLines = [
      columns.map(escapeCell).join(','),
      ...filteredRows.map((row) => row.cells.map(escapeCell).join(',')),
    ];
    const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `milkflow_${activeTab}_report_${defaults.today}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${filteredRows.length} rows to CSV.`);
  };

  const applyCyclePreset = (dayStart) => {
    const d = new Date(startDate || defaults.today);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    setStartDate(`${yyyy}-${mm}-${String(dayStart).padStart(2, '0')}`);
  };

  return (
    <DashboardLayout title={activeTab === '10day' ? 'Payments & 10-Day Settlements' : 'Reports Center'}>
      <Toast toast={toast} />

      {printing && createPortal(<div className="print-only">
        <h1>{TABS.find(tab => tab.id === activeTab)?.label}</h1>
        <table className="data-table">
          <thead><tr>{columns.map(col => <th key={col}>{col}</th>)}</tr></thead>
          <tbody>{filteredRows.map(row => <tr key={row.id}>{row.cells.map((cell,i) => <td key={i}>{cell}</td>)}</tr>)}</tbody>
        </table>
      </div>, document.body)}
      {/* Horizontal Tab Selector */}
      <div style={{
        display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 18,
        background: 'white', padding: 8, borderRadius: 14, border: '1px solid #e2e8f0',
      }}>
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => { setActiveTab(t.id); setSearch(''); setPage(1); }}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 6,
                padding: '8px 13px', borderRadius: 10, border: 'none', cursor: 'pointer',
                fontSize: '0.8rem', fontWeight: active ? 700 : 600,
                background: active ? '#16A34A' : 'transparent',
                color: active ? 'white' : '#475569',
                transition: 'all 0.15s',
              }}
            >
              <Icon size={14} /> {t.label}
            </button>
          );
        })}
      </div>

      {/* Parameter & Filter Bar */}
      <motion.div
        initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
        style={{
          background: 'white', borderRadius: 14, border: '1px solid #e2e8f0',
          padding: '16px 20px', marginBottom: 18,
          display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'flex-end',
        }}
      >
        {(activeTab === 'shift' || activeTab === 'daily') && (
          <div>
            <label style={{ display: 'block', fontSize: '0.68rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: 5 }}>
              Collection Date
            </label>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="form-input" style={{ width: 165 }} />
          </div>
        )}

        {activeTab === 'shift' && (
          <div>
            <label style={{ display: 'block', fontSize: '0.68rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: 5 }}>
              Shift
            </label>
            <select value={shift} onChange={(e) => setShift(e.target.value)} className="form-input" style={{ width: 140 }}>
              <option value="MORNING">MORNING</option>
              <option value="EVENING">EVENING</option>
            </select>
          </div>
        )}

        {activeTab === '10day' && (
          <>
            <div>
              <label style={{ display: 'block', fontSize: '0.68rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: 5 }}>
                Cycle Start Date
              </label>
              <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="form-input" style={{ width: 165 }} />
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              {[1, 11, 21].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => applyCyclePreset(d)}
                  style={{
                    padding: '9px 12px', borderRadius: 10, border: '1px solid #cbd5e1',
                    background: '#f8fafc', color: '#0f172a', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer',
                  }}
                >
                  {d === 1 ? '1st – 10th' : d === 11 ? '11th – 20th' : '21st – End'}
                </button>
              ))}
            </div>
          </>
        )}

        {activeTab === 'monthly' && (
          <>
            <div>
              <label style={{ display: 'block', fontSize: '0.68rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: 5 }}>
                Month
              </label>
              <select value={month} onChange={(e) => setMonth(e.target.value)} className="form-input" style={{ width: 130 }}>
                {Array.from({ length: 12 }, (_, idx) => (
                  <option key={idx + 1} value={String(idx + 1)}>
                    {new Date(2025, idx, 1).toLocaleString('en-IN', { month: 'long' })}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.68rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: 5 }}>
                Year
              </label>
              <input type="number" value={year} onChange={(e) => setYear(e.target.value)} className="form-input" style={{ width: 105 }} />
            </div>
          </>
        )}

        {activeTab === 'vendor' && (
          <div style={{ minWidth: 220 }}>
            <label style={{ display: 'block', fontSize: '0.68rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: 5 }}>
              Select Vendor
            </label>
            <select value={selectedVendorId} onChange={(e) => setSelectedVendorId(e.target.value)} className="form-input">
              {vendors.map((v) => (
                <option key={v.id} value={v.id}>{v.userId} — {v.name}</option>
              ))}
            </select>
          </div>
        )}

        {(activeTab === 'payment' || activeTab === 'collection' || activeTab === 'vendor') && (
          <>
            <div>
              <label style={{ display: 'block', fontSize: '0.68rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: 5 }}>
                From Date
              </label>
              <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="form-input" style={{ width: 160 }} />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.68rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: 5 }}>
                To Date
              </label>
              <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="form-input" style={{ width: 160 }} />
            </div>
          </>
        )}

        {/* Search & Actions */}
        <div style={{ flex: '1 1 200px', minWidth: 180 }}>
          <label style={{ display: 'block', fontSize: '0.68rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: 5 }}>
            Filter Results
          </label>
          <div style={{ position: 'relative' }}>
            <Search size={14} color="#94a3b8" style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)' }} />
            <input
              type="text"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              placeholder="Search vendor, route, or shift..."
              className="form-input"
              style={{ paddingLeft: 32 }}
            />
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, marginLeft: 'auto', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={fetchReport}
            disabled={loading}
            style={{
              padding: '9px 14px', borderRadius: 10, border: '1px solid #cbd5e1',
              background: 'white', color: '#0f172a', fontWeight: 700, fontSize: '0.8rem',
              cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6,
            }}
          >
            <RefreshCw size={14} /> Refresh
          </button>
          <button
            type="button"
            disabled={loading || !filteredRows.length} onClick={() => window.print()}
            style={{
              padding: '9px 14px', borderRadius: 10, border: '1px solid #cbd5e1',
              background: 'white', color: '#0f172a', fontWeight: 700, fontSize: '0.8rem',
              cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6,
            }}
          >
            <Printer size={14} /> Print
          </button>
          <button type="button" onClick={handleExportCSV} className="btn-primary" style={{ padding: '9px 15px', fontSize: '0.8rem' }}>
            <FileSpreadsheet size={15} /> Export CSV
          </button>
        </div>
      </motion.div>

      {/* Summary KPI Row */}
      {summaryCards.length > 0 && (
        <div className="stat-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14, marginBottom: 18 }}>
          {summaryCards.map((c) => (
            <div key={c.label} style={{ background: 'white', borderRadius: 14, border: '1px solid #e2e8f0', padding: '16px 18px' }}>
              <div style={{ fontSize: '0.68rem', fontWeight: 700, textTransform: 'uppercase', color: '#64748b', marginBottom: 6 }}>{c.label}</div>
              <div style={{ fontSize: '1.25rem', fontWeight: 800, color: c.color }}>{c.value}</div>
            </div>
          ))}
        </div>
      )}

      {/* Report Data Table */}
      <div style={{ background: 'white', borderRadius: 16, border: '1px solid #e2e8f0', overflow: 'hidden' }}>
        <div style={{ padding: '14px 20px', borderBottom: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ fontWeight: 800, fontSize: '0.95rem', color: '#0f172a' }}>
            {TABS.find((t) => t.id === activeTab)?.label} ({filteredRows.length} rows)
          </div>
          <button
            type="button"
            onClick={() => setSortAsc((s) => !s)}
            style={{
              background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8,
              padding: '5px 10px', fontSize: '0.75rem', fontWeight: 700, color: '#475569',
              cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5,
            }}
          >
            <ArrowUpDown size={13} /> Sort {sortAsc ? 'Asc' : 'Desc'}
          </button>
        </div>

        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                {columns.map((col) => (
                  <th key={col}>{col}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={Math.max(columns.length, 1)} style={{ padding: 40, textAlign: 'center', color: '#64748b' }}>
                    Loading report data...
                  </td>
                </tr>
              ) : pagedRows.length === 0 ? (
                <tr>
                  <td colSpan={Math.max(columns.length, 1)} style={{ padding: 40, textAlign: 'center', color: '#94a3b8' }}>
                    No records matched the selected parameters.
                  </td>
                </tr>
              ) : (
                pagedRows.map((row) => (
                  <tr key={row.id}>
                    {row.cells.map((cell, idx) => (
                      <td key={idx} style={{ fontWeight: idx === row.cells.length - 1 ? 800 : 500 }}>
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Controls */}
        {filteredRows.length > PAGE_SIZE && (
          <div style={{
            padding: '12px 20px', borderTop: '1px solid #f1f5f9',
            display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8rem', color: '#475569',
          }}>
            <span>Page {page} of {totalPages}</span>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                aria-label="Previous page" disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                style={{ padding: '6px 10px', borderRadius: 8, border: '1px solid #e2e8f0', background: 'white', cursor: page <= 1 ? 'not-allowed' : 'pointer' }}
              >
                <ChevronLeft size={14} />
              </button>
              <button
                type="button"
                aria-label="Next page" disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                style={{ padding: '6px 10px', borderRadius: 8, border: '1px solid #e2e8f0', background: 'white', cursor: page >= totalPages ? 'not-allowed' : 'pointer' }}
              >
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
