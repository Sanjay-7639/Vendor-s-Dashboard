import { useState, useEffect } from 'react';
import { User, Lock, ShieldCheck, Navigation, Phone, CheckCircle2, AlertCircle, Eye, EyeOff } from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';

export default function UserProfile() {
  const { user, login } = useAuth();
  const [profile, setProfile] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState({ text: '', type: '' });

  useEffect(() => {
    api.get('/auth/me')
      .then((res) => setProfile(res.data))
      .catch(() => setProfile(user));
  }, [user]);

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setMsg({ text: '', type: '' });
    if (!newPassword || newPassword.length < 6) {
      setMsg({ text: 'Password must be at least 6 characters long.', type: 'error' });
      return;
    }
    if (newPassword === '123456') {
      setMsg({ text: 'Default password "123456" is not permitted. Choose a stronger password.', type: 'error' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setMsg({ text: 'New password and confirmation do not match.', type: 'error' });
      return;
    }

    setSaving(true);
    try {
      const res = await api.put('/auth/password', { newPassword });
      const storedUser = JSON.parse(localStorage.getItem('user') || '{}');
      storedUser.passwordChanged = true;
      storedUser.firstLoginCompleted = true;
      login(storedUser, res.data?.token || localStorage.getItem('token'));
      setNewPassword('');
      setConfirmPassword('');
      setMsg({ text: 'Password updated successfully.', type: 'success' });
    } catch (err) {
      setMsg({ text: err.response?.data?.message || 'Unable to update password.', type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const info = profile || user || {};

  return (
    <div style={{ maxWidth: 860, display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Account Overview Card */}
      <div style={{ background: 'white', borderRadius: 16, border: '1px solid #e2e8f0', padding: 24, boxShadow: '0 2px 8px rgba(0,0,0,0.03)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 20, flexWrap: 'wrap' }}>
          <div style={{
            width: 56, height: 56, borderRadius: '50%',
            background: 'linear-gradient(135deg, #16a34a, #15803d)',
            color: 'white', fontWeight: 800, fontSize: '1.35rem',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            {info.name?.charAt(0)?.toUpperCase() || 'U'}
          </div>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800, color: '#0f172a' }}>{info.name || 'User Account'}</h2>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 4, flexWrap: 'wrap' }}>
              <span style={{ background: '#dcfce7', color: '#15803d', padding: '2px 10px', borderRadius: 99, fontSize: '0.72rem', fontWeight: 800 }}>
                {info.role}
              </span>
              <code style={{ background: '#f1f5f9', color: '#334155', padding: '2px 8px', borderRadius: 6, fontSize: '0.78rem', fontWeight: 700 }}>
                ID: {info.userId}
              </code>
              {info.memberId && (
                <span style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: 600 }}>M.NO: {info.memberId}</span>
              )}
            </div>
          </div>
        </div>

        <div className="two-col-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
          <div style={{ padding: 14, borderRadius: 12, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
            <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: 6 }}>
              <Phone size={13} /> Contact Number
            </div>
            <div style={{ marginTop: 4, fontWeight: 700, color: '#0f172a' }}>{info.contact || 'Not set'}</div>
          </div>

          <div style={{ padding: 14, borderRadius: 12, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
            <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: 6 }}>
              <Navigation size={13} /> Assigned Route
            </div>
            <div style={{ marginTop: 4, fontWeight: 700, color: '#0f172a' }}>{info.route?.name || (info.role === 'ADMIN' ? 'All Routes' : 'Unassigned')}</div>
          </div>

          <div style={{ padding: 14, borderRadius: 12, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
            <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: 6 }}>
              <ShieldCheck size={13} /> Security Status
            </div>
            <div style={{ marginTop: 4, fontWeight: 700, color: info.passwordChanged ? '#16a34a' : '#d97706' }}>
              {info.passwordChanged ? 'Custom Password Active' : 'Default Password (Change Recommended)'}
            </div>
          </div>

          <div style={{ padding: 14, borderRadius: 12, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
            <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: 6 }}>
              <User size={13} /> Account Status
            </div>
            <div style={{ marginTop: 4, fontWeight: 700, color: info.isActive !== false ? '#16a34a' : '#dc2626' }}>
              {info.isActive !== false ? 'Active' : 'Inactive'}
            </div>
          </div>
        </div>
      </div>

      {/* Password Change Card */}
      <div style={{ background: 'white', borderRadius: 16, border: '1px solid #e2e8f0', padding: 24, boxShadow: '0 2px 8px rgba(0,0,0,0.03)' }}>
        <h3 style={{ margin: '0 0 6px', fontSize: '1rem', fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 8 }}>
          <Lock size={18} color="#16a34a" /> Change Account Password
        </h3>
        <p style={{ margin: '0 0 18px', fontSize: '0.84rem', color: '#64748b' }}>
          Choose a strong password of at least 6 characters. Default password &quot;123456&quot; is rejected.
        </p>

        {msg.text && (
          <div style={{
            padding: '12px 16px', borderRadius: 10, marginBottom: 16,
            background: msg.type === 'error' ? '#fef2f2' : '#f0fdf4',
            border: `1px solid ${msg.type === 'error' ? '#fecaca' : '#bbf7d0'}`,
            color: msg.type === 'error' ? '#dc2626' : '#15803d',
            fontWeight: 600, fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: 8,
          }}>
            {msg.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
            <span>{msg.text}</span>
          </div>
        )}

        <form onSubmit={handlePasswordSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 420 }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase', marginBottom: 6 }}>
              New Password *
            </label>
            <div style={{ position: 'relative' }}>
              <input
                type={showPass ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                placeholder="Enter new password"
                className="form-input"
                style={{ paddingRight: 42 }}
              />
              <button
                type="button"
                onClick={() => setShowPass((v) => !v)}
                aria-label="Toggle password visibility"
                style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}
              >
                {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase', marginBottom: 6 }}>
              Confirm New Password *
            </label>
            <input
              type={showPass ? 'text' : 'password'}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              placeholder="Re-enter new password"
              className="form-input"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="btn-primary"
            style={{ alignSelf: 'flex-start', padding: '10px 22px' }}
          >
            {saving ? 'Updating...' : 'Update Password'}
          </button>
        </form>
      </div>
    </div>
  );
}
