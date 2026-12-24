import { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { login as apiLogin } from '../../services/authService';
import {
  Milk, User, Lock, Eye, EyeOff, Sparkles, ShieldCheck,
  ArrowRight, CheckCircle2, AlertCircle
} from 'lucide-react';

const ROLE_PRESETS = [
  { role: 'ADMIN', label: 'Admin', userId: 'admin01', pass: 'password123', color: '#34d399', bg: 'rgba(52, 211, 153, 0.15)' },
  { role: 'SUPERVISOR', label: 'Supervisor', userId: 'sup01', pass: 'password123', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.15)' },
  { role: 'VENDOR', label: 'Vendor', userId: 'vend01', pass: 'password123', color: '#fbbf24', bg: 'rgba(251, 191, 36, 0.15)' },
];

const FEATURES = [
  'Real-time Fat & SNF Rate Calculation',
  'Automated Supervisor Collection Entry',
  'Vendor Bank Settlement & Delivery Logs',
];

const Login = () => {
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [selectedPreset, setSelectedPreset] = useState(null);

  const { login } = useAuth();
  const navigate = useNavigate();

  const handleApplyPreset = (preset) => {
    setSelectedPreset(preset.role);
    setUserId(preset.userId);
    setPassword(preset.pass);
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const res = await apiLogin(userId, password);
      const data = res.data;
      const userData = {
        ...data.user,
        requirePasswordChange: Boolean(data.requirePasswordChange),
      };

      login(userData, data.token);
      if (data.user.role === 'ADMIN') navigate('/admin');
      else if (data.user.role === 'SUPERVISOR') navigate('/supervisor');
      else navigate('/vendor');
    } catch (err) {
      if (err.response) {
        setError(err.response.data?.message || 'Login failed. Please check credentials.');
      } else {
        setError('Network connection error. Server is initializing or offline.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      minHeight: '100vh',
      background: 'radial-gradient(circle at 15% 15%, #064e3b 0%, #022c22 45%, #001711 100%)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '24px',
      position: 'relative',
      overflow: 'hidden',
    }}>
      {/* Background Ambient Glow Orbs */}
      <motion.div
        animate={{ scale: [1, 1.2, 1], opacity: [0.35, 0.5, 0.35] }}
        transition={{ repeat: Infinity, duration: 8, ease: 'easeInOut' }}
        style={{
          position: 'absolute', top: '-120px', right: '-100px',
          width: '500px', height: '500px', borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(16,185,129,0.3) 0%, transparent 70%)',
          pointerEvents: 'none',
        }}
      />
      <motion.div
        animate={{ scale: [1.2, 1, 1.2], opacity: [0.25, 0.4, 0.25] }}
        transition={{ repeat: Infinity, duration: 10, ease: 'easeInOut' }}
        style={{
          position: 'absolute', bottom: '-150px', left: '-120px',
          width: '550px', height: '550px', borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(14,165,233,0.25) 0%, transparent 70%)',
          pointerEvents: 'none',
        }}
      />

      {/* Main Glass Card */}
      <motion.div
        className="login-grid"
        initial={{ opacity: 0, y: 30, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 300, damping: 28 }}
        style={{
          width: '100%',
          maxWidth: '960px',
          background: 'rgba(15, 23, 42, 0.65)',
          backdropFilter: 'blur(24px)',
          WebkitBackdropFilter: 'blur(24px)',
          border: '1px solid rgba(255, 255, 255, 0.12)',
          borderRadius: '28px',
          boxShadow: '0 25px 60px -15px rgba(0, 0, 0, 0.5), 0 0 40px rgba(16, 185, 129, 0.15)',
          display: 'grid',
          gridTemplateColumns: '1.1fr 1fr',
          overflow: 'hidden',
          position: 'relative',
          zIndex: 1,
        }}
      >
        {/* Left Side — Branding & Features */}
        <div className="login-branding-col" style={{
          padding: '48px 40px',
          background: 'linear-gradient(145deg, rgba(6, 78, 59, 0.7), rgba(2, 44, 34, 0.9))',
          borderRight: '1px solid rgba(255, 255, 255, 0.08)',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
        }}>
          <div>
            {/* Logo */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '32px' }}>
              <div style={{
                width: '52px', height: '52px',
                borderRadius: '16px',
                background: 'linear-gradient(135deg, #10b981, #059669)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                boxShadow: '0 8px 24px rgba(16,185,129,0.4)',
                color: 'white',
              }}>
                <Milk size={28} />
              </div>
              <div>
                <h1 style={{
                  margin: 0,
                  fontSize: '1.8rem',
                  fontWeight: 800,
                  background: 'linear-gradient(135deg, #6ee7b7, #34d399)',
                  WebkitBackgroundClip: 'text',
                  WebkitTextFillColor: 'transparent',
                  letterSpacing: '-0.5px',
                }}>
                  Vendor's Dairy
                </h1>
                <p style={{ color: 'rgba(255,255,255,0.45)', fontSize: '0.78rem', margin: '2px 0 0', fontWeight: 600, letterSpacing: '1px', textTransform: 'uppercase' }}>
                  Smart Dairy System
                </p>
              </div>
            </div>

            {/* Headline */}
            <h2 style={{
              color: 'white',
              fontSize: '1.5rem',
              fontWeight: 700,
              lineHeight: 1.3,
              marginBottom: '16px',
              letterSpacing: '-0.3px',
            }}>
              Streamline milk collection, quality checks & vendor payouts.
            </h2>
            <p style={{ color: 'rgba(255,255,255,0.6)', fontSize: '0.9rem', lineHeight: 1.6, marginBottom: '32px' }}>
              Empowering collection centers, supervisors, and dairy farmers with real-time digital transparency.
            </p>

            {/* Feature List */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {FEATURES.map((feat, idx) => (
                <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <div style={{
                    width: '24px', height: '24px', borderRadius: '50%',
                    background: 'rgba(16, 185, 129, 0.2)',
                    color: '#34d399',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    flexShrink: 0,
                  }}>
                    <CheckCircle2 size={15} />
                  </div>
                  <span style={{ color: 'rgba(255, 255, 255, 0.85)', fontSize: '0.85rem', fontWeight: 500 }}>
                    {feat}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Footer Badge */}
          <div style={{
            marginTop: '40px',
            padding: '12px 16px',
            borderRadius: '14px',
            background: 'rgba(255, 255, 255, 0.04)',
            border: '1px solid rgba(255, 255, 255, 0.08)',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
          }}>
            <ShieldCheck size={20} color="#34d399" />
            <span style={{ color: 'rgba(255, 255, 255, 0.65)', fontSize: '0.78rem', fontWeight: 500 }}>
              Encrypted SSL Session & Role-Based Access Control
            </span>
          </div>
        </div>

        {/* Right Side — Login Form & Quick Presets */}
        <div style={{ padding: '48px 40px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          
          <div style={{ marginBottom: '24px' }}>
            <h3 style={{ margin: 0, color: 'white', fontSize: '1.4rem', fontWeight: 700 }}>
              Sign In to Account
            </h3>
            <p style={{ color: 'rgba(255,255,255,0.45)', fontSize: '0.85rem', margin: '4px 0 0' }}>
              Select a demo role preset or enter credentials
            </p>
          </div>

          {/* Preset Buttons */}
          <div style={{ marginBottom: '24px' }}>
            <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'rgba(255,255,255,0.5)', textTransform: 'uppercase', letterSpacing: '0.8px', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Sparkles size={12} color="#34d399" /> 1-Click Demo Login Presets
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px' }}>
              {ROLE_PRESETS.map((p) => {
                const active = selectedPreset === p.role;
                return (
                  <button
                    key={p.role}
                    type="button"
                    onClick={() => handleApplyPreset(p)}
                    style={{
                      padding: '8px 10px',
                      borderRadius: '10px',
                      background: active ? p.bg : 'rgba(255,255,255,0.05)',
                      border: active ? `1.5px solid ${p.color}` : '1px solid rgba(255,255,255,0.08)',
                      color: active ? p.color : 'rgba(255,255,255,0.7)',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      transition: 'all 0.2s ease',
                      textAlign: 'center',
                    }}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
            
            <AnimatePresence mode="wait">
              {error && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  style={{
                    padding: '12px 16px',
                    borderRadius: '12px',
                    background: 'rgba(239, 68, 68, 0.15)',
                    border: '1px solid rgba(239, 68, 68, 0.3)',
                    color: '#fca5a5',
                    fontSize: '0.85rem',
                    fontWeight: 600,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                  }}
                >
                  <AlertCircle size={18} style={{ flexShrink: 0 }} />
                  <span>{error}</span>
                </motion.div>
              )}
            </AnimatePresence>

            {/* User ID */}
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'rgba(255,255,255,0.6)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '8px' }}>
                User ID / Login Code
              </label>
              <div className="form-input-wrapper">
                <input
                  type="text"
                  required
                  className="form-input form-input-with-icon"
                  placeholder="e.g. admin01 or sup01"
                  value={userId}
                  onChange={(e) => setUserId(e.target.value)}
                  style={{
                    background: 'rgba(255,255,255,0.06)',
                    borderColor: 'rgba(255,255,255,0.12)',
                    color: 'white',
                  }}
                />
                <User className="form-input-icon" size={18} />
              </div>
            </div>

            {/* Password */}
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'rgba(255,255,255,0.6)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '8px' }}>
                Password
              </label>
              <div className="form-input-wrapper">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  className="form-input form-input-with-icon"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  style={{
                    background: 'rgba(255,255,255,0.06)',
                    borderColor: 'rgba(255,255,255,0.12)',
                    color: 'white',
                    paddingRight: '42px',
                  }}
                />
                <Lock className="form-input-icon" size={18} />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  style={{
                    position: 'absolute', right: '12px', background: 'none', border: 'none',
                    color: 'rgba(255,255,255,0.4)', cursor: 'pointer', display: 'flex', alignItems: 'center',
                  }}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            {/* Submit Button */}
            <motion.button
              type="submit"
              disabled={loading}
              whileHover={{ scale: 1.01 }}
              whileTap={{ scale: 0.98 }}
              className="btn-primary"
              style={{
                width: '100%',
                padding: '14px',
                fontSize: '0.95rem',
                fontWeight: 700,
                marginTop: '6px',
              }}
            >
              {loading ? 'Authenticating...' : (
                <>
                  Sign In to Dashboard <ArrowRight size={18} />
                </>
              )}
            </motion.button>
          </form>

        </div>
      </motion.div>
    </div>
  );
};

export default Login;
