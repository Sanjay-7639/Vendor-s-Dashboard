import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import DashboardLayout from '../Layout/DashboardLayout';
import useToast from '../../hooks/useToast';
import { Toast } from '../Common/ToastBanner';
import { getSettings, updateSettings } from '../../services/settingsService';

const fadeUp = (d = 0) => ({ initial: { opacity: 0, y: 20 }, animate: { opacity: 1, y: 0 }, transition: { type: 'spring', stiffness: 300, damping: 28, delay: d } });

const TABS = [
  { key: 'RATES',    icon: '🥛', label: 'Milk Rates' },
  { key: 'SHIFTS',   icon: '⏰', label: 'Shift Timings' },
  { key: 'COMPANY',  icon: '🏢', label: 'Company' },
  { key: 'MCU',      icon: '📡', label: 'MCU / Device' },
  { key: 'GSM',      icon: '📶', label: 'GSM / GPRS' },
  { key: 'PAYMENT',  icon: '💳', label: 'Payment Rules' },
  { key: 'SECURITY', icon: '🔒', label: 'Security' },
  { key: 'BACKUP',   icon: '💾', label: 'Backup' },
  { key: 'PRINTER',  icon: '🖨️', label: 'Printer' },
  { key: 'REPORT',   icon: '📊', label: 'Reports' },
];

// Field schemas for each category
const FIELDS = {
  RATES: [
    { key: 'milk_rate_fat',         label: 'Base Rate (₹ per litre)',      type: 'number', hint: 'Price paid per litre regardless of quality' },
    { key: 'fat_threshold',         label: 'Fat Threshold (%)',             type: 'number', hint: 'FAT % above which quality bonus applies' },
    { key: 'quality_bonus_per_fat', label: 'Quality Bonus (₹ per % FAT)',  type: 'number', hint: 'Extra ₹ per % FAT above the threshold' },
    { key: 'snf_threshold',         label: 'SNF Threshold (%)',             type: 'number', hint: 'Minimum acceptable SNF percentage' },
  ],
  SHIFTS: [
    { key: 'morning_shift_start', label: 'Morning Shift Start', type: 'time' },
    { key: 'morning_shift_end',   label: 'Morning Shift End',   type: 'time' },
    { key: 'evening_shift_start', label: 'Evening Shift Start', type: 'time' },
    { key: 'evening_shift_end',   label: 'Evening Shift End',   type: 'time' },
  ],
  COMPANY: [
    { key: 'company_name',    label: 'Company Name',    type: 'text' },
    { key: 'company_address', label: 'Address',         type: 'text' },
    { key: 'company_phone',   label: 'Phone',           type: 'text' },
    { key: 'company_email',   label: 'Email',           type: 'email' },
    { key: 'gst_number',      label: 'GST Number',      type: 'text' },
  ],
  MCU: [
    { key: 'mcu_ip',       label: 'MCU IP Address',  type: 'text',   hint: 'IP of the Milk Collection Unit device' },
    { key: 'mcu_port',     label: 'MCU Port',         type: 'number', hint: 'Communication port (default: 9999)' },
    { key: 'mcu_baudrate', label: 'Baud Rate',        type: 'number', hint: 'Serial baud rate (e.g. 9600)' },
    { key: 'mcu_timeout',  label: 'Timeout (seconds)',type: 'number' },
    { key: 'mcu_enabled',  label: 'MCU Enabled',      type: 'select', options: ['true', 'false'] },
  ],
  GSM: [
    { key: 'gsm_apn',      label: 'GSM APN',       type: 'text', hint: 'Access Point Name for GPRS connection' },
    { key: 'gsm_username', label: 'GSM Username',   type: 'text' },
    { key: 'gsm_password', label: 'GSM Password',   type: 'password' },
    { key: 'gsm_enabled',  label: 'GSM Enabled',    type: 'select', options: ['true', 'false'] },
  ],
  PAYMENT: [
    { key: 'payment_cycle',   label: 'Payment Cycle',      type: 'select', options: ['DAILY', 'WEEKLY', 'MONTHLY'] },
    { key: 'min_quantity',    label: 'Minimum Quantity (L)', type: 'number', hint: 'Min litres for payment eligibility' },
    { key: 'deduction_rate',  label: 'Deduction Rate (%)',  type: 'number' },
    { key: 'advance_allowed', label: 'Advance Payment',     type: 'select', options: ['true', 'false'] },
  ],
  SECURITY: [
    { key: 'jwt_expiry_hours',    label: 'Session Expiry (hours)', type: 'number' },
    { key: 'max_login_attempts',  label: 'Max Login Attempts',     type: 'number' },
    { key: 'session_timeout_min', label: 'Idle Timeout (minutes)', type: 'number' },
    { key: 'two_factor_enabled',  label: 'Two-Factor Auth',        type: 'select', options: ['true', 'false'] },
  ],
  BACKUP: [
    { key: 'backup_enabled',   label: 'Auto Backup',       type: 'select', options: ['true', 'false'] },
    { key: 'backup_frequency', label: 'Frequency',          type: 'select', options: ['HOURLY', 'DAILY', 'WEEKLY'] },
    { key: 'backup_retention', label: 'Retention (days)',   type: 'number' },
    { key: 'backup_path',      label: 'Backup Path',        type: 'text' },
  ],
  PRINTER: [
    { key: 'printer_type', label: 'Printer Type', type: 'select', options: ['THERMAL', 'INKJET', 'LASER'] },
    { key: 'paper_size',   label: 'Paper Size',   type: 'select', options: ['58mm', '80mm', 'A4', 'A5'] },
    { key: 'copies',       label: 'Copies',       type: 'number' },
    { key: 'auto_print',   label: 'Auto Print',   type: 'select', options: ['true', 'false'] },
  ],
  REPORT: [
    { key: 'report_default_range', label: 'Default Date Range (days)', type: 'number' },
    { key: 'report_header',        label: 'Report Header Text',        type: 'text' },
    { key: 'report_footer',        label: 'Report Footer Text',        type: 'text' },
    { key: 'report_logo',          label: 'Show Logo on Reports',      type: 'select', options: ['true', 'false'] },
  ],
};

