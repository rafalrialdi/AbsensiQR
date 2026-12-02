import React, { Suspense, lazy } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { DashboardSkeleton } from './components/SkeletonLoader';

const LoginPage = lazy(() => import('./pages/LoginPage'));
const AdminLayout = lazy(() => import('./components/AdminLayout'));
const DashboardPage = lazy(() => import('./pages/admin/DashboardPage'));
const RekapPage = lazy(() => import('./pages/admin/RekapPage'));
const UsersPage = lazy(() => import('./pages/admin/UsersPage'));
const UserCreatePage = lazy(() => import('./pages/admin/UserCreatePage'));
const UserDetailPage = lazy(() => import('./pages/admin/UserDetailPage'));
const UserEditPage = lazy(() => import('./pages/admin/UserEditPage'));
const ChatPage = lazy(() => import('./pages/admin/ChatPage'));
const LocationsPage = lazy(() => import('./pages/admin/LocationsPage'));
const ShiftsPage = lazy(() => import('./pages/admin/ShiftsPage'));
const HolidaysPage = lazy(() => import('./pages/admin/HolidaysPage'));
const SettingsGeneralPage = lazy(() => import('./pages/admin/SettingsGeneralPage'));
const AccountPage = lazy(() => import('./pages/admin/AccountPage'));
const UserPlaceholderPage = lazy(() => import('./pages/UserPlaceholderPage'));

function PageFallback() {
  return (
    <div className="min-h-screen bg-paper p-6 sm:p-10">
      <div className="max-w-5xl mx-auto">
        <DashboardSkeleton />
      </div>
    </div>
  );
}

export default function App() {
  const location = useLocation();

  return (
    <ErrorBoundary resetKeys={[location.pathname]}>
      <Suspense fallback={<PageFallback />}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/absensi" element={<UserPlaceholderPage />} />

          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<DashboardPage />} />
            <Route path="rekap" element={<RekapPage />} />
            <Route path="users" element={<UsersPage />} />
            <Route path="users/new" element={<UserCreatePage />} />
            <Route path="users/:id" element={<UserDetailPage />} />
            <Route path="users/:id/edit" element={<UserEditPage />} />
            <Route path="chat" element={<ChatPage />} />
            <Route path="settings/locations" element={<LocationsPage />} />
            <Route path="settings/shifts" element={<ShiftsPage />} />
            <Route path="settings/holidays" element={<HolidaysPage />} />
            <Route path="settings/general" element={<SettingsGeneralPage />} />
            <Route path="account" element={<AccountPage />} />
          </Route>

          <Route path="/" element={<Navigate to="/login" replace />} />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </Suspense>
    </ErrorBoundary>
  );
}
