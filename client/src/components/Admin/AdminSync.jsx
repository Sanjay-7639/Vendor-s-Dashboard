import { useState, useEffect, useRef, useCallback, lazy, Suspense } from 'react';
import { motion } from 'framer-motion';
import DashboardLayout from '../Layout/DashboardLayout';
import { useAuth } from '../../context/AuthContext';
import useToast from '../../hooks/useToast';
import { Toast } from '../Common/ToastBanner';
import PendriveImportModal from '../Common/PendriveImportModal';
import {
  getMcuProgress, getMcuConfigs, createMcuConfig,
  updateMcuConfig, testMcuConnection, getSyncJobHistory, fetchMcuRecords
} from '../../services/mcuService';
import {
  Radio, Wifi, Settings, Play, RefreshCw, CheckCircle2,
  Server, Activity, Clock, Plus, HardDrive, Sunrise, Sunset, UploadCloud
} from 'lucide-react';

const McuImport = lazy(() => import('./McuImport'));

const fadeUp = (d = 0) => ({
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.2, delay: d },
});

const INTERVAL_OPTIONS = [
  { label: 'Every 5 Minutes', value: 5 },
  { label: 'Every 10 Minutes', value: 10 },
  { label: 'Every 15 Minutes', value: 15 },
  { label: 'Every 30 Minutes', value: 30 },
  { label: 'Hourly (60 Minutes)', value: 60 },
];

const formatBytes = (bytes) => {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n <= 0) return '—';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
};

function ShiftProgressCard({ title, iconComponent, accentBg, accentColor, shiftState, isSyncing }) {
  const IconComponent = iconComponent;
  const pct = Math.max(0, Math.min(100, Number(shiftState?.percent || 0)));
  return (
    <div style={{
      background: 'white', borderRadius: 18, border: '1px solid #e2e8f0',
      padding: 20, boxShadow: '0 2px 10px rgba(0,0,0,0.03)',
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{
            width: 38, height: 38, borderRadius: 11, background: accentBg, color: accentColor,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <IconComponent size={19} />
          </div>
          <div>
            <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 800, color: '#0f172a' }}>{title}</h4>
            <div style={{ fontSize: '0.74rem', color: '#64748b' }}>
              {shiftState?.statusLabel || (isSyncing ? 'Receiving stream...' : 'Disconnected / Idle')}
            </div>
          </div>
        </div>
        <span style={{
          fontSize: '0.95rem', fontWeight: 800, color: pct > 0 ? '#16A34A' : '#64748b',
          fontVariantNumeric: 'tabular-nums',
        }}>
          {pct}%
        </span>
      </div>

      {/* Independent Green Progress Bar */}
      <div style={{ height: 10, background: '#e2e8f0', borderRadius: 99, overflow: 'hidden', marginBottom: 14 }}>
        <motion.div
          initial={{ width: '0%' }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.25 }}
          style={{
            height: '100%',
            background: 'linear-gradient(90deg, #22C55E, #16A34A)',
            borderRadius: 99,
          }}
        />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, fontSize: '0.74rem', background: '#f8fafc', padding: 10, borderRadius: 10 }}>
        <div>
          <span style={{ color: '#64748b', display: 'block' }}>Downloaded / Total</span>
          <strong style={{ color: '#0f172a' }}>
            {shiftState?.bytesTransferred ? `${formatBytes(shiftState.bytesTransferred)} / ${formatBytes(shiftState.totalBytes)}` : '—'}
          </strong>
        </div>
        <div>
          <span style={{ color: '#64748b', display: 'block' }}>Speed / ETA</span>
          <strong style={{ color: '#0f172a' }}>
            {shiftState?.speedBps ? `${formatBytes(shiftState.speedBps)}/s` : '—'}
          </strong>
        </div>
        <div>
          <span style={{ color: '#64748b', display: 'block' }}>Imported / Failed</span>
          <strong style={{ color: '#16A34A' }}>
            {shiftState?.importedCount ?? 0} / <span style={{ color: (shiftState?.failedCount || 0) > 0 ? '#EF4444' : '#64748b' }}>{shiftState?.failedCount ?? 0}</span>
          </strong>
        </div>
      </div>
    </div>
  );
}