function SettingsField({ field, value, onChange }) {
  const inputStyle = {
    width: '100%', padding: '10px 14px', border: '1.5px solid #e2e8f0', borderRadius: 10,
    fontSize: '0.875rem', outline: 'none', fontFamily: 'inherit', boxSizing: 'border-box',
    background: 'white', transition: 'border-color 0.2s',
  };
  return (
    <div>
      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#475569', marginBottom: 6 }}>
        {field.label}
      </label>
      {field.type === 'select' ? (
        <select value={value || ''} onChange={e => onChange(e.target.value)}
          style={{ ...inputStyle, cursor: 'pointer' }}>
          {field.options.map(o => <option key={o} value={o}>{o}</option>)}
        </select>
      ) : (
        <input type={field.type || 'text'} value={value || ''} onChange={e => onChange(e.target.value)}
          style={inputStyle}
          onFocus={e => e.target.style.borderColor = '#16a34a'}
          onBlur={e => e.target.style.borderColor = '#e2e8f0'} />
      )}
      {field.hint && <p style={{ margin: '4px 0 0', fontSize: '0.72rem', color: '#94a3b8' }}>{field.hint}</p>}
    </div>
  );
}

export default function AdminSettings() {
  const { toast, showToast } = useToast();
  const [activeTab, setActiveTab] = useState('RATES');
  const [values, setValues] = useState({});
  const [loadingTab, setLoadingTab] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const r = await getSettings(activeTab);
        if (!cancelled) {
          setValues(r.data);
          setLoadingTab(false);
        }
      } catch {
        if (!cancelled) {
          showToast('Failed to load settings', 'error');
          setLoadingTab(false);
        }
      }
    })();
    return () => { cancelled = true; };
  }, [activeTab, showToast]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await updateSettings(activeTab, values);
      showToast('✅ Settings saved!');
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to save', 'error');
    }
    setSaving(false);
  };

  const fields = FIELDS[activeTab] || [];

  return (
    <DashboardLayout title="System Settings">
      <Toast toast={toast} />

      <div className="settings-panel" style={{ display: 'flex', gap: 24, alignItems: 'flex-start' }}>
        {/* Tab Sidebar */}
        <motion.div {...fadeUp(0)} style={{ width: 220, background: 'white', borderRadius: 18, border: '1px solid #e2e8f0', overflow: 'hidden', flexShrink: 0, boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }}>
          {TABS.map(tab => (
            <button key={tab.key} onClick={() => setActiveTab(tab.key)}
              style={{
                width: '100%', padding: '13px 18px', background: activeTab === tab.key ? 'linear-gradient(135deg,rgba(22,163,74,0.12),rgba(16,185,129,0.06))' : 'transparent',
                border: 'none', borderLeft: activeTab === tab.key ? '3px solid #16a34a' : '3px solid transparent',
                textAlign: 'left', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10,
                fontSize: '0.875rem', fontWeight: activeTab === tab.key ? 700 : 500,
                color: activeTab === tab.key ? '#052e16' : '#64748b',
                transition: 'all 0.15s', borderBottom: '1px solid #f1f5f9',
              }}>
              <span>{tab.icon}</span>
              <span>{tab.label}</span>
            </button>
          ))}
        </motion.div>

        {/* Settings Panel */}
        <motion.div {...fadeUp(0.1)} style={{ flex: 1, minWidth: 0 }}>
          <div style={{ background: 'white', borderRadius: 18, border: '1px solid #e2e8f0', boxShadow: '0 2px 8px rgba(0,0,0,0.04)', overflow: 'hidden' }}>
            <div style={{ flexWrap: 'wrap', gap:12, padding: '20px 28px', borderBottom: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ margin: 0, fontWeight: 800, color: '#0f172a', fontSize: '1.05rem' }}>
                  {TABS.find(t => t.key === activeTab)?.icon} {TABS.find(t => t.key === activeTab)?.label} Settings
                </h3>
                <p style={{ margin: '3px 0 0', color: '#94a3b8', fontSize: '0.78rem' }}>Changes take effect immediately after saving</p>
              </div>
              <motion.button whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }} onClick={handleSave} disabled={saving || loadingTab}
                style={{ padding: '10px 24px', background: 'linear-gradient(135deg,#16a34a,#15803d)', color: 'white', border: 'none', borderRadius: 10, fontWeight: 700, fontSize: '0.875rem', cursor: 'pointer', boxShadow: '0 4px 12px rgba(22,163,74,0.3)', opacity: (saving || loadingTab) ? 0.7 : 1 }}>
                {saving ? '⏳ Saving…' : '💾 Save Changes'}
              </motion.button>
            </div>

            <div style={{ padding: 28 }}>
              {loadingTab ? (
                <div style={{ textAlign: 'center', padding: '60px 0', color: '#94a3b8' }}>⏳ Loading settings…</div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: 20 }}>
                  {fields.map(field => (
                    <SettingsField key={field.key} field={field} value={values[field.key]} onChange={val => setValues(v => ({ ...v, [field.key]: val }))} />
                  ))}
                </div>
              )}
            </div>
          </div>
        </motion.div>
      </div>
    </DashboardLayout>
  );
}
