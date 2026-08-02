import React, { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import DashboardLayout from '../Layout/DashboardLayout';
import {
  UploadCloud, FileText, CheckCircle2, AlertCircle, AlertTriangle,
  Play, RefreshCw, Filter, Layers, Database, ShieldCheck, Check, HardDrive, FileSpreadsheet,
  Microscope, Binary, ChevronDown, ChevronUp
} from 'lucide-react';
import { diagnoseFile } from '../../services/mcuService';

const fadeUp = (d = 0) => ({
  initial: { opacity: 0, y: 15 },
  animate: { opacity: 1, y: 0 },
  transition: { type: 'spring', stiffness: 320, damping: 28, delay: d }
});

export default function McuImport() {
  const token = localStorage.getItem('token');
  const fileInputRef = useRef(null);

  // File & Upload State
  const [selectedFile, setSelectedFile] = useState(null);
  const [dragActive, setDragActive] = useState(false);
  const [fileContent, setFileContent] = useState('');
  
  // Progress state
  const [uploadProgress, setUploadProgress] = useState(0);
  const [stage, setStage] = useState('IDLE'); // 'IDLE' | 'READING' | 'PARSING' | 'VALIDATING' | 'PREVIEW' | 'IMPORTING' | 'SUCCESS'
  const [stageText, setStageText] = useState('');

  // Preview Response Data
  const [previewData, setPreviewData] = useState(null);
  const [filterMode, setFilterMode] = useState('ALL'); // 'ALL' | 'VALID' | 'INVALID' | 'DUPLICATE'

  // Final Import Result
  const [importResult, setImportResult] = useState(null);

  // File Diagnostic State
  const [diagnosing, setDiagnosing] = useState(false);
  const [diagResult, setDiagResult] = useState(null);
  const [showHexDump, setShowHexDump] = useState(false);
  const [expandedXor, setExpandedXor] = useState(null);

  // Drag handlers
  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processSelectedFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      processSelectedFile(e.target.files[0]);
    }
  };

  // Process file selection and generate preview
  const processSelectedFile = (file) => {
    // Security check: validate disallowed executables
    const ext = file.name.split('.').pop().toLowerCase();
    const disallowed = ['exe', 'bat', 'sh', 'php', 'js', 'vbs', 'cmd', 'py', 'dll', 'jar'];
    if (disallowed.includes(ext)) {
      alert(`Security Error: Uploading executable or script files (.${ext}) is strictly prohibited.`);
      return;
    }

    if (file.size > 50 * 1024 * 1024) {
      alert('File size exceeds the 50MB maximum limit.');
      return;
    }

    setSelectedFile(file);
    setPreviewData(null);
    setImportResult(null);
    setStage('READING');
    setStageText('Reading file from local/USB drive...');
    setUploadProgress(25);

    const isBinary = ['xlsx', 'xls', 'dat', 'bin'].includes(ext);

    const reader = new FileReader();
    reader.onload = async (event) => {
      const content = event.target.result;
      setFileContent(content);
      setUploadProgress(50);
      setStage('PARSING');
      setStageText('Auto-detecting file format (CSV, TXT, Excel, XML, JSON) and parsing records...');

      setTimeout(async () => {
        setUploadProgress(75);
        setStage('VALIDATING');
        setStageText('Validating vendor IDs, measurement thresholds, and checking database duplicates...');

        try {
          const res = await fetch('http://localhost:5000/api/mcu/upload-preview', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              fileContent: typeof content === 'string' ? content : String(content),
              fileName: file.name,
              fileSize: file.size,
              mimeType: file.type || 'text/plain',
            }),
          });

          const data = await res.json();
          if (!res.ok) {
            alert(data.message || 'Error generating upload preview');
            setStage('IDLE');
            return;
          }

          setUploadProgress(100);
          setPreviewData(data);
          setStage('PREVIEW');
        } catch (err) {
          alert('Failed to connect to backend server for file preview.');
          setStage('IDLE');
        }
      }, 400);
    };

    reader.onerror = () => {
      alert('Error reading file contents');
      setStage('IDLE');
    };

    if (isBinary) {
      reader.readAsDataURL(file);
    } else {
      reader.readAsText(file, 'utf-8');
    }
  };

  // Commit valid records to database
  const handleCommitImport = async () => {
    if (!previewData || !previewData.rows) return;

    // Filter valid & duplicate rows that can be imported
    const validRowsToImport = previewData.rows.filter(r => r.status === 'VALID' || r.status === 'DUPLICATE');

    if (validRowsToImport.length === 0) {
      alert('No valid records available to import.');
      return;
    }

    setStage('IMPORTING');
    setStageText('Saving valid collection records into database...');

    try {
      const res = await fetch('http://localhost:5000/api/mcu/upload-commit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          selectedRows: validRowsToImport,
          fileName: previewData.fileName,
          fileSize: previewData.fileSize,
          mimeType: selectedFile?.type || 'text/plain',
          fileHash: previewData.fileHash,
        }),
      });

      const data = await res.json();
      if (res.ok) {
        setImportResult(data);
        setStage('SUCCESS');
      } else {
        alert(data.message || 'Error executing file import');
        setStage('PREVIEW');
      }
    } catch (err) {
      alert('Failed to execute import commit on server');
      setStage('PREVIEW');
    }
  };

  const handleReset = () => {
    setSelectedFile(null);
    setFileContent('');
    setPreviewData(null);
    setImportResult(null);
    setDiagResult(null);
    setShowHexDump(false);
    setExpandedXor(null);
    setStage('IDLE');
    setUploadProgress(0);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // Run binary diagnostic on unrecognized file
  const handleDiagnose = async () => {
    if (!fileContent || !selectedFile) return;
    setDiagnosing(true);
    setDiagResult(null);
    try {
      const res = await diagnoseFile({
        fileContent,
        fileName: selectedFile.name,
      });
      setDiagResult(res.data);
    } catch (err) {
      alert('Diagnostic failed: ' + (err.response?.data?.message || err.message));
    } finally {
      setDiagnosing(false);
    }
  };

  // Filtered rows for Preview Table
  const rowsToDisplay = previewData?.rows?.filter(r => {
    if (filterMode === 'VALID') return r.status === 'VALID';
    if (filterMode === 'INVALID') return r.status === 'INVALID';
    if (filterMode === 'DUPLICATE') return r.status === 'DUPLICATE';
    return true;
  }) || [];

  return (
    <DashboardLayout title="Universal DPU File Import">
      
      {/* Top Banner */}
      <motion.div {...fadeUp(0)} style={{ marginBottom: 24 }}>
        <div style={{
          background: 'linear-gradient(135deg, #059669, #047857)',
          borderRadius: 24,
          padding: '24px 28px',
          color: 'white',
          boxShadow: '0 10px 25px -5px rgba(5, 150, 105, 0.25)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 16,
        }}>
          <div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'rgba(255,255,255,0.2)', padding: '4px 12px', borderRadius: 99, fontSize: '0.72rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.8px', marginBottom: 8 }}>
              <HardDrive size={13} /> DPU & External Drive Module
            </div>
            <h2 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 800 }}>Import Milk Collection Records</h2>
            <p style={{ margin: '4px 0 0', fontSize: '0.85rem', opacity: 0.9 }}>
              Directly load export files copied from USB Pen Drives, DPU Analyzers, or local directories (.csv, .txt, .xlsx, .xml, .json).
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

      {/* PHASE 2 & 13: Drag & Drop Upload Area */}
      {(stage === 'IDLE' || stage === 'READING' || stage === 'PARSING' || stage === 'VALIDATING') && (
        <motion.div {...fadeUp(0.1)}>
          <div
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            style={{
              background: dragActive ? '#f0fdf4' : '#ffffff',
              border: dragActive ? '2px dashed #16a34a' : '2px dashed #cbd5e1',
              borderRadius: 24,
              padding: '48px 32px',
              textAlign: 'center',
              cursor: 'pointer',
              boxShadow: '0 4px 16px rgba(0,0,0,0.02)',
              transition: 'all 0.25s ease',
              position: 'relative',
              overflow: 'hidden',
            }}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.txt,.dat,.json,.xml,.xlsx,.xls,.tsv,.eip"
              onChange={handleFileChange}
              style={{ display: 'none' }}
            />

            <div style={{
              width: 64, height: 64, borderRadius: 20,
              background: 'rgba(16,183,129,0.12)', color: '#059669',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              margin: '0 auto 16px',
            }}>
              <UploadCloud size={32} />
            </div>

            <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800, color: '#0f172a' }}>
              {selectedFile ? selectedFile.name : 'Drag & Drop DPU File Here or Click to Browse'}
            </h3>
            <p style={{ margin: '6px 0 0', color: '#64748b', fontSize: '0.85rem' }}>
              Select files copied directly from Pen Drives, USB drives, or local disks
            </p>

            <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap', marginTop: 18 }}>
              {['CSV (.csv)', 'TXT (.txt, .dat)', 'Excel (.xlsx, .xls)', 'XML (.xml)', 'JSON (.json)', 'EIP (.eip) — MDRIVE'].map(fmt => (
                <span key={fmt} style={{ background: '#f1f5f9', color: '#475569', fontSize: '0.74rem', fontWeight: 700, padding: '5px 12px', borderRadius: 99 }}>
                  {fmt}
                </span>
              ))}
            </div>

            {/* Progress Bar UI */}
            {stage !== 'IDLE' && (
              <div style={{ marginTop: 24, maxWidth: 480, margin: '24px auto 0' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', fontWeight: 700, color: '#059669', marginBottom: 6 }}>
                  <span>{stageText}</span>
                  <span>{uploadProgress}%</span>
                </div>
                <div style={{ width: '100%', height: 8, background: '#e2e8f0', borderRadius: 99, overflow: 'hidden' }}>
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${uploadProgress}%` }}
                    transition={{ duration: 0.3 }}
                    style={{ height: '100%', background: 'linear-gradient(90deg, #10b981, #059669)' }}
                  />
                </div>
              </div>
            )}
          </div>
        </motion.div>
      )}

      {/* PHASE 7: Interactive Preview Screen */}
      {stage === 'PREVIEW' && previewData && (
        <motion.div {...fadeUp(0.1)} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          
          {/* File Meta & Detection Badge */}
          <div style={{ background: 'white', borderRadius: 20, padding: 20, border: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <div style={{ width: 44, height: 44, borderRadius: 14, background: '#ecfdf5', color: '#047857', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <FileSpreadsheet size={22} />
              </div>
              <div>
                <div style={{ fontWeight: 800, color: '#0f172a', fontSize: '1rem', display: 'flex', alignItems: 'center', gap: 8 }}>
                  {previewData.fileName}
                  <span style={{ background: '#047857', color: 'white', fontSize: '0.68rem', fontWeight: 800, padding: '2px 8px', borderRadius: 99, textTransform: 'uppercase' }}>
                    Parser: {previewData.parserUsed}
                  </span>
                </div>
                <div style={{ fontSize: '0.76rem', color: '#64748b', marginTop: 2 }}>
                  Size: {(previewData.fileSize / 1024).toFixed(1)} KB · Hash: {previewData.fileHash ? previewData.fileHash.substring(0, 16) + '...' : 'N/A'}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 10 }}>
              <button
                onClick={handleCommitImport}
                disabled={previewData.summary.validCount === 0}
                style={{
                  padding: '12px 24px',
                  background: 'linear-gradient(135deg, #16a34a, #15803d)',
                  color: 'white',
                  border: 'none',
                  borderRadius: 12,
                  fontWeight: 800,
                  fontSize: '0.88rem',
                  cursor: previewData.summary.validCount > 0 ? 'pointer' : 'not-allowed',
                  boxShadow: '0 4px 14px rgba(22,163,74,0.3)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <Play size={16} /> Import {previewData.summary.validCount} Valid Record(s)
              </button>
            </div>
          </div>

          {/* Metric Summary Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 14 }}>
            {[
              { label: 'Total Records Read', val: previewData.summary.totalRows, color: '#0f172a', bg: '#f8fafc' },
              { label: 'Valid Records', val: previewData.summary.validCount, color: '#059669', bg: '#ecfdf5' },
              { label: 'Duplicates Detected', val: previewData.summary.duplicateCount, color: '#d97706', bg: '#fffbeb' },
              { label: 'Rejected Rows', val: previewData.summary.invalidCount, color: '#dc2626', bg: '#fef2f2' },
              { label: 'Total Litres (L)', val: `${previewData.summary.totalQuantity} L`, color: '#0284c7', bg: '#f0f9ff' },
              { label: 'Total Value (₹)', val: `₹${previewData.summary.totalAmount}`, color: '#047857', bg: '#ecfdf5' },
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
                { id: 'VALID', label: `Valid (${previewData.summary.validCount})` },
                { id: 'DUPLICATE', label: `Duplicates (${previewData.summary.duplicateCount})` },
                { id: 'INVALID', label: `Errors (${previewData.summary.invalidCount})` },
              ].map(f => (
                <button
                  key={f.id}
                  onClick={() => setFilterMode(f.id)}
                  style={{
                    padding: '8px 14px',
                    borderRadius: 10,
                    border: filterMode === f.id ? '1.5px solid #059669' : '1px solid #e2e8f0',
                    background: filterMode === f.id ? '#ecfdf5' : 'white',
                    color: filterMode === f.id ? '#047857' : '#64748b',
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

          {/* Preview Data Table */}
          <div style={{ background: 'white', borderRadius: 20, border: '1px solid #e2e8f0', overflow: 'hidden', boxShadow: '0 2px 10px rgba(0,0,0,0.03)' }}>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                <thead>
                  <tr style={{ background: '#f8fafc', borderBottom: '1.5px solid #e2e8f0' }}>
                    {['#', 'Vendor ID & Name', 'Date & Time', 'Shift', 'Qty (L)', 'Fat %', 'SNF %', 'Rate (₹)', 'Amount (₹)', 'Status & Details'].map(h => (
                      <th key={h} style={{ padding: '12px 16px', textAlign: 'left', fontWeight: 800, color: '#475569', fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.5px' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rowsToDisplay.map((r) => {
                    const isValid = r.status === 'VALID';
                    const isDup = r.status === 'DUPLICATE';
                    const isErr = r.status === 'INVALID';

                    return (
                      <tr
                        key={r.rowIndex}
                        style={{
                          borderBottom: '1px solid #f1f5f9',
                          background: isErr ? '#fef2f2' : isDup ? '#fffbeb' : 'transparent',
                        }}
                      >
                        <td style={{ padding: '12px 16px', color: '#94a3b8', fontWeight: 700 }}>{r.rowIndex}</td>
                        <td style={{ padding: '12px 16px' }}>
                          <div style={{ fontWeight: 800, color: isErr ? '#991b1b' : '#0f172a' }}>{r.vendorName}</div>
                          <div style={{ fontSize: '0.72rem', color: '#64748b' }}>ID: {r.rawVendorId}</div>
                        </td>
                        <td style={{ padding: '12px 16px', color: '#475569' }}>
                          {new Date(r.date).toLocaleDateString('en-IN')}
                        </td>
                        <td style={{ padding: '12px 16px' }}>
                          <span style={{
                            padding: '3px 8px', borderRadius: 99, fontSize: '0.68rem', fontWeight: 800,
                            background: r.shift === 'MORNING' ? '#fef3c7' : '#e0f2fe',
                            color: r.shift === 'MORNING' ? '#92400e' : '#075985',
                          }}>
                            {r.shift}
                          </span>
                        </td>
                        <td style={{ padding: '12px 16px', fontWeight: 800, color: '#0369a1' }}>{r.quantity} L</td>
                        <td style={{ padding: '12px 16px', fontWeight: 700, color: '#b45309' }}>{r.fat}%</td>
                        <td style={{ padding: '12px 16px', color: '#475569' }}>{r.snf}%</td>
                        <td style={{ padding: '12px 16px', color: '#475569' }}>₹{r.baseRate?.toFixed(2)}</td>
                        <td style={{ padding: '12px 16px', fontWeight: 800, color: '#047857' }}>₹{r.totalPrice?.toFixed(2)}</td>
                        <td style={{ padding: '12px 16px' }}>
                          {isValid && (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: '#dcfce7', color: '#16a34a', padding: '4px 10px', borderRadius: 99, fontSize: '0.72rem', fontWeight: 800 }}>
                              <CheckCircle2 size={13} /> Valid
                            </span>
                          )}
                          {isDup && (
                            <div>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: '#fef3c7', color: '#b45309', padding: '4px 10px', borderRadius: 99, fontSize: '0.72rem', fontWeight: 800 }}>
                                <AlertTriangle size={13} /> Duplicate
                              </span>
                              {r.warnings.length > 0 && (
                                <div style={{ fontSize: '0.68rem', color: '#92400e', marginTop: 2 }}>{r.warnings[0]}</div>
                              )}
                            </div>
                          )}
                          {isErr && (
                            <div>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: '#fee2e2', color: '#dc2626', padding: '4px 10px', borderRadius: 99, fontSize: '0.72rem', fontWeight: 800 }}>
                                <AlertCircle size={13} /> Invalid Row
                              </span>
                              {r.errors.length > 0 && (
                                <div style={{ fontSize: '0.68rem', color: '#991b1b', marginTop: 2, fontWeight: 600 }}>{r.errors[0]}</div>
                              )}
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

      {/* ── FILE DIAGNOSTIC PANEL — shown when parser returns UNKNOWN or 0 records ── */}
      {stage === 'PREVIEW' && previewData && (previewData.parserUsed === 'Unknown' || previewData.summary.totalRows === 0) && (
        <motion.div {...fadeUp(0.15)}>
          <div style={{
            background: 'linear-gradient(135deg, #1e1b4b, #312e81)',
            borderRadius: 24, padding: 28, color: 'white',
            border: '1px solid rgba(99,102,241,0.4)',
            boxShadow: '0 10px 30px rgba(49,46,129,0.3)',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20, flexWrap: 'wrap', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{ width: 46, height: 46, borderRadius: 14, background: 'rgba(99,102,241,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Microscope size={24} color="#a5b4fc" />
                </div>
                <div>
                  <div style={{ fontWeight: 800, fontSize: '1.1rem' }}>File Format Diagnostic Tool</div>
                  <div style={{ fontSize: '0.78rem', color: '#a5b4fc', marginTop: 2 }}>
                    File not recognized — analyzing binary structure to identify encryption / encoding
                  </div>
                </div>
              </div>
              <motion.button
                whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
                onClick={handleDiagnose}
                disabled={diagnosing}
                style={{
                  padding: '12px 22px', background: diagnosing ? 'rgba(99,102,241,0.3)' : 'linear-gradient(135deg, #6366f1, #4f46e5)',
                  border: '1px solid rgba(99,102,241,0.5)', borderRadius: 12, color: 'white',
                  fontWeight: 800, fontSize: '0.88rem', cursor: diagnosing ? 'default' : 'pointer',
                  display: 'flex', alignItems: 'center', gap: 8,
                  boxShadow: '0 4px 14px rgba(99,102,241,0.4)',
                }}
              >
                {diagnosing ? <RefreshCw size={16} className="spin" /> : <Microscope size={16} />}
                {diagnosing ? 'Analyzing Binary...' : (diagResult ? 'Re-Run Diagnostic' : 'Diagnose File Format')}
              </motion.button>
            </div>

            {diagResult && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

                {/* Summary stats */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12 }}>
                  {[
                    { label: 'Total Size', val: `${diagResult.totalBytes} bytes`, color: '#c7d2fe' },
                    { label: 'Printable ASCII', val: `${diagResult.printableScore}%`, color: diagResult.printableScore > 60 ? '#86efac' : '#fca5a5' },
                    { label: 'Magic Bytes (first 4)', val: diagResult.magicBytes?.split(' ').slice(0, 4).join(' '), color: '#fde68a', mono: true },
                  ].map((s, i) => (
                    <div key={i} style={{ background: 'rgba(255,255,255,0.08)', borderRadius: 12, padding: '12px 14px' }}>
                      <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', marginBottom: 4 }}>{s.label}</div>
                      <div style={{ fontSize: '0.9rem', fontWeight: 800, color: s.color, fontFamily: s.mono ? 'monospace' : 'inherit' }}>{s.val}</div>
                    </div>
                  ))}
                </div>

                {/* Recommendation */}
                <div style={{ background: 'rgba(99,102,241,0.2)', borderRadius: 12, padding: '12px 16px', border: '1px solid rgba(99,102,241,0.4)', fontSize: '0.85rem', fontWeight: 700, color: '#c7d2fe', display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                  <AlertCircle size={18} color="#a5b4fc" style={{ flexShrink: 0, marginTop: 1 }} />
                  <span>{diagResult.recommendation}</span>
                </div>

                {/* Raw text preview */}
                <div>
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', marginBottom: 6 }}>Raw File Content (ASCII dots = non-printable bytes)</div>
                  <pre style={{ background: 'rgba(0,0,0,0.4)', borderRadius: 10, padding: 14, margin: 0, fontSize: '0.72rem', color: '#a5f3fc', fontFamily: 'monospace', whiteSpace: 'pre-wrap', wordBreak: 'break-all', maxHeight: 100, overflowY: 'auto', border: '1px solid rgba(6,182,212,0.2)' }}>{diagResult.rawText}</pre>
                </div>

                {/* XOR Decode Attempts */}
                <div>
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', marginBottom: 8 }}>
                    XOR Decode Attempts — Sorted by Readability Score (click to expand)
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {diagResult.xorAttempts.map((attempt, i) => {
                      const isBest = i === 0 && attempt.score > 50;
                      const isExpanded = expandedXor === attempt.key;
                      return (
                        <div key={attempt.key} style={{ background: isBest ? 'rgba(16,185,129,0.15)' : 'rgba(255,255,255,0.05)', border: isBest ? '1px solid rgba(16,185,129,0.4)' : '1px solid rgba(255,255,255,0.1)', borderRadius: 10, overflow: 'hidden' }}>
                          <div onClick={() => setExpandedXor(isExpanded ? null : attempt.key)} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', cursor: 'pointer' }}>
                            <div style={{ width: 36, height: 36, borderRadius: '50%', background: isBest ? '#059669' : 'rgba(99,102,241,0.3)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.7rem', fontWeight: 800, color: 'white', flexShrink: 0 }}>{attempt.score}%</div>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                <span style={{ fontWeight: 800, fontFamily: 'monospace', color: isBest ? '#86efac' : '#c7d2fe', fontSize: '0.85rem' }}>{attempt.key}</span>
                                <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>{attempt.label}</span>
                                {attempt.hasNumbers && <span style={{ background: '#059669', color: 'white', fontSize: '0.62rem', fontWeight: 800, padding: '1px 6px', borderRadius: 99 }}>🔢 Numbers Found</span>}
                                {attempt.hasDatePattern && <span style={{ background: '#0284c7', color: 'white', fontSize: '0.62rem', fontWeight: 800, padding: '1px 6px', borderRadius: 99 }}>📅 Date Pattern</span>}
                                {isBest && <span style={{ background: '#059669', color: 'white', fontSize: '0.62rem', fontWeight: 800, padding: '1px 6px', borderRadius: 99 }}>⭐ BEST MATCH</span>}
                              </div>
                              {!isExpanded && <div style={{ fontFamily: 'monospace', fontSize: '0.65rem', color: '#94a3b8', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{attempt.decodedText.substring(0, 90)}</div>}
                            </div>
                            {isExpanded ? <ChevronUp size={14} color="#94a3b8" /> : <ChevronDown size={14} color="#94a3b8" />}
                          </div>
                          {isExpanded && (
                            <pre style={{ background: 'rgba(0,0,0,0.5)', margin: 0, padding: '10px 14px', fontSize: '0.68rem', color: isBest ? '#a7f3d0' : '#94a3b8', fontFamily: 'monospace', whiteSpace: 'pre-wrap', wordBreak: 'break-all', maxHeight: 140, overflowY: 'auto', borderTop: '1px solid rgba(255,255,255,0.08)' }}>{attempt.decodedText}</pre>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Hex Dump */}
                <div>
                  <button onClick={() => setShowHexDump(h => !h)} style={{ background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.15)', borderRadius: 10, padding: '8px 14px', color: '#c7d2fe', fontWeight: 700, fontSize: '0.78rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Binary size={14} /> {showHexDump ? 'Hide' : 'Show'} Hex Dump (first 256 bytes) {showHexDump ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                  </button>
                  {showHexDump && (
                    <pre style={{ background: 'rgba(0,0,0,0.6)', borderRadius: 10, padding: 14, marginTop: 8, fontSize: '0.62rem', color: '#a5f3fc', fontFamily: '"Courier New", monospace', whiteSpace: 'pre', overflowX: 'auto', maxHeight: 260, overflowY: 'auto', border: '1px solid rgba(6,182,212,0.2)' }}>{diagResult.hexDump}</pre>
                  )}
                </div>

                {/* Next step note */}
                <div style={{ background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.3)', borderRadius: 10, padding: '10px 14px', fontSize: '0.78rem', color: '#fde68a' }}>
                  <strong>📋 Next Step:</strong> Take a screenshot of this panel and share it. The XOR key with the highest score and "Numbers Found" badge is the most likely decryption key for this MDRIVE file format.
                </div>
              </motion.div>
            )}
          </div>
        </motion.div>
      )}

      {/* PHASE 9 & 13: Success Import Summary Screen */}

      {stage === 'SUCCESS' && importResult && (
        <motion.div {...fadeUp(0.1)} style={{ background: 'white', borderRadius: 24, padding: 32, border: '1.5px solid #a7f3d0', boxShadow: '0 10px 30px rgba(0,0,0,0.05)' }}>
          <div style={{ textAlign: 'center', maxWidth: 460, margin: '0 auto 24px' }}>
            <div style={{ width: 64, height: 64, borderRadius: '50%', background: '#dcfce7', color: '#16a34a', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
              <CheckCircle2 size={36} />
            </div>
            <h3 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800, color: '#047857' }}>Import Completed Successfully!</h3>
            <p style={{ margin: '6px 0 0', color: '#64748b', fontSize: '0.85rem' }}>
              Collection records have been processed and saved into Supabase database.
            </p>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14, background: '#f8fafc', padding: 20, borderRadius: 18, textAlign: 'center', marginBottom: 24 }}>
            <div>
              <span style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#64748b' }}>Imported</span>
              <strong style={{ fontSize: '1.4rem', color: '#059669' }}>{importResult.importedCount}</strong>
            </div>
            <div>
              <span style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#64748b' }}>Rejected</span>
              <strong style={{ fontSize: '1.4rem', color: '#dc2626' }}>{importResult.rejectedCount}</strong>
            </div>
            <div>
              <span style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#64748b' }}>Duplicates</span>
              <strong style={{ fontSize: '1.4rem', color: '#d97706' }}>{importResult.duplicateCount}</strong>
            </div>
            <div>
              <span style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#64748b' }}>Duration</span>
              <strong style={{ fontSize: '1.4rem', color: '#0369a1' }}>{importResult.durationMs} ms</strong>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'center', gap: 12 }}>
            <button
              onClick={handleReset}
              style={{ padding: '12px 24px', background: 'linear-gradient(135deg, #16a34a, #15803d)', color: 'white', border: 'none', borderRadius: 12, fontWeight: 800, fontSize: '0.88rem', cursor: 'pointer' }}
            >
              Upload Another File
            </button>
          </div>
        </motion.div>
      )}

    </DashboardLayout>
  );
}
