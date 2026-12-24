import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { getVendorBank, verifyIfsc } from '../../services/bankService';
import api from '../../services/api';

const IFSC_FORMAT_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;

export default function BankDetailsModal({ targetUser, onClose }) {
  const [form, setForm] = useState({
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
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState({ text: '', type: 'success' });

  // Load existing bank details for target user
  useEffect(() => {
    let isMounted = true;
    async function loadBank() {
      if (!targetUser?.id) return;
      try {
        const res = await getVendorBank(targetUser.id);
        if (isMounted && res.data) {
          const d = res.data;
          const loaded = {
            accountNumber: d.accountNumber || '',
            ifscCode: d.ifscCode || '',
            bankName: d.bankName || '',
            branch: d.branch || '',
            district: d.district || '',
            state: d.state || '',
          };
          setForm(loaded);
          setInitialForm(loaded);
          setRectifiedInfo(null);
          if (d.ifscCode && IFSC_FORMAT_REGEX.test(d.ifscCode.toUpperCase())) {
            setIfscStatus('valid');
            setIfscMessage('Verified Successfully');
          }
        }
      } catch {
        // No bank record yet
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    loadBank();
    return () => { isMounted = false; };
  }, [targetUser]);

  // Real-time IFSC verification (500ms debounce)
  useEffect(() => {
    const rawIfsc = (form.ifscCode || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');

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
        setIfscMessage(IFSC_FORMAT_REGEX.test(rawIfsc) ? 'Keeping entered IFSC' : `Reverted to "${rawIfsc}" (edit IFSC to re-verify)`);
        return;
      }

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
        }
      } catch (err) {
        if (cancelled) return;
        setIfscStatus('invalid');
        setIfscMessage(err.response?.data?.message || 'Invalid IFSC Code');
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
    setMsg({ text: '↩ Reverted unsaved edits back to saved bank details.', type: 'success' });
  };

  const isDirty = Boolean(initialForm && JSON.stringify(form) !== JSON.stringify(initialForm));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (ifscStatus !== 'valid') {
      setMsg({ text: 'Please enter a valid verified IFSC code.', type: 'error' });
      return;
    }

    setSaving(true);
    try {
      await api.put(`/bank/${targetUser.id}`, { ...form, targetUserId: targetUser.id });
      setMsg({ text: '✅ Bank details saved successfully!', type: 'success' });
      setTimeout(() => onClose(), 1500);
    } catch (err) {
      setMsg({ text: err.response?.data?.message || 'Error saving bank details', type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const isLocked = ifscStatus === 'valid';

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      onClick={onClose}
      style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 400, backdropFilter: 'blur(2px)' }}>
      
      <motion.div initial={{ scale: 0.88, opacity: 0, y: 20 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.88, opacity: 0 }}
        onClick={e => e.stopPropagation()}
        style={{ background: 'white', borderRadius: 20, padding: 26, width: 480, maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 30px 70px rgba(0,0,0,0.22)', border: '1px solid #dcfce7' }}>
        
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: '#052e16' }}>
              🏦 Bank Details — {targetUser.name}
            </h3>
            <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 600 }}>
              User ID: <code style={{ background: '#dcfce7', color: '#166534', padding: '1px 6px', borderRadius: 4 }}>{targetUser.userId}</code> ({targetUser.role || 'VENDOR'})
            </span>
          </div>
          <button onClick={onClose} style={{ background: '#f1f5f9', border: 'none', borderRadius: 8, width: 30, height: 30, cursor: 'pointer', fontSize: '1rem', color: '#64748b' }}>✕</button>
        </div>

        {msg.text && (
          <div style={{ padding: '10px 14px', borderRadius: 10, marginBottom: 14, background: msg.type === 'error' ? '#fee2e2' : '#dcfce7', color: msg.type === 'error' ? '#991b1b' : '#14532d', fontSize: '0.82rem', fontWeight: 700 }}>
            {msg.text}
          </div>
        )}

        {loading ? (
          <div style={{ padding: 40, textAlign: 'center', color: '#86a98e' }}>⏳ Loading bank details...</div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* Account Number */}
            <div>
              <label style={labelStyle}>Account Number *</label>
              <input required type="text" placeholder="Enter account number"
                value={form.accountNumber}
                onChange={e => setForm({ ...form, accountNumber: e.target.value.replace(/\D/g, '') })}
                style={fieldStyle}
              />
            </div>

            {/* IFSC Code with status */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <label style={labelStyle}>IFSC Code *</label>
                {ifscStatus === 'checking' && <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#0284c7' }}>Checking IFSC...</span>}
                {ifscStatus === 'valid' && <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#16a34a', background: '#dcfce7', padding: '2px 8px', borderRadius: 99 }}>✔ IFSC Verified</span>}
                {ifscStatus === 'invalid' && <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#dc2626', background: '#fee2e2', padding: '2px 8px', borderRadius: 99 }}>⚠️ Invalid IFSC</span>}
              </div>

              <input required type="text" maxLength={11} placeholder="e.g. SBIN0005943"
                value={form.ifscCode}
                onChange={e => { setSkipAutoRectifyCode(''); setForm({ ...form, ifscCode: e.target.value.toUpperCase() }); }}
                style={{ ...fieldStyle, textTransform: 'uppercase', letterSpacing: '1px', fontWeight: 700 }}
              />

              {(ifscMessage || rectifiedInfo) && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
                  <div style={{ fontSize: '0.75rem', fontWeight: 600, color: ifscStatus === 'valid' ? '#16a34a' : ifscStatus === 'invalid' ? '#dc2626' : '#64748b' }}>
                    {ifscMessage}
                  </div>
                  {rectifiedInfo && (
                    <button
                      type="button"
                      onClick={handleRevertRectification}
                      style={{ background: '#fef3c7', color: '#92400e', border: '1px solid #fcd34d', borderRadius: 6, padding: '2px 8px', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer' }}
                    >
                      ↩ Revert to {rectifiedInfo.from}
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Branch Details Section */}
            <div style={{ background: isLocked ? '#f8fffe' : '#f8fafc', border: '1px solid #dcfce7', borderRadius: 12, padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#0f172a', textTransform: 'uppercase', display: 'flex', justifyContent: 'space-between' }}>
                <span>Auto-filled Branch Details</span>
                {isLocked && <span style={{ color: '#16a34a' }}>🔒 Verified</span>}
              </div>

              <div>
                <label style={labelStyle}>Bank Name</label>
                <input readOnly disabled={isLocked} type="text" placeholder="Auto-filled"
                  value={form.bankName} style={{ ...fieldStyle, background: isLocked ? '#f1f5f9' : 'white' }}
                />
              </div>

              <div>
                <label style={labelStyle}>Branch</label>
                <input readOnly disabled={isLocked} type="text" placeholder="Auto-filled"
                  value={form.branch} style={{ ...fieldStyle, background: isLocked ? '#f1f5f9' : 'white' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={labelStyle}>District</label>
                  <input readOnly disabled={isLocked} type="text" placeholder="District"
                    value={form.district} style={{ ...fieldStyle, background: isLocked ? '#f1f5f9' : 'white' }}
                  />
                </div>
                <div>
                  <label style={labelStyle}>State</label>
                  <input readOnly disabled={isLocked} type="text" placeholder="State"
                    value={form.state} style={{ ...fieldStyle, background: isLocked ? '#f1f5f9' : 'white' }}
                  />
                </div>
              </div>
            </div>

            {/* Submit, Revert & Cancel buttons */}
            <div style={{ display: 'flex', gap: 10, marginTop: 6, flexWrap: 'wrap' }}>
              <motion.button type="submit" whileTap={{ scale: 0.97 }} disabled={saving || ifscStatus !== 'valid'}
                style={{ flex: 1, padding: 12, background: ifscStatus === 'valid' ? 'linear-gradient(135deg,#16a34a,#15803d)' : '#cbd5e1', color: 'white', border: 'none', borderRadius: 10, fontWeight: 700, cursor: ifscStatus === 'valid' ? 'pointer' : 'not-allowed' }}>
                {saving ? 'Saving...' : '💾 Save Bank Details'}
              </motion.button>
              {isDirty && (
                <button type="button" onClick={handleRevertForm}
                  style={{ padding: '12px 14px', background: '#fffbeb', color: '#b45309', border: '1px solid #fde68a', borderRadius: 10, fontWeight: 700, cursor: 'pointer' }}>
                  ↩ Revert Changes
                </button>
              )}
              <button type="button" onClick={onClose}
                style={{ padding: '12px 16px', background: '#f1f5f9', color: '#64748b', border: 'none', borderRadius: 10, fontWeight: 600, cursor: 'pointer' }}>Cancel</button>
            </div>
          </form>
        )}
      </motion.div>
    </motion.div>
  );
}

const labelStyle = {
  display: 'block', fontSize: '0.7rem', fontWeight: 700, color: '#16a34a', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 4,
};

const fieldStyle = {
  width: '100%', padding: '10px 14px', border: '1.5px solid #dcfce7', borderRadius: 10, fontSize: '0.85rem', outline: 'none', fontFamily: 'inherit', boxSizing: 'border-box',
};
