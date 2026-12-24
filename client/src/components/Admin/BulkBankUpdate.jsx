import { useNavigate } from 'react-router-dom';
import { useState, useRef, useEffect, useMemo } from 'react';
import DashboardLayout from '../Layout/DashboardLayout';
import { getRoutes } from '../../services/routeService';
import { previewBulkBankUpdate, commitBulkBankUpdate, revertBulkBankUpdate } from '../../services/bankService';
import useToast from '../../hooks/useToast';
import { Toast } from '../Common/ToastBanner';
import {
  UploadCloud, AlertTriangle, CheckCircle2,
  ArrowRight, ShieldAlert, RefreshCw, CheckSquare, Square, Building2
} from 'lucide-react';

export default function BulkBankUpdate() {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);
  const { toast, showToast } = useToast();

  const [routes, setRoutes] = useState([]);
  const [selectedRouteId, setSelectedRouteId] = useState('');
  const [matchMode, setMatchMode] = useState('ROUTE_MEMBER_ID');
  const [selectedSheet, setSelectedSheet] = useState('ALL');

  const [selectedFile, setSelectedFile] = useState(null);
  const [fileContent, setFileContent] = useState('');
  const [dragActive, setDragActive] = useState(false);

  const [stage, setStage] = useState('IDLE'); // IDLE | LOADING | PREVIEW | COMMITTING | DONE
  const [preview, setPreview] = useState(null);
  const [filterTab, setFilterTab] = useState('DIFFERENT');
  const [selectedKeys, setSelectedKeys] = useState(new Set());
  const [keepOriginalIfscKeys, setKeepOriginalIfscKeys] = useState(new Set());
  const [confirmWarning, setConfirmWarning] = useState(false);
  const [commitResult, setCommitResult] = useState(null);
  const [reverting, setReverting] = useState(false);

  useEffect(() => {
    getRoutes()
      .then((res) => setRoutes(Array.isArray(res.data) ? res.data : []))
      .catch(() => setRoutes([]));
  }, []);

  const runPreview = async (content, name, routeId, sheetName, mode) => {
    setStage('LOADING');
    setConfirmWarning(false);
    setCommitResult(null);
    try {
      const res = await previewBulkBankUpdate({
        fileContent: content,
        fileName: name,
        routeId: routeId || null,
        sheetName: sheetName || 'ALL',
        matchMode: mode || 'ROUTE_MEMBER_ID',
      });
      const data = res.data;
      setPreview(data);
      const diffKeys = new Set(
        (data.rows || [])
          .filter((r) => r.status === 'DIFFERENT')
          .map((r) => r.key)
      );
      setSelectedKeys(diffKeys);
      setKeepOriginalIfscKeys(new Set());
      setFilterTab(diffKeys.size > 0 ? 'DIFFERENT' : 'ALL');
      setStage('PREVIEW');
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to analyze Excel file', 'error');
      setStage('IDLE');
    }
  };

  const handleFile = (file) => {
    if (!file) return;
    const ext = file.name.split('.').pop().toLowerCase();
    if (!['xlsx', 'xls', 'csv'].includes(ext)) {
      showToast('Please upload a valid .xlsx, .xls, or .csv file.', 'error');
      return;
    }
    setSelectedFile(file);
    setSelectedSheet('ALL');
    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = ev.target.result;
      setFileContent(dataUrl);
      runPreview(dataUrl, file.name, selectedRouteId, 'ALL', matchMode);
    };
    reader.onerror = () => {
      showToast('Unable to read the selected file.', 'error');
    };
    reader.readAsDataURL(file);
  };

  const handleReanalyze = (nextRouteId = selectedRouteId, nextSheet = selectedSheet, nextMode = matchMode) => {
    if (!fileContent || !selectedFile) return;
    runPreview(fileContent, selectedFile.name, nextRouteId, nextSheet, nextMode);
  };

  const toggleKey = (key) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const selectableDiffRows = useMemo(
    () => (preview?.rows || []).filter((r) => r.status === 'DIFFERENT'),
    [preview]
  );

  const toggleKeepOriginalIfsc = (key) => {
    setKeepOriginalIfscKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const resetPreviewSelections = () => {
    const diffKeys = new Set(selectableDiffRows.map((r) => r.key));
    setSelectedKeys(diffKeys);
    setKeepOriginalIfscKeys(new Set());
    setConfirmWarning(false);
    showToast('↩ Reset selections and auto-rectified IFSC choices.', 'info');
  };

  const handleRevertAppliedBatch = async () => {
    if (!commitResult?.revertToken) return;
    setReverting(true);
    try {
      const res = await revertBulkBankUpdate({ revertToken: commitResult.revertToken });
      showToast(`↩ Reverted ${res.data.revertedVendors} vendor record(s) back to their previous values!`);
      setCommitResult(null);
      handleReanalyze(selectedRouteId, selectedSheet, matchMode);
    } catch (err) {
      showToast(err.response?.data?.message || 'Error reverting bulk update batch', 'error');
    } finally {
      setReverting(false);
    }
  };

  const toggleSelectAllDiffs = () => {
    if (selectedKeys.size === selectableDiffRows.length) {
      setSelectedKeys(new Set());
    } else {
      setSelectedKeys(new Set(selectableDiffRows.map((r) => r.key)));
    }
  };

  const filteredRows = useMemo(() => {
    const rows = preview?.rows || [];
    if (filterTab === 'DIFFERENT') return rows.filter((r) => r.status === 'DIFFERENT');
    if (filterTab === 'ACC_DIFF') return rows.filter((r) => r.changes?.accountChanged);
    if (filterTab === 'NAME_DIFF') return rows.filter((r) => r.changes?.nameChanged);
    if (filterTab === 'WARNINGS') return rows.filter((r) => (r.warnings || []).length > 0);
    if (filterTab === 'NOT_IN_DB') return rows.filter((r) => r.status === 'NOT_IN_DB');
    if (filterTab === 'UNCHANGED') return rows.filter((r) => r.status === 'UNCHANGED');
    return rows;
  }, [preview, filterTab]);

  const selectedSummary = useMemo(() => {
    const chosen = (preview?.rows || []).filter((r) => selectedKeys.has(r.key) && r.status === 'DIFFERENT');
    return {
      total: chosen.length,
      names: chosen.filter((r) => r.changes?.nameChanged).length,
      accounts: chosen.filter((r) => r.changes?.accountChanged).length,
      bankMeta: chosen.filter((r) => r.changes?.bankChanged || r.changes?.ifscChanged).length,
      withWarnings: chosen.filter((r) => (r.warnings || []).length > 0).length,
      rows: chosen,
    };
  }, [preview, selectedKeys]);

  const handleOneClickCommit = async () => {
    if (!confirmWarning) {
      showToast('Please check the warning confirmation box first.', 'warning');
      return;
    }
    if (selectedSummary.rows.length === 0) {
      showToast('Select at least one differing row to update.', 'warning');
      return;
    }

    setStage('COMMITTING');
    try {
      const payload = {
        confirmOverwrite: true,
        fileName: preview?.fileName || selectedFile?.name || 'bulk_accounts.xlsx',
        updates: selectedSummary.rows.map((r) => {
          const useOriginalIfsc = keepOriginalIfscKeys.has(r.key) && r.incoming.ifscRectifiedFrom;
          return {
            dbUserId: r.existing.dbUserId,
            newName: r.incoming.name,
            newAccountNumber: r.incoming.accountNumber,
            newBankName: r.incoming.bankName,
            newIfscCode: useOriginalIfsc ? r.incoming.ifscRectifiedFrom : r.incoming.ifscCode,
            updateName: r.changes.nameChanged,
            updateAccount: r.changes.accountChanged,
            updateBankMeta: r.changes.bankChanged || r.changes.ifscChanged,
          };
        }),
      };
      const res = await commitBulkBankUpdate(payload);
      setCommitResult(res.data);
      setStage('DONE');
      showToast(`Updated ${res.data.updatedVendors} vendor record(s) without deleting any data!`);
    } catch (err) {
      showToast(err.response?.data?.message || 'Error applying bulk updates', 'error');
      setStage('PREVIEW');
    }
  };

  return (
    <DashboardLayout title="Bulk Account & Name Update">
      <Toast toast={toast} />

      {/* Top Info + Controls Card */}
      <div
        style={{
          background: 'white',
          borderRadius: 18,
          padding: 24,
          border: '1px solid #dcfce7',
          marginBottom: 20,
          boxShadow: '0 2px 8px rgba(0,0,0,0.04)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12, marginBottom: 18 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: '#052e16', display: 'flex', alignItems: 'center', gap: 8 }}>
              <Building2 size={20} color="#16a34a" /> Bulk Bank Account & Member Name Updater
            </h2>
            <p style={{ margin: '4px 0 0', fontSize: '0.85rem', color: '#475569' }}>
              Upload a multi-sheet Excel payment file to compare existing PostgreSQL bank accounts &amp; names against your sheet, review warnings, and update differences in one click. <strong>No vendors or milk records are ever deleted.</strong>
            </p>
          </div>
        </div>

        {/* Options Row */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14, marginBottom: 18 }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#16a34a', textTransform: 'uppercase', marginBottom: 6 }}>
              Target Route
            </label>
            <select
              value={selectedRouteId}
              onChange={(e) => {
                const v = e.target.value;
                setSelectedRouteId(v);
                if (fileContent) handleReanalyze(v, selectedSheet, matchMode);
              }}
              style={{ width: '100%', padding: '10px 12px', borderRadius: 10, border: '1.5px solid #dcfce7', fontWeight: 600, fontSize: '0.85rem', background: 'white' }}
            >
              <option value="">Auto-Detect Route from Sheet / Banner</option>
              {routes.map((r) => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#16a34a', textTransform: 'uppercase', marginBottom: 6 }}>
              Match Strategy
            </label>
            <select
              value={matchMode}
              onChange={(e) => {
                const v = e.target.value;
                setMatchMode(v);
                if (fileContent) handleReanalyze(selectedRouteId, selectedSheet, v);
              }}
              style={{ width: '100%', padding: '10px 12px', borderRadius: 10, border: '1.5px solid #dcfce7', fontWeight: 600, fontSize: '0.85rem', background: 'white' }}
            >
              <option value="ROUTE_MEMBER_ID">Match by Route + Member ID (M.NO)</option>
              <option value="ACCOUNT_NUMBER">Match by Existing Account Number</option>
              <option value="AUTO">Auto (Route + M.NO, fallback to Account)</option>
            </select>
          </div>

          {preview?.sheetNames?.length > 0 && (
            <div>
              <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#16a34a', textTransform: 'uppercase', marginBottom: 6 }}>
                Workbook Sheet
              </label>
              <select
                value={selectedSheet}
                onChange={(e) => {
                  const v = e.target.value;
                  setSelectedSheet(v);
                  if (fileContent) handleReanalyze(selectedRouteId, v, matchMode);
                }}
                style={{ width: '100%', padding: '10px 12px', borderRadius: 10, border: '1.5px solid #dcfce7', fontWeight: 600, fontSize: '0.85rem', background: 'white' }}
              >
                <option value="ALL">All Vendor Sheets (Skip TOTAL PAYMENT)</option>
                {preview.sheetNames.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Dropzone */}
        <div
          onDragEnter={(e) => { e.preventDefault(); setDragActive(true); }}
          onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
          onDragLeave={(e) => { e.preventDefault(); setDragActive(false); }}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            if (e.dataTransfer.files?.[0]) handleFile(e.dataTransfer.files[0]);
          }}
          onClick={() => fileInputRef.current?.click()}
          style={{
            border: `2px dashed ${dragActive ? '#16a34a' : '#bbf7d0'}`,
            background: dragActive ? '#f0fdf4' : '#f8fafc',
            borderRadius: 14,
            padding: '26px 20px',
            textAlign: 'center',
            cursor: 'pointer',
            transition: 'all 0.2s',
          }}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={(e) => handleFile(e.target.files?.[0])}
            style={{ display: 'none' }}
          />
          <UploadCloud size={34} color="#16a34a" style={{ marginBottom: 8 }} />
          <div style={{ fontWeight: 700, color: '#052e16', fontSize: '0.95rem' }}>
            {selectedFile ? `Loaded: ${selectedFile.name}` : 'Click or drag & drop Excel sheet (.xlsx, .xls, .csv)'}
          </div>
          <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: 4 }}>
            Supports multi-sheet workbooks (UDUMBIYAM, LATHUVADI, 101, SBI ACC) with M.NO, MEMBER NAME, A/C NO, BANK &amp; IFSC CODE
          </div>
        </div>
      </div>

      {/* Loading Indicator */}
      {stage === 'LOADING' && (
        <div style={{ background: 'white', borderRadius: 16, padding: 28, textAlign: 'center', border: '1px solid #dcfce7', marginBottom: 20 }}>
          <RefreshCw size={26} color="#16a34a" className="animate-spin" style={{ margin: '0 auto 10px' }} />
          <div style={{ fontWeight: 700, color: '#052e16' }}>Comparing uploaded Excel rows against encrypted PostgreSQL records...</div>
        </div>
      )}

      {/* Done Result */}
      {stage === 'DONE' && commitResult && (
        <div
          style={{
            background: '#f0fdf4',
            border: '2px solid #22c55e',
            borderRadius: 16,
            padding: 24,
            marginBottom: 20,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: '#15803d', fontWeight: 800, fontSize: '1.05rem', marginBottom: 8 }}>
            <CheckCircle2 size={22} /> Bulk Account &amp; Name Update Completed
          </div>
          <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', fontSize: '0.9rem', color: '#052e16' }}>
            <span><strong>Vendors Updated:</strong> {commitResult.updatedVendors}</span>
            <span><strong>Names Updated:</strong> {commitResult.namesUpdated}</span>
            <span><strong>Account Numbers Updated:</strong> {commitResult.accountsUpdated}</span>
            <span><strong>Skipped:</strong> {commitResult.skipped}</span>
          </div>
          {commitResult.errors?.length > 0 && (
            <div style={{ marginTop: 10, fontSize: '0.82rem', color: '#b45309' }}>
              Notes: {commitResult.errors.join(' | ')}
            </div>
          )}
          <div style={{ marginTop: 14, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {commitResult.revertToken && (
              <button
                disabled={reverting}
                onClick={handleRevertAppliedBatch}
                style={{ background: '#fffbeb', color: '#b45309', border: '1.5px solid #f59e0b', borderRadius: 9, padding: '8px 16px', fontWeight: 800, cursor: 'pointer' }}
              >
                {reverting ? 'Reverting...' : '↩ Revert All Applied Changes'}
              </button>
            )}
            <button
              onClick={() => handleReanalyze(selectedRouteId, selectedSheet, matchMode)}
              style={{ background: '#16a34a', color: 'white', border: 'none', borderRadius: 9, padding: '8px 16px', fontWeight: 700, cursor: 'pointer' }}
            >
              Re-Check Diff Now
            </button>
            <button
              onClick={() => { navigate('/admin/vendors'); }}
              style={{ background: 'white', color: '#052e16', border: '1px solid #bbf7d0', borderRadius: 9, padding: '8px 16px', fontWeight: 700, cursor: 'pointer' }}
            >
              Open Vendor Management
            </button>
          </div>
        </div>
      )}

      {/* Preview & Warning Section */}
      {preview && (stage === 'PREVIEW' || stage === 'COMMITTING') && (
        <div>
          {/* KPI Summary Strip */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12, marginBottom: 16 }}>
            {[
              { label: 'Rows Scanned', val: preview.summary.totalScanned, color: '#0f172a', bg: 'white' },
              { label: 'Differences Found', val: preview.summary.differentCount, color: '#b45309', bg: '#fffbeb' },
              { label: 'Account Changes', val: preview.summary.accountChangeCount, color: '#dc2626', bg: '#fef2f2' },
              { label: 'Name Changes', val: preview.summary.nameChangeCount, color: '#7c3aed', bg: '#f5f3ff' },
              { label: 'Already Matching', val: preview.summary.unchangedCount, color: '#15803d', bg: '#f0fdf4' },
              { label: 'Not Found in DB', val: preview.summary.notInDbCount, color: '#475569', bg: '#f8fafc' },
            ].map((k) => (
              <div key={k.label} style={{ background: k.bg, borderRadius: 14, padding: '14px 16px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>{k.label}</div>
                <div style={{ fontSize: '1.45rem', fontWeight: 800, color: k.color, marginTop: 2 }}>{k.val}</div>
              </div>
            ))}
          </div>

          {/* Mandatory Warning Banner BEFORE Changing */}
          <div
            style={{
              background: selectedSummary.total > 0 ? '#fffbeb' : '#f0fdf4',
              border: `2px solid ${selectedSummary.total > 0 ? '#f59e0b' : '#22c55e'}`,
              borderRadius: 16,
              padding: 20,
              marginBottom: 18,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
              <ShieldAlert size={24} color={selectedSummary.total > 0 ? '#d97706' : '#16a34a'} style={{ flexShrink: 0, marginTop: 2 }} />
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 800, fontSize: '1rem', color: '#78350f', marginBottom: 4 }}>
                  {selectedSummary.total > 0
                    ? `WARNING: You are about to overwrite ${selectedSummary.total} existing vendor record(s) in PostgreSQL`
                    : 'No differences selected for overwrite'}
                </div>
                <div style={{ fontSize: '0.86rem', color: '#78350f', lineHeight: 1.5 }}>
                  Selected changes: <strong>{selectedSummary.names}</strong> member name update(s),{' '}
                  <strong>{selectedSummary.accounts}</strong> encrypted bank account overwrite(s), and{' '}
                  <strong>{selectedSummary.bankMeta}</strong> bank/IFSC update(s).
                  {selectedSummary.withWarnings > 0 && (
                    <span style={{ color: '#b91c1c', fontWeight: 700 }}>
                      {' '}⚠️ {selectedSummary.withWarnings} selected row(s) have collision or IFSC format warnings — please inspect the table below carefully!
                    </span>
                  )}
                  <div style={{ marginTop: 4, color: '#166534', fontWeight: 600 }}>
                    🛡️ Safety guarantee: No vendors, bank accounts, or milk collection records will be deleted. Blank Excel accounts keep the existing account intact.
                  </div>
                </div>

                {selectedSummary.total > 0 && (
                  <div style={{ marginTop: 14, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, paddingTop: 12, borderTop: '1px solid #fde68a' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: '0.86rem', fontWeight: 700, color: '#78350f' }}>
                      <input
                        type="checkbox"
                        checked={confirmWarning}
                        onChange={(e) => setConfirmWarning(e.target.checked)}
                        style={{ width: 17, height: 17, accentColor: '#d97706' }}
                      />
                      I have reviewed the Existing vs. New differences below and confirm updating all selected records.
                    </label>

                    <button
                      disabled={!confirmWarning || stage === 'COMMITTING'}
                      onClick={handleOneClickCommit}
                      style={{
                        background: confirmWarning ? 'linear-gradient(135deg,#dc2626,#b91c1c)' : '#cbd5e1',
                        color: 'white',
                        border: 'none',
                        borderRadius: 10,
                        padding: '11px 22px',
                        fontSize: '0.88rem',
                        fontWeight: 800,
                        cursor: confirmWarning ? 'pointer' : 'not-allowed',
                        boxShadow: confirmWarning ? '0 4px 12px rgba(220,38,38,0.28)' : 'none',
                      }}
                    >
                      {stage === 'COMMITTING'
                        ? 'Updating PostgreSQL...'
                        : `Update ${selectedSummary.total} Selected Difference(s) in One Click`}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Filter Tabs + Select All */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {[
                { id: 'DIFFERENT', label: `Differences (${preview.summary.differentCount})` },
                { id: 'ACC_DIFF', label: `Account Changes (${preview.summary.accountChangeCount})` },
                { id: 'NAME_DIFF', label: `Name Changes (${preview.summary.nameChangeCount})` },
                { id: 'WARNINGS', label: `Warnings (${preview.summary.warningCount})` },
                { id: 'NOT_IN_DB', label: `Not In DB (${preview.summary.notInDbCount})` },
                { id: 'UNCHANGED', label: `Matching (${preview.summary.unchangedCount})` },
                { id: 'ALL', label: `All (${preview.rows.length})` },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setFilterTab(t.id)}
                  style={{
                    padding: '7px 14px',
                    borderRadius: 9,
                    border: filterTab === t.id ? '1.5px solid #16a34a' : '1px solid #e2e8f0',
                    background: filterTab === t.id ? '#dcfce7' : 'white',
                    color: filterTab === t.id ? '#166534' : '#475569',
                    fontWeight: 700,
                    fontSize: '0.8rem',
                    cursor: 'pointer',
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {selectableDiffRows.length > 0 && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  onClick={resetPreviewSelections}
                  style={{
                    background: '#fffbeb',
                    border: '1px solid #fde68a',
                    borderRadius: 9,
                    padding: '7px 14px',
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    color: '#b45309',
                  }}
                >
                  ↩ Reset Selection
                </button>
                <button
                  onClick={toggleSelectAllDiffs}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    background: 'white',
                    border: '1px solid #cbd5e1',
                    borderRadius: 9,
                    padding: '7px 14px',
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    color: '#0f172a',
                  }}
                >
                  {selectedKeys.size === selectableDiffRows.length ? <CheckSquare size={15} color="#16a34a" /> : <Square size={15} />}
                  {selectedKeys.size === selectableDiffRows.length ? 'Unselect All Differences' : 'Select All Differences'}
                </button>
              </div>
            )}
          </div>

          {/* Side-by-Side Diff Table */}
          <div style={{ background: 'white', borderRadius: 16, border: '1px solid #dcfce7', overflow: 'hidden', boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }}>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                <thead>
                  <tr style={{ background: '#f0fdf4', borderBottom: '1px solid #dcfce7', textAlign: 'left', color: '#166534' }}>
                    <th style={{ padding: '12px 10px', width: 38 }}>Sel</th>
                    <th style={{ padding: '12px 10px' }}>Sheet / Route / M.NO</th>
                    <th style={{ padding: '12px 10px' }}>Member Name (Existing → New)</th>
                    <th style={{ padding: '12px 10px' }}>Account No (Existing → New)</th>
                    <th style={{ padding: '12px 10px' }}>Bank / IFSC (Existing → New)</th>
                    <th style={{ padding: '12px 10px' }}>Status &amp; Warnings</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRows.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ padding: 28, textAlign: 'center', color: '#64748b' }}>
                        No rows in this filter view.
                      </td>
                    </tr>
                  ) : (
                    filteredRows.map((row) => {
                      const canSelect = row.status === 'DIFFERENT';
                      const isChecked = selectedKeys.has(row.key);
                      const rowBg = row.status === 'DIFFERENT'
                        ? (row.warnings?.length > 0 ? '#fffbeb' : '#ffffff')
                        : row.status === 'NOT_IN_DB'
                        ? '#f8fafc'
                        : '#f0fdf4';

                      return (
                        <tr key={row.key} style={{ borderBottom: '1px solid #f1f5f9', background: rowBg, verticalAlign: 'top' }}>
                          <td style={{ padding: '11px 10px' }}>
                            {canSelect && (
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => toggleKey(row.key)}
                                style={{ width: 16, height: 16, accentColor: '#16a34a', cursor: 'pointer' }}
                              />
                            )}
                          </td>

                          <td style={{ padding: '11px 10px' }}>
                            <div style={{ fontWeight: 700, color: '#052e16' }}>{row.routeName}</div>
                            <div style={{ color: '#475569', fontSize: '0.76rem' }}>
                              Sheet: {row.sheetName} (Row {row.excelRowNumber})
                            </div>
                            <div style={{ color: '#0369a1', fontWeight: 700, fontSize: '0.76rem' }}>
                              M.NO: {row.memberId || '-'} {row.existing?.userId ? `• ${row.existing.userId}` : ''}
                            </div>
                          </td>

                          <td style={{ padding: '11px 10px' }}>
                            {row.existing ? (
                              row.changes.nameChanged ? (
                                <div>
                                  <div style={{ color: '#dc2626', textDecoration: 'line-through', fontSize: '0.78rem' }}>{row.existing.name || '—'}</div>
                                  <div style={{ color: '#15803d', fontWeight: 800, display: 'flex', alignItems: 'center', gap: 4 }}>
                                    <ArrowRight size={13} /> {row.incoming.name}
                                  </div>
                                </div>
                              ) : (
                                <span style={{ color: '#334155', fontWeight: 600 }}>{row.existing.name}</span>
                              )
                            ) : (
                              <span style={{ color: '#0f172a', fontWeight: 600 }}>{row.incoming.name || '—'}</span>
                            )}
                          </td>

                          <td style={{ padding: '11px 10px', fontFamily: 'monospace' }}>
                            {row.existing ? (
                              row.changes.accountChanged ? (
                                <div>
                                  <div style={{ color: '#dc2626', textDecoration: 'line-through', fontSize: '0.78rem' }}>{row.existing.accountNumber || '(empty)'}</div>
                                  <div style={{ color: '#15803d', fontWeight: 800, display: 'flex', alignItems: 'center', gap: 4 }}>
                                    <ArrowRight size={13} /> {row.incoming.accountNumber}
                                    {row.changes.leadingZeroOnly && (
                                      <span style={{ fontFamily: 'sans-serif', fontSize: '0.68rem', background: '#dbeafe', color: '#1d4ed8', padding: '1px 6px', borderRadius: 6 }}>
                                        Leading 0
                                      </span>
                                    )}
                                  </div>
                                </div>
                              ) : (
                                <span style={{ color: '#334155' }}>{row.existing.accountNumber || '—'}</span>
                              )
                            ) : (
                              <span style={{ color: '#0f172a' }}>{row.incoming.accountNumber || '—'}</span>
                            )}
                          </td>

                          <td style={{ padding: '11px 10px' }}>
                            {row.existing ? (
                              (row.changes.bankChanged || row.changes.ifscChanged) ? (
                                <div>
                                  <div style={{ color: '#dc2626', textDecoration: 'line-through', fontSize: '0.76rem' }}>
                                    {row.existing.bankName || '—'} {row.existing.ifscCode ? `(${row.existing.ifscCode})` : ''}
                                  </div>
                                  <div style={{ color: '#15803d', fontWeight: 700, fontSize: '0.78rem' }}>
                                    → {row.incoming.bankName || row.existing.bankName || '—'}{' '}
                                    {(keepOriginalIfscKeys.has(row.key) && row.incoming.ifscRectifiedFrom)
                                      ? `(${row.incoming.ifscRectifiedFrom})`
                                      : (row.incoming.ifscCode ? `(${row.incoming.ifscCode})` : '')}
                                    {row.incoming.ifscRectifiedFrom && (
                                      <button
                                        type="button"
                                        onClick={() => toggleKeepOriginalIfsc(row.key)}
                                        style={{
                                          marginLeft: 6,
                                          background: keepOriginalIfscKeys.has(row.key) ? '#fef3c7' : '#dbeafe',
                                          color: keepOriginalIfscKeys.has(row.key) ? '#92400e' : '#1d4ed8',
                                          border: 'none',
                                          padding: '2px 7px',
                                          borderRadius: 6,
                                          fontSize: '0.68rem',
                                          fontWeight: 700,
                                          cursor: 'pointer',
                                        }}
                                      >
                                        {keepOriginalIfscKeys.has(row.key)
                                          ? `Using Original (${row.incoming.ifscRectifiedFrom}) • Use ${row.incoming.ifscCode}`
                                          : `Fixed from ${row.incoming.ifscRectifiedFrom} • ↩ Revert`}
                                      </button>
                                    )}
                                  </div>
                                </div>
                              ) : (
                                <span style={{ color: '#334155', fontSize: '0.78rem' }}>
                                  {row.existing.bankName || '—'} {row.existing.ifscCode ? `(${row.existing.ifscCode})` : ''}
                                </span>
                              )
                            ) : (
                              <span style={{ color: '#0f172a', fontSize: '0.78rem' }}>
                                {row.incoming.bankName || '—'} {row.incoming.ifscCode ? `(${row.incoming.ifscCode})` : ''}
                              </span>
                            )}
                          </td>

                          <td style={{ padding: '11px 10px' }}>
                            <span
                              style={{
                                display: 'inline-block',
                                padding: '2px 8px',
                                borderRadius: 99,
                                fontSize: '0.7rem',
                                fontWeight: 800,
                                background: row.status === 'DIFFERENT' ? '#fef3c7' : row.status === 'NOT_IN_DB' ? '#e2e8f0' : '#dcfce7',
                                color: row.status === 'DIFFERENT' ? '#92400e' : row.status === 'NOT_IN_DB' ? '#475569' : '#166534',
                                marginBottom: row.warnings?.length ? 4 : 0,
                              }}
                            >
                              {row.status === 'DIFFERENT' ? 'DIFFERENT' : row.status === 'NOT_IN_DB' ? 'NOT IN DB' : 'MATCHING'}
                            </span>
                            {(row.warnings || []).map((w, idx) => (
                              <div key={idx} style={{ fontSize: '0.74rem', color: '#b45309', display: 'flex', alignItems: 'flex-start', gap: 4, marginTop: 3 }}>
                                <AlertTriangle size={12} style={{ flexShrink: 0, marginTop: 2 }} />
                                <span>{w}</span>
                              </div>
                            ))}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
