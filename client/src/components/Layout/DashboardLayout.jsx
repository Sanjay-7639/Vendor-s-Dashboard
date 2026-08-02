import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { motion, AnimatePresence } from 'framer-motion';
import { useState, useEffect, useCallback } from 'react';
import {
  LayoutDashboard, Users, UserCheck, Navigation, MapPin, Radio, BarChart3,
  ClipboardList, Settings, Milk, Package, Building2, LogOut,
  Clock, ShieldCheck, Activity, ChevronRight, UploadCloud, FileSpreadsheet, Menu, X
} from 'lucide-react';

const navItems = {
  ADMIN: [
    {
      category: 'Main Overview',
      items: [
        { label: 'Overview',           path: '/admin',                 icon: LayoutDashboard }
      ]
    },
    {
      category: 'People Management',
      items: [
        { label: 'Vendors / Members',  path: '/admin/vendors',         icon: Users },
        { label: 'Bulk Vendor Import', path: '/admin/vendors/bulk-import', icon: FileSpreadsheet },
        { label: 'Supervisors',        path: '/admin/supervisors',     icon: UserCheck }
      ]
    },
    {
      category: 'Milk & Feed Operations',
      items: [
        { label: 'Milk Collections',    path: '/supervisor/collection', icon: Milk },
        { label: 'Cattle Feed Track',  path: '/admin/cattle-feed',     icon: Package },
        { label: 'Collection Routes',  path: '/admin/routes',          icon: Navigation }
      ]
    },
    {
      category: 'Import & Sync',
      items: [
        { label: 'MCU / DPU File Import', path: '/mcu-import',         icon: UploadCloud },
        { label: 'Hardware Sync / MCU', path: '/admin/sync',           icon: Radio }
      ]
    },
    {
      category: 'Reports & Banking',
      items: [
        { label: 'Reports & Analytics',path: '/admin/reports',         icon: BarChart3 },
        { label: 'Bank Accounts',      path: '/vendor/bank',           icon: Building2 }
      ]
    },
    {
      category: 'System & Security',
      items: [
        { label: 'Audit Logs',         path: '/admin/audit',           icon: ClipboardList },
        { label: 'Settings',           path: '/admin/settings',        icon: Settings }
      ]
    }
  ],
  SUPERVISOR: [
    {
      category: 'Main Overview',
      items: [
        { label: 'Overview',        path: '/supervisor',            icon: LayoutDashboard }
      ]
    },
    {
      category: 'Collections & Routes',
      items: [
        { label: 'Milk Collections', path: '/supervisor/collection', icon: Milk },
        { label: 'MCU File Import', path: '/mcu-import',            icon: UploadCloud },
        { label: 'My Routes',       path: '/supervisor/routes',     icon: Navigation }
      ]
    }
  ],
  VENDOR: [
    {
      category: 'Main Overview',
      items: [
        { label: 'Overview',      path: '/vendor',            icon: LayoutDashboard }
      ]
    },
    {
      category: 'My Account',
      items: [
        { label: 'Milk Reports',  path: '/vendor/deliveries', icon: BarChart3 },
        { label: 'Bank Details',  path: '/vendor/bank',       icon: Building2 }
      ]
    }
  ]
};

const roleConfig = {
  ADMIN:      { color: '#34d399', bg: 'rgba(52, 211, 153, 0.15)', border: 'rgba(52,211,153,0.3)', label: 'Administrator' },
  SUPERVISOR: { color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.15)', border: 'rgba(56,189,248,0.3)', label: 'Supervisor' },
  VENDOR:     { color: '#fbbf24', bg: 'rgba(251, 191, 36, 0.15)', border: 'rgba(251,191,36,0.3)', label: 'Vendor' },
};

const IST_LOCALE  = 'en-IN';
const IST_TZ      = 'Asia/Kolkata';

