import React from 'react';
import { useAppState } from '../context/AppStateContext';
import type { AppRoute } from '../types';

interface SidebarShellProps {
  shell: 'merchant' | 'admin';
  title: string;
  subtitle: string;
  children: React.ReactNode;
}

export function SidebarShell({ shell, title, subtitle, children }: SidebarShellProps) {
  const {
    route,
    navigate,
    isDark,
    toggleTheme,
    authUser,
    cloudSyncActive,
    firebaseUser,
    signInWithGoogle,
    syncWorkspaceToCloudNow,
    logout,
    branding,
    systemSettings,
  } = useAppState();

  const isMerchant = shell === 'merchant';
  const userInitials = (authUser?.name || (isMerchant ? 'TM' : 'AK'))
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const navLinkClass = (target: AppRoute) => {
    const active = route === target;
    return active
      ? 'w-full flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container text-left transition-colors duration-state-change whitespace-nowrap shrink-0'
      : 'w-full flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container text-left transition-colors duration-state-change whitespace-nowrap shrink-0';
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface">
      {/* Left Navigation Sidebar */}
      <aside className="w-full lg:w-64 shrink-0 min-h-0 lg:min-h-screen bg-light-surface-container-low dark:bg-dark-surface-container-low border-b lg:border-b-0 lg:border-r border-light-outline-variant dark:border-dark-outline-variant flex flex-col justify-between">
        <div className="p-gutter-lg flex flex-col gap-gutter-lg">
          {/* Brand Mark */}
          <div className="flex items-center justify-between gap-gutter-sm">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="flex items-center gap-gutter-sm text-left rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
              title="Open Live Storefront"
            >
              <div className="w-9 h-9 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center shrink-0 overflow-hidden">
                {isMerchant && (isDark ? branding.darkLogoUrl || branding.lightLogoUrl : branding.lightLogoUrl || branding.darkLogoUrl) ? (
                  <img
                    src={
                      isDark
                        ? branding.darkLogoUrl || branding.lightLogoUrl
                        : branding.lightLogoUrl || branding.darkLogoUrl
                    }
                    alt={`${branding.storeName} logo`}
                    className="w-full h-full object-cover bg-white dark:bg-dark-surface"
                  />
                ) : (
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    {isMerchant ? 'shopping_basket' : 'storefront'}
                  </span>
                )}
              </div>
              <div className="flex flex-col min-w-0">
                <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface leading-tight truncate">
                  {isMerchant ? branding.storeName : systemSettings.platformName.replace(' SaaS', '')}
                </span>
                <span className="font-label text-label-md text-light-primary dark:text-dark-primary truncate">
                  {isMerchant ? branding.tagline || 'Merchant Portal' : 'Super Admin'}
                </span>
              </div>
            </button>
          </div>

          {/* Primary Navigation */}
          <nav
            aria-label={isMerchant ? 'Merchant navigation' : 'Super Admin navigation'}
            className="flex flex-col gap-gutter-xs"
          >
            {isMerchant ? (
              <>
                <button
                  type="button"
                  onClick={() => navigate('/merchant')}
                  aria-current={route === '/merchant' ? 'page' : undefined}
                  className={navLinkClass('/merchant')}
                >
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    inventory_2
                  </span>
                  <span className="font-label text-label-lg">Catalog &amp; Banners</span>
                </button>

                <button
                  type="button"
                  onClick={() => navigate('/orders')}
                  aria-current={route === '/orders' ? 'page' : undefined}
                  className={navLinkClass('/orders')}
                >
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    view_kanban
                  </span>
                  <span className="font-label text-label-lg">Order Manager</span>
                </button>

                <button
                  type="button"
                  onClick={() => navigate('/store')}
                  aria-current={route === '/store' ? 'page' : undefined}
                  className={navLinkClass('/store')}
                >
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    phone_iphone
                  </span>
                  <span className="font-label text-label-lg">Live Storefront App</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => navigate('/admin')}
                  aria-current={route === '/admin' ? 'page' : undefined}
                  className={navLinkClass('/admin')}
                >
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    domain
                  </span>
                  <span className="font-label text-label-lg">Tenants</span>
                </button>

                <button
                  type="button"
                  onClick={() => navigate('/admin/users')}
                  aria-current={route === '/admin/users' ? 'page' : undefined}
                  className={navLinkClass('/admin/users')}
                >
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    group
                  </span>
                  <span className="font-label text-label-lg">User Management</span>
                </button>

                <button
                  type="button"
                  onClick={() => navigate('/admin/analytics')}
                  aria-current={route === '/admin/analytics' ? 'page' : undefined}
                  className={navLinkClass('/admin/analytics')}
                >
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    monitoring
                  </span>
                  <span className="font-label text-label-lg">Analytics &amp; Reports</span>
                </button>

                <button
                  type="button"
                  onClick={() => navigate('/admin/settings')}
                  aria-current={route === '/admin/settings' ? 'page' : undefined}
                  className={navLinkClass('/admin/settings')}
                >
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    tune
                  </span>
                  <span className="font-label text-label-lg">System Settings</span>
                </button>

                <div className="pt-gutter-md mt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant">
                  <span className="px-gutter-md font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Merchant View
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => navigate('/merchant')}
                  className={navLinkClass('/merchant')}
                >
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    inventory_2
                  </span>
                  <span className="font-label text-label-lg">Merchant Dashboard</span>
                </button>

                <button
                  type="button"
                  onClick={() => navigate('/orders')}
                  className={navLinkClass('/orders')}
                >
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    view_kanban
                  </span>
                  <span className="font-label text-label-lg">Order Manager</span>
                </button>

                <button
                  type="button"
                  onClick={() => navigate('/store')}
                  className={navLinkClass('/store')}
                >
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    phone_iphone
                  </span>
                  <span className="font-label text-label-lg">Live Storefront App</span>
                </button>
              </>
            )}
          </nav>

          {/* Storefront Quick Info (Merchant Shell) */}
          {isMerchant && (
            <button
              type="button"
              onClick={() => navigate('/store')}
              className="p-gutter-md rounded bg-light-surface-container dark:bg-dark-surface-container hover:bg-light-primary-container/40 dark:hover:bg-dark-primary-container/30 border border-light-outline-variant/40 dark:border-dark-outline-variant/40 flex flex-col gap-gutter-xs text-left transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Storefront App
                </span>
                <span className="material-symbols-outlined text-label-lg text-light-primary dark:text-dark-primary">
                  open_in_new
                </span>
              </div>
              <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface break-all">
                {branding.customDomain}
              </span>
              <span className="font-label text-label-md text-light-primary dark:text-dark-primary">
                Launch Live Storefront →
              </span>
            </button>
          )}
        </div>

        {/* Sidebar Footer: Identity & Direct Log Out */}
        <div className="p-gutter-lg border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-gutter-md">
          <div className="flex items-center gap-gutter-sm">
            <div className="w-9 h-9 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container flex items-center justify-center shrink-0">
              <span className="font-label text-label-lg">{userInitials}</span>
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface truncate">
                {authUser ? authUser.name : isMerchant ? 'Tariq Mansour' : 'Amina Khalid'}
              </span>
              <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                {authUser
                  ? `${authUser.role} · ${authUser.tenantStore}`
                  : isMerchant
                    ? 'MERCHANT'
                    : 'SUPER_ADMIN'}
              </span>
            </div>
          </div>

          {/* Cloud Database Sync Control */}
          {cloudSyncActive ? (
            <div className="p-gutter-sm rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex flex-col gap-gutter-xs">
              <div className="flex items-center justify-between gap-gutter-xs">
                <span className="font-label text-label-md text-light-primary dark:text-dark-primary">
                  Cloud Sync Ready
                </span>
                <span className="material-symbols-outlined text-title-md text-light-primary dark:text-dark-primary" aria-hidden="true">
                  cloud_done
                </span>
              </div>
              {firebaseUser?.email && (
                <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                  {firebaseUser.email}
                </span>
              )}
              <button
                type="button"
                onClick={() => void syncWorkspaceToCloudNow()}
                className="w-full px-gutter-sm py-1.5 rounded bg-light-primary/10 dark:bg-dark-primary/15 text-light-primary dark:text-dark-primary hover:bg-light-primary/20 font-label text-label-md transition-colors cursor-pointer"
              >
                Push Store to Cloud
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="w-full inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-light-primary/10 dark:bg-dark-primary/15 border border-light-primary/30 dark:border-dark-primary/30 text-light-primary dark:text-dark-primary hover:bg-light-primary/20 font-label text-label-md transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                cloud_sync
              </span>
              <span>Connect Google Cloud Sync</span>
            </button>
          )}

          <button
            type="button"
            onClick={logout}
            className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary transition-colors duration-state-change whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              logout
            </span>
            <span className="font-label text-label-lg">Log Out</span>
          </button>
        </div>
      </aside>

      {/* Main Workspace Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Sticky Top Header */}
        <header className="sticky top-0 z-20 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-b border-light-outline-variant dark:border-dark-outline-variant px-page-margin py-gutter-md flex items-center justify-between gap-gutter-md">
          <div className="flex flex-col min-w-0">
            <h1 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface truncate">
              {title}
            </h1>
            <p className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
              {subtitle}
            </p>
          </div>

          <div className="flex items-center gap-gutter-sm shrink-0">
            <button
              type="button"
              onClick={() => navigate('/store')}
              className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-95 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                storefront
              </span>
              <span className="font-label text-label-lg">Open Storefront App</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle dark or light mode"
              className="inline-flex items-center justify-center w-9 h-9 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary transition-colors duration-state-change"
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                {isDark ? 'light_mode' : 'dark_mode'}
              </span>
            </button>

            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary transition-colors duration-state-change whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                logout
              </span>
              <span className="font-label text-label-lg">Log Out</span>
            </button>
          </div>
        </header>

        {children}
      </div>
    </div>
  );
}
