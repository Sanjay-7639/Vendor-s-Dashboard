import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';

// Auth
import Login from './components/Login/Login';

// Admin
import AdminDashboard    from './components/Admin/AdminDashboard';
import AdminVendors      from './components/Admin/AdminVendors';
import AdminCattleFeed   from './components/Admin/AdminCattleFeed';
import BulkVendorImport  from './components/Admin/BulkVendorImport';
import AdminSupervisors  from './components/Admin/AdminSupervisors';
import AdminRoutes       from './components/Admin/AdminRoutes';
import AdminSync         from './components/Admin/AdminSync';
import AdminSettings     from './components/Admin/AdminSettings';
import AdminAuditLog     from './components/Admin/AdminAuditLog';
import AdminReports      from './components/Admin/AdminReports';
import McuImport         from './components/Admin/McuImport';

// Supervisor
import SupervisorDashboard from './components/Supervisor/SupervisorDashboard';
import CollectionHistory   from './components/Supervisor/CollectionHistory';
import SupervisorRoutes    from './components/Supervisor/SupervisorRoutes';

// Vendor
import VendorDashboard from './components/Vendor/VendorDashboard';
import MyDeliveries    from './components/Vendor/MyDeliveries';
import BankDetails     from './components/Vendor/BankDetails';

import ForcePasswordChangeModal from './components/Login/ForcePasswordChangeModal';

// Home redirect based on role
const HomeRedirect = () => {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" />;
  if (user.role === 'ADMIN')       return <Navigate to="/admin" />;
  if (user.role === 'SUPERVISOR')  return <Navigate to="/supervisor" />;
  return <Navigate to="/vendor" />;
};

const ProtectedRoute = ({ children, roles = [] }) => {
  const { user, loading } = useAuth();
  if (loading) return (
    <div style={{ minHeight:'100vh', display:'flex', alignItems:'center', justifyContent:'center', background:'#f0fdf4' }}>
      <div style={{ textAlign:'center' }}>
        <div style={{ fontSize:'3rem', marginBottom:12 }}>🥛</div>
        <div style={{ fontWeight:700, color:'#16a34a' }}>Loading Vendor's Dairy...</div>
      </div>
    </div>
  );
  if (!user) return <Navigate to="/login" />;
  if (roles.length && !roles.includes(user.role) && user.role !== 'ADMIN') return <Navigate to="/" />;

  // Force Password Change Check for Vendor
  const needsPasswordChange = user.role === 'VENDOR' && (user.passwordChanged === false || user.requirePasswordChange === true);

  return (
    <>
      <ForcePasswordChangeModal isOpen={needsPasswordChange} onSuccess={() => window.location.reload()} />
      {children}
    </>
  );
};

function App() {
  return (
    <AuthProvider>
      <Router>
        <Routes>
          <Route path="/login" element={<Login />} />

          {/* Admin */}
          <Route path="/admin"                     element={<ProtectedRoute roles={['ADMIN']}><AdminDashboard /></ProtectedRoute>} />
          <Route path="/admin/vendors"             element={<ProtectedRoute roles={['ADMIN']}><AdminVendors /></ProtectedRoute>} />
          <Route path="/admin/cattle-feed"          element={<ProtectedRoute roles={['ADMIN']}><AdminCattleFeed /></ProtectedRoute>} />
          <Route path="/admin/vendors/bulk-import" element={<ProtectedRoute roles={['ADMIN']}><BulkVendorImport /></ProtectedRoute>} />
          <Route path="/admin/supervisors"         element={<ProtectedRoute roles={['ADMIN']}><AdminSupervisors /></ProtectedRoute>} />
          <Route path="/admin/routes"              element={<ProtectedRoute roles={['ADMIN']}><AdminRoutes /></ProtectedRoute>} />
          <Route path="/admin/sync"                element={<ProtectedRoute roles={['ADMIN']}><AdminSync /></ProtectedRoute>} />
          <Route path="/admin/settings"            element={<ProtectedRoute roles={['ADMIN']}><AdminSettings /></ProtectedRoute>} />
          <Route path="/admin/audit"               element={<ProtectedRoute roles={['ADMIN']}><AdminAuditLog /></ProtectedRoute>} />
          <Route path="/admin/reports"             element={<ProtectedRoute roles={['ADMIN']}><AdminReports /></ProtectedRoute>} />

          {/* DPU Universal File Import (ADMIN & SUPERVISOR) */}
          <Route path="/mcu-import"          element={<ProtectedRoute roles={['ADMIN', 'SUPERVISOR']}><McuImport /></ProtectedRoute>} />

          {/* Supervisor */}
          <Route path="/supervisor"            element={<ProtectedRoute roles={['SUPERVISOR']}><SupervisorDashboard /></ProtectedRoute>} />
          <Route path="/supervisor/collection" element={<ProtectedRoute roles={['SUPERVISOR']}><CollectionHistory /></ProtectedRoute>} />
          <Route path="/supervisor/routes"     element={<ProtectedRoute roles={['SUPERVISOR']}><SupervisorRoutes /></ProtectedRoute>} />

          {/* Vendor */}
          <Route path="/vendor"            element={<ProtectedRoute roles={['VENDOR']}><VendorDashboard /></ProtectedRoute>} />
          <Route path="/vendor/deliveries" element={<ProtectedRoute roles={['VENDOR']}><MyDeliveries /></ProtectedRoute>} />
          <Route path="/vendor/bank"       element={<ProtectedRoute roles={['VENDOR']}><BankDetails /></ProtectedRoute>} />

          {/* Default redirects */}
          <Route path="/" element={<HomeRedirect />} />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </Router>
    </AuthProvider>
  );
}

export default App;

