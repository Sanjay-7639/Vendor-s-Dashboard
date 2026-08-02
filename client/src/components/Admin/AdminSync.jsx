import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import DashboardLayout from '../Layout/DashboardLayout';
import { useAuth } from '../../context/AuthContext';
import useToast, { Toast } from '../../hooks/useToast';
import PendriveImportModal from '../Common/PendriveImportModal';
import {
  getMcuStatus, getMcuProgress, getMcuConfigs, createMcuConfig,
  updateMcuConfig, testMcuConnection, getSyncJobHistory, fetchMcuRecords
} from '../../services/mcuService';
import {
  Radio, Wifi, Cpu, Settings, Play, RefreshCw, CheckCircle2,
  AlertTriangle, Server, ShieldCheck, Activity, Clock, Plus,
  Layers, Check, AlertCircle, ArrowUpRight, HardDrive
} from 'lucide-react';

const fadeUp = (d = 0) => ({
  initial: { opacity: 0, y: 20 },
  animate: { opacity: 1, y: 0 },
  transition: { type: 'spring', stiffness: 300, damping: 28, delay: d }
});

const INTERVAL_OPTIONS = [
  { label: 'Every 5 Minutes', value: 5 },
  { label: 'Every 10 Minutes', value: 10 },
  { label: 'Every 15 Minutes', value: 15 },
  { label: 'Every 30 Minutes', value: 30 },
  { label: 'Hourly (60 Minutes)', value: 60 },
];

