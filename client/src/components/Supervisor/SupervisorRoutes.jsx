import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import DashboardLayout from '../Layout/DashboardLayout';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import { MapPin, UserCheck, Sun, Moon, Clock } from 'lucide-react';

const fadeUp = (d = 0) => ({
  initial: { opacity: 0, y: 20 },
  animate: { opacity: 1, y: 0 },
  transition: { type: 'spring', stiffness: 300, damping: 28, delay: d }
});

export default function SupervisorRoutes() {
  const { user } = useAuth();
  const [routes, setRoutes] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadRoutes = async () => {
      try {
        const res = await api.get('/routes');
        const data = Array.isArray(res.data) ? res.data : [];
        const myR = data.filter(r => r.supervisorId === user?.id || r.supervisor?.id === user?.id || r.supervisor?.userId === user?.userId);
        setRoutes(myR);
      } catch (err) {
        console.error('Failed to fetch routes:', err);
      } finally {
        setLoading(false);
      }
    };
    loadRoutes();
  }, [user]);

  const routeNames = routes.map(r => r.centreLabel || r.name).join(', ') || 'No Assigned Route';

  return (
    <DashboardLayout title="My Routes & Schedule">
      <motion.div {...fadeUp(0)} className="two-col-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, marginBottom: 24 }}>
        <div style={{ background: 'white', borderRadius: 20, border: '1px solid #e2e8f0', padding: 26, boxShadow: '0 4px 16px rgba(0,0,0,0.03)' }}>
          <div style={{ width: 50, height: 50, borderRadius: 16, background: 'rgba(16,185,129,0.12)', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 16 }}>
            <MapPin size={26} />
          </div>
          <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.8px', marginBottom: 6 }}>Assigned centre</div>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#0f172a' }}>
            {loading ? 'Loading...' : routeNames}
          </div>
          <div style={{ fontSize: '0.82rem', color: '#64748b', marginTop: 4 }}>
            {routes.length > 0 ? `${routes.reduce((acc, r) => acc + (r._count?.vendors || 0), 0)} Assigned Vendors` : 'Contact Admin to assign a route'}
          </div>
        </div>

        <div style={{ background: 'white', borderRadius: 20, border: '1px solid #e2e8f0', padding: 26, boxShadow: '0 4px 16px rgba(0,0,0,0.03)' }}>
          <div style={{ width: 50, height: 50, borderRadius: 16, background: 'rgba(56,189,248,0.12)', color: '#0284c7', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 16 }}>
            <UserCheck size={26} />
          </div>
          <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.8px', marginBottom: 6 }}>Supervisor In Charge</div>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#0f172a' }}>{user?.name || 'Supervisor'}</div>
          <div style={{ fontSize: '0.82rem', color: '#64748b', marginTop: 4 }}>ID: {user?.userId || 'sup01'} — Active Supervisor</div>
        </div>
      </motion.div>

      <motion.div {...fadeUp(0.12)} style={{ background: 'white', borderRadius: 20, border: '1px solid #e2e8f0', padding: 26, boxShadow: '0 4px 16px rgba(0,0,0,0.03)' }}>
        <h3 style={{ margin: '0 0 18px', fontSize: '1.1rem', fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 8 }}>
          <Clock size={20} color="#059669" /> Daily Collection Window Schedule
        </h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {[
            { time: '6:00 AM — 9:00 AM', label: 'Morning Milk Collection Window', icon: Sun, color: '#fef3c7', text: '#b45309', border: '#fde68a' },
            { time: '4:00 PM — 7:00 PM', label: 'Evening Milk Collection Window', icon: Moon, color: '#f3e8ff', text: '#6b21a8', border: '#e9d5ff' },
          ].map((s, i) => {
            const Icon = s.icon;
            return (
              <motion.div
                key={i}
                whileHover={{ x: 6 }}
                style={{
                  display: 'flex', alignItems: 'center', gap: 18, padding: '18px 22px',
                  background: s.color, borderRadius: 16, border: `1px solid ${s.border}`,
                }}
              >
                <div style={{ width: 44, height: 44, borderRadius: 12, background: 'rgba(255,255,255,0.6)', color: s.text, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Icon size={24} />
                </div>
                <div>
                  <div style={{ fontWeight: 800, color: s.text, fontSize: '0.95rem' }}>{s.label}</div>
                  <div style={{ fontWeight: 600, color: s.text, fontSize: '0.82rem', opacity: 0.85, marginTop: 2 }}>{s.time}</div>
                </div>
              </motion.div>
            );
          })}
        </div>
      </motion.div>
    </DashboardLayout>
  );
}

