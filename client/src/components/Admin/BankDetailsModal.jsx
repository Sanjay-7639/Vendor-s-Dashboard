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
          setForm({
            accountNumber: d.accountNumber || '',
            ifscCode: d.ifscCode || '',
            bankName: d.bankName || '',
            branch: d.branch || '',
            district: d.district || '',
            state: d.state || '',
          });
          if (d.ifscCode && IFSC_FORMAT_REGEX.test(d.ifscCode.toUpperCase())) {
            setIfscStatus('valid');
            setIfscMessage('Verified Successfully');
          }
        }
      } catch (err) {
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
    const rawIfsc = (form.ifscCode || '').trim().toUpperCase();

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

    if (!IFSC_FORMAT_REGEX.test(rawIfsc)) {
      setIfscStatus('invalid');
      setIfscMessage('Invalid IFSC Code format (e.g. SBIN0005943)');
      return;
    }

    setIfscStatus('checking');
    setIfscMessage('Checking IFSC...');

    const timer = setTimeout(async () => {
      try {
        const res = await verifyIfsc(rawIfsc);
        const data = res.data;
        if (data.valid) {
          setForm(prev => ({
            ...prev,
            bankName: data.bank || '',
            branch: data.branch || '',
            district: data.district || '',
            state: data.state || '',
          }));
          setIfscStatus('valid');
          setIfscMessage('Verified Successfully');
        } else {
          setIfscStatus('invalid');
          setIfscMessage(data.message || 'Invalid IFSC Code');
        }
      } catch (err) {
        setIfscStatus('invalid');
        setIfscMessage(err.response?.data?.message || 'Invalid IFSC Code');
      }
    }, 500);

    return () => clearTimeout(timer);
  }, [form.ifscCode]);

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
                onChange={e => setForm({ ...form, ifscCode: e.target.value.toUpperCase() })}
                style={{ ...fieldStyle, textTransform: 'uppercase', letterSpacing: '1px', fontWeight: 700 }}
              />

              {ifscMessage && (
                <div style={{ fontSize: '0.75rem', fontWeight: 600, marginTop: 4, color: ifscStatus === 'valid' ? '#16a34a' : ifscStatus === 'invalid' ? '#dc2626' : '#64748b' }}>
                  {ifscMessage}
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

            {/* Submit & Cancel buttons */}
            <div style={{ display: 'flex', gap: 10, marginTop: 6 }}>
              <motion.button type="submit" whileTap={{ scale: 0.97 }} disabled={saving || ifscStatus !== 'valid'}
                style={{ flex: 1, padding: 12, background: ifscStatus === 'valid' ? 'linear-gradient(135deg,#16a34a,#15803d)' : '#cbd5e1', color: 'white', border: 'none', borderRadius: 10, fontWeight: 700, cursor: ifscStatus === 'valid' ? 'pointer' : 'not-allowed' }}>
                {saving ? 'Saving...' : '💾 Save Bank Details'}
              </motion.button>
              <button type="button" onClick={onClose}
                style={{ flex: 1, padding: 12, background: '#f1f5f9', color: '#64748b', border: 'none', borderRadius: 10, fontWeight: 600, cursor: 'pointer' }}>Cancel</button>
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