export default function AdminSync() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const { toast, showToast } = useToast();

  const [activeTab, setActiveTab] = useState('LIVE'); // 'LIVE' | 'FILE'
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [selectedShift, setSelectedShift] = useState('ALL');

  const [dpuConfigs, setDpuConfigs] = useState([]);
  const [activeDpu, setActiveDpu] = useState(null);
  const [progress, setProgress] = useState({ stage: 'DISCONNECTED', percent: 0, statusMessage: 'Idle — Waiting for Everest DPU link' });
  const [jobsHistory, setJobsHistory] = useState([]);

  const [loadingPing, setLoadingPing] = useState(false);
  const [loadingFetch, setLoadingFetch] = useState(false);
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [showPendriveModal, setShowPendriveModal] = useState(false);
  const [isEditing, setIsEditing] = useState(false);

  const [form, setForm] = useState({
    name: 'Everest DPU Main',
    ipAddress: '192.168.1.100',
    port: 5000,
    protocol: 'TCP',
    autoSyncEnabled: false,
    syncIntervalMinutes: 5,
    morningShiftStart: '06:00',
    morningShiftEnd: '09:00',
    eveningShiftStart: '16:00',
    eveningShiftEnd: '19:00',
  });

  const pollRef = useRef(null);

  const loadAll = useCallback(async () => {
    try {
      const [configsRes, progressRes, jobsRes] = await Promise.all([
        getMcuConfigs().catch(() => ({ data: [] })),
        getMcuProgress().catch(() => ({ data: { percent: 0, statusMessage: 'Idle' } })),
        getSyncJobHistory().catch(() => ({ data: [] })),
      ]);
      const list = Array.isArray(configsRes.data) ? configsRes.data : [];
      setDpuConfigs(list);
      setActiveDpu((prev) => prev || list[0] || null);
      setProgress(progressRes.data || { percent: 0, statusMessage: 'Idle' });
      setJobsHistory(Array.isArray(jobsRes.data) ? jobsRes.data : []);
    } catch {
      // ignore transient poll error
    }
  }, []);

  useEffect(() => {
    loadAll();
    pollRef.current = setInterval(loadAll, 3000);
    return () => clearInterval(pollRef.current);
  }, [loadAll]);

  const handlePingTest = async (dpu) => {
    const target = dpu || activeDpu || dpuConfigs[0];
    if (!target) return;
    setLoadingPing(true);
    try {
      const res = await testMcuConnection(target.id, { ipAddress: target.ipAddress, port: target.port });
      if (res.data.connected) {
        showToast(`Ping Success to ${target.name} [${target.ipAddress}:${target.port}]`);
      } else {
        showToast(res.data.message || 'Connection ping failed', 'error');
      }
      loadAll();
    } catch {
      showToast('Connection ping failed to DPU socket', 'error');
    } finally {
      setLoadingPing(false);
    }
  };

  const handleManualFetch = async () => {
    const target = activeDpu || dpuConfigs[0];
    if (loadingFetch) return;
    setLoadingFetch(true);
    try {
      showToast(`Initiating DPU record import for ${target?.name || 'Everest DPU'}...`);
      const res = await fetchMcuRecords(target?.id);
      if (res.data.importedCount > 0) {
        showToast(`Successfully imported ${res.data.importedCount} records from DPU!`);
      } else if (res.data.errors && res.data.errors.length > 0) {
        showToast(res.data.errors[0], 'error');
      } else {
        showToast(res.data.message || 'DPU sync completed with 0 new records');
      }
      loadAll();
    } catch (err) {
      showToast(err.response?.data?.message || 'DPU device unreachable or not connected', 'error');
    } finally {
      setLoadingFetch(false);
    }
  };

  const handleOpenAddModal = () => {
    setIsEditing(false);
    setForm({
      name: `Everest DPU #${dpuConfigs.length + 1}`,
      ipAddress: '192.168.1.100',
      port: 5000,
      protocol: 'TCP',
      autoSyncEnabled: false,
      syncIntervalMinutes: 5,
      morningShiftStart: '06:00',
      morningShiftEnd: '09:00',
      eveningShiftStart: '16:00',
      eveningShiftEnd: '19:00',
    });
    setShowConfigModal(true);
  };

  const handleOpenEditModal = (dpu) => {
    setIsEditing(true);
    setActiveDpu(dpu);
    setForm({
      id: dpu.id,
      name: dpu.name,
      ipAddress: dpu.ipAddress,
      port: dpu.port,
      protocol: dpu.protocol || 'TCP',
      autoSyncEnabled: dpu.autoSyncEnabled,
      syncIntervalMinutes: dpu.syncIntervalMinutes || 5,
      morningShiftStart: dpu.morningShiftStart || '06:00',
      morningShiftEnd: dpu.morningShiftEnd || '09:00',
      eveningShiftStart: dpu.eveningShiftStart || '16:00',
      eveningShiftEnd: dpu.eveningShiftEnd || '19:00',
    });
    setShowConfigModal(true);
  };

  const handleSaveConfig = async (e) => {
    e.preventDefault();
    try {
      if (isEditing && form.id) {
        await updateMcuConfig(form.id, form);
        showToast(`Updated DPU settings for "${form.name}"`);
      } else {
        await createMcuConfig(form);
        showToast(`Added new DPU configuration "${form.name}"`);
      }
      setShowConfigModal(false);
      loadAll();
    } catch (err) {
      showToast(err.response?.data?.message || 'Error saving DPU configuration', 'error');
    }
  };

  const isSyncing = ['CONNECTING', 'CONNECTED', 'DOWNLOADING', 'PARSING', 'VALIDATING', 'SAVING'].includes(progress.stage);
  const latestJob = jobsHistory[0] || null;

  // Bind shift cards honestly to real progress telemetry when active, else last recorded counts
  const morningState = {
    percent: isSyncing && (selectedShift === 'ALL' || selectedShift === 'MORNING') ? (progress.morningPercent ?? progress.percent ?? 0) : 0,
    bytesTransferred: isSyncing ? progress.bytesTransferred : 0,
    totalBytes: isSyncing ? progress.totalBytes : 0,
    speedBps: isSyncing ? progress.speedBps : 0,
    importedCount: progress.morningImported ?? (latestJob?.recordsImported || 0),
    failedCount: progress.morningFailed ?? (latestJob?.rejected || 0),
    statusLabel: isSyncing ? (progress.statusMessage || 'Syncing Morning Shift...') : 'Disconnected / Waiting for hardware link',
  };

  const eveningState = {
    percent: isSyncing && (selectedShift === 'ALL' || selectedShift === 'EVENING') ? (progress.eveningPercent ?? progress.percent ?? 0) : 0,
    bytesTransferred: isSyncing ? progress.bytesTransferred : 0,
    totalBytes: isSyncing ? progress.totalBytes : 0,
    speedBps: isSyncing ? progress.speedBps : 0,
    importedCount: progress.eveningImported ?? 0,
    failedCount: progress.eveningFailed ?? 0,
    statusLabel: isSyncing ? (progress.statusMessage || 'Syncing Evening Shift...') : 'Disconnected / Waiting for hardware link',
  };

  return (
    <DashboardLayout title="MCU Synchronization Center">
      <Toast toast={toast} />

      {/* Header & Top Mode Switcher */}
      <motion.div {...fadeUp(0)} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.3rem', fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 9 }}>
            <Radio color="#16A34A" size={24} /> Everest MCU Synchronization Center
          </h2>
          <p style={{ margin: '4px 0 0', color: '#64748b', fontSize: '0.84rem' }}>
            Hardware socket synchronization, USB pendrive import, and manual DPU file parsing
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', background: '#f1f5f9', padding: 4, borderRadius: 11 }}>
            <button
              type="button"
              onClick={() => setActiveTab('LIVE')}
              style={{
                padding: '7px 14px', borderRadius: 8, border: 'none', cursor: 'pointer',
                fontSize: '0.8rem', fontWeight: 700,
                background: activeTab === 'LIVE' ? '#16A34A' : 'transparent',
                color: activeTab === 'LIVE' ? 'white' : '#475569',
                display: 'inline-flex', alignItems: 'center', gap: 6,
              }}
            >
              <Radio size={14} /> Live Hardware Sync
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('FILE')}
              style={{
                padding: '7px 14px', borderRadius: 8, border: 'none', cursor: 'pointer',
                fontSize: '0.8rem', fontWeight: 700,
                background: activeTab === 'FILE' ? '#16A34A' : 'transparent',
                color: activeTab === 'FILE' ? 'white' : '#475569',
                display: 'inline-flex', alignItems: 'center', gap: 6,
              }}
            >
              <UploadCloud size={14} /> Upload DPU File
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowPendriveModal(true)}
            style={{
              padding: '9px 16px', background: '#0284c7', color: 'white',
              border: 'none', borderRadius: 10, fontWeight: 700, fontSize: '0.82rem',
              cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 7,
            }}
          >
            <HardDrive size={16} /> Pendrive Import
          </button>

          {isAdmin && activeTab === 'LIVE' && (
            <button
              type="button"
              onClick={handleOpenAddModal}
              className="btn-primary"
              style={{ padding: '9px 16px', fontSize: '0.82rem' }}
            >
              <Plus size={16} /> Add DPU Unit
            </button>
          )}
        </div>
      </motion.div>

      {activeTab === 'FILE' ? (
        <Suspense fallback={<div style={{ padding: 40, textAlign: 'center', color: '#64748b' }}>Loading file uploader...</div>}>
          <McuImport embedded />
        </Suspense>
      ) : (
        <>
          {/* DPU Device Configuration Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16, marginBottom: 22 }}>
            {dpuConfigs.map((dpu, i) => {
              const isSelected = activeDpu?.id === dpu.id;
              return (
                <motion.div
                  key={dpu.id || i}
                  {...fadeUp(i * 0.05)}
                  onClick={() => setActiveDpu(dpu)}
                  style={{
                    background: '#ffffff',
                    borderRadius: 18,
                    border: isSelected ? '2px solid #16A34A' : '1px solid #e2e8f0',
                    padding: 20,
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <div style={{
                        width: 40, height: 40, borderRadius: 12,
                        background: dpu.autoSyncEnabled ? '#dcfce7' : '#f1f5f9',
                        color: dpu.autoSyncEnabled ? '#16A34A' : '#64748b',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                      }}>
                        <Server size={20} />
                      </div>
                      <div>
                        <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: '#0f172a' }}>{dpu.name}</h4>
                        <div style={{ fontSize: '0.76rem', color: '#64748b', marginTop: 2 }}>
                          {dpu.ipAddress}:{dpu.port} ({dpu.protocol})
                        </div>
                      </div>
                    </div>

                    <span className="badge-pill" style={{
                      background: dpu.autoSyncEnabled ? '#ecfdf5' : '#f1f5f9',
                      color: dpu.autoSyncEnabled ? '#15803d' : '#64748b',
                    }}>
                      {dpu.autoSyncEnabled ? 'AUTO ON' : 'MANUAL'}
                    </span>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, background: '#f8fafc', padding: 10, borderRadius: 10, fontSize: '0.76rem', marginBottom: 10 }}>
                    <div>
                      <span style={{ color: '#64748b', display: 'block', fontWeight: 600 }}>Sync Interval</span>
                      <strong style={{ color: '#0f172a' }}>Every {dpu.syncIntervalMinutes} Min</strong>
                    </div>
                    <div>
                      <span style={{ color: '#64748b', display: 'block', fontWeight: 600 }}>Last Record ID</span>
                      <strong style={{ color: '#16A34A' }}>{dpu.lastRecordId || 'None'}</strong>
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ fontSize: '0.74rem', color: '#64748b', display: 'flex', alignItems: 'center', gap: 4 }}>
                      <Clock size={13} />
                      {dpu.lastSuccessfulSync
                        ? new Date(dpu.lastSuccessfulSync).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
                        : 'Not Synced'}
                    </div>

                    {isAdmin && (
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); handleOpenEditModal(dpu); }}
                        style={{ background: 'none', border: 'none', color: '#0284c7', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                      >
                        <Settings size={13} /> Configure
                      </button>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </div>

          {/* Synchronization Controls & Date/Shift Selection */}
          <motion.div {...fadeUp(0.08)} style={{ background: 'white', borderRadius: 18, border: '1px solid #e2e8f0', padding: 20, marginBottom: 18 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
              <div>
                <h3 style={{ margin: 0, fontWeight: 800, color: '#0f172a', fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Activity size={18} color="#16A34A" /> Live Telemetry &amp; Manual Fetch Controls
                </h3>
                <p style={{ margin: '3px 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                  Active Device: <strong>{activeDpu?.name || 'No DPU configured'}</strong> {activeDpu ? `(${activeDpu.ipAddress}:${activeDpu.port})` : ''}
                </p>
              </div>

              <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="form-input"
                  style={{ width: 155 }}
                />
                <select
                  value={selectedShift}
                  onChange={(e) => setSelectedShift(e.target.value)}
                  className="form-input"
                  style={{ width: 145 }}
                >
                  <option value="ALL">Both Shifts</option>
                  <option value="MORNING">Morning Shift</option>
                  <option value="EVENING">Evening Shift</option>
                </select>
                <button
                  type="button"
                  onClick={() => handlePingTest(activeDpu)}
                  disabled={loadingPing || !activeDpu}
                  style={{
                    padding: '9px 15px', background: '#f8fafc', color: '#0f172a',
                    border: '1px solid #cbd5e1', borderRadius: 10, fontWeight: 700,
                    fontSize: '0.82rem', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6,
                  }}
                >
                  <Wifi size={15} /> {loadingPing ? 'Pinging...' : 'Ping Device'}
                </button>
                <button
                  type="button"
                  onClick={handleManualFetch}
                  disabled={loadingFetch || isSyncing || !activeDpu}
                  className="btn-primary"
                  style={{ padding: '9px 18px', fontSize: '0.82rem' }}
                >
                  <Play size={15} /> {loadingFetch || isSyncing ? 'Fetching...' : 'Fetch Data'}
                </button>
              </div>
            </div>
          </motion.div>

          {/* Independent Shift Progress Cards */}
          <div className="two-col-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 22 }}>
            <ShiftProgressCard
              title="Morning Shift Sync"
              iconComponent={Sunrise}
              accentBg="#fef3c7"
              accentColor="#b45309"
              shiftState={morningState}
              isSyncing={isSyncing}
            />
            <ShiftProgressCard
              title="Evening Shift Sync"
              iconComponent={Sunset}
              accentBg="#e0f2fe"
              accentColor="#0369a1"
              shiftState={eveningState}
              isSyncing={isSyncing}
            />
          </div>

          {/* Sync Job History Table */}
          <motion.div {...fadeUp(0.14)} style={{ background: 'white', borderRadius: 18, border: '1px solid #e2e8f0', overflow: 'hidden' }}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ margin: 0, fontWeight: 800, color: '#0f172a', fontSize: '1rem' }}>Synchronization Job History</h3>
                <p style={{ margin: '2px 0 0', fontSize: '0.76rem', color: '#64748b' }}>Audit history of AUTO and MANUAL DPU synchronization jobs</p>
              </div>
              <button
                type="button"
                onClick={loadAll}
                style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: '6px 12px', color: '#475569', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 700, fontSize: '0.78rem' }}
              >
                <RefreshCw size={13} /> Refresh
              </button>
            </div>

            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    {['Started At', 'Sync Type', 'Status', 'Received', 'Imported', 'Duplicates', 'Rejected', 'Duration', 'Message'].map((h) => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {jobsHistory.length === 0 ? (
                    <tr>
                      <td colSpan="9" style={{ padding: 40, textAlign: 'center', color: '#94a3b8' }}>
                        No synchronization jobs recorded yet.
                      </td>
                    </tr>
                  ) : (
                    jobsHistory.map((j, i) => (
                      <tr key={j.id || i}>
                        <td style={{ fontWeight: 700, fontSize: '0.82rem' }}>
                          {new Date(j.startedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                          <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 500 }}>
                            {new Date(j.startedAt).toLocaleDateString('en-IN')}
                          </div>
                        </td>
                        <td>
                          <span className="badge-pill" style={{
                            background: j.syncType === 'AUTO' ? '#ecfdf5' : '#e0f2fe',
                            color: j.syncType === 'AUTO' ? '#15803d' : '#0369a1',
                          }}>
                            {j.syncType || 'MANUAL'}
                          </span>
                        </td>
                        <td>
                          <span className="badge-pill" style={{
                            background: j.status === 'COMPLETED' ? '#dcfce7' : j.status === 'FAILED' ? '#fee2e2' : '#fef3c7',
                            color: j.status === 'COMPLETED' ? '#15803d' : j.status === 'FAILED' ? '#b91c1c' : '#b45309',
                          }}>
                            {j.status === 'COMPLETED' && <CheckCircle2 size={12} />}
                            {j.status}
                          </span>
                        </td>
                        <td style={{ fontWeight: 700 }}>{j.recordsReceived || 0}</td>
                        <td style={{ fontWeight: 800, color: '#16A34A' }}>{j.recordsImported || 0}</td>
                        <td style={{ fontWeight: 700, color: '#d97706' }}>{j.duplicates || 0}</td>
                        <td style={{ fontWeight: 700, color: j.rejected > 0 ? '#EF4444' : '#64748b' }}>{j.rejected || 0}</td>
                        <td style={{ color: '#64748b', fontSize: '0.8rem' }}>{j.durationMs ? `${j.durationMs} ms` : '—'}</td>
                        <td style={{ fontSize: '0.78rem', color: j.errorMessage ? '#b91c1c' : '#94a3b8', maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {j.errorMessage || 'Clean'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </motion.div>
        </>
      )}

      {/* Admin DPU Settings Modal */}
      {showConfigModal && isAdmin && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.5)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 200, padding: 16 }}>
          <motion.div initial={{ scale: 0.94, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} style={{ background: 'white', borderRadius: 20, padding: 26, width: '100%', maxWidth: 460, boxShadow: '0 20px 45px rgba(0,0,0,0.2)' }}>
            <h3 style={{ margin: '0 0 18px', color: '#0f172a', fontSize: '1.15rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Settings color="#16A34A" size={20} /> {isEditing ? 'Edit DPU Configuration' : 'Add Everest DPU Unit'}
            </h3>

            <form onSubmit={handleSaveConfig} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#15803d', textTransform: 'uppercase', marginBottom: 5 }}>DPU Name</label>
                <input type="text" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="form-input" placeholder="e.g. Everest DPU Main" />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#15803d', textTransform: 'uppercase', marginBottom: 5 }}>IP Address (LAN)</label>
                  <input type="text" required value={form.ipAddress} onChange={(e) => setForm({ ...form, ipAddress: e.target.value })} className="form-input" placeholder="192.168.1.100" />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#15803d', textTransform: 'uppercase', marginBottom: 5 }}>Port</label>
                  <input type="number" required value={form.port} onChange={(e) => setForm({ ...form, port: parseInt(e.target.value, 10) || 5000 })} className="form-input" />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#15803d', textTransform: 'uppercase', marginBottom: 5 }}>Auto Sync</label>
                  <select
                    value={form.autoSyncEnabled ? 'true' : 'false'}
                    onChange={(e) => setForm({ ...form, autoSyncEnabled: e.target.value === 'true' })}
                    className="form-input"
                  >
                    <option value="false">OFF (Manual Only)</option>
                    <option value="true">ON (Background Poll)</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#15803d', textTransform: 'uppercase', marginBottom: 5 }}>Sync Interval</label>
                  <select
                    value={form.syncIntervalMinutes}
                    onChange={(e) => setForm({ ...form, syncIntervalMinutes: parseInt(e.target.value, 10) || 5 })}
                    className="form-input"
                  >
                    {INTERVAL_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 10, marginTop: 10 }}>
                <button type="submit" className="btn-primary" style={{ flex: 1 }}>Save Configuration</button>
                <button type="button" onClick={() => setShowConfigModal(false)} style={{ flex: 1, padding: '10px', background: '#f1f5f9', color: '#475569', border: 'none', borderRadius: 10, fontWeight: 700, cursor: 'pointer' }}>
                  Cancel
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {/* USB Pendrive Data Import Modal */}
      <PendriveImportModal
        isOpen={showPendriveModal}
        onClose={() => setShowPendriveModal(false)}
        onImportSuccess={loadAll}
        showToast={showToast}
      />
    </DashboardLayout>
  );
}