function LiveClock() {
  const [time, setTime] = useState(new Date());
  const [pulse, setPulse] = useState(true);

  useEffect(() => {
    const t = setInterval(() => {
      setTime(new Date());
      setPulse(p => !p);
    }, 1000);
    return () => clearInterval(t);
  }, []);

  const timeString = time.toLocaleTimeString('en-US', {
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true, timeZone: IST_TZ
  });
  const [timeDigits, ampm = ''] = timeString.split(' ');
  const [hh = '12', mm = '00', ss = '00'] = timeDigits ? timeDigits.split(':') : [];

  const dateStr = time.toLocaleDateString(IST_LOCALE, {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: IST_TZ,
  });

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
      <div style={{ position: 'relative', flexShrink: 0 }}>
        <motion.div
          animate={{ scale: pulse ? 1 : 1.5, opacity: pulse ? 0.5 : 0 }}
          transition={{ duration: 0.45, ease: 'easeOut' }}
          style={{
            position: 'absolute', inset: -4,
            borderRadius: '50%',
            border: '1.5px solid #10b981',
          }}
        />
        <div style={{
          width: 36, height: 36, borderRadius: '50%',
          background: 'rgba(16, 185, 129, 0.12)',
          color: '#059669',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <Clock size={18} />
        </div>
      </div>

      <div style={{ textAlign: 'right' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 2, justifyContent: 'flex-end' }}>
          <span style={{
            fontSize: '1.15rem', fontWeight: 800, color: '#0f172a',
            fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.5px',
          }}>
            {hh}:{mm}
          </span>
          <motion.span
            animate={{ opacity: pulse ? 1 : 0.3 }}
            transition={{ duration: 0.4 }}
            style={{
              fontSize: '0.75rem', fontWeight: 700, color: '#10b981',
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            :{ss}
          </motion.span>
          <span style={{
            marginLeft: 4, fontSize: '0.75rem', fontWeight: 800, color: '#059669',
            textTransform: 'uppercase', fontVariantNumeric: 'tabular-nums'
          }}>
            {ampm.toUpperCase()}
          </span>
          <span style={{
            marginLeft: 6,
            background: '#ecfdf5', color: '#047857',
            fontSize: '0.62rem', fontWeight: 800,
            padding: '2px 7px', borderRadius: 99,
            letterSpacing: '0.5px', textTransform: 'uppercase',
            border: '1px solid #a7f3d0',
          }}>IST</span>
        </div>
        <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: 1, fontWeight: 500 }}>
          {dateStr} · Asia/Kolkata
        </div>
      </div>
    </div>
  );
}

const DashboardLayout = ({ children, title }) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const currentNav = navItems[user?.role] || [];
  const role = roleConfig[user?.role] || roleConfig.VENDOR;
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleLogout = () => { logout(); navigate('/login'); };
  const closeSidebar = useCallback(() => setSidebarOpen(false), []);

  // Close sidebar on route change (mobile)
  useEffect(() => { setSidebarOpen(false); }, [location.pathname]);

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: '#f8fafc' }}>

      {/* Mobile Sidebar Overlay */}
      <div
        className={`sidebar-overlay${sidebarOpen ? ' active' : ''}`}
        onClick={closeSidebar}
        aria-hidden="true"
      />

      {/* SIDEBAR */}
      <motion.aside
        initial={{ x: -280 }}
        animate={{ x: 0 }}
        transition={{ type: 'spring', stiffness: 300, damping: 30 }}
        style={{
          width: 260,
          background: '#022c22',
          display: 'flex',
          flexDirection: 'column',
          position: 'fixed',
          top: 0, left: 0, bottom: 0,
          zIndex: 50,
          boxShadow: '4px 0 30px rgba(0,0,0,0.3)',
          borderRight: '1px solid rgba(255,255,255,0.06)',
          transform: undefined,
        }}
        className={`print:hidden${sidebarOpen ? ' sidebar-mobile-visible' : ' sidebar-mobile-hidden'}`}
      >
        {/* Branding Logo */}
        <div style={{ padding: '24px 20px 16px', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{
              width: 42, height: 42, borderRadius: 14,
              background: 'linear-gradient(135deg, #10b981, #059669)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: 'white', boxShadow: '0 6px 16px rgba(16,185,129,0.4)', flexShrink: 0,
            }}>
              <Milk size={24} />
            </div>
            <div>
              <div style={{
                fontWeight: 800, fontSize: '1.25rem',
                background: 'linear-gradient(135deg, #6ee7b7, #34d399)',
                WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
                backgroundClip: 'text', letterSpacing: '-0.3px',
              }}>Vendor's Dairy</div>
              <div style={{ color: 'rgba(255,255,255,0.45)', fontSize: '0.65rem', letterSpacing: '1.5px', textTransform: 'uppercase', marginTop: 1, fontWeight: 700 }}>Management Portal</div>
            </div>
          </div>
        </div>

        {/* Role Indicator Pill */}
        <div style={{ padding: '14px 18px 8px' }}>
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.15, type: 'spring' }}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 8,
              padding: '6px 14px', borderRadius: 99,
              background: role.bg, color: role.color,
              border: `1px solid ${role.border}`,
              fontSize: '0.7rem', fontWeight: 700,
              textTransform: 'uppercase', letterSpacing: '0.8px',
            }}
          >
            <span style={{ width: 7, height: 7, borderRadius: '50%', background: role.color, display: 'inline-block' }} />
            {role.label}
          </motion.div>
        </div>

        {/* Navigation links grouped by category */}
        <nav style={{ flex: 1, padding: '8px 12px', overflowY: 'auto' }}>
          {currentNav.map((group, groupIdx) => (
            <div key={group.category || groupIdx} style={{ marginBottom: 14 }}>
              {group.category && (
                <div style={{
                  padding: '6px 14px 4px',
                  fontSize: '0.62rem',
                  fontWeight: 800,
                  color: 'rgba(255, 255, 255, 0.4)',
                  textTransform: 'uppercase',
                  letterSpacing: '1.2px'
                }}>
                  {group.category}
                </div>
              )}
              {group.items.map((item, itemIdx) => {
                const active = location.pathname === item.path;
                const Icon = item.icon;
                return (
                  <motion.button
                    key={item.path}
                    initial={{ opacity: 0, x: -16 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.02 * (groupIdx * 3 + itemIdx), type: 'spring', stiffness: 300 }}
                    whileHover={{ x: 4 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={() => navigate(item.path)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 12,
                      width: '100%', padding: '10px 14px',
                      marginBottom: 3, borderRadius: 12,
                      border: active ? '1px solid rgba(52,211,153,0.35)' : '1px solid transparent',
                      background: active
                        ? 'linear-gradient(135deg, rgba(16,185,129,0.25), rgba(5,150,105,0.12))'
                        : 'transparent',
                      color: active ? '#34d399' : '#94a3b8',
                      fontSize: '0.85rem', fontWeight: active ? 700 : 500,
                      cursor: 'pointer', textAlign: 'left',
                      transition: 'all 0.2s ease',
                      position: 'relative', overflow: 'hidden',
                    }}
                  >
                    {active && (
                      <motion.div
                        layoutId="activeNavIndicator"
                        style={{
                          position: 'absolute', left: 0, top: '15%', bottom: '15%',
                          width: 3.5, borderRadius: 99,
                          background: 'linear-gradient(#34d399, #10b981)',
                        }}
                        transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                      />
                    )}
                    <Icon size={18} style={{ opacity: active ? 1 : 0.7, flexShrink: 0 }} />
                    <span>{item.label}</span>
                  </motion.button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* User profile footer */}
        <div style={{ padding: '16px 18px', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
            <div style={{
              width: 38, height: 38, borderRadius: '50%',
              background: 'linear-gradient(135deg, #10b981, #059669)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontWeight: 800, color: 'white', fontSize: '0.95rem', flexShrink: 0,
              boxShadow: '0 4px 12px rgba(16,185,129,0.35)',
            }}>
              {user?.name?.charAt(0)?.toUpperCase()}
            </div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ color: '#f1f5f9', fontSize: '0.85rem', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{user?.name}</div>
              <div style={{ color: '#64748b', fontSize: '0.72rem', marginTop: 1 }}>ID: {user?.userId}</div>
            </div>
          </div>
          
          <motion.button
            whileHover={{ background: 'rgba(239,68,68,0.15)', borderColor: 'rgba(239,68,68,0.3)' }}
            whileTap={{ scale: 0.97 }}
            onClick={handleLogout}
            style={{
              width: '100%', padding: '9px 14px',
              background: 'rgba(239,68,68,0.08)',
              border: '1px solid rgba(239,68,68,0.2)',
              borderRadius: 10, color: '#fca5a5',
              fontSize: '0.8rem', fontWeight: 600,
              cursor: 'pointer', textAlign: 'center',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
              transition: 'all 0.2s ease',
            }}
          >
            <LogOut size={15} /> Sign Out
          </motion.button>
        </div>
      </motion.aside>

      {/* MAIN CONTENT AREA */}
      <div className="main-content-mobile" style={{ marginLeft: 260, flex: 1, display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>

        {/* Topbar Header */}
        <motion.header
          initial={{ y: -50, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 300, damping: 30 }}
          className="topbar-mobile print:hidden"
          style={{
            background: '#ffffff',
            borderBottom: '1px solid #e2e8f0',
            padding: '14px 32px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            position: 'sticky', top: 0, zIndex: 40,
            boxShadow: '0 2px 10px rgba(0,0,0,0.03)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {/* Hamburger – only visible on mobile via CSS */}
            <button
              className="hamburger-btn"
              onClick={() => setSidebarOpen(o => !o)}
              aria-label="Toggle menu"
            >
              {sidebarOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
            <div>
              <h1 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800, color: '#0f172a', letterSpacing: '-0.3px' }}>{title}</h1>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 3 }}>
                <Activity size={13} color="#10b981" />
                <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 500 }}>System Online & Synced</span>
              </div>
            </div>
          </div>
          <LiveClock />
        </motion.header>

        {/* Main Route View Content */}
        <AnimatePresence mode="wait">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ type: 'spring', stiffness: 350, damping: 32 }}
            className="page-content-mobile"
            style={{ flex: 1, padding: '28px 32px' }}
          >
            {children}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
};

export default DashboardLayout;
