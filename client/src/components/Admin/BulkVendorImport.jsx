import React, { useState, useRef, useEffect } from 'react';
import { motion } from 'framer-motion';
import DashboardLayout from '../Layout/DashboardLayout';
import { getRoutes } from '../../services/routeService';
import {
  UploadCloud, FileSpreadsheet, CheckCircle2, AlertCircle, AlertTriangle,
  Play, RefreshCw, UserPlus, ShieldCheck, Check, Building2, CreditCard, MapPin
} from 'lucide-react';

const fadeUp = (d = 0) => ({
  initial: { opacity: 0, y: 15 },
  animate: { opacity: 1, y: 0 },
  transition: { type: 'spring', stiffness: 320, damping: 28, delay: d }
});

export default function BulkVendorImport() {
  const token = localStorage.getItem('token');
  const fileInputRef = useRef(null);

  // File & Upload state
  const [selectedFile, setSelectedFile] = useState(null);
  const [dragActive, setDragActive] = useState(false);
  const [fileContent, setFileContent] = useState('');

  // Progress state
  const [uploadProgress, setUploadProgress] = useState(0);
  const [stage, setStage] = useState('IDLE'); // 'IDLE' | 'READING' | 'VALIDATING' | 'PREVIEW' | 'IMPORTING' | 'SUCCESS'
  const [stageText, setStageText] = useState('');

  // Preview Response Data
  const [previewData, setPreviewData] = useState(null);
  const [filterMode, setFilterMode] = useState('ALL'); // 'ALL' | 'NEW' | 'UPDATE' | 'INVALID'

  // Route Auto-Assignment state
  const [routes, setRoutes] = useState([]);
  const [selectedRouteId, setSelectedRouteId] = useState('');

  // Fetch available routes for auto-assignment
  useEffect(() => {
    getRoutes()
      .then(res => setRoutes(Array.isArray(res.data) ? res.data : []))
      .catch(() => setRoutes([]));
  }, []);

  // Final Execution Metrics
  const [importResult, setImportResult] = useState(null);

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') setDragActive(true);
    else if (e.type === 'dragleave') setDragActive(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processExcelFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      processExcelFile(e.target.files[0]);
    }
  };

  const processExcelFile = (file) => {
    const ext = file.name.split('.').pop().toLowerCase();
    if (ext !== 'xlsx' && ext !== 'xls' && ext !== 'csv') {
      alert('Please upload a valid Excel file (.xlsx or .xls).');
      return;
    }

    if (file.size > 50 * 1024 * 1024) {
      alert('File size exceeds 50MB limit.');
      return;
    }

    setSelectedFile(file);
    setPreviewData(null);
    setImportResult(null);
    setStage('READING');
    setStageText('Reading Excel spreadsheet...');
    setUploadProgress(30);

    const reader = new FileReader();
    reader.onload = async (event) => {
      const content = event.target.result;
      setFileContent(content);
      setUploadProgress(60);
      setStage('VALIDATING');
      setStageText('Formatting Vendor Codes, validating IFSCs, and checking existing records...');

      setTimeout(() => {
        setUploadProgress(85);
        fetchPreview(content, file.name, selectedRouteId);
      }, 400);
    };

    reader.onerror = () => {
      alert('Error reading Excel file');
      setStage('IDLE');
    };

    reader.readAsDataURL(file);
  };

  const fetchPreview = async (content, fileName, routeId) => {
    try {
      const res = await fetch('http://localhost:5000/api/vendors/bulk-import-preview', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          fileContent: content,
          fileName,
          routeId: routeId || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        alert(data.message || 'Error generating vendor preview');
        setStage('IDLE');
        return;
      }

      setUploadProgress(100);
      setPreviewData(data);
      setStage('PREVIEW');
    } catch (err) {
      alert('Failed to communicate with backend server.');
      setStage('IDLE');
    }
  };

  const handleRouteChange = (newRouteId) => {
    setSelectedRouteId(newRouteId);
    if (fileContent && selectedFile && stage === 'PREVIEW') {
      fetchPreview(fileContent, selectedFile.name, newRouteId);
    }
  };

  const handleCommitImport = async () => {
    if (!previewData || !previewData.rows) return;

    const validRows = previewData.rows.filter(r => r.status === 'NEW_VENDOR' || r.status === 'EXISTING_VENDOR');

    if (validRows.length === 0) {
      alert('No valid vendor rows available to import.');
      return;
    }

    setStage('IMPORTING');
    setStageText('Creating/updating vendors, encrypting account numbers, and saving payment records...');

    try {
      const res = await fetch('http://localhost:5000/api/vendors/bulk-import-commit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          selectedRows: validRows,
          fileName: previewData.fileName,
          routeId: selectedRouteId || undefined,
        }),
      });

      const data = await res.json();
      if (res.ok) {
        setImportResult(data);
        setStage('SUCCESS');
      } else {
        alert(data.message || 'Error saving vendor import');
        setStage('PREVIEW');
      }
    } catch (err) {
      alert('Failed to execute bulk import on server');
      setStage('PREVIEW');
    }
  };

  const handleReset = () => {
    setSelectedFile(null);
    setFileContent('');
    setPreviewData(null);
    setImportResult(null);
    setStage('IDLE');
    setUploadProgress(0);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // Filtered rows for table view
  const rowsToDisplay = previewData?.rows?.filter(r => {
    if (filterMode === 'NEW') return r.status === 'NEW_VENDOR';
    if (filterMode === 'UPDATE') return r.status === 'EXISTING_VENDOR';
    if (filterMode === 'INVALID') return r.status === 'INVALID';
    return true;
  }) || [];

  return (
    <DashboardLayout title="Bulk Vendor Excel Import">
      
      {/* Top Banner */}
      <motion.div {...fadeUp(0)} style={{ marginBottom: 24 }}>
        <div style={{
          background: 'linear-gradient(135deg, #0284c7, #0369a1)',
          borderRadius: 24,
          padding: '24px 28px',
          color: 'white',
          boxShadow: '0 10px 25px -5px rgba(2, 132, 199, 0.25)',
          display: 'flex',
          justify: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 16,
        }}>
          <div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'rgba(255,255,255,0.2)', padding: '4px 12px', borderRadius: 99, fontSize: '0.72rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.8px', marginBottom: 8 }}>
              <UserPlus size={13} /> Admin Vendor Import Tool
            </div>
            <h2 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 800 }}>Bulk Vendor Payment & Account Import</h2>
            <p style={{ margin: '4px 0 0', fontSize: '0.85rem', opacity: 0.9 }}>
              Upload Excel sheet with Member ID, Vendor Name, Bank Account Number, IFSC, and Amount. Automatically format Vendor Codes (Vendor001) & encrypt account numbers.
            </p>
          </div>

          {stage !== 'IDLE' && (
            <button
              onClick={handleReset}
              style={{
                padding: '10px 18px',
                background: 'rgba(255,255,255,0.18)',
                color: 'white',
                border: '1px solid rgba(255,255,255,0.3)',
                borderRadius: 12,
                fontWeight: 700,
                fontSize: '0.82rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <RefreshCw size={14} /> Start New Upload
            </button>
          )}
        </div>
      </motion.div>

      {/* Upload Zone */}
      {(stage === 'IDLE' || stage === 'READING' || stage === 'VALIDATING') && (
        <motion.div {...fadeUp(0.1)}>
          <div
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            style={{
              background: dragActive ? '#f0f9ff' : '#ffffff',
              border: dragActive ? '2px dashed #0284c7' : '2px dashed #cbd5e1',
              borderRadius: 24,
              padding: '48px 32px',
              textAlign: 'center',
              cursor: 'pointer',
              boxShadow: '0 4px 16px rgba(0,0,0,0.02)',
              transition: 'all 0.25s ease',
            }}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileChange}
              style={{ display: 'none' }}
            />

            <div style={{
              width: 64, height: 64, borderRadius: 20,
              background: 'rgba(2, 132, 199, 0.12)', color: '#0284c7',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              margin: '0 auto 16px',
            }}>
              <FileSpreadsheet size={32} />
            </div>

            <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800, color: '#0f172a' }}>
              {selectedFile ? selectedFile.name : 'Drag & Drop Vendor Excel File Here or Click to Browse'}
            </h3>
            <p style={{ margin: '6px 0 0', color: '#64748b', fontSize: '0.85rem' }}>
              Supports Excel spreadsheets (.xlsx, .xls) containing Member ID, Name, Account Number, IFSC Code & Amount
            </p>

            {stage !== 'IDLE' && (
              <div style={{ marginTop: 24, maxWidth: 480, margin: '24px auto 0' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', fontWeight: 700, color: '#0284c7', marginBottom: 6 }}>
                  <span>{stageText}</span>
                  <span>{uploadProgress}%</span>
                </div>
                <div style={{ width: '100%', height: 8, background: '#e2e8f0', borderRadius: 99, overflow: 'hidden' }}>
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${uploadProgress}%` }}
                    transition={{ duration: 0.3 }}
                    style={{ height: '100%', background: 'linear-gradient(90deg, #38bdf8, #0284c7)' }}
                  />
                </div>
              </div>
            )}
          </div>
        </motion.div>
      )}

      {/* Interactive Preview Screen */}
      {stage === 'PREVIEW' && previewData && (
        <motion.div {...fadeUp(0.1)} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          
          {/* File Header */}
          <div style={{ background: 'white', borderRadius: 20, padding: 20, border: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <div style={{ width: 44, height: 44, borderRadius: 14, background: '#f0f9ff', color: '#0284c7', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <FileSpreadsheet size={22} />
              </div>
              <div>
                <div style={{ fontWeight: 800, color: '#0f172a', fontSize: '1rem' }}>
                  {previewData.fileName}
                </div>
                <div style={{ fontSize: '0.76rem', color: '#64748b', marginTop: 2 }}>
                  Total Rows Read: {previewData.summary.totalRows}
                </div>
              </div>
            </div>

            <button
              onClick={handleCommitImport}
              disabled={previewData.summary.newVendorCount === 0 && previewData.summary.updateVendorCount === 0}
              style={{
                padding: '12px 24px',
                background: 'linear-gradient(135deg, #0284c7, #0369a1)',
                color: 'white',
                border: 'none',
                borderRadius: 12,
                fontWeight: 800,
                fontSize: '0.88rem',
                cursor: (previewData.summary.newVendorCount > 0 || previewData.summary.updateVendorCount > 0) ? 'pointer' : 'not-allowed',
                boxShadow: '0 4px 14px rgba(2,132,199,0.3)',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <Play size={16} /> Import Verified Vendors ({previewData.summary.newVendorCount + previewData.summary.updateVendorCount})
            </button>
          </div>

          {/* Auto-Assign Route Card */}
          <div style={{
            background: 'linear-gradient(135deg, #f0fdf4, #dcfce7)',
            borderRadius: 20,
            padding: '18px 24px',
            border: '1.5px solid #86efac',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 14,
            boxShadow: '0 4px 12px rgba(22, 163, 74, 0.08)',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <div style={{
                width: 44, height: 44, borderRadius: 14,
                background: '#16a34a', color: 'white',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                boxShadow: '0 4px 10px rgba(22,163,74,0.3)',
              }}>
                <MapPin size={22} />
              </div>
              <div>
                <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 800, color: '#052e16' }}>
                  Auto-Assign Route to All Imported Vendors
                </h4>
                <p style={{ margin: '2px 0 0', fontSize: '0.8rem', color: '#166534' }}>
                  Select a collection route to assign automatically to all new and updated vendors during this import.
                </p>
              </div>
            </div>

            <div style={{ minWidth: 260 }}>
              <select
                value={selectedRouteId}
                onChange={(e) => handleRouteChange(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  borderRadius: 12,
                  border: '1.5px solid #16a34a',
                  background: 'white',
                  fontSize: '0.88rem',
                  fontWeight: 700,
                  color: '#052e16',
                  outline: 'none',
                  cursor: 'pointer',
                  boxShadow: '0 2px 6px rgba(0,0,0,0.05)',
                }}
              >
                <option value="">-- Do Not Assign (Leave Unchanged) --</option>
                {routes.map(r => (
                  <option key={r.id} value={r.id}>
                    🗺️ {r.name} {r.supervisor?.name ? `(Supervisor: ${r.supervisor.name})` : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Metric Summary Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 14 }}>
            {[
              { label: 'Total Rows Read', val: previewData.summary.totalRows, color: '#0f172a', bg: '#f8fafc' },
              { label: 'New Vendors to Create', val: previewData.summary.newVendorCount, color: '#059669', bg: '#ecfdf5' },
              { label: 'Existing Vendors to Update', val: previewData.summary.updateVendorCount, color: '#0284c7', bg: '#f0f9ff' },
              { label: 'Invalid Rows', val: previewData.summary.invalidRowCount, color: '#dc2626', bg: '#fef2f2' },
              { label: 'Default Login Password', val: '123456', color: '#047857', bg: '#ecfdf5' },
            ].map((card, i) => (
              <div key={i} style={{ background: card.bg, borderRadius: 16, padding: '14px 16px', border: '1px solid rgba(0,0,0,0.05)' }}>
                <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#64748b', display: 'block', marginBottom: 4 }}>{card.label}</span>
                <strong style={{ fontSize: '1.15rem', color: card.color }}>{card.val}</strong>
              </div>
            ))}
          </div>

          {/* Filter Bar */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <div style={{ display: 'flex', gap: 8 }}>
              {[
                { id: 'ALL', label: `All (${previewData.rows.length})` },
                { id: 'NEW', label: `New Vendors (${previewData.summary.newVendorCount})` },
                { id: 'UPDATE', label: `Updates (${previewData.summary.updateVendorCount})` },
                { id: 'INVALID', label: `Errors (${previewData.summary.invalidRowCount})` },
              ].map(f => (
                <button
                  key={f.id}
                  onClick={() => setFilterMode(f.id)}
                  style={{
                    padding: '8px 14px',
                    borderRadius: 10,
                    border: filterMode === f.id ? '1.5px solid #0284c7' : '1px solid #e2e8f0',
                    background: filterMode === f.id ? '#f0f9ff' : 'white',
                    color: filterMode === f.id ? '#0284c7' : '#64748b',
                    fontWeight: filterMode === f.id ? 800 : 600,
                    fontSize: '0.78rem',
                    cursor: 'pointer',
                  }}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
              Showing {rowsToDisplay.length} of {previewData.rows.length} rows
            </div>
          </div>

          {/* Preview Table */}
          <div style={{ background: 'white', borderRadius: 20, border: '1px solid #e2e8f0', overflow: 'hidden', boxShadow: '0 2px 10px rgba(0,0,0,0.03)' }}>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                <thead>
                  <tr style={{ background: '#f8fafc', borderBottom: '1.5px solid #e2e8f0' }}>
                    {['#', 'Vendor Code', 'Member ID', 'Vendor Name (UPPERCASE)', 'Assigned Route', 'Phone Number', 'Bank Account (Masked)', 'IFSC Code', 'Bank Name', 'Status & Details'].map(h => (
                      <th key={h} style={{ padding: '12px 16px', textAlign: 'left', fontWeight: 800, color: '#475569', fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.5px' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rowsToDisplay.map((r) => {
                    const isNew = r.status === 'NEW_VENDOR';
                    const isUpdate = r.status === 'EXISTING_VENDOR';
                    const isErr = r.status === 'INVALID';

                    return (
                      <tr
                        key={r.rowIndex}
                        style={{
                          borderBottom: '1px solid #f1f5f9',
                          background: isErr ? '#fef2f2' : isUpdate ? '#f0f9ff' : 'transparent',
                        }}
                      >
                        <td style={{ padding: '12px 16px', color: '#94a3b8', fontWeight: 700 }}>{r.rowIndex}</td>
                        <td style={{ padding: '12px 16px', fontWeight: 800, color: '#0284c7' }}>
                          {r.vendorCode}
                        </td>
                        <td style={{ padding: '12px 16px', color: '#64748b', fontWeight: 600 }}>{r.memberId || '-'}</td>
                        <td style={{ padding: '12px 16px', fontWeight: 800, color: isErr ? '#991b1b' : '#0f172a' }}>
                          {r.vendorName}
                        </td>
                        <td style={{ padding: '12px 16px' }}>
                          {selectedRouteId ? (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: '#dcfce7', color: '#15803d', padding: '4px 10px', borderRadius: 99, fontSize: '0.72rem', fontWeight: 800 }}>
                              <MapPin size={12} />
                              {routes.find(rt => rt.id === selectedRouteId)?.name || 'Assigned'}
                            </span>
                          ) : (
                            <span style={{ color: '#94a3b8', fontSize: '0.78rem' }}>Unassigned</span>
                          )}
                        </td>
                        <td style={{ padding: '12px 16px', fontWeight: 700, color: '#475569' }}>
                          {r.contact || 'N/A'}
                        </td>
                        <td style={{ padding: '12px 16px', fontFamily: 'monospace', fontWeight: 700, color: '#334155' }}>
                          {r.maskedAccountNumber}
                        </td>
                        <td style={{ padding: '12px 16px', fontWeight: 700, color: '#059669' }}>
                          {r.ifscCode}
                        </td>
                        <td style={{ padding: '12px 16px', color: '#475569' }}>
                          {r.bankName} {r.branch ? `(${r.branch})` : ''}
                        </td>
                        <td style={{ padding: '12px 16px' }}>
                          {isNew && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: '#dcfce7', color: '#16a34a', padding: '4px 10px', borderRadius: 99, fontSize: '0.72rem', fontWeight: 800, width: 'fit-content' }}>
                                <CheckCircle2 size={13} /> Ready to Import
                              </span>
                              {r.warnings && r.warnings.map((w, wIdx) => (
                                <span key={wIdx} style={{ fontSize: '0.68rem', color: '#b45309', background: '#fef3c7', padding: '2px 8px', borderRadius: 6, fontWeight: 700, width: 'fit-content' }}>
                                  ⚠️ {w}
                                </span>
                              ))}
                            </div>
                          )}
                          {isUpdate && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: '#e0f2fe', color: '#0369a1', padding: '4px 10px', borderRadius: 99, fontSize: '0.72rem', fontWeight: 800, width: 'fit-content' }}>
                                <RefreshCw size={13} /> Existing (Will Update)
                              </span>
                              {r.warnings && r.warnings.map((w, wIdx) => (
                                <span key={wIdx} style={{ fontSize: '0.68rem', color: '#b45309', background: '#fef3c7', padding: '2px 8px', borderRadius: 6, fontWeight: 700, width: 'fit-content' }}>
                                  ⚠️ {w}
                                </span>
                              ))}
                            </div>
                          )}
                          {isErr && (
                            <div>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: '#fee2e2', color: '#dc2626', padding: '4px 10px', borderRadius: 99, fontSize: '0.72rem', fontWeight: 800 }}>
                                <AlertCircle size={13} /> Missing Name
                              </span>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </motion.div>
      )}

      {/* Success Summary Screen */}
      {stage === 'SUCCESS' && importResult && (
        <motion.div {...fadeUp(0.1)} style={{ background: 'white', borderRadius: 24, padding: 32, border: '1.5px solid #a7f3d0', boxShadow: '0 10px 30px rgba(0,0,0,0.05)' }}>
          <div style={{ textAlign: 'center', maxWidth: 460, margin: '0 auto 24px' }}>
            <div style={{ width: 64, height: 64, borderRadius: '50%', background: '#dcfce7', color: '#16a34a', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
              <CheckCircle2 size={36} />
            </div>
            <h3 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800, color: '#047857' }}>Bulk Vendor Accounts Created!</h3>
            <p style={{ margin: '6px 0 0', color: '#64748b', fontSize: '0.85rem' }}>
              Vendors, phone numbers, and bank details stored with encrypted account numbers. Default login password for all imported vendors is <strong>123456</strong>.
            </p>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14, background: '#f8fafc', padding: 20, borderRadius: 18, textAlign: 'center', marginBottom: 24 }}>
            <div>
              <span style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#64748b' }}>New Vendors Created</span>
              <strong style={{ fontSize: '1.4rem', color: '#059669' }}>{importResult.newVendorsCreated}</strong>
            </div>
            <div>
              <span style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#64748b' }}>Existing Vendors Updated</span>
              <strong style={{ fontSize: '1.4rem', color: '#0284c7' }}>{importResult.existingVendorsUpdated}</strong>
            </div>
            <div>
              <span style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#64748b' }}>Invalid Rows</span>
              <strong style={{ fontSize: '1.4rem', color: '#dc2626' }}>{importResult.invalidRowsCount}</strong>
            </div>
            <div>
              <span style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#64748b' }}>Execution Duration</span>
              <strong style={{ fontSize: '1.4rem', color: '#0369a1' }}>{importResult.durationMs} ms</strong>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'center', gap: 12 }}>
            <button
              onClick={handleReset}
              style={{ padding: '12px 24px', background: 'linear-gradient(135deg, #0284c7, #0369a1)', color: 'white', border: 'none', borderRadius: 12, fontWeight: 800, fontSize: '0.88rem', cursor: 'pointer' }}
            >
              Upload Another Vendor Sheet
            </button>
          </div>
        </motion.div>
      )}

    </DashboardLayout>
  );
}
