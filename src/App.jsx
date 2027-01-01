import React, { useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { auth } from './firebase';
import { AuthProvider } from './context/AuthContext';
import { useAuth } from './lib/useAuth';
import { PERMISSIONS } from './lib/roles';

// Layout & guards
import Layout from './components/Layout';
import RequirePermission from './components/RequirePermission';
import BrandMark from './components/Brand';
import { Banner, PageSpinner } from './components/ui';

// Pages
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import RideManagement from './pages/RideManagement';
import Payments from './pages/Payments';
import DriverWallets from './pages/DriverWallets';
import ActiveRides from './pages/ActiveRides';
import Reviews from './pages/Reviews';
import UserManagement from './pages/UserManagement';
import AuditLogs from './pages/AuditLogs';
import { Promotions, Fleet, Zones, Notifications } from './pages/modules';
import DriverManagement from './pages/DriverManagement';
import CustomerManagement from './pages/CustomerManagement';
import SafetyCompliance from './pages/SafetyCompliance';
import BusinessAnalytics from './pages/BusinessAnalytics';
import Advertisements from './pages/Advertisements';
import Settings from './pages/Settings';
import Complaints from './pages/Complaints';
import AccidentReports from './pages/AccidentReports';
import CancelRequests from './pages/CancelRequests';
import LowBalance from './pages/LowBalance';

const Spinner = () => <PageSpinner className="min-h-dvh bg-canvas" />;

// Toasts follow the theme, and stay long enough to read when something failed.
const TOAST_OPTIONS = {
  className: '!max-w-sm !rounded-2xl !border !border-line !bg-surface !text-sm !text-fg !shadow-pop',
  success: { iconTheme: { primary: 'var(--c-ok)', secondary: 'var(--c-surface)' } },
  error: { duration: 6000, iconTheme: { primary: 'var(--c-danger)', secondary: 'var(--c-surface)' } },
};

/**
 * Signed in AND carrying an active role record. Firebase Auth accepting the
 * password is not by itself authorisation — a deactivated account or one with
 * no role never reaches the panel.
 */
const PrivateRoute = ({ children }) => {
  const { hasAccess, loading } = useAuth();
  if (loading) return <Spinner />;
  if (!hasAccess) return <Navigate to="/login" replace />;
  return children;
};

/**
 * Blank only until the first answer about who is signed in. After that the form
 * stays mounted while a sign-in is checked: taking it down would throw away the
 * message that says why the account was refused.
 */
const PublicRoute = ({ children }) => {
  const { hasAccess, loading } = useAuth();
  const [settled, setSettled] = useState(!loading);
  if (!loading && !settled) setSettled(true);
  if (loading && !settled) return null;
  if (hasAccess) return <Navigate to="/dashboard" replace />;
  return children;
};

const REQUIRED_VARIABLES = [
  'VITE_FIREBASE_API_KEY', 'VITE_FIREBASE_AUTH_DOMAIN', 'VITE_FIREBASE_DATABASE_URL', 'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_STORAGE_BUCKET', 'VITE_FIREBASE_MESSAGING_SENDER_ID', 'VITE_FIREBASE_APP_ID', 'VITE_FIREBASE_MEASUREMENT_ID',
];

function MissingConfig() {
  return (
    <main className="grid min-h-dvh place-items-center bg-canvas p-4 sm:p-6">
      <div className="card w-full max-w-xl p-6 sm:p-8">
        <BrandMark size={40} />
        <h1 className="mt-5 text-xl font-semibold text-fg">Missing Firebase connection</h1>
        <p className="mt-1 text-fg-2">
          The panel cannot reach Firebase, because these environment variables are not set for this deployment.
        </p>
        <ul className="my-5 overflow-x-auto rounded-lg border border-line bg-raised p-4 font-mono text-xs leading-6 text-fg-2">
          {REQUIRED_VARIABLES.map((name) => <li key={name}>{name}</li>)}
        </ul>
        <Banner tone="warn">After saving them in Vercel, <strong>redeploy</strong> for them to apply.</Banner>
      </div>
    </main>
  );
}

function App() {
  if (!auth) return <MissingConfig />;

  return (
    <AuthProvider>
      <BrowserRouter>
        <Toaster position="top-right" toastOptions={TOAST_OPTIONS} />
        <Routes>
          <Route path="/login" element={<PublicRoute><Login /></PublicRoute>} />

          <Route path="/" element={<PrivateRoute><Layout /></PrivateRoute>}>
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route path="dashboard" element={<Dashboard />} />
            <Route path="rides" element={<RideManagement />} />
            <Route path="live" element={
              <RequirePermission permission={PERMISSIONS.RIDES_READ}><ActiveRides /></RequirePermission>
            } />
            <Route path="drivers" element={<DriverManagement />} />
            <Route path="customers" element={<CustomerManagement />} />
            <Route path="payments" element={<Payments />} />
            <Route path="wallets" element={
              <RequirePermission permission={PERMISSIONS.WALLETS_READ}><DriverWallets /></RequirePermission>
            } />
            <Route path="complaints" element={
              <RequirePermission permission={PERMISSIONS.COMPLAINTS_MANAGE}><Complaints /></RequirePermission>
            } />
            <Route path="reviews" element={<Reviews />} />
            <Route path="promotions" element={<Promotions />} />
            <Route path="advertisements" element={<Advertisements />} />
            <Route path="fleet" element={<Fleet />} />
            <Route path="zones" element={<Zones />} />
            <Route path="notifications" element={<Notifications />} />
            <Route path="safety" element={
              <RequirePermission permission={PERMISSIONS.SAFETY_MANAGE}><SafetyCompliance /></RequirePermission>
            } />
            <Route path="accidents" element={
              <RequirePermission permission={PERMISSIONS.SAFETY_MANAGE}><AccidentReports /></RequirePermission>
            } />
            <Route path="cancel-requests" element={
              <RequirePermission permission={PERMISSIONS.SAFETY_MANAGE}><CancelRequests /></RequirePermission>
            } />
            <Route path="low-balance" element={
              <RequirePermission permission={PERMISSIONS.WALLETS_WRITE}><LowBalance /></RequirePermission>
            } />
            <Route path="analytics" element={<BusinessAnalytics />} />
            <Route path="settings" element={
              <RequirePermission permission={PERMISSIONS.SETTINGS_MANAGE}><Settings /></RequirePermission>
            } />

            {/* Administration */}
            <Route path="users" element={
              <RequirePermission permission={PERMISSIONS.USERS_READ}><UserManagement /></RequirePermission>
            } />
            <Route path="audit" element={
              <RequirePermission permission={PERMISSIONS.AUDIT_READ}><AuditLogs /></RequirePermission>
            } />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
