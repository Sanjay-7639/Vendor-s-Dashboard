import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  HardDrive, FolderSearch, UploadCloud, CheckCircle2,
  AlertCircle, RefreshCw, FileText, Play, X, AlertTriangle, FileCheck, Lock, UserCheck, Check
} from 'lucide-react';
import { scanExternalDrives, importExternalDrive, uploadCommit } from '../../services/mcuService';
import { getVendors } from '../../services/vendorService';

export default function PendriveImportModal({ isOpen, onClose, onImportSuccess, showToast }) {
  const [activeTab, setActiveTab] = useState('scan'); // 'scan' | 'upload' | 'path'
  const [scanning, setScanning] = useState(false);
  const [detectedFiles, setDetectedFiles] = useState([]);
  const [, setScannedPaths] = useState([]);
  
  // File upload state
  const [selectedFile, setSelectedFile] = useState(null);
  const [fileContent, setFileContent] = useState('');
  
  // Path state
  const [customPath, setCustomPath] = useState('');
  
  // Import state
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);

  // DB Vendors & Encrypted EIP Mapping State
  const [dbVendors, setDbVendors] = useState([]);
  const [isEncryptedFile, setIsEncryptedFile] = useState(false);
  const [mappedRows, setMappedRows] = useState([]);
  const [committing, setCommitting] = useState(false);

  // Fetch DB Vendors when modal opens
  useEffect(() => {
    if (isOpen) {
      getVendors().then(res => {
        setDbVendors(res.data || []);
      }).catch(() => {});
    }
  }, [isOpen]);

  // Auto match vendor by record number
  const handleEncryptedFileResult = (resData) => {
    setIsEncryptedFile(true);
    const recs = resData.records || resData.rows || [];
    const todayStr = new Date().toISOString().split('T')[0];

    const vendors = dbVendors || [];
    const rows = recs.map((r, idx) => {
      const recNum = r.recordNumber || (idx + 1);
      const recNumStr = String(recNum);

      // Match vendor by memberId or numeric userId
      const matched = vendors.find(v => {
        if (v.memberId && String(v.memberId).trim() === recNumStr) return true;
        if (v.userId && v.userId.replace(/\D/g, '') === recNumStr) return true;
        if (v.userId && v.userId.toLowerCase().endsWith(recNumStr)) return true;
        return false;
      }) || (vendors.length > 0 ? vendors[idx % vendors.length] : null);

      const rDateStr = r.dateStr || todayStr;
      const parsedDate = new Date(rDateStr);
      const validDateIso = !isNaN(parsedDate.getTime()) ? parsedDate.toISOString() : new Date().toISOString();

      return {
        recordNumber: recNum,
        vendorDbId: matched ? matched.id : (vendors[0]?.id || ''),
        quantity: r.quantity || '',
        fat: r.fat || '',
        snf: r.snf || 8.5,
        shift: r.shift || 'MORNING',
        date: validDateIso,
        dateStr: rDateStr,
      };
    });
    setMappedRows(rows);
    if (showToast) showToast(`Encrypted EIP file detected! Loaded ${rows.length} record(s) for vendor mapping.`, 'info');
  };

  const handleRowChange = (index, field, value) => {
    setMappedRows(prev => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: value };
      return copy;
    });
  };

  const handleCommitMappedRows = async () => {
    const validRows = mappedRows.filter(r => r.vendorDbId && parseFloat(r.quantity) > 0);
    if (validRows.length === 0) {
      if (showToast) showToast('Please select a vendor and enter Quantity (> 0) for at least one record.', 'error');
      return;
    }

    setCommitting(true);
    try {
      const preparedRows = validRows.map(r => {
        const qty = parseFloat(r.quantity) || 0;
        const fat = parseFloat(r.fat) || 0;
        const snf = parseFloat(r.snf) || 8.5;
        const baseRate = 40.0;
        const qualityBonus = fat > 3.5 ? (fat - 3.5) * 5.0 : 0;
        const totalPrice = qty * (baseRate + qualityBonus);

        return {
          vendorDbId: r.vendorDbId,
          quantity: qty,
          fat: fat,
          snf: snf,
          shift: r.shift || 'MORNING',
          baseRate: baseRate,
          qualityBonus: qualityBonus,
          totalPrice: parseFloat(totalPrice.toFixed(2)),
          date: r.date,
        };
      });

      const res = await uploadCommit({
        selectedRows: preparedRows,
        fileName: selectedFile?.name || 'LOG_010826_M.eip',
      });

      if (res.data && res.data.importedCount > 0) {
        if (showToast) showToast(`Successfully imported ${res.data.importedCount} collection records!`);
        if (onImportSuccess) onImportSuccess(res.data);
        setImportResult(res.data);
        setIsEncryptedFile(false);
      } else {
        if (showToast) showToast(res.data?.errors?.[0] || 'Error importing records', 'error');
      }
    } catch (err) {
      if (showToast) showToast(err.response?.data?.message || 'Error committing mapped records', 'error');
    } finally {
      setCommitting(false);
    }
  };

  // Scan drives on open if tab is scan
  const handleScanDrives = useCallback(async () => {
    setScanning(true);
    setImportResult(null);
    setIsEncryptedFile(false);
    try {
      const res = await scanExternalDrives();
      setDetectedFiles(res.data?.files || []);
      setScannedPaths(res.data?.scannedPaths || []);
      if (res.data?.files?.length === 0) {
        if (showToast) showToast('No data files found on scanned external drives', 'info');
      } else {
        if (showToast) showToast(`Detected ${res.data.files.length} collection file(s) on USB Pendrive!`);
      }
    } catch {
      if (showToast) showToast('Failed to scan external drive letters', 'error');
    } finally {
      setScanning(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (!isOpen || activeTab !== 'scan') return undefined;
    let cancelled = false;
    (async () => {
      try {
        const res = await scanExternalDrives();
        if (!cancelled) {
          setDetectedFiles(res.data?.files || []);
          setScannedPaths(res.data?.scannedPaths || []);
        }
      } catch {
        // silent initial scan
      }
    })();
    return () => { cancelled = true; };
  }, [isOpen, activeTab]);

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setSelectedFile(file);
    setImportResult(null);
    setIsEncryptedFile(false);

    const ext = file.name.split('.').pop().toLowerCase();
    const isBinary = ['xlsx', 'xls', 'dat', 'bin'].includes(ext);

    const reader = new FileReader();
    reader.onload = (event) => {
      setFileContent(event.target.result);
    };
    reader.onerror = () => {
      if (showToast) showToast('Error reading file content', 'error');
    };

    if (isBinary) {
      reader.readAsDataURL(file);
    } else {
      reader.readAsText(file, 'utf-8');
    }
  };

  const handleImportScannedFile = async (fileObj) => {
    setImporting(true);
    setImportResult(null);
    setIsEncryptedFile(false);
    try {
      const res = await importExternalDrive({
        filePath: fileObj.filePath,
        fileName: fileObj.fileName,
      });
      if (res.data.isEncrypted) {
        handleEncryptedFileResult(res.data, fileObj.fileName);
      } else {
        setImportResult(res.data);
        if (res.data.importedCount > 0) {
          if (showToast) showToast(`Successfully imported ${res.data.importedCount} records from ${fileObj.fileName}!`);
          if (onImportSuccess) onImportSuccess(res.data);
        } else if (res.data.errors && res.data.errors.length > 0) {
          if (showToast) showToast(res.data.errors[0], 'error');
        }
      }
    } catch (err) {
      if (showToast) showToast(err.response?.data?.message || 'Error executing USB Pendrive import', 'error');
    } finally {
      setImporting(false);
    }
  };

  const handleImportUploadedFile = async () => {
    if (!fileContent) {
      if (showToast) showToast('Please select a data file from your Pendrive', 'error');
      return;
    }
    setImporting(true);
    setImportResult(null);
    setIsEncryptedFile(false);
    try {
      const res = await importExternalDrive({
        fileContent,
        fileName: selectedFile?.name || 'pendrive_upload.txt',
      });
      if (res.data.isEncrypted) {
        handleEncryptedFileResult(res.data, selectedFile?.name);
      } else {
        setImportResult(res.data);
        if (res.data.importedCount > 0) {
          if (showToast) showToast(`Successfully imported ${res.data.importedCount} records!`);
          if (onImportSuccess) onImportSuccess(res.data);
        } else if (res.data.errors && res.data.errors.length > 0) {
          if (showToast) showToast(res.data.errors[0], 'error');
        }
      }
    } catch (err) {
      if (showToast) showToast(err.response?.data?.message || 'Error importing pendrive file', 'error');
    } finally {
      setImporting(false);
    }
  };

  const handleImportCustomPath = async (e) => {
    e.preventDefault();
    if (!customPath.trim()) {
      if (showToast) showToast('Please enter a valid USB drive file path', 'error');
      return;
    }
    setImporting(true);
    setImportResult(null);
    setIsEncryptedFile(false);
    try {
      const res = await importExternalDrive({
        filePath: customPath.trim(),
      });
      if (res.data.isEncrypted) {
        handleEncryptedFileResult(res.data, customPath.trim());
      } else {
        setImportResult(res.data);
        if (res.data.importedCount > 0) {
          if (showToast) showToast(`Successfully imported ${res.data.importedCount} records!`);
          if (onImportSuccess) onImportSuccess(res.data);
        } else if (res.data.errors && res.data.errors.length > 0) {
          if (showToast) showToast(res.data.errors[0], 'error');
        }
      }
    } catch (err) {
      if (showToast) showToast(err.response?.data?.message || 'Error fetching file from path', 'error');
    } finally {
      setImporting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.65)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 250, padding: 20 }}>
      <motion.div
        initial={{ scale: 0.94, opacity: 0, y: 15 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.94, opacity: 0 }}
        style={{
          background: '#ffffff',
          borderRadius: 28,
          width: '100%',
          maxWidth: 720,
          boxShadow: '0 25px 60px -15px rgba(0,0,0,0.3)',
          overflow: 'hidden',
          border: '1px solid #e2e8f0',
        }}
      >
        {/* Modal Header */}
        <div style={{ padding: '24px 28px', background: 'linear-gradient(135deg, #059669, #047857)', color: 'white', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ width: 44, height: 44, borderRadius: 14, background: 'rgba(255,255,255,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <HardDrive size={24} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800 }}>Import Data from External Pendrive</h3>
              <p style={{ margin: '3px 0 0', fontSize: '0.82rem', opacity: 0.9 }}>Fetch milk collection records from USB Flash Drive / DPU Export</p>
            </div>
          </div>

          <button
            onClick={onClose}
            style={{ background: 'rgba(255,255,255,0.15)', border: 'none', color: 'white', width: 34, height: 34, borderRadius: 10, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div style={{ display: 'flex', borderBottom: '1px solid #e2e8f0', background: '#f8fafc', padding: '6px 12px 0' }}>
          {[
            { id: 'scan', label: 'Auto-Detect Pendrive', icon: FolderSearch },
            { id: 'upload', label: 'Select File from Drive', icon: UploadCloud },
            { id: 'path', label: 'Direct Drive Path', icon: FileText },
          ].map(tab => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => { setActiveTab(tab.id); setImportResult(null); setIsEncryptedFile(false); }}
                style={{
                  flex: 1,
                  padding: '12px 8px',
                  background: 'none',
                  border: 'none',
                  borderBottom: active ? '3px solid #059669' : '3px solid transparent',
                  color: active ? '#059669' : '#64748b',
                  fontWeight: active ? 800 : 600,
                  fontSize: '0.85rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  transition: 'all 0.2s ease',
                }}
              >
                <Icon size={16} /> {tab.label}
              </button>
            );
          })}
        </div>

        {/* Modal Body Content */}
        <div style={{ padding: 28, maxHeight: '65vh', overflowY: 'auto' }}>
          
          {/* TAB 1: Auto-Detect Pendrives */}
          {activeTab === 'scan' && !isEncryptedFile && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                <div>
                  <h4 style={{ margin: 0, color: '#0f172a', fontWeight: 800, fontSize: '0.98rem' }}>Connected USB Drive Scanner</h4>
                  <p style={{ margin: '2px 0 0', color: '#64748b', fontSize: '0.78rem' }}>Scans mounted drive letters (E:, F:, G:, etc.) for milk collection files</p>
                </div>
                <button
                  onClick={handleScanDrives}
                  disabled={scanning}
                  style={{ padding: '8px 14px', background: '#ecfdf5', color: '#047857', border: '1px solid #a7f3d0', borderRadius: 10, fontWeight: 700, fontSize: '0.8rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}
                >
                  <RefreshCw size={14} className={scanning ? 'spin' : ''} /> {scanning ? 'Scanning USB...' : 'Refresh USB Scan'}
                </button>
              </div>

              {scanning ? (
                <div style={{ padding: '40px', textAlign: 'center', background: '#f8fafc', borderRadius: 18, border: '1px dashed #cbd5e1' }}>
                  <RefreshCw size={28} className="spin" color="#059669" style={{ marginBottom: 10 }} />
                  <div style={{ fontWeight: 700, color: '#0f172a', fontSize: '0.9rem' }}>Scanning connected USB Flash Drives...</div>
                  <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: 4 }}>Checking drive letters and export directories</div>
                </div>
              ) : detectedFiles.length === 0 ? (
                <div style={{ padding: '36px', textAlign: 'center', background: '#f8fafc', borderRadius: 18, border: '1px dashed #cbd5e1' }}>
                  <HardDrive size={36} color="#94a3b8" style={{ marginBottom: 10, opacity: 0.6 }} />
                  <div style={{ fontWeight: 700, color: '#475569', fontSize: '0.92rem' }}>No collection files auto-detected on USB drive</div>
                  <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: 4, maxWidth: 400, margin: '6px auto 0' }}>
                    Make sure your Pendrive is inserted into the USB port, or switch to the <strong>"Select File from Drive"</strong> tab to browse files manually.
                  </div>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {detectedFiles.map((file, i) => (
                    <motion.div
                      key={i}
                      whileHover={{ scale: 1.01 }}
                      style={{
                        background: '#ffffff',
                        border: '1px solid #e2e8f0',
                        borderRadius: 16,
                        padding: 16,
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        boxShadow: '0 2px 8px rgba(0,0,0,0.02)',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <div style={{ width: 40, height: 40, borderRadius: 12, background: '#e0f2fe', color: '#0284c7', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          <FileText size={20} />
                        </div>
                        <div>
                          <div style={{ fontWeight: 800, color: '#0f172a', fontSize: '0.92rem', display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span className="badge-pill" style={{ background: '#0284c7', color: 'white', fontSize: '0.7rem', padding: '2px 6px' }}>{file.drive}</span>
                            {file.fileName}
                          </div>
                          <div style={{ fontSize: '0.76rem', color: '#64748b', marginTop: 3 }}>
                            Location: {file.filePath} ({(file.sizeBytes / 1024).toFixed(1)} KB)
                          </div>
                        </div>
                      </div>

                      <button
                        onClick={() => handleImportScannedFile(file)}
                        disabled={importing}
                        className="btn-primary"
                        style={{ padding: '8px 16px', fontSize: '0.8rem', borderRadius: 10 }}
                      >
                        <Play size={14} /> {importing ? 'Importing...' : 'Fetch Records'}
                      </button>
                    </motion.div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: File Upload / Browse */}
          {activeTab === 'upload' && !isEncryptedFile && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 800, color: '#059669', textTransform: 'uppercase', marginBottom: 8 }}>
                  Select File from USB Drive (.txt, .csv, .dat, .json, .eip)
                </label>
                <div style={{ position: 'relative', border: '2px dashed #cbd5e1', borderRadius: 18, padding: 30, textAlign: 'center', background: '#f8fafc', cursor: 'pointer' }}>
                  <input
                    type="file"
                    accept=".txt,.csv,.dat,.json,.tsv,.xlsx,.eip"
                    onChange={handleFileChange}
                    style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer', width: '100%', height: '100%' }}
                  />
                  <UploadCloud size={38} color="#059669" style={{ marginBottom: 8 }} />
                  <div style={{ fontWeight: 800, color: '#0f172a', fontSize: '0.95rem' }}>
                    {selectedFile ? selectedFile.name : 'Click or Drag & Drop File from Pendrive'}
                  </div>
                  <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: 4 }}>
                    {selectedFile ? `${(selectedFile.size / 1024).toFixed(1)} KB` : 'Supports DPU export files (.txt, .csv, .dat, .json, .eip — MDRIVE)'}
                  </div>
                </div>
              </div>

              {selectedFile && (
                <button
                  onClick={handleImportUploadedFile}
                  disabled={importing}
                  className="btn-primary"
                  style={{ width: '100%', padding: '12px', fontSize: '0.9rem', borderRadius: 12 }}
                >
                  <Play size={16} /> {importing ? 'Processing Pendrive Data...' : `Import ${selectedFile.name}`}
                </button>
              )}
            </div>
          )}

          {/* TAB 3: Direct Path */}
          {activeTab === 'path' && !isEncryptedFile && (
            <form onSubmit={handleImportCustomPath} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 800, color: '#059669', textTransform: 'uppercase', marginBottom: 6 }}>
                  Pendrive File Path (e.g. E:\EVEREST_DATA.TXT or F:\collection.csv)
                </label>
                <input
                  type="text"
                  required
                  value={customPath}
                  onChange={e => setCustomPath(e.target.value)}
                  className="form-input"
                  placeholder="E:\EVEREST_COLLECTION.TXT"
                  style={{ width: '100%' }}
                />
              </div>

              <button
                type="submit"
                disabled={importing}
                className="btn-primary"
                style={{ width: '100%', padding: '12px', fontSize: '0.9rem', borderRadius: 12 }}
              >
                <Play size={16} /> {importing ? 'Fetching from Drive Path...' : 'Fetch & Parse Drive File'}
              </button>
            </form>
          )}

          {/* ENCRYPTED EIP FILE VENDOR NUMBER MAPPING CARD */}
          {isEncryptedFile && (
            <motion.div
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              style={{ background: '#f8fafc', border: '1.5px solid #059669', borderRadius: 20, padding: 20 }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                <div style={{ width: 38, height: 38, borderRadius: 12, background: '#ecfdf5', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Lock size={20} />
                </div>
                <div>
                  <h4 style={{ margin: 0, fontWeight: 800, color: '#0f172a', fontSize: '1rem' }}>
                    Everest DPU Encrypted File (.eip) — Record Assignment
                  </h4>
                  <p style={{ margin: '2px 0 0', color: '#64748b', fontSize: '0.78rem' }}>
                    Assign each record number (1, 2, 3...) to a database vendor and enter CRT measurements.
                  </p>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 12, maxHeight: 300, overflowY: 'auto', paddingRight: 4 }}>
                {mappedRows.map((row, idx) => (
                  <div
                    key={idx}
                    style={{
                      background: '#ffffff',
                      border: '1px solid #cbd5e1',
                      borderRadius: 14,
                      padding: 14,
                      display: 'grid',
                      gridTemplateColumns: '90px 1.5fr 1fr 1fr 1fr',
                      gap: 10,
                      alignItems: 'center',
                    }}
                  >
                    <div>
                      <span style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: 700, display: 'block' }}>Record</span>
                      <strong style={{ fontSize: '0.9rem', color: '#059669' }}>#{row.recordNumber}</strong>
                    </div>

                    <div>
                      <label style={{ fontSize: '0.7rem', color: '#475569', fontWeight: 700, display: 'block', marginBottom: 2 }}>Vendor</label>
                      <select
                        value={row.vendorDbId}
                        onChange={e => handleRowChange(idx, 'vendorDbId', e.target.value)}
                        className="form-input"
                        style={{ padding: '6px 8px', fontSize: '0.8rem', width: '100%' }}
                      >
                        <option value="">Select Vendor</option>
                        {dbVendors.map(v => (
                          <option key={v.id} value={v.id}>
                            {v.name} ({v.userId}{v.memberId ? ` / M#${v.memberId}` : ''})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label style={{ fontSize: '0.7rem', color: '#475569', fontWeight: 700, display: 'block', marginBottom: 2 }}>Qty (L)</label>
                      <input
                        type="number"
                        step="0.1"
                        placeholder="e.g. 5.5"
                        value={row.quantity}
                        onChange={e => handleRowChange(idx, 'quantity', e.target.value)}
                        className="form-input"
                        style={{ padding: '6px 8px', fontSize: '0.8rem', width: '100%' }}
                      />
                    </div>

                    <div>
                      <label style={{ fontSize: '0.7rem', color: '#475569', fontWeight: 700, display: 'block', marginBottom: 2 }}>Fat %</label>
                      <input
                        type="number"
                        step="0.1"
                        placeholder="e.g. 4.0"
                        value={row.fat}
                        onChange={e => handleRowChange(idx, 'fat', e.target.value)}
                        className="form-input"
                        style={{ padding: '6px 8px', fontSize: '0.8rem', width: '100%' }}
                      />
                    </div>

                    <div>
                      <label style={{ fontSize: '0.7rem', color: '#475569', fontWeight: 700, display: 'block', marginBottom: 2 }}>SNF %</label>
                      <input
                        type="number"
                        step="0.1"
                        placeholder="8.5"
                        value={row.snf}
                        onChange={e => handleRowChange(idx, 'snf', e.target.value)}
                        className="form-input"
                        style={{ padding: '6px 8px', fontSize: '0.8rem', width: '100%' }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div style={{ marginTop: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <button
                  type="button"
                  onClick={() => setIsEncryptedFile(false)}
                  style={{ padding: '8px 16px', background: '#f1f5f9', color: '#475569', border: 'none', borderRadius: 10, fontWeight: 700, fontSize: '0.8rem', cursor: 'pointer' }}
                >
                  Cancel Mapping
                </button>

                <button
                  type="button"
                  onClick={handleCommitMappedRows}
                  disabled={committing}
                  className="btn-primary"
                  style={{ padding: '10px 20px', borderRadius: 12, fontSize: '0.88rem' }}
                >
                  <Check size={16} /> {committing ? 'Importing Mapped Records...' : `Import ${mappedRows.length} Record(s)`}
                </button>
              </div>
            </motion.div>
          )}

          {/* Import Execution Result Card */}
          <AnimatePresence>
            {importResult && !isEncryptedFile && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                style={{
                  marginTop: 20,
                  background: importResult.importedCount > 0 ? '#ecfdf5' : '#fef2f2',
                  border: `1.5px solid ${importResult.importedCount > 0 ? '#a7f3d0' : '#fca5a5'}`,
                  borderRadius: 18,
                  padding: 20,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
                  {importResult.importedCount > 0 ? (
                    <CheckCircle2 size={22} color="#059669" />
                  ) : (
                    <AlertTriangle size={22} color="#dc2626" />
                  )}
                  <h4 style={{ margin: 0, fontWeight: 800, color: importResult.importedCount > 0 ? '#047857' : '#991b1b', fontSize: '1rem' }}>
                    {importResult.importedCount > 0 ? 'Pendrive Import Completed Successfully!' : 'Pendrive Data Processing Failed'}
                  </h4>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10, background: 'rgba(255,255,255,0.7)', padding: 12, borderRadius: 12, textAlign: 'center', fontSize: '0.8rem', marginBottom: 10 }}>
                  <div>
                    <span style={{ display: 'block', color: '#64748b', fontSize: '0.72rem', fontWeight: 600 }}>Total Found</span>
                    <strong style={{ fontSize: '1rem', color: '#0f172a' }}>{importResult.totalFetched || 0}</strong>
                  </div>
                  <div>
                    <span style={{ display: 'block', color: '#047857', fontSize: '0.72rem', fontWeight: 600 }}>Imported</span>
                    <strong style={{ fontSize: '1rem', color: '#059669' }}>{importResult.importedCount || 0}</strong>
                  </div>
                  <div>
                    <span style={{ display: 'block', color: '#d97706', fontSize: '0.72rem', fontWeight: 600 }}>Duplicates</span>
                    <strong style={{ fontSize: '1rem', color: '#d97706' }}>{importResult.duplicateCount || 0}</strong>
                  </div>
                  <div>
                    <span style={{ display: 'block', color: '#dc2626', fontSize: '0.72rem', fontWeight: 600 }}>Rejected</span>
                    <strong style={{ fontSize: '1rem', color: '#dc2626' }}>{importResult.rejectedCount || 0}</strong>
                  </div>
                </div>

                {importResult.errors && importResult.errors.length > 0 && (
                  <div style={{ fontSize: '0.78rem', color: '#991b1b', marginTop: 8, padding: 8, background: '#fff1f2', borderRadius: 8 }}>
                    <strong>Note/Errors:</strong>
                    <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
                      {importResult.errors.slice(0, 3).map((err, idx) => (
                        <li key={idx}>{err}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Modal Footer */}
        <div style={{ padding: '16px 28px', background: '#f8fafc', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'flex-end' }}>
          <button
            onClick={onClose}
            style={{ padding: '10px 20px', background: '#e2e8f0', color: '#475569', border: 'none', borderRadius: 12, fontWeight: 700, fontSize: '0.85rem', cursor: 'pointer' }}
          >
            Close
          </button>
        </div>
      </motion.div>
    </div>
  );
}