export default function AdminSync() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const { toast, showToast } = useToast();

  const [dpuConfigs, setDpuConfigs] = useState([]);
  const [activeDpu, setActiveDpu] = useState(null);
  const [progress, setProgress] = useState({ stage: 'DISCONNECTED', percent: 0, statusMessage: 'Idle' });
  const [jobsHistory, setJobsHistory] = useState([]);
  const [summary, setSummary] = useState(null);
  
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

  const loadAll = async () => {
    try {
      const [configsRes, progressRes, jobsRes] = await Promise.all([
        getMcuConfigs().catch(() => ({ data: [] })),
        getMcuProgress().catch(() => ({ data: { percent: 0, statusMessage: 'Idle' } })),
        getSyncJobHistory().catch(() => ({ data: [] })),
      ]);
      const list = Array.isArray(configsRes.data) ? configsRes.data : [];
      setDpuConfigs(list);
      if (list.length > 0 && !activeDpu) {
        setActiveDpu(list[0]);
      }
      setProgress(progressRes.data || { percent: 0, statusMessage: 'Idle' });
      setJobsHistory(Array.isArray(jobsRes.data) ? jobsRes.data : []);
    } catch (_) {}
  };

  useEffect(() => {
    loadAll();
    pollRef.current = setInterval(loadAll, 3000);
    return () => clearInterval(pollRef.current);
  }, []);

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
    } catch (err) {
      showToast('Connection ping failed to DPU socket', 'error');
    } finally {
      setLoadingPing(false);
    }
  };

  const handleManualFetch = async () => {
    const target = activeDpu || dpuConfigs[0];
    setLoadingFetch(true);
    setSummary(null);
    try {
      showToast(`Initiating DPU record import for ${target?.name || 'Everest DPU'}...`);
      const res = await fetchMcuRecords(target?.id);
      setSummary(res.data);
      if (res.data.importedCount > 0) {
        showToast(`Successfully imported ${res.data.importedCount} records from DPU!`);
      } else if (res.data.errors && res.data.errors.length > 0) {
        showToast(res.data.errors[0], 'error');
      }
      loadAll();
    } catch (err) {
      showToast(err.response?.data?.message || 'Error executing DPU record fetch', 'error');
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

  return (
    <DashboardLayout title="Automatic Everest DPU Sync Settings">
      <Toast toast={toast} />

      {/* Header Banner & Multi-DPU Controls */}
      <motion.div {...fadeUp(0)} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.4rem', fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 10 }}>
            <Radio color="#059669" size={26} /> Automatic Everest DPU LAN Synchronization
          </h2>
          <p style={{ margin: '4px 0 0', color: '#64748b', fontSize: '0.88rem' }}>
            Periodic automatic TCP background sync from Everest DPU devices to Supabase PostgreSQL
          </p>
        </div>

        <div style={{ display: 'flex', gap: 12 }}>
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => setShowPendriveModal(true)}
            style={{
              padding: '11px 22px',
              background: 'linear-gradient(135deg, #0284c7, #0369a1)',
              color: 'white',
              border: 'none',
              borderRadius: 14,
              fontWeight: 800,
              fontSize: '0.88rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              boxShadow: '0 4px 14px rgba(2, 132, 199, 0.3)',
            }}
          >
            <HardDrive size={18} /> Fetch Data from Pendrive
          </motion.button>

          {isAdmin && (
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={handleOpenAddModal}
              className="btn-primary"
              style={{ padding: '11px 22px' }}
            >
              <Plus size={18} /> Add Everest DPU Unit
            </motion.button>
          )}
        </div>
      </motion.div>

      {/* DPU Device Configuration Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat( auto-fit, minmax(320px, 1fr) )', gap: 20, marginBottom: 28 }}>
        {dpuConfigs.map((dpu, i) => {
          const isSelected = activeDpu?.id === dpu.id;
          return (
            <motion.div
              key={dpu.id || i}
              {...fadeUp(i * 0.06)}
              onClick={() => setActiveDpu(dpu)}
              style={{
                background: '#ffffff',
                borderRadius: 22,
                border: isSelected ? '2px solid #10b981' : '1px solid #e2e8f0',
                padding: 24,
                boxShadow: isSelected ? '0 8px 25px -5px rgba(16,185,129,0.2)' : '0 4px 16px rgba(0,0,0,0.03)',
                cursor: 'pointer',
                position: 'relative',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div style={{ width: 44, height: 44, borderRadius: 14, background: dpu.autoSyncEnabled ? 'rgba(16,185,129,0.15)' : 'rgba(100,116,139,0.12)', color: dpu.autoSyncEnabled ? '#059669' : '#64748b', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Server size={22} />
                  </div>
                  <div>
                    <h4 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: '#0f172a' }}>{dpu.name}</h4>
                    <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: 2 }}>{dpu.ipAddress}:{dpu.port} ({dpu.protocol})</div>
                  </div>
                </div>

                <span className="badge-pill" style={{ background: dpu.autoSyncEnabled ? '#ecfdf5' : '#f1f5f9', color: dpu.autoSyncEnabled ? '#047857' : '#64748b', border: `1px solid ${dpu.autoSyncEnabled ? '#a7f3d0' : '#cbd5e1'}` }}>
                  {dpu.autoSyncEnabled ? 'AUTO SYNC ON' : 'MANUAL MODE'}
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, background: '#f8fafc', padding: 12, borderRadius: 12, fontSize: '0.78rem', margin: '14px 0' }}>
                <div>
                  <span style={{ color: '#64748b', display: 'block', fontWeight: 600 }}>Sync Interval</span>
                  <strong style={{ color: '#0f172a' }}>Every {dpu.syncIntervalMinutes} Min</strong>
                </div>
                <div>
                  <span style={{ color: '#64748b', display: 'block', fontWeight: 600 }}>Last Record ID</span>
                  <strong style={{ color: '#059669' }}>{dpu.lastRecordId || 'None'}</strong>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 6 }}>
                <div style={{ fontSize: '0.75rem', color: '#64748b', display: 'flex', alignItems: 'center', gap: 4 }}>
                  <Clock size={13} />
                  {dpu.lastSuccessfulSync ? new Date(dpu.lastSuccessfulSync).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Never Synced'}
                </div>

                {isAdmin && (
                  <button
                    onClick={(e) => { e.stopPropagation(); handleOpenEditModal(dpu); }}
                    style={{ background: 'none', border: 'none', color: '#0284c7', fontSize: '0.8rem', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}
                  >
                    <Settings size={14} /> Configure
                  </button>
                )}
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* Live Sync Progress & Action Card */}
      <motion.div {...fadeUp(0.1)} style={{ background: 'white', borderRadius: 24, border: '1px solid #e2e8f0', padding: 28, marginBottom: 28, boxShadow: '0 4px 20px -4px rgba(0,0,0,0.04)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <div>
            <h3 style={{ margin: 0, fontWeight: 800, color: '#0f172a', fontSize: '1.15rem', display: 'flex', alignItems: 'center', gap: 8 }}>
              <Activity size={20} color="#059669" /> Live Sync Status & Controls
            </h3>
            <p style={{ margin: '3px 0 0', fontSize: '0.82rem', color: '#64748b' }}>
              Target: <strong>{activeDpu?.name || 'Everest DPU'}</strong> ({activeDpu?.ipAddress}:{activeDpu?.port})
            </p>
          </div>

          <div style={{ display: 'flex', gap: 10 }}>
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => handlePingTest(activeDpu)}
              disabled={loadingPing}
              style={{ padding: '9px 18px', background: '#f1f5f9', color: '#0f172a', border: '1.5px solid #cbd5e1', borderRadius: 12, fontWeight: 700, fontSize: '0.85rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}
            >
              <Wifi size={16} /> {loadingPing ? 'Pinging...' : 'Ping Socket'}
            </motion.button>

            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={handleManualFetch}
              disabled={loadingFetch || isSyncing}
              className="btn-primary"
              style={{ padding: '9px 20px', fontSize: '0.85rem' }}
            >
              <Play size={16} /> {loadingFetch || isSyncing ? 'Syncing...' : 'Fetch Now'}
            </motion.button>
          </div>
        </div>

        {/* Live Progress Bar */}
        <div style={{ background: '#f8fafc', borderRadius: 16, border: '1px solid #e2e8f0', padding: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', fontWeight: 700, color: '#0f172a', marginBottom: 8 }}>
            <span>Stage: {progress.statusMessage || 'Idle'}</span>
            <span>{progress.percent || 0}%</span>
          </div>
          <div style={{ height: 12, background: '#e2e8f0', borderRadius: 99, overflow: 'hidden' }}>
            <motion.div
              initial={{ width: '0%' }}
              animate={{ width: `${progress.percent || 0}%` }}
              transition={{ type: 'spring', stiffness: 200, damping: 24 }}
              style={{ height: '100%', background: 'linear-gradient(90deg, #10b981, #059669)', borderRadius: 99 }}
            />
          </div>
        </div>
      </motion.div>

      {/* Sync Job History Table */}
      <motion.div {...fadeUp(0.2)} style={{ background: 'white', borderRadius: 24, border: '1px solid #e2e8f0', overflow: 'hidden', boxShadow: '0 4px 20px -4px rgba(0,0,0,0.04)' }}>
        <div style={{ padding: '20px 28px', borderBottom: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h3 style={{ margin: 0, fontWeight: 800, color: '#0f172a', fontSize: '1.1rem' }}>McuSyncJobs Execution History</h3>
            <p style={{ margin: '3px 0 0', fontSize: '0.78rem', color: '#64748b' }}>Audit history of AUTO and MANUAL background sync jobs</p>
          </div>
          <button onClick={loadAll} style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4, fontWeight: 600, fontSize: '0.82rem' }}>
            <RefreshCw size={14} /> Refresh
          </button>
        </div>

        <table className="data-table">
          <thead>
            <tr>
              {['Started At', 'Sync Type', 'Status', 'Received', 'Imported', 'Duplicates', 'Rejected', 'Duration', 'Errors'].map(h => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {jobsHistory.length === 0 ? (
              <tr><td colSpan="9" style={{ padding: '50px', textAlign: 'center', color: '#94a3b8' }}>No sync jobs recorded yet.</td></tr>
            ) : jobsHistory.map((j, i) => (
              <tr key={j.id || i}>
                <td style={{ padding: '16px 24px', fontWeight: 700, fontSize: '0.85rem' }}>
                  {new Date(j.startedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                  <div style={{ fontSize: '0.74rem', color: '#64748b', fontWeight: 500 }}>{new Date(j.startedAt).toLocaleDateString('en-IN')}</div>
                </td>
                <td>
                  <span className="badge-pill" style={{ background: j.syncType === 'AUTO' ? '#ecfdf5' : '#e0f2fe', color: j.syncType === 'AUTO' ? '#047857' : '#0369a1' }}>
                    {j.syncType || 'MANUAL'}
                  </span>
                </td>
                <td>
                  <span className="badge-pill" style={{
                    background: j.status === 'COMPLETED' ? '#dcfce7' : j.status === 'FAILED' ? '#fee2e2' : '#fef3c7',
                    color: j.status === 'COMPLETED' ? '#15803d' : j.status === 'FAILED' ? '#b91c1c' : '#b45309',
                  }}>
                    {j.status}
                  </span>
                </td>
                <td style={{ fontWeight: 700, color: '#0f172a' }}>{j.recordsReceived || 0}</td>
                <td style={{ fontWeight: 800, color: '#059669' }}>{j.recordsImported || 0}</td>
                <td style={{ fontWeight: 700, color: '#d97706' }}>{j.duplicates || 0}</td>
                <td style={{ fontWeight: 700, color: j.rejected > 0 ? '#b91c1c' : '#64748b' }}>{j.rejected || 0}</td>
                <td style={{ color: '#64748b', fontSize: '0.8rem' }}>{j.durationMs ? `${j.durationMs} ms` : '—'}</td>
                <td style={{ fontSize: '0.78rem', color: j.errorMessage ? '#b91c1c' : '#94a3b8', maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {j.errorMessage || 'Clean'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </motion.div>

      {/* Admin DPU Settings Modal */}
      {showConfigModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(6px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 200 }}>
          <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} style={{ background: 'white', borderRadius: 24, padding: 32, width: 480, boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)' }}>
            <h3 style={{ margin: '0 0 20px', color: '#0f172a', fontSize: '1.25rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Settings color="#059669" size={22} /> {isEditing ? 'Edit DPU Configuration' : 'Add Everest DPU Unit'}
            </h3>

            <form onSubmit={handleSaveConfig} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#059669', textTransform: 'uppercase', marginBottom: 6 }}>DPU Name</label>
                <input type="text" required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} className="form-input" placeholder="e.g. Everest DPU Main" />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#059669', textTransform: 'uppercase', marginBottom: 6 }}>IP Address (Ethernet LAN)</label>
                  <input type="text" required value={form.ipAddress} onChange={e => setForm({ ...form, ipAddress: e.target.value })} className="form-input" placeholder="192.168.1.100" />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#059669', textTransform: 'uppercase', marginBottom: 6 }}>Port</label>
                  <input type="number" required value={form.port} onChange={e => setForm({ ...form, port: parseInt(e.target.value) })} className="form-input" />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#059669', textTransform: 'uppercase', marginBottom: 6 }}>Auto Sync Enabled</label>
                  <select
                    value={form.autoSyncEnabled ? 'true' : 'false'}
                    onChange={e => setForm({ ...form, autoSyncEnabled: e.target.value === 'true' })}
                    className="form-input"
                    style={{ cursor: 'pointer', fontWeight: 700, color: form.autoSyncEnabled ? '#047857' : '#64748b' }}
                  >
                    <option value="false">OFF (Manual Only)</option>
                    <option value="true">ON (Automatic Background Sync)</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#059669', textTransform: 'uppercase', marginBottom: 6 }}>Sync Interval</label>
                  <select
                    value={form.syncIntervalMinutes}
                    onChange={e => setForm({ ...form, syncIntervalMinutes: parseInt(e.target.value) })}
                    className="form-input"
                    style={{ cursor: 'pointer', fontWeight: 600 }}
                  >
                    {INTERVAL_OPTIONS.map(opt => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 12, marginTop: 14 }}>
                <motion.button type="submit" whileTap={{ scale: 0.97 }} className="btn-primary" style={{ flex: 1 }}>
                  Save Configuration
                </motion.button>
                <button type="button" onClick={() => setShowConfigModal(false)} style={{ flex: 1, padding: '12px', background: '#f1f5f9', color: '#64748b', border: 'none', borderRadius: 12, fontWeight: 700, cursor: 'pointer' }}>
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
