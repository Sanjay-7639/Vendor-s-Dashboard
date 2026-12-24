import { useState, useEffect, useRef, useCallback, useContext } from 'react';
import { useNavigate, useLocation, Outlet } from 'react-router-dom';
import { motion, MotionConfig } from 'framer-motion';
import {
  Milk, LogOut, Clock, Activity, ChevronLeft, ChevronRight,
  ChevronDown, UserCog, Menu, X
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { navItemsByRole, ROUTE_META } from '../../config/navigation';
import { LayoutShellContext } from './LayoutShellContext';

const roleConfig = {
  ADMIN:      { color: '#34d399', bg: 'rgba(52, 211, 153, 0.15)', border: 'rgba(52,211,153,0.3)', label: 'Administrator' },
  SUPERVISOR: { color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.15)', border: 'rgba(56,189,248,0.3)', label: 'Supervisor' },
  VENDOR:     { color: '#fbbf24', bg: 'rgba(251, 191, 36, 0.15)', border: 'rgba(251,191,36,0.3)', label: 'Vendor' },
};

const IST_LOCALE = 'en-IN';
const IST_TZ = 'Asia/Kolkata';

function LiveClock() {
  const [time, setTime] = useState(() => new Date());

  useEffect(() => {
    const t = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const timeString = time.toLocaleTimeString('en-US', {
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true, timeZone: IST_TZ,
  });
  const [timeDigits, ampm = ''] = timeString.split(' ');
  const [hh = '12', mm = '00', ss = '00'] = timeDigits ? timeDigits.split(':') : [];
  const dateStr = time.toLocaleDateString(IST_LOCALE, {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: IST_TZ,
  });

  return (
    <div className="live-clock-wrap" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <div style={{
        width: 34, height: 34, borderRadius: '50%',
        background: 'rgba(16, 185, 129, 0.12)',
        color: '#059669',
        display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
      }}>
        <Clock size={16} />
      </div>
      <div style={{ textAlign: 'right' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 2, justifyContent: 'flex-end' }}>
          <span style={{ fontSize: '1.05rem', fontWeight: 800, color: '#0f172a', fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.5px' }}>
            {hh}:{mm}
          </span>
          <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#10b981', fontVariantNumeric: 'tabular-nums' }}>
            :{ss}
          </span>
          <span style={{ marginLeft: 4, fontSize: '0.72rem', fontWeight: 800, color: '#059669', textTransform: 'uppercase' }}>
            {ampm.toUpperCase()}
          </span>
          <span style={{
            marginLeft: 6, background: '#ecfdf5', color: '#047857',
            fontSize: '0.6rem', fontWeight: 800, padding: '2px 6px',
            borderRadius: 99, letterSpacing: '0.5px', border: '1px solid #a7f3d0',
          }}>IST</span>
        </div>
        <div style={{ fontSize: '0.7rem', color: '#64748b', marginTop: 1, fontWeight: 500 }}>
          {dateStr} · Asia/Kolkata
        </div>
      </div>
    </div>
  );
}

/**
 * PersistentLayout — wraps all authenticated routes once so Sidebar and Topbar
 * never remount or flash during navigation; only <Outlet /> animates cleanly.
 */
export function PersistentLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const currentNav = navItemsByRole[user?.role] || [];
  const role = roleConfig[user?.role] || roleConfig.VENDOR;

  const [compact, setCollapsed] = useState(false);
  const [mobile, setMobile] = useState(() => matchMedia('(max-width: 768px)').matches);
  const collapsed = compact && !mobile;
  const profile = useRef(null);
  const trigger = useRef(null);
  const sidebar = useRef(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [titleState, setTitleState] = useState({ path: '', value: '' });

  const meta = ROUTE_META[location.pathname] || { title: "Vendor's Dairy", breadcrumb: 'Portal' };
  const overrideTitle = titleState.path === location.pathname ? titleState.value : '';
  const activeTitle = overrideTitle || meta.title;
  const sidebarWidth = collapsed ? 76 : 260;

  const setTitle = useCallback((val) => {
    setTitleState({ path: location.pathname, value: val });
  }, [location.pathname]);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const closeSidebar = useCallback(() => {
    setSidebarOpen(false);
    requestAnimationFrame(() => trigger.current?.focus());
  }, [setSidebarOpen]);

  useEffect(() => {
    const screen = matchMedia('(max-width: 768px)');
    const resize = () => { setMobile(screen.matches); setSidebarOpen(false); };
    screen.addEventListener('change', resize);
    return () => screen.removeEventListener('change', resize);
  }, []);

  useEffect(() => {
    if (!sidebarOpen && !profileOpen) return;
    const dismiss = event => {
      if (event.key !== 'Escape' && event.type !== 'popstate') return;
      if (sidebarOpen) closeSidebar();
      if (profileOpen) {
        setProfileOpen(false);
        profile.current?.querySelector('button')?.focus();
      }
    };
    const outside = event => {
      if (!profile.current?.contains(event.target)) setProfileOpen(false);
    };
    if (sidebarOpen) sidebar.current?.querySelector('[aria-current], nav button')?.focus();
    document.addEventListener('keydown', dismiss);
    document.addEventListener('pointerdown', outside);
    window.addEventListener('popstate', dismiss);
    return () => {
      document.removeEventListener('keydown', dismiss);
      document.removeEventListener('pointerdown', outside);
      window.removeEventListener('popstate', dismiss);
    };
  }, [sidebarOpen, profileOpen, closeSidebar]);

  useEffect(() => {
    document.title = activeTitle + " · Vendor's Dairy";
    return () => { document.title = "Vendor's Dairy"; };
  }, [activeTitle]);

  useEffect(() => { window.scrollTo(0, 0); }, [location.pathname]);

  return (
    <MotionConfig reducedMotion="user">
      <LayoutShellContext.Provider value={{ setTitle }}>
        <div style={{ display: 'flex', minHeight: '100vh', background: '#f8fafc' }}>
          {/* Mobile Sidebar Overlay */}
          <div
            className={`sidebar-overlay${sidebarOpen ? ' active' : ''}`}
            onClick={closeSidebar}
            aria-hidden="true"
          />

          {/* PERSISTENT SIDEBAR */}
          <aside id="dairy-nav" ref={sidebar} inert={mobile && !sidebarOpen}
            style={{
              width: sidebarWidth,
              background: '#022c22',
              display: 'flex',
              flexDirection: 'column',
              position: 'fixed',
              top: 0, left: 0, bottom: 0,
              zIndex: 50,
              boxShadow: '4px 0 24px rgba(0,0,0,0.22)',
              borderRight: '1px solid rgba(255,255,255,0.06)',
              transition: 'width 0.22s ease, transform 0.22s ease',
            }}
            className={`print:hidden${sidebarOpen ? ' sidebar-mobile-visible' : ' sidebar-mobile-hidden'}`}
          >
            {/* Brand + Desktop Collapse Toggle */}
            <div style={{
              padding: collapsed ? '20px 14px 14px' : '22px 18px 14px',
              borderBottom: '1px solid rgba(255,255,255,0.08)',
              display: 'flex', alignItems: 'center', justifyContent: collapsed ? 'center' : 'space-between', gap: 10,
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 11, minWidth: 0 }}>
                <div style={{
                  width: 40, height: 40, borderRadius: 12,
                  background: 'linear-gradient(135deg, #10b981, #059669)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  color: 'white', boxShadow: '0 4px 12px rgba(16,185,129,0.35)', flexShrink: 0,
                }}>
                  <Milk size={22} />
                </div>
                {!collapsed && (
                  <div style={{ minWidth: 0 }}>
                    <div style={{
                      fontWeight: 800, fontSize: '1.15rem',
                      background: 'linear-gradient(135deg, #6ee7b7, #34d399)',
                      WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
                      backgroundClip: 'text', letterSpacing: '-0.3px', whiteSpace: 'nowrap',
                    }}>Vendor's Dairy</div>
                    <div style={{ color: 'rgba(255,255,255,0.45)', fontSize: '0.62rem', letterSpacing: '1.2px', textTransform: 'uppercase', fontWeight: 700 }}>
                      MilkFlow Portal
                    </div>
                  </div>
                )}
              </div>
              {mobile && <button type="button" className="drawer-close" aria-label="Close menu" onClick={closeSidebar}><X size={20} /></button>}
              {!collapsed && (
                <button
                  type="button"
                  onClick={() => setCollapsed(true)}
                  className="desktop-only-btn"
                  title="Collapse sidebar"
                  aria-label="Collapse sidebar"
                  style={{
                    background: 'rgba(255,255,255,0.08)', border: 'none', borderRadius: 8,
                    width: 28, height: 28, color: '#94a3b8', cursor: 'pointer',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                  }}
                >
                  <ChevronLeft size={16} />
                </button>
              )}
            </div>

            {collapsed && (
              <div style={{ padding: '10px 0 4px', display: 'flex', justifyContent: 'center' }}>
                <button
                  type="button"
                  onClick={() => setCollapsed(false)}
                  title="Expand sidebar"
                  aria-label="Expand sidebar"
                  style={{
                    background: 'rgba(255,255,255,0.08)', border: 'none', borderRadius: 8,
                    width: 32, height: 28, color: '#94a3b8', cursor: 'pointer',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            )}

            {/* Role Pill */}
            {!collapsed && (
              <div style={{ padding: '12px 16px 6px' }}>
                <div style={{
                  display: 'inline-flex', alignItems: 'center', gap: 7,
                  padding: '5px 12px', borderRadius: 99,
                  background: role.bg, color: role.color, border: `1px solid ${role.border}`,
                  fontSize: '0.68rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.8px',
                }}>
                  <span style={{ width: 6, height: 6, borderRadius: '50%', background: role.color }} />
                  {role.label}
                </div>
              </div>
            )}

            {/* Grouped Navigation */}
            <nav aria-label="Main" style={{ flex: 1, padding: collapsed ? '10px 8px' : '8px 12px', overflowY: 'auto' }}>
              {currentNav.map((group, gIdx) => (
                <div key={group.category || gIdx} style={{ marginBottom: 12 }}>
                  {!collapsed && group.category && (
                    <div style={{
                      padding: '6px 12px 4px', fontSize: '0.62rem', fontWeight: 800,
                      color: '#a2beb6', textTransform: 'uppercase', letterSpacing: '1.1px',
                    }}>
                      {group.category}
                    </div>
                  )}
                  {group.items.map((item) => {
                    const active = item.matchPaths
                      ? item.matchPaths.includes(location.pathname)
                      : location.pathname === item.path;
                    const Icon = item.icon;
                    return (
                      <motion.button
                        key={item.path}
                        type="button"
                        title={collapsed ? item.label : undefined}
                        whileHover={{ x: collapsed ? 0 : 3 }}
                        whileTap={{ scale: 0.98 }}
                        aria-label={item.label}
                        aria-current={active ? 'page' : undefined}
                        onClick={() => {
                          if (sidebarOpen) closeSidebar();
                          navigate(item.path);
                        }}
                        style={{
                          display: 'flex', alignItems: 'center',
                          justifyContent: collapsed ? 'center' : 'flex-start',
                          gap: 11, width: '100%',
                          padding: collapsed ? '10px 0' : '9px 13px',
                          marginBottom: 3, borderRadius: 11,
                          border: active ? '1px solid rgba(52,211,153,0.35)' : '1px solid transparent',
                          background: active ? 'linear-gradient(135deg, rgba(16,185,129,0.24), rgba(5,150,105,0.12))' : 'transparent',
                          color: active ? '#34d399' : '#94a3b8',
                          fontSize: '0.84rem', fontWeight: active ? 700 : 500,
                          cursor: 'pointer', textAlign: 'left', position: 'relative', overflow: 'hidden',
                        }}
                      >
                        {active && (
                          <motion.div
                            layoutId="activeNavIndicator"
                            style={{
                              position: 'absolute', left: 0, top: '16%', bottom: '16%',
                              width: 3.5, borderRadius: 99, background: '#34d399',
                            }}
                            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                          />
                        )}
                        <Icon size={18} style={{ opacity: active ? 1 : 0.78, flexShrink: 0 }} />
                        {!collapsed && <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.label}</span>}
                      </motion.button>
                    );
                  })}
                </div>
              ))}
            </nav>

            {/* User Footer */}
            <div style={{ padding: collapsed ? '12px 8px' : '14px 16px', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
              {!collapsed && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                  <div style={{
                    width: 34, height: 34, borderRadius: '50%',
                    background: 'linear-gradient(135deg, #10b981, #059669)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontWeight: 800, color: 'white', fontSize: '0.88rem', flexShrink: 0,
                  }}>
                    {user?.name?.charAt(0)?.toUpperCase() || 'U'}
                  </div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ color: '#f1f5f9', fontSize: '0.82rem', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{user?.name}</div>
                    <div style={{ color: '#94a3b8', fontSize: '0.7rem' }}>ID: {user?.userId}</div>
                  </div>
                </div>
              )}
            </div>
          </aside>

          {/* MAIN CONTENT SHELL */}
          <div
            className="main-content-mobile" inert={mobile && sidebarOpen}
            style={{ marginLeft: sidebarWidth, flex: 1, display: 'flex', flexDirection: 'column', minHeight: '100vh', minWidth: 0, transition: 'margin-left 0.22s ease' }}
          >
            {/* PERSISTENT HEADER */}
            <header
              className="topbar-mobile print:hidden"
              style={{
                background: '#ffffff',
                borderBottom: '1px solid #e2e8f0',
                padding: '12px 28px',
                display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12,
                position: 'sticky', top: 0, zIndex: 40,
                boxShadow: '0 2px 8px rgba(0,0,0,0.03)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                <button
                  type="button"
                  className="hamburger-btn"
                  onClick={() => setSidebarOpen(o => !o)}
                  aria-label="Toggle menu" ref={trigger} aria-expanded={sidebarOpen} aria-controls="dairy-nav"
                >
                  {sidebarOpen ? <X size={22} /> : <Menu size={22} />}
                </button>
                <div style={{ minWidth: 0 }}>
                  <h1 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800, color: '#0f172a', letterSpacing: '-0.3px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {activeTitle}
                  </h1>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 2, fontSize: '0.73rem', color: '#64748b' }}>
                    <Activity size={12} color="#16a34a" />
                    <span>{meta.breadcrumb}</span>
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                <LiveClock />

                {/* Compact Profile Dropdown */}
                <div ref={profile} style={{ position: 'relative' }}>
                  <button aria-label="Account menu" aria-expanded={profileOpen}
                    type="button"
                    onClick={() => setProfileOpen(o => !o)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 8,
                      padding: '6px 10px', borderRadius: 10, border: '1px solid #e2e8f0',
                      background: '#f8fafc', cursor: 'pointer', color: '#0f172a', fontWeight: 600, fontSize: '0.8rem',
                    }}
                  >
                    <div style={{
                      width: 26, height: 26, borderRadius: '50%',
                      background: '#16a34a', color: 'white', fontWeight: 800, fontSize: '0.75rem',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                    }}>
                      {user?.name?.charAt(0)?.toUpperCase() || 'U'}
                    </div>
                    <span className="hide-sm">{user?.userId}</span>
                    <ChevronDown size={14} style={{ transform: profileOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }} />
                  </button>

                  {profileOpen && (
                    <div style={{
                      position: 'absolute', right: 0, top: 'calc(100% + 6px)', width: 190,
                      background: 'white', border: '1px solid #e2e8f0', borderRadius: 12,
                      boxShadow: '0 10px 30px rgba(0,0,0,0.12)', padding: 6, zIndex: 60,
                    }}>
                      <button
                        type="button"
                        onClick={() => { setProfileOpen(false); navigate('/profile'); }}
                        style={{
                          width: '100%', padding: '9px 12px', borderRadius: 8, border: 'none',
                          background: 'transparent', textAlign: 'left', cursor: 'pointer',
                          display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.82rem', fontWeight: 600, color: '#0f172a',
                        }}
                      >
                        <UserCog size={15} color="#16a34a" /> My Profile &amp; Password
                      </button>
                      <button
                        type="button"
                        onClick={handleLogout}
                        style={{
                          width: '100%', padding: '9px 12px', borderRadius: 8, border: 'none',
                          background: 'transparent', textAlign: 'left', cursor: 'pointer',
                          display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.82rem', fontWeight: 600, color: '#dc2626',
                        }}
                      >
                        <LogOut size={15} /> Sign Out
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </header>

            {/* ANIMATED PAGE CONTENT AREA */}
              <motion.main
                key={location.pathname}
                initial={{ opacity: 0.45, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.18, ease: 'easeOut' }}
                className="page-content-mobile"
                style={{ flex: 1, padding: '24px 28px', minWidth: 0 }}
              >
                <Outlet />
              </motion.main>
          </div>
        </div>
      </LayoutShellContext.Provider>
    </MotionConfig>
  );
}

/**
 * Backward-compatible wrapper: when rendered inside PersistentLayout,
 * avoids duplicating Sidebar/Header and sets the shell title seamlessly.
 */
const DashboardLayout = ({ children, title }) => {
  const shell = useContext(LayoutShellContext);
  const { setTitle } = shell || {};

  useEffect(() => {
    if (setTitle && title) setTitle(title);
  }, [setTitle, title]);

  if (shell) {
    return <>{children}</>;
  }

  return (
    <div style={{ minHeight: '100vh', background: '#f8fafc', padding: 24 }}>
      {children}
    </div>
  );
};

export default DashboardLayout;
