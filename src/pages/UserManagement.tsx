import { useMemo, useState } from 'react';
import { SidebarShell } from '../components/SidebarShell';
import { useAppState } from '../context/AppStateContext';
import type { PlatformUser, StoreCustomer, UserRole } from '../types';

function createRandomPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const bytes = new Uint8Array(10);
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  }
  let result = '';
  for (let i = 0; i < 10; i++) {
    const idx = bytes[i] ? bytes[i] % chars.length : Math.floor(Math.random() * chars.length);
    result += chars.charAt(idx);
  }
  return result;
}

export function UserManagement() {
  const {
    authUser,
    users,
    storeCustomers,
    toggleStoreCustomerStatus,
    deleteStoreCustomer,
    storeOrdersByKey,
    branding,
    tenants,
    inviteUser,
    updateUserCredentials,
    deleteUser,
    toggleUserStatus,
    showToast,
  } = useAppState();
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | UserRole>('ALL');
  const [inviteOpen, setInviteOpen] = useState(false);

  const [invName, setInvName] = useState('');
  const [invEmail, setInvEmail] = useState('');
  const [invPhone, setInvPhone] = useState('');
  const [invPassword, setInvPassword] = useState('');
  const [invShowPassword, setInvShowPassword] = useState(false);
  const [invRole, setInvRole] = useState<UserRole>('MERCHANT');
  const [invStore, setInvStore] = useState(tenants[0]?.name ?? 'Daily Essentials');
  const [invError, setInvError] = useState<string | null>(null);

  // Set / Edit Credentials Modal (Password & Mobile Number)
  const [passwordTargetUser, setPasswordTargetUser] = useState<PlatformUser | null>(null);
  const [editUserPhone, setEditUserPhone] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // Delete User / Customer Confirmation Modals
  const [deleteTargetUser, setDeleteTargetUser] = useState<PlatformUser | null>(null);
  const [deleteTargetCustomer, setDeleteTargetCustomer] = useState<StoreCustomer | null>(null);

  const allOrders = useMemo(
    () => Object.values(storeOrdersByKey).flat(),
    [storeOrdersByKey],
  );

  const enrichedCustomers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return storeCustomers
      .map((customer) => {
        const phoneKey = customer.phone.replace(/\D/g, '').slice(-8);
        const matchedOrders = allOrders.filter(
          (o) => phoneKey && o.phone.replace(/\D/g, '').slice(-8) === phoneKey,
        );
        const liveOrdersCount =
          matchedOrders.length > 0 ? matchedOrders.length : customer.ordersCount;
        const liveSpent =
          matchedOrders.length > 0
            ? matchedOrders.reduce(
                (sum, o) => sum + (parseFloat(String(o.total).replace(/[^0-9.]/g, '')) || 0),
                0,
              )
            : customer.totalSpentNumeric;
        return {
          ...customer,
          liveOrdersCount,
          liveSpent,
          latestOrderNo: matchedOrders[0]?.orderNo || customer.lastOrderNo,
        };
      })
      .filter(
        (c) =>
          !q ||
          c.name.toLowerCase().includes(q) ||
          c.phone.toLowerCase().includes(q) ||
          (c.email && c.email.toLowerCase().includes(q)) ||
          c.tenantStore.toLowerCase().includes(q),
      );
  }, [storeCustomers, allOrders, searchQuery]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      const matchesQuery =
        !q ||
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.phone && u.phone.toLowerCase().includes(q)) ||
        u.tenantStore.toLowerCase().includes(q);
      const matchesRole = roleFilter === 'ALL' || u.role === roleFilter;
      return matchesQuery && matchesRole;
    });
  }, [users, searchQuery, roleFilter]);

  const activeCustomersCount = storeCustomers.filter((c) => c.status === 'ACTIVE').length;
  const activeAccounts = users.filter((u) => u.status === 'ACTIVE').length;
  const merchantStaffCount = users.filter((u) => u.role !== 'SUPER_ADMIN').length;
  const superAdminCount = users.filter((u) => u.role === 'SUPER_ADMIN').length;
  const currencyLabel = branding.currencyCode || 'QAR';

  const getInviteLink = (user: PlatformUser): string | null => {
    if (!user.inviteToken) return null;
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    return `${origin}/login?invite=${encodeURIComponent(user.inviteToken)}&email=${encodeURIComponent(user.email)}`;
  };

  const copyToClipboard = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(`${label} copied to clipboard`);
    } catch {
      showToast(`Copy ${label.toLowerCase()} manually from the modal`);
    }
  };

  const openInviteModal = () => {
    setInvName('');
    setInvEmail('');
    setInvPhone('');
    setInvPassword('');
    setInvShowPassword(false);
    setInvRole('MERCHANT');
    setInvStore(tenants[0]?.name ?? 'Daily Essentials');
    setInvError(null);
    setInviteOpen(true);
  };

  const openPasswordModal = (user: PlatformUser) => {
    setPasswordTargetUser(user);
    setEditUserPhone(user.phone || '');
    setNewPassword('');
    setShowNewPassword(false);
    setPasswordError(null);
  };

  const handleInvite = (e: React.FormEvent) => {
    e.preventDefault();
    setInvError(null);
    if (!invName.trim() || !invEmail.trim()) {
      setInvError('Full name and email address are required.');
      return;
    }

    const res = inviteUser({
      name: invName.trim(),
      email: invEmail.trim(),
      phone: invPhone.trim() || undefined,
      role: invRole,
      tenantStore: invRole === 'SUPER_ADMIN' ? 'Global Platform' : invStore,
      password: invPassword.trim() || undefined,
    });

    if (!res.ok || !res.user) {
      setInvError(res.error || 'Could not invite user.');
      return;
    }

    setInviteOpen(false);
    if (res.user.password) {
      showToast(`Invited ${res.user.email} with credentials ready for sign in`);
    } else {
      showToast(`Invited ${res.user.email} — set a password or share setup link`);
      openPasswordModal(res.user);
    }
  };

  const handleSavePassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordTargetUser) return;
    setPasswordError(null);

    const trimmedPassword = newPassword.trim();
    const trimmedPhone = editUserPhone.trim();
    const phoneChanged = trimmedPhone !== (passwordTargetUser.phone || '').trim();

    if (!trimmedPassword && !phoneChanged) {
      setPasswordError('Enter a new password or update the mobile number.');
      return;
    }

    const res = updateUserCredentials(passwordTargetUser.id, {
      ...(trimmedPassword ? { password: trimmedPassword } : {}),
      ...(phoneChanged ? { phone: trimmedPhone } : {}),
    });
    if (!res.ok) {
      setPasswordError(res.error || 'Could not update credentials.');
      return;
    }
    showToast(`Login credentials updated for ${passwordTargetUser.email}`);
    setPasswordTargetUser(null);
    setNewPassword('');
    setEditUserPhone('');
  };

  const handleConfirmDeleteUser = () => {
    if (!deleteTargetUser) return;
    const res = deleteUser(deleteTargetUser.id);
    if (!res.ok) {
      showToast(res.error || 'Could not remove user.');
    } else {
      showToast(`Removed user ${deleteTargetUser.email}`);
    }
    setDeleteTargetUser(null);
  };

  return (
    <SidebarShell
      shell="admin"
      title="User Management"
      subtitle="Storefront customers, platform administrators, merchants & staff"
    >
      <main className="flex-1 p-page-margin pb-24 flex flex-col gap-section max-w-7xl w-full mx-auto">
        {/* 3-Column Role Summary KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md items-stretch">
          <article className="h-full bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
            <header className="flex items-center justify-between gap-gutter-sm">
              <h2 className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Storefront Customers
              </h2>
              <span
                className="material-symbols-outlined text-light-primary dark:text-dark-primary text-title-lg"
                aria-hidden="true"
              >
                person_check
              </span>
            </header>
            <div className="flex items-center justify-between gap-gutter-sm">
              <p className="font-headline text-headline-lg tabular-nums text-light-on-surface dark:text-dark-on-surface">
                {storeCustomers.length}
              </p>
              <span className="font-label text-label-md text-success tabular-nums">
                {activeCustomersCount} active
              </span>
            </div>
          </article>

          <article className="h-full bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
            <header className="flex items-center justify-between gap-gutter-sm">
              <h2 className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Platform Team &amp; Admins
              </h2>
              <span
                className="material-symbols-outlined text-light-primary dark:text-dark-primary text-title-lg"
                aria-hidden="true"
              >
                badge
              </span>
            </header>
            <div className="flex items-center justify-between gap-gutter-sm">
              <p className="font-headline text-headline-lg tabular-nums text-light-on-surface dark:text-dark-on-surface">
                {users.length}
              </p>
              <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                {merchantStaffCount} team · {superAdminCount} admin
              </span>
            </div>
          </article>

          <article className="h-full bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
            <header className="flex items-center justify-between gap-gutter-sm">
              <h2 className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Customer Orders Synced
              </h2>
              <span
                className="material-symbols-outlined text-light-primary dark:text-dark-primary text-title-lg"
                aria-hidden="true"
              >
                shopping_bag
              </span>
            </header>
            <div className="flex items-center justify-between gap-gutter-sm">
              <p className="font-headline text-headline-lg tabular-nums text-light-on-surface dark:text-dark-on-surface">
                {allOrders.length}
              </p>
              <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                {activeAccounts} active staff · {tenants.length} {tenants.length === 1 ? 'store' : 'stores'}
              </span>
            </div>
          </article>
        </div>

        {/* Storefront Customers Directory (Auto-populated on signup & orders) */}
        <section className="flex flex-col gap-gutter-md">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
            <div>
              <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                Storefront Customers
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Shoppers who sign up or place orders on the storefront appear here automatically.
              </p>
            </div>
            <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary self-start sm:self-center">
              {enrichedCustomers.length} {enrichedCustomers.length === 1 ? 'customer' : 'customers'}
            </span>
          </div>

          <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low dark:bg-dark-surface-container border-b border-light-outline-variant dark:border-dark-outline-variant">
                <tr>
                  <th scope="col" className="px-gutter-md py-gutter-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <span className="font-label text-label-md">Customer &amp; Credentials</span>
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <span className="font-label text-label-md">Store</span>
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <span className="font-label text-label-md">Orders &amp; Spend</span>
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <span className="font-label text-label-md">Last Active</span>
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <span className="font-label text-label-md">Status</span>
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm text-right text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <span className="font-label text-label-md">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                {enrichedCustomers.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-gutter-md py-gutter-xl text-center font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant"
                    >
                      {storeCustomers.length === 0
                        ? 'No storefront customers yet. Customers will appear here automatically when they sign up or place an order.'
                        : 'No storefront customers match your search query.'}
                    </td>
                  </tr>
                ) : (
                  enrichedCustomers.map((customer) => {
                    const isActive = customer.status === 'ACTIVE';
                    return (
                      <tr
                        key={customer.id}
                        className="hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container transition-colors duration-state-change"
                      >
                        <td className="px-gutter-md py-gutter-md">
                          <div className="flex flex-col gap-0.5">
                            <div className="flex items-center gap-gutter-xs flex-wrap">
                              <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                                {customer.name}
                              </span>
                              <span className="font-label text-label-sm px-1.5 py-0.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                {customer.authProvider === 'google'
                                  ? 'Google'
                                  : customer.authProvider === 'email'
                                    ? 'Email'
                                    : 'Mobile'}
                              </span>
                            </div>
                            {customer.phone && (
                              <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                {customer.phone}
                              </span>
                            )}
                            {customer.email && (
                              <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary">
                                {customer.email}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-gutter-md py-gutter-md">
                          <span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                            {customer.tenantStore}
                          </span>
                        </td>
                        <td className="px-gutter-md py-gutter-md">
                          <div className="flex flex-col gap-0.5">
                            <span className="font-body text-body-md tabular-nums text-light-on-surface dark:text-dark-on-surface">
                              {customer.liveOrdersCount}{' '}
                              {customer.liveOrdersCount === 1 ? 'order' : 'orders'} ·{' '}
                              {currencyLabel} {customer.liveSpent.toFixed(2)}
                            </span>
                            {customer.latestOrderNo && (
                              <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary">
                                Latest: {customer.latestOrderNo}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-gutter-md py-gutter-md">
                          <span className="font-body text-body-md tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            {customer.lastActive}
                          </span>
                        </td>
                        <td className="px-gutter-md py-gutter-md">
                          <span
                            role="status"
                            className={`inline-flex items-center px-gutter-sm py-gutter-xs rounded-full ${
                              isActive
                                ? 'bg-success-container text-on-success-container'
                                : 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container'
                            }`}
                          >
                            <span className="font-label text-label-md">{customer.status}</span>
                          </span>
                        </td>
                        <td className="px-gutter-md py-gutter-md text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-gutter-xs">
                            <button
                              type="button"
                              onClick={() => {
                                toggleStoreCustomerStatus(customer.id);
                                showToast(
                                  `Customer ${customer.name} ${isActive ? 'disabled' : 'enabled'}`,
                                );
                              }}
                              className={`px-gutter-sm py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md transition-colors duration-state-change whitespace-nowrap shrink-0 cursor-pointer ${
                                isActive
                                  ? 'text-warning hover:bg-warning-container'
                                  : 'text-success hover:bg-success-container'
                              }`}
                            >
                              {isActive ? 'Disable' : 'Enable'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTargetCustomer(customer)}
                              className="px-gutter-sm py-gutter-xs rounded border border-light-error/40 dark:border-dark-error/40 text-light-error dark:text-dark-error hover:bg-light-error-container dark:hover:bg-dark-error-container font-label text-label-md transition-colors duration-state-change whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Remove
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Users Directory & Role Controls */}
        <section className="flex flex-col gap-gutter-md">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-gutter-md">
            <div>
              <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                Platform Accounts
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Invite team members, set email passwords or setup links, and manage account access.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-gutter-sm">
              <div className="relative">
                <span
                  className="material-symbols-outlined text-title-lg text-light-on-surface-variant dark:text-dark-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                >
                  search
                </span>
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search name, email, or mobile..."
                  className="pl-10 pr-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface font-body text-body-md focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary"
                />
              </div>

              <div
                className="inline-flex rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container p-gutter-xs gap-gutter-xs"
                role="group"
                aria-label="Filter users by role"
              >
                {(
                  [
                    { id: 'ALL', label: 'All' },
                    { id: 'SUPER_ADMIN', label: 'Super Admin' },
                    { id: 'MERCHANT', label: 'Merchant' },
                    { id: 'STAFF', label: 'Staff' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setRoleFilter(item.id)}
                    className={`px-gutter-sm py-gutter-xs rounded-sm font-label text-label-md transition-colors duration-state-change whitespace-nowrap shrink-0 cursor-pointer ${
                      roleFilter === item.id
                        ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={openInviteModal}
                className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary transition-colors duration-state-change whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  person_add
                </span>
                <span className="font-label text-label-lg">Invite User</span>
              </button>
            </div>
          </div>

          <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low dark:bg-dark-surface-container border-b border-light-outline-variant dark:border-dark-outline-variant">
                <tr>
                  <th scope="col" className="px-gutter-md py-gutter-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <span className="font-label text-label-md">User, Email &amp; Mobile</span>
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <span className="font-label text-label-md">Role</span>
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <span className="font-label text-label-md">Tenant Store</span>
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <span className="font-label text-label-md">Last Active</span>
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <span className="font-label text-label-md">Status</span>
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm text-right text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <span className="font-label text-label-md">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                {filteredUsers.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-gutter-md py-gutter-xl text-center font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant"
                    >
                      No platform accounts match your search or role filter.
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((user) => {
                    const isActive = user.status === 'ACTIVE';
                    const isSelf = authUser?.id === user.id;
                    const canModify = user.role !== 'SUPER_ADMIN' && !isSelf;
                    const inviteLink = getInviteLink(user);
                    const isPasswordPending = Boolean(user.inviteToken && !user.password);
                    const roleBadgeClass =
                      user.role === 'SUPER_ADMIN'
                        ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container'
                        : user.role === 'MERCHANT'
                          ? 'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container'
                          : 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant';
                    return (
                      <tr
                        key={user.id}
                        className="hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container transition-colors duration-state-change"
                      >
                        <td className="px-gutter-md py-gutter-md">
                          <div className="flex flex-col gap-0.5">
                            <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                              {user.name}
                            </span>
                            <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              {user.email}
                            </span>
                            {user.phone && (
                              <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary">
                                {user.phone}
                              </span>
                            )}
                            {isPasswordPending && (
                              <span className="font-label text-label-sm text-warning">
                                Password pending — set password or share setup link
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-gutter-md py-gutter-md">
                          <span className={`font-mono text-mono-sm px-gutter-sm py-gutter-xs rounded ${roleBadgeClass}`}>
                            {user.role}
                          </span>
                        </td>
                        <td className="px-gutter-md py-gutter-md">
                          <span
                            className={`font-body text-body-md ${
                              user.role === 'SUPER_ADMIN'
                                ? 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                                : 'text-light-on-surface dark:text-dark-on-surface'
                            }`}
                          >
                            {user.tenantStore}
                          </span>
                        </td>
                        <td className="px-gutter-md py-gutter-md">
                          <span className="font-body text-body-md tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            {user.lastActive}
                          </span>
                        </td>
                        <td className="px-gutter-md py-gutter-md">
                          <span
                            role="status"
                            className={`inline-flex items-center px-gutter-sm py-gutter-xs rounded-full ${
                              isActive
                                ? 'bg-success-container text-on-success-container'
                                : 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container'
                            }`}
                          >
                            <span className="font-label text-label-md">{user.status}</span>
                          </span>
                        </td>
                        <td className="px-gutter-md py-gutter-md text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-gutter-xs">
                            {inviteLink && (
                              <button
                                type="button"
                                onClick={() => copyToClipboard(inviteLink, 'Invite setup link')}
                                className="px-gutter-sm py-gutter-xs rounded border border-light-primary/40 dark:border-dark-primary/40 bg-light-primary/10 dark:bg-dark-primary/15 text-light-primary dark:text-dark-primary hover:bg-light-primary/20 font-label text-label-md transition-colors duration-state-change whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                Copy Setup Link
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openPasswordModal(user)}
                              className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high font-label text-label-md transition-colors duration-state-change whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Credentials
                            </button>
                            {canModify && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    toggleUserStatus(user.id);
                                    showToast(
                                      `Account ${user.email} ${isActive ? 'disabled' : 'enabled'}`,
                                    );
                                  }}
                                  className={`px-gutter-sm py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md transition-colors duration-state-change whitespace-nowrap shrink-0 cursor-pointer ${
                                    isActive
                                      ? 'text-warning hover:bg-warning-container'
                                      : 'text-success hover:bg-success-container'
                                  }`}
                                >
                                  {isActive ? 'Disable' : 'Enable'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTargetUser(user)}
                                  className="px-gutter-sm py-gutter-xs rounded border border-light-error/40 dark:border-dark-error/40 text-light-error dark:text-dark-error hover:bg-light-error-container dark:hover:bg-dark-error-container font-label text-label-md transition-colors duration-state-change whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  Remove
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      {/* Invite User Modal */}
      {inviteOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-gutter-md">
          <div
            role="dialog"
            aria-label="Invite Platform User"
            className="w-full max-w-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md shadow-xl"
          >
            <header className="flex items-center justify-between">
              <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                Invite Platform Account
              </h3>
              <button
                type="button"
                onClick={() => setInviteOpen(false)}
                aria-label="Close modal"
                className="text-light-on-surface-variant dark:text-dark-on-surface-variant cursor-pointer"
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  close
                </span>
              </button>
            </header>

            {invError && (
              <div
                role="alert"
                className="p-gutter-sm rounded bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-label text-label-md"
              >
                {invError}
              </div>
            )}

            <form onSubmit={handleInvite} className="flex flex-col gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Full Name
                </span>
                <input
                  required
                  type="text"
                  value={invName}
                  onChange={(e) => setInvName(e.target.value)}
                  placeholder="Full Name"
                  className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-body text-body-md"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Email Address
                </span>
                <input
                  required
                  type="email"
                  value={invEmail}
                  onChange={(e) => setInvEmail(e.target.value)}
                  placeholder="user@store.com"
                  className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-mono text-mono-sm"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Mobile Number (Optional)
                </span>
                <input
                  type="tel"
                  value={invPhone}
                  onChange={(e) => setInvPhone(e.target.value)}
                  placeholder="+974 5555 0101"
                  className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-mono text-mono-sm"
                />
              </label>

              <div className="flex flex-col gap-gutter-xs">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <label htmlFor="invite-password" className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Initial Password (Optional)
                  </label>
                  <div className="flex items-center gap-gutter-sm">
                    <button
                      type="button"
                      onClick={() => {
                        setInvPassword(createRandomPassword());
                        setInvShowPassword(true);
                      }}
                      className="font-label text-label-sm text-light-primary dark:text-dark-primary cursor-pointer"
                    >
                      Generate
                    </button>
                    <button
                      type="button"
                      onClick={() => setInvShowPassword((prev) => !prev)}
                      className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant cursor-pointer"
                    >
                      {invShowPassword ? 'Hide' : 'Show'}
                    </button>
                  </div>
                </div>
                <input
                  id="invite-password"
                  type={invShowPassword ? 'text' : 'password'}
                  value={invPassword}
                  onChange={(e) => setInvPassword(e.target.value)}
                  placeholder="Leave blank to create an email setup link"
                  className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-mono text-mono-sm"
                />
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Set a password now (min 4 chars) or leave blank to get a password setup link right after inviting.
                </span>
              </div>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Role
                </span>
                <select
                  value={invRole}
                  onChange={(e) => setInvRole(e.target.value as UserRole)}
                  className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-body text-body-md"
                >
                  <option value="MERCHANT">MERCHANT</option>
                  <option value="STAFF">STAFF</option>
                  <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                </select>
              </label>

              {invRole !== 'SUPER_ADMIN' && (
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Tenant Store
                  </span>
                  <select
                    value={invStore}
                    onChange={(e) => setInvStore(e.target.value)}
                    className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-body text-body-md"
                  >
                    {tenants.map((t) => (
                      <option key={t.id} value={t.name}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <div className="flex justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant">
                <button
                  type="button"
                  onClick={() => setInviteOpen(false)}
                  className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md cursor-pointer"
                >
                  Send Invite
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Login Credentials (Mobile & Password) / Share Invite Link Modal */}
      {passwordTargetUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-gutter-md">
          <div
            role="dialog"
            aria-label="Edit Login Credentials"
            className="w-full max-w-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md shadow-xl"
          >
            <header className="flex items-center justify-between">
              <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                Edit Login Credentials
              </h3>
              <button
                type="button"
                onClick={() => setPasswordTargetUser(null)}
                aria-label="Close modal"
                className="text-light-on-surface-variant dark:text-dark-on-surface-variant cursor-pointer"
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  close
                </span>
              </button>
            </header>

            <div className="p-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-0.5">
              <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                {passwordTargetUser.name} ({passwordTargetUser.role})
              </span>
              <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {passwordTargetUser.email}
              </span>
            </div>

            {getInviteLink(passwordTargetUser) && (
              <div className="p-gutter-sm rounded bg-light-primary-container/40 dark:bg-dark-primary-container/30 border border-light-primary/30 dark:border-dark-primary/30 flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  Option 1: Send One-Time Password Setup Link
                </span>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Share this link with {passwordTargetUser.email} so they can choose their own password on the login page:
                </p>
                <div className="flex items-center gap-gutter-xs">
                  <input
                    type="text"
                    readOnly
                    value={getInviteLink(passwordTargetUser) || ''}
                    className="flex-1 px-gutter-sm py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-mono text-mono-sm"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      copyToClipboard(getInviteLink(passwordTargetUser) || '', 'Invite setup link')
                    }
                    className="px-gutter-sm py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md whitespace-nowrap cursor-pointer"
                  >
                    Copy Link
                  </button>
                </div>
              </div>
            )}

            {passwordError && (
              <div
                role="alert"
                className="p-gutter-sm rounded bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-label text-label-md"
              >
                {passwordError}
              </div>
            )}

            <form onSubmit={handleSavePassword} className="flex flex-col gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Mobile Number (Optional — enables mobile sign-in)
                </span>
                <input
                  type="tel"
                  value={editUserPhone}
                  onChange={(e) => setEditUserPhone(e.target.value)}
                  placeholder="+974 5555 0101"
                  className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-mono text-mono-sm"
                />
              </label>

              <div className="flex flex-col gap-gutter-xs">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <label htmlFor="user-new-password" className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {getInviteLink(passwordTargetUser)
                      ? 'Option 2: Set Password Directly'
                      : 'New Password (leave blank to keep current)'}
                  </label>
                  <div className="flex items-center gap-gutter-sm">
                    <button
                      type="button"
                      onClick={() => {
                        setNewPassword(createRandomPassword());
                        setShowNewPassword(true);
                      }}
                      className="font-label text-label-sm text-light-primary dark:text-dark-primary cursor-pointer"
                    >
                      Generate
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((prev) => !prev)}
                      className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant cursor-pointer"
                    >
                      {showNewPassword ? 'Hide' : 'Show'}
                    </button>
                  </div>
                </div>
                <input
                  id="user-new-password"
                  type={showNewPassword ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimum 4 characters"
                  className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-mono text-mono-sm"
                />
              </div>

              <div className="flex justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant">
                <button
                  type="button"
                  onClick={() => setPasswordTargetUser(null)}
                  className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  className="px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md cursor-pointer"
                >
                  Save Credentials
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Remove User Confirmation Modal */}
      {deleteTargetUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-gutter-md">
          <div
            role="dialog"
            aria-label="Remove User Account"
            className="w-full max-w-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md shadow-xl"
          >
            <header className="flex items-center justify-between">
              <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                Remove User Account
              </h3>
              <button
                type="button"
                onClick={() => setDeleteTargetUser(null)}
                aria-label="Close modal"
                className="text-light-on-surface-variant dark:text-dark-on-surface-variant cursor-pointer"
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  close
                </span>
              </button>
            </header>

            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Are you sure you want to remove <strong>{deleteTargetUser.name}</strong> (
              <span className="font-mono text-mono-sm">{deleteTargetUser.email}</span>) from{' '}
              <strong>{deleteTargetUser.tenantStore}</strong>? They will no longer be able to sign in.
            </p>

            <div className="flex justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant">
              <button
                type="button"
                onClick={() => setDeleteTargetUser(null)}
                className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteUser}
                className="px-gutter-md py-gutter-xs rounded bg-light-error dark:bg-dark-error text-light-on-error dark:text-dark-on-error font-label text-label-md cursor-pointer"
              >
                Remove User
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Remove Customer Confirmation Modal */}
      {deleteTargetCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-gutter-md">
          <div
            role="dialog"
            aria-label="Remove Storefront Customer"
            className="w-full max-w-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md shadow-xl"
          >
            <header className="flex items-center justify-between">
              <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                Remove Storefront Customer
              </h3>
              <button
                type="button"
                onClick={() => setDeleteTargetCustomer(null)}
                aria-label="Close modal"
                className="text-light-on-surface-variant dark:text-dark-on-surface-variant cursor-pointer"
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  close
                </span>
              </button>
            </header>

            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Are you sure you want to remove <strong>{deleteTargetCustomer.name}</strong> (
              <span className="font-mono text-mono-sm">{deleteTargetCustomer.phone}</span>) from{' '}
              <strong>{deleteTargetCustomer.tenantStore}</strong>?
            </p>

            <div className="flex justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant">
              <button
                type="button"
                onClick={() => setDeleteTargetCustomer(null)}
                className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteStoreCustomer(deleteTargetCustomer.id);
                  showToast(`Removed customer ${deleteTargetCustomer.name}`);
                  setDeleteTargetCustomer(null);
                }}
                className="px-gutter-md py-gutter-xs rounded bg-light-error dark:bg-dark-error text-light-on-error dark:text-dark-on-error font-label text-label-md cursor-pointer"
              >
                Remove Customer
              </button>
            </div>
          </div>
        </div>
      )}
    </SidebarShell>
  );
}
