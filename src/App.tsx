import { ErrorBoundary } from './components/ErrorBoundary';
import { AutoPWAInstallPrompt, OfflineIndicator } from './components/PWAInstallButton';
import { AppStateProvider, useAppState } from './context/AppStateContext';
import { AnalyticsReports } from './pages/AnalyticsReports';
import { LoginPage } from './pages/LoginPage';
import { MerchantDashboard } from './pages/MerchantDashboard';
import { OrderManager } from './pages/OrderManager';
import { StorefrontPwa } from './pages/StorefrontPwa';
import { SuperAdminPortal } from './pages/SuperAdminPortal';
import { SystemSettings } from './pages/SystemSettings';
import { UserManagement } from './pages/UserManagement';

function AppRouter() {
  const { route, authUser, pendingRedirectRoute } = useAppState();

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
        return <LoginPage requiredRole="MERCHANT" targetRoute="/merchant" />;
      }
      return <MerchantDashboard />;
    case '/orders':
      if (!authUser || (authUser.role !== 'MERCHANT' && authUser.role !== 'SUPER_ADMIN')) {
        return <LoginPage requiredRole="MERCHANT" targetRoute="/orders" />;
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
      return <StorefrontPwa />;
  }
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppStateProvider>
        <OfflineIndicator />
        <AutoPWAInstallPrompt />
        <AppRouter />
      </AppStateProvider>
    </ErrorBoundary>
  );
}
