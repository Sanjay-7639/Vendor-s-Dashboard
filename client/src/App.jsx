import CentreGate from './components/Common/CentreGate';
import { lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { PersistentLayout } from './components/Layout/DashboardLayout';
import ForcePasswordChangeModal from './components/Login/ForcePasswordChangeModal';
const Login = lazy(() => import('./components/Login/Login'));

// Lazy-loaded pages for route-based code splitting
const AdminDashboard     = lazy(() => import('./components/Admin/AdminDashboard'));
const AdminVendors       = lazy(() => import('./components/Admin/AdminVendors'));
const AdminCattleFeed    = lazy(() => import('./components/Admin/AdminCattleFeed'));
const BulkVendorImport   = lazy(() => import('./components/Admin/BulkVendorImport'));
const BulkBankUpdate     = lazy(() => import('./components/Admin/BulkBankUpdate'));
const AdminSupervisors   = lazy(() => import('./components/Admin/AdminSupervisors'));
const AdminRoutes        = lazy(() => import('./components/Admin/AdminRoutes'));
const AdminSettings      = lazy(() => import('./components/Admin/AdminSettings'));
const AdminAuditLog      = lazy(() => import('./components/Admin/AdminAuditLog'));
const AdminReports       = lazy(() => import('./components/Admin/AdminReports'));
const McuImport          = lazy(() => import('./components/Admin/McuImport'));

const SupervisorDashboard = lazy(() => import('./components/Supervisor/SupervisorDashboard'));
const CollectionHistory   = lazy(() => import('./components/Supervisor/CollectionHistory'));
const SupervisorRoutes    = lazy(() => import('./components/Supervisor/SupervisorRoutes'));

const VendorDashboard = lazy(() => import('./components/Vendor/VendorDashboard'));
const MyDeliveries    = lazy(() => import('./components/Vendor/MyDeliveries'));
const VendorPayments  = lazy(() => import('./components/Vendor/VendorPayments'));
const BankDetails     = lazy(() => import('./components/Vendor/BankDetails'));
const UserProfile     = lazy(() => import('./components/Common/UserProfile'));

const PageLoader = () => (
  <div style={{ minHeight: '45vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
    <div style={{ textAlign: 'center', color: '#16a34a', fontWeight: 700, fontSize: '0.95rem' }}>
      Loading module...
    </div>
  </div>
);

// Home redirect based on role
const HomeRedirect = () => {
  const { user } = useAuth();
  if (!user || !['ADMIN', 'SUPERVISOR', 'VENDOR'].includes(user.role)) return <Navigate to="/login" replace />;
  if (user.role === 'ADMIN')      return <Navigate to="/admin" replace />;
  if (user.role === 'SUPERVISOR') return <Navigate to="/supervisor" replace />;
  return <Navigate to="/vendor" replace />;
};

const PersistentProtectedShell = () => {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f0fdf4' }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '2.5rem', marginBottom: 10 }}>🥛</div>
          <div style={{ fontWeight: 700, color: '#16a34a' }}>Loading Vendor&apos;s Dairy...</div>
        </div>
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;

  const needsPasswordChange = user.role === 'VENDOR' && (user.passwordChanged === false || user.requirePasswordChange === true);

  return (
    <>
      <ForcePasswordChangeModal isOpen={needsPasswordChange} onSuccess={() => window.location.reload()} />
      <PersistentLayout />
    </>
  );
};

const RoleRoute = ({ children, roles = [] }) => {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (roles.length && !roles.includes(user.role) && user.role !== 'ADMIN') {
    return <Navigate to="/" replace />;
  }
  return <Suspense fallback={<PageLoader />}>{children}</Suspense>;
};

function App() {
  return (
    <AuthProvider>
      <Router>
        <Routes>
          <Route path="/login" element={<Suspense fallback={<PageLoader />}><Login /></Suspense>} />

          {/* Authenticated pages inside persistent sidebar + header shell */}
          <Route element={<PersistentProtectedShell />}>
            {/* Admin & Shared Operations */}
            <Route path="/admin"                     element={<RoleRoute roles={['ADMIN']}><AdminDashboard /></RoleRoute>} />
            <Route path="/admin/collection-entry"    element={<RoleRoute roles={['ADMIN', 'SUPERVISOR']}><CentreGate page={SupervisorDashboard} /></RoleRoute>} />
            <Route path="/admin/vendors"             element={<RoleRoute roles={['ADMIN', 'SUPERVISOR']}><CentreGate page={AdminVendors} directory /></RoleRoute>} />
            <Route path="/admin/cattle-feed"         element={<RoleRoute roles={['ADMIN']}><CentreGate page={AdminCattleFeed} /></RoleRoute>} />
            <Route path="/admin/vendors/bulk-import" element={<RoleRoute roles={['ADMIN']}><BulkVendorImport /></RoleRoute>} />
            <Route path="/admin/bank-bulk-update"    element={<RoleRoute roles={['ADMIN']}><BulkBankUpdate /></RoleRoute>} />
            <Route path="/admin/supervisors"         element={<RoleRoute roles={['ADMIN']}><AdminSupervisors /></RoleRoute>} />
            <Route path="/admin/routes"              element={<RoleRoute roles={['ADMIN']}><AdminRoutes /></RoleRoute>} />
            <Route path="/admin/sync"                element={<RoleRoute roles={['ADMIN', 'SUPERVISOR']}><Navigate replace to="/admin/collection-entry" /></RoleRoute>} />
            <Route path="/admin/settings"            element={<RoleRoute roles={['ADMIN']}><AdminSettings /></RoleRoute>} />
            <Route path="/admin/audit"               element={<RoleRoute roles={['ADMIN']}><AdminAuditLog /></RoleRoute>} />
            <Route path="/admin/reports"             element={<RoleRoute roles={['ADMIN', 'SUPERVISOR']}><CentreGate page={AdminReports} reports /></RoleRoute>} />
            <Route path="/admin/payments"            element={<RoleRoute roles={['ADMIN']}><CentreGate page={AdminReports} reports defaultTab="10day" /></RoleRoute>} />
            <Route path="/mcu-import"                element={<RoleRoute roles={['ADMIN']}><McuImport /></RoleRoute>} />

            {/* Supervisor */}
            <Route path="/supervisor"            element={<RoleRoute roles={['SUPERVISOR']}><CentreGate page={SupervisorDashboard} /></RoleRoute>} />
            <Route path="/supervisor/entry"      element={<RoleRoute roles={['SUPERVISOR']}><CentreGate page={SupervisorDashboard} /></RoleRoute>} />
            <Route path="/supervisor/collection" element={<RoleRoute roles={['SUPERVISOR', 'ADMIN']}><CentreGate page={CollectionHistory} /></RoleRoute>} />
            <Route path="/supervisor/routes"     element={<RoleRoute roles={['SUPERVISOR']}><SupervisorRoutes /></RoleRoute>} />

            {/* Vendor */}
            <Route path="/vendor"             element={<RoleRoute roles={['VENDOR']}><VendorDashboard /></RoleRoute>} />
            <Route path="/vendor/deliveries"  element={<RoleRoute roles={['VENDOR']}><MyDeliveries /></RoleRoute>} />
            <Route path="/vendor/collections" element={<RoleRoute roles={['VENDOR']}><MyDeliveries /></RoleRoute>} />
            <Route path="/vendor/payments"    element={<RoleRoute roles={['VENDOR']}><VendorPayments /></RoleRoute>} />
            <Route path="/vendor/bank"        element={<RoleRoute roles={['VENDOR']}><BankDetails /></RoleRoute>} />

            {/* Profile (All Roles) */}
            <Route path="/profile" element={<RoleRoute roles={['ADMIN', 'SUPERVISOR', 'VENDOR']}><UserProfile /></RoleRoute>} />
          </Route>

          {/* Default redirects */}
          <Route path="/" element={<HomeRedirect />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Router>
    </AuthProvider>
  );
}

export default App;
