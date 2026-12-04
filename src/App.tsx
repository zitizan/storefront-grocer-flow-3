import { useEffect } from 'react';
import { OfflineIndicator } from './components/PWAInstallButton';
import { AppStateProvider, useAppState } from './context/AppStateContext';
import { AnalyticsReports } from './pages/AnalyticsReports';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { MerchantDashboard } from './pages/MerchantDashboard';
import { OrderManager } from './pages/OrderManager';
import { StorefrontPwa } from './pages/StorefrontPwa';
import { SuperAdminPortal } from './pages/SuperAdminPortal';
import { SystemSettings } from './pages/SystemSettings';
import { UserManagement } from './pages/UserManagement';

function AppRouter() {
  const { route, authUser, navigate, pendingRedirectRoute } = useAppState();

  const hasMerchantAccess =
    Boolean(authUser) && (authUser?.role === 'MERCHANT' || authUser?.role === 'SUPER_ADMIN');

  useEffect(() => {
    if ((route === '/merchant' || route === '/orders') && !hasMerchantAccess) {
      navigate('/store');
    }
  }, [route, hasMerchantAccess, navigate]);

  switch (route) {
    case '/login':
      return (
        <LoginPage
          targetRoute={pendingRedirectRoute || undefined}
          requiredRole={
            pendingRedirectRoute?.startsWith('/admin')
              ? 'SUPER_ADMIN'
              : pendingRedirectRoute
                ? 'MERCHANT'
                : undefined
          }
        />
      );
    case '/store':
      return <StorefrontPwa />;
    case '/merchant':
      if (!authUser || (authUser.role !== 'MERCHANT' && authUser.role !== 'SUPER_ADMIN')) {
        return <StorefrontPwa />;
      }
      return <MerchantDashboard />;
    case '/orders':
      if (!authUser || (authUser.role !== 'MERCHANT' && authUser.role !== 'SUPER_ADMIN')) {
        return <StorefrontPwa />;
      }
      return <OrderManager />;
    case '/admin':
      if (!authUser || authUser.role !== 'SUPER_ADMIN') {
        return <LoginPage requiredRole="SUPER_ADMIN" targetRoute="/admin" />;
      }
      return <SuperAdminPortal />;
    case '/admin/users':
      if (!authUser || authUser.role !== 'SUPER_ADMIN') {
        return <LoginPage requiredRole="SUPER_ADMIN" targetRoute="/admin/users" />;
      }
      return <UserManagement />;
    case '/admin/analytics':
      if (!authUser || authUser.role !== 'SUPER_ADMIN') {
        return <LoginPage requiredRole="SUPER_ADMIN" targetRoute="/admin/analytics" />;
      }
      return <AnalyticsReports />;
    case '/admin/settings':
      if (!authUser || authUser.role !== 'SUPER_ADMIN') {
        return <LoginPage requiredRole="SUPER_ADMIN" targetRoute="/admin/settings" />;
      }
      return <SystemSettings />;
    case '/':
    default:
      return <LandingPage />;
  }
}

export default function App() {
  return (
    <AppStateProvider>
      <OfflineIndicator />
      <AppRouter />
    </AppStateProvider>
  );
}
