import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import DashboardLayout from '../Layout/DashboardLayout';
import { useAuth } from '../../context/AuthContext';
import { getMyBank, upsertBank, verifyIfsc } from '../../services/bankService';

const fadeUp = (d = 0) => ({
  initial: { opacity: 0, y: 20 },
  animate: { opacity: 1, y: 0 },
  transition: { type: 'spring', stiffness: 300, damping: 28, delay: d }
});

const IFSC_FORMAT_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;

export default function BankDetails() {
  const { user } = useAuth();

  const [form, setForm] = useState({
    accountHolder: user?.name || '',
    accountNumber: '',
    ifscCode: '',
    bankName: '',
    branch: '',
    district: '',
    state: '',
  });
  const [initialForm, setInitialForm] = useState(null);
  const [rectifiedInfo, setRectifiedInfo] = useState(null);
  const [skipAutoRectifyCode, setSkipAutoRectifyCode] = useState('');

  const [ifscStatus, setIfscStatus] = useState('idle'); // 'idle' | 'checking' | 'valid' | 'invalid'
  const [ifscMessage, setIfscMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [toastMsg, setToastMsg] = useState({ text: '', type: 'success' });

  // Load existing bank details on mount
  useEffect(() => {
    let isMounted = true;
    async function loadBankData() {
      try {
        const res = await getMyBank();
        if (isMounted && res.data) {
          const data = res.data;
          const loaded = {
            accountHolder: user?.name || '',
            accountNumber: data.accountNumber || '',
            ifscCode: data.ifscCode || '',
            bankName: data.bankName || '',
            branch: data.branch || '',
            district: data.district || '',
            state: data.state || '',
          };
          setForm(loaded);
          setInitialForm(loaded);
          setRectifiedInfo(null);
          if (data.ifscCode && IFSC_FORMAT_REGEX.test(data.ifscCode.toUpperCase())) {
            setIfscStatus('valid');
            setIfscMessage('Verified Successfully');
          }
        }
      } catch {
        // Fallback to localStorage demo data
        const local = localStorage.getItem(`bank_${user?.id}`);
        if (local && isMounted) {
          try {
            const parsed = JSON.parse(local);
            setForm(parsed);
            if (parsed.ifscCode && IFSC_FORMAT_REGEX.test(parsed.ifscCode.toUpperCase())) {
              setIfscStatus('valid');
              setIfscMessage('Verified Successfully');
            }
          } catch {
            // ignore corrupt localStorage
          }
        }
      } finally {
        if (isMounted) setLoadingInitial(false);
      }
    }
    loadBankData();
    return () => { isMounted = false; };
  }, [user]);

  // Real-time IFSC format validation and debounced API lookup (500ms)
  useEffect(() => {
    const rawIfsc = form.ifscCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');

    let cancelled = false;
    // Cancel validation and pending lookups when the code changes.
    const check = async () => {
      if (!rawIfsc) {
        setIfscStatus('idle');
        setIfscMessage('');
        return;
      }

      if (rawIfsc.length < 11) {
        setIfscStatus('idle');
        setIfscMessage(`Enter 11-digit IFSC code (${rawIfsc.length}/11)`);
        return;
      }

      if (!/^[A-Z]{4}[0O][A-Z0-9]{6}$/.test(rawIfsc)) {
        setIfscStatus('invalid');
        setIfscMessage('Invalid IFSC Code format (e.g. SBIN0005943)');
        setRectifiedInfo(null);
        return;
      }

      if (skipAutoRectifyCode && rawIfsc === skipAutoRectifyCode) {
        setIfscStatus(IFSC_FORMAT_REGEX.test(rawIfsc) ? 'valid' : 'invalid');
        setIfscMessage(IFSC_FORMAT_REGEX.test(rawIfsc) ? 'Keeping entered IFSC' : `Reverted to "${rawIfsc}"`);
        return;
      }

      // Initiate 500ms debounce lookup
      setIfscStatus('checking');
      setIfscMessage('Checking IFSC...');

      await new Promise(resolve => setTimeout(resolve, 500));
      if (cancelled) return;
      try {
        const res = await verifyIfsc(rawIfsc);
        if (cancelled) return;
        const data = res.data;
        if (data.valid) {
          setForm(prev => {
            if (data.rectifiedFrom) {
              setRectifiedInfo({ from: data.rectifiedFrom, to: data.ifsc, prevBank: prev.bankName, prevBranch: prev.branch, prevDistrict: prev.district, prevState: prev.state });
            } else {
              setRectifiedInfo(null);
            }
            return {
              ...prev,
              ifscCode: data.ifsc || prev.ifscCode,
              bankName: data.bank || '',
              branch: data.branch || '',
              district: data.district || '',
              state: data.state || '',
            };
          });
          setIfscStatus('valid');
          setIfscMessage(
            data.rectifiedFrom
              ? `Auto-rectified ${data.rectifiedFrom} -> ${data.ifsc} & Verified`
              : data.offlineFallback
              ? `Verified (${data.bank} — offline directory)`
              : 'Verified Successfully'
          );
        } else {
          setIfscStatus('invalid');
          setIfscMessage(data.message || 'Invalid IFSC Code');
          setForm(prev => ({ ...prev, bankName: '', branch: '', district: '', state: '' }));
        }
      } catch (err) {
        if (cancelled) return;
        setIfscStatus('invalid');
        const errMsg = err.response?.data?.message || 'Invalid IFSC Code';
        setIfscMessage(errMsg);
        setForm(prev => ({ ...prev, bankName: '', branch: '', district: '', state: '' }));
      }
    };
    queueMicrotask(() => { if (!cancelled) check(); });
    return () => { cancelled = true; };
  }, [form.ifscCode, skipAutoRectifyCode]);

  const handleRevertRectification = () => {
    if (!rectifiedInfo) return;
    setSkipAutoRectifyCode(rectifiedInfo.from);
    setForm(prev => ({
      ...prev,
      ifscCode: rectifiedInfo.from,
      bankName: rectifiedInfo.prevBank || '',
      branch: rectifiedInfo.prevBranch || '',
      district: rectifiedInfo.prevDistrict || '',
      state: rectifiedInfo.prevState || '',
    }));
    setRectifiedInfo(null);
  };

  const handleRevertForm = () => {
    if (!initialForm) return;
    setSkipAutoRectifyCode('');
    setRectifiedInfo(null);
    setForm(initialForm);
    showToast('↩ Reverted unsaved edits back to saved bank details.', 'success');
  };

  const isDirty = Boolean(initialForm && JSON.stringify(form) !== JSON.stringify(initialForm));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (ifscStatus !== 'valid') {
      showToast('Please enter a valid and verified IFSC code before saving.', 'error');
      return;
    }

    setSaving(true);
    try {
      await upsertBank(form);
      localStorage.setItem(`bank_${user?.id}`, JSON.stringify(form));
      showToast('✅ Bank details saved successfully!', 'success');
    } catch {
      // Fallback save to localStorage if backend offline
      localStorage.setItem(`bank_${user?.id}`, JSON.stringify(form));
      showToast('✅ Bank details saved locally!', 'success');
    } finally {
      setSaving(false);
    }
  };

  const showToast = (text, type = 'success') => {
    setToastMsg({ text, type });
    setTimeout(() => setToastMsg({ text: '', type: 'success' }), 4000);
  };

  return (
    <DashboardLayout title="Bank Details">
      <div style={{ maxWidth: 640 }}>
        {/* Info banner */}
        <motion.div {...fadeUp(0)} style={{
          background: 'linear-gradient(135deg,#052e16,#14532d)',
          borderRadius: 18, padding: '22px 26px', marginBottom: 24,
          display: 'flex', alignItems: 'center', gap: 16,
          boxShadow: '0 4px 20px rgba(5,46,22,0.15)'
        }}>
          <div style={{
            width: 50, height: 50, borderRadius: 14,
            background: 'rgba(74,222,128,0.15)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: '1.6rem', flexShrink: 0
          }}>🏦</div>
          <div>
            <div style={{ color: '#4ade80', fontWeight: 700, fontSize: '1.05rem' }}>Bank Account & Real-Time IFSC Verification</div>
            <div style={{ color: '#9fe8b8', fontSize: '0.82rem', marginTop: 3 }}>
              Enter your IFSC code to automatically verify and auto-fill your bank details.
            </div>
          </div>
        </motion.div>

        {/* Toast Alert */}
        <AnimatePresence>
          {toastMsg.text && (
            <motion.div
              initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}
              style={{
                padding: '14px 20px', borderRadius: 12, marginBottom: 20,
                background: toastMsg.type === 'error' ? '#fee2e2' : '#dcfce7',
                color: toastMsg.type === 'error' ? '#991b1b' : '#14532d',
                fontWeight: 700, fontSize: '0.875rem',
                border: `1.5px solid ${toastMsg.type === 'error' ? '#fca5a5' : '#bbf7d0'}`,
                display: 'flex', alignItems: 'center', gap: 10
              }}
            >
              <span>{toastMsg.type === 'error' ? '⚠️' : '✅'}</span>
              <span>{toastMsg.text}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Read-Only Notice for Vendors */}
        {user?.role === 'VENDOR' && (
          <div style={{
            padding: '14px 20px', borderRadius: 14, marginBottom: 20,
            background: '#e0f2fe', border: '1.5px solid #bae6fd', color: '#0369a1',
            fontWeight: 700, fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: 10
          }}>
            <span>🔒</span>
            <span>Read-Only View Mode: Registered bank account details can only be updated by your Dairy Administrator or Supervisor.</span>
          </div>
        )}

        <motion.form {...fadeUp(0.1)} onSubmit={handleSubmit}
          style={{
            background: 'white', borderRadius: 20, border: '1px solid #dcfce7',
            padding: 30, boxShadow: '0 4px 16px rgba(0,0,0,0.03)',
            display: 'flex', flexDirection: 'column', gap: 18
          }}>
          
          {/* Account Holder Name */}
          <div>
            <label style={labelStyle}>Account Holder Name</label>
            <input readOnly={user?.role === 'VENDOR'} type="text" placeholder="As per bank records"
              value={form.accountHolder}
              onChange={e => setForm({ ...form, accountHolder: e.target.value })}
              style={{ ...inputStyle, background: user?.role === 'VENDOR' ? '#f8fafc' : 'white' }}
            />
          </div>

          {/* Account Number */}
          <div>
            <label style={labelStyle}>Account Number</label>
            <input readOnly={user?.role === 'VENDOR'} type="text" placeholder="Account number"
              value={form.accountNumber}
              onChange={e => setForm({ ...form, accountNumber: e.target.value.replace(/\D/g, '') })}
              style={{ ...inputStyle, background: user?.role === 'VENDOR' ? '#f8fafc' : 'white' }}
            />
          </div>

          {/* IFSC Code Field */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 7 }}>
              <label style={labelStyle}>IFSC Code</label>
              
              {/* Real-time Status Badge */}
              {ifscStatus === 'checking' && (
                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#0284c7', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ display: 'inline-block', width: 12, height: 12, borderRadius: '50%', border: '2px solid #0284c7', borderTopColor: 'transparent', animation: 'spin 0.8s linear infinite' }} />
                  Checking IFSC...
                </span>
              )}
              {ifscStatus === 'valid' && (
                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#16a34a', background: '#dcfce7', padding: '3px 10px', borderRadius: 99, display: 'flex', alignItems: 'center', gap: 4 }}>
                  ✔ IFSC Verified
                </span>
              )}
            </div>

            <input readOnly={user?.role === 'VENDOR'} type="text" maxLength={11} placeholder="e.g. SBIN0005943"
              value={form.ifscCode}
              onChange={e => { setSkipAutoRectifyCode(''); setForm({ ...form, ifscCode: e.target.value.toUpperCase() }); }}
              style={{
                ...inputStyle,
                background: user?.role === 'VENDOR' ? '#f8fafc' : 'white',
                textTransform: 'uppercase',
                letterSpacing: '1px',
                fontWeight: 700,
                borderColor: ifscStatus === 'valid' ? '#16a34a' : ifscStatus === 'invalid' ? '#dc2626' : '#dcfce7'
              }}
            />
            {user?.role !== 'VENDOR' && (ifscMessage || rectifiedInfo) && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.76rem', fontWeight: 600, color: ifscStatus === 'valid' ? '#16a34a' : ifscStatus === 'invalid' ? '#dc2626' : '#64748b' }}>
                  {ifscMessage}
                </span>
                {rectifiedInfo && (
                  <button
                    type="button"
                    onClick={handleRevertRectification}
                    style={{ background: '#fef3c7', color: '#92400e', border: '1px solid #fcd34d', borderRadius: 6, padding: '3px 10px', fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer' }}
                  >
                    ↩ Revert to {rectifiedInfo.from}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Auto-filled Bank Information Grid */}
          <div style={{
            background: '#f8fafc',
            border: '1.5px solid #e2e8f0',
            borderRadius: 14, padding: 18, display: 'flex', flexDirection: 'column', gap: 14,
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #e2e8f0', paddingBottom: 8 }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#0f172a', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                Bank Branch Information
              </span>
            </div>

            {/* Bank Name */}
            <div>
              <label style={labelStyle}>Bank Name</label>
              <input readOnly disabled type="text" placeholder="Bank Name"
                value={form.bankName}
                style={{ ...inputStyle, background: '#f1f5f9', cursor: 'not-allowed' }}
              />
            </div>

            {/* Branch Name */}
            <div>
              <label style={labelStyle}>Branch Name</label>
              <input readOnly disabled type="text" placeholder="Branch Name"
                value={form.branch}
                style={{ ...inputStyle, background: '#f1f5f9', cursor: 'not-allowed' }}
              />
            </div>

            {/* District & State Row */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <label style={labelStyle}>District</label>
                <input readOnly disabled type="text" placeholder="District"
                  value={form.district}
                  style={{ ...inputStyle, background: '#f1f5f9', cursor: 'not-allowed' }}
                />
              </div>
              <div>
                <label style={labelStyle}>State</label>
                <input readOnly disabled type="text" placeholder="State"
                  value={form.state}
                  style={{ ...inputStyle, background: '#f1f5f9', cursor: 'not-allowed' }}
                />
              </div>
            </div>
          </div>

          {/* Submit & Revert Buttons (Only shown for non-vendor users) */}
          {user?.role !== 'VENDOR' && (
            <div style={{ display: 'flex', gap: 10, marginTop: 6, flexWrap: 'wrap' }}>
              <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                type="submit"
                disabled={saving || ifscStatus !== 'valid' || loadingInitial}
                style={{
                  flex: 1,
                  padding: '14px',
                  background: ifscStatus === 'valid' ? 'linear-gradient(135deg,#16a34a,#15803d)' : '#cbd5e1',
                  color: 'white', border: 'none', borderRadius: 12, fontWeight: 700,
                  fontSize: '0.95rem', cursor: ifscStatus === 'valid' ? 'pointer' : 'not-allowed',
                  boxShadow: ifscStatus === 'valid' ? '0 4px 14px rgba(22,163,74,0.3)' : 'none',
                  transition: 'all 0.2s'
                }}>
                {saving ? 'Saving...' : '💾 Save Bank Details'}
              </motion.button>
              {isDirty && (
                <button
                  type="button"
                  onClick={handleRevertForm}
                  style={{
                    padding: '14px 18px',
                    background: '#fffbeb',
                    color: '#b45309',
                    border: '1.5px solid #fde68a',
                    borderRadius: 12,
                    fontWeight: 700,
                    fontSize: '0.9rem',
                    cursor: 'pointer',
                  }}
                >
                  ↩ Revert Changes
                </button>
              )}
            </div>
          )}
        </motion.form>

        <motion.div {...fadeUp(0.35)} style={{ marginTop: 20, padding: '14px 20px', background: '#fef3c7', border: '1px solid #fde68a', borderRadius: 12 }}>
          <p style={{ margin: 0, fontSize: '0.82rem', color: '#92400e', fontWeight: 600 }}>
            ⚠️ Ensure your account number and IFSC code are accurate. Auto-filled branch data is locked to ensure error-free milk payment transfers.
          </p>
        </motion.div>
      </div>

      <style>{`
        @keyframes spin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
      `}</style>
    </DashboardLayout>
  );
}

const labelStyle = {
  display: 'block',
  fontSize: '0.72rem',
  fontWeight: 700,
  color: '#16a34a',
  textTransform: 'uppercase',
  letterSpacing: '0.5px',
  marginBottom: 6,
};

const inputStyle = {
  width: '100%',
  padding: '12px 16px',
  border: '1.5px solid #dcfce7',
  borderRadius: 12,
  fontSize: '0.9rem',
  outline: 'none',
  fontFamily: 'inherit',
  boxSizing: 'border-box',
  transition: 'border-color 0.2s',
};
