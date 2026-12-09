import { useEffect, useMemo, useState } from 'react';
import { SidebarShell } from '../components/SidebarShell';
import { useAppState } from '../context/AppStateContext';
import type {
  DomainConnectionStatus,
  SubscriptionPlan,
  Tenant,
  TenantStatus,
} from '../types';
import {
  buildDnsInstructions,
  isValidHostname,
  normalizeDomainInput,
} from '../utils/customDomain';
import { buildFreshHandoverEnvText } from '../utils/freshStoreConfig';

export function SuperAdminPortal() {
  const {
    tenants,
    addTenant,
    updateTenant,
    toggleTenantStatus,
    deleteTenant,
    switchStoreWorkspace,
    restoreDailyEssentialsStore,
    isFreshStoreMode,
    systemSettings,
    plans,
    addPlan,
    updatePlan,
    storeCustomers,
    storeOrdersByKey,
    showToast,
  } = useAppState();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | TenantStatus>('ALL');
  const [deleteTargetTenant, setDeleteTargetTenant] = useState<Tenant | null>(null);

  // Fresh Store Customer Handover (.env) Modal
  const [handoverTenant, setHandoverTenant] = useState<Tenant | null>(null);
  const [hoStoreName, setHoStoreName] = useState('');
  const [hoCustomDomain, setHoCustomDomain] = useState('');
  const [hoWhatsapp, setHoWhatsapp] = useState('+974 5000 1234');
  const [hoCurrency, setHoCurrency] = useState('QAR');
  const [hoAdminName, setHoAdminName] = useState('');
  const [hoAdminEmail, setHoAdminEmail] = useState('');
  const [hoAdminPassword, setHoAdminPassword] = useState('ChangeMe123!');
  const [copiedHandover, setCopiedHandover] = useState(false);

  // Tenant Add / Configure Modal
  const [tenantModalOpen, setTenantModalOpen] = useState(false);
  const [editingTenant, setEditingTenant] = useState<Tenant | null>(null);
  const [tenName, setTenName] = useState('');
  const [tenSubdomain, setTenSubdomain] = useState('');
  const [tenCustomDomain, setTenCustomDomain] = useState('');
  const [tenCustomDomainStatus, setTenCustomDomainStatus] =
    useState<DomainConnectionStatus>('NOT_CONFIGURED');
  const [isVerifyingTenantDomain, setIsVerifyingTenantDomain] = useState(false);
  const [tenantDomainNote, setTenantDomainNote] = useState<string | null>(null);
  const [edgeInfo, setEdgeInfo] = useState<{ edgeHost: string; edgeIps: string[] }>({
    edgeHost: '',
    edgeIps: [],
  });
  const [tenPlan, setTenPlan] = useState('Pro');
  const [openStoreAfterCreate, setOpenStoreAfterCreate] = useState(true);

  useEffect(() => {
    if (!tenantModalOpen) return;
    let cancelled = false;
    const targetParam = encodeURIComponent(systemSettings.cnameTarget || '');
    fetch(`/api/domains/edge-info?cnameTarget=${targetParam}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { edgeHost?: string; edgeIps?: string[] } | null) => {
        if (!cancelled && data) {
          setEdgeInfo({
            edgeHost: data.edgeHost || '',
            edgeIps: Array.isArray(data.edgeIps) ? data.edgeIps : [],
          });
        }
      })
      .catch(() => {
        // ignore transient errors
      });
    return () => {
      cancelled = true;
    };
  }, [tenantModalOpen, systemSettings.cnameTarget]);

  // Plan Create / Edit Modal
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<SubscriptionPlan | null>(null);
  const [planName, setPlanName] = useState('');
  const [planPrice, setPlanPrice] = useState(49);
  const [planMaxProducts, setPlanMaxProducts] = useState('1,500');
  const [planMaxStaff, setPlanMaxStaff] = useState('10');
  const [planCustomDomain, setPlanCustomDomain] = useState(true);
  const [planAiWriter, setPlanAiWriter] = useState('Enabled');

  const filteredTenants = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tenants.filter((t) => {
      const matchesQuery =
        !q ||
        t.name.toLowerCase().includes(q) ||
        t.subdomain.toLowerCase().includes(q) ||
        t.customDomain.toLowerCase().includes(q);
      const matchesStatus = statusFilter === 'ALL' || t.status === statusFilter;
      return matchesQuery && matchesStatus;
    });
  }, [tenants, searchQuery, statusFilter]);

  const activeCount = tenants.filter((t) => t.status === 'ACTIVE').length;
  const suspendedCount = tenants.filter((t) => t.status === 'SUSPENDED').length;

  const toTenantSlugKey = (name: string) =>
    name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '')
      .slice(0, 28) || 'newstore';

  const getTenantOrderCount = (tenant: Tenant) =>
    storeOrdersByKey[toTenantSlugKey(tenant.name)]?.length ?? 0;

  const totalLiveOrders = useMemo(
    () =>
      tenants.reduce((sum, t) => sum + (storeOrdersByKey[toTenantSlugKey(t.name)]?.length ?? 0), 0),
    [tenants, storeOrdersByKey],
  );

  const liveMonthlyRevenue = useMemo(
    () =>
      tenants
        .filter((t) => t.status === 'ACTIVE')
        .reduce((sum, t) => {
          const matchedPlan = plans.find(
            (p) => p.name.toLowerCase() === t.plan.toLowerCase(),
          );
          return sum + (matchedPlan?.monthlyPrice ?? 0);
        }, 0),
    [tenants, plans],
  );

  const openAddTenant = () => {
    setEditingTenant(null);
    setTenName('');
    setTenSubdomain('');
    setTenCustomDomain('');
    setTenCustomDomainStatus('NOT_CONFIGURED');
    setTenantDomainNote(null);
    setTenPlan('Pro');
    setOpenStoreAfterCreate(true);
    setTenantModalOpen(true);
  };

  const openConfigureTenant = (tenant: Tenant) => {
    const cleanDomain = tenant.customDomain === '—' ? '' : tenant.customDomain;
    setEditingTenant(tenant);
    setTenName(tenant.name);
    setTenSubdomain(tenant.subdomain);
    setTenCustomDomain(cleanDomain);
    setTenCustomDomainStatus(
      tenant.customDomainStatus || (cleanDomain ? 'PENDING_DNS' : 'NOT_CONFIGURED'),
    );
    setTenantDomainNote(null);
    setTenPlan(tenant.plan);
    setTenantModalOpen(true);
  };

  const handleVerifyTenantCustomDomain = async () => {
    const normalized = normalizeDomainInput(tenCustomDomain);
    if (!isValidHostname(normalized)) {
      setTenantDomainNote('Enter a valid hostname (e.g., shop.cedarfresh.com).');
      return;
    }
    setTenCustomDomain(normalized);
    setIsVerifyingTenantDomain(true);
    setTenantDomainNote(null);
    const targetCname = normalizeDomainInput(systemSettings.cnameTarget) || 'cname.grocerflow.app';
    let nextStatus: DomainConnectionStatus = 'PENDING_DNS';
    let note = `${normalized} bound — point DNS CNAME/ALIAS to ${targetCname}.`;
    try {
      const resp = await fetch('/api/domains/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ domain: normalized, cnameTarget: targetCname }),
      });
      const data = (await resp.json()) as {
        status?: DomainConnectionStatus;
        targetHost?: string;
        edgeIps?: string[];
        message?: string;
      };
      if (resp.ok && data.status) {
        nextStatus = data.status;
        if (data.message) note = data.message;
        if (data.targetHost || (Array.isArray(data.edgeIps) && data.edgeIps.length > 0)) {
          setEdgeInfo((prev) => ({
            edgeHost: data.targetHost || prev.edgeHost,
            edgeIps: Array.isArray(data.edgeIps) && data.edgeIps.length > 0 ? data.edgeIps : prev.edgeIps,
          }));
        }
      }
    } catch {
      // Keep bound in PENDING_DNS if verification endpoint is temporarily unavailable
    } finally {
      setIsVerifyingTenantDomain(false);
    }
    setTenCustomDomainStatus(nextStatus);
    setTenantDomainNote(note);
    showToast(
      nextStatus === 'CONNECTED'
        ? `${normalized} verified & connected!`
        : `${normalized} bound — awaiting DNS propagation`,
    );
  };

  const handleSaveTenant = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenName.trim()) return;
    const cleanName = tenName.trim();
    const slug = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '');
    const normalizedCustom = normalizeDomainInput(tenCustomDomain);
    const resolvedCustomDomain = normalizedCustom || '—';
    const resolvedDomainStatus: DomainConnectionStatus = !normalizedCustom
      ? 'NOT_CONFIGURED'
      : tenCustomDomainStatus === 'CONNECTED'
        ? 'CONNECTED'
        : 'PENDING_DNS';

    if (editingTenant) {
      updateTenant({
        ...editingTenant,
        name: cleanName,
        subdomain: tenSubdomain.trim() || `${slug}.grocerflow.app`,
        customDomain: resolvedCustomDomain,
        customDomainStatus: resolvedDomainStatus,
        plan: tenPlan,
      });
      showToast(`Updated configuration for ${cleanName}`);
    } else {
      addTenant({
        name: cleanName,
        subdomain: tenSubdomain.trim() || `${slug}.grocerflow.app`,
        customDomain: resolvedCustomDomain,
        customDomainStatus: resolvedDomainStatus,
        plan: tenPlan,
        ordersLabel: '0 orders',
        status: 'ACTIVE',
      });
      if (openStoreAfterCreate) {
        setTenantModalOpen(false);
        switchStoreWorkspace(
          {
            name: cleanName,
            customDomain: resolvedCustomDomain,
          },
          '/merchant',
        );
        showToast(`Provisioned & opened empty store "${cleanName}"`);
        return;
      }
      showToast(`Provisioned new empty tenant store "${cleanName}"`);
    }
    setTenantModalOpen(false);
  };

  const openCreatePlan = () => {
    setEditingPlan(null);
    setPlanName('');
    setPlanPrice(79);
    setPlanMaxProducts('3,000');
    setPlanMaxStaff('25');
    setPlanCustomDomain(true);
    setPlanAiWriter('Enabled');
    setPlanModalOpen(true);
  };

  const openEditPlan = (plan: SubscriptionPlan) => {
    setEditingPlan(plan);
    setPlanName(plan.name);
    setPlanPrice(plan.monthlyPrice);
    setPlanMaxProducts(plan.maxProducts);
    setPlanMaxStaff(plan.maxStaff);
    setPlanCustomDomain(plan.customDomainEnabled);
    setPlanAiWriter(plan.aiWriterTier);
    setPlanModalOpen(true);
  };

  const handleSavePlan = (e: React.FormEvent) => {
    e.preventDefault();
    if (!planName.trim()) return;
    if (editingPlan) {
      updatePlan({
        ...editingPlan,
        name: planName.trim(),
        monthlyPrice: Number(planPrice) || 0,
        maxProducts: planMaxProducts.trim(),
        maxStaff: planMaxStaff.trim(),
        customDomainEnabled: planCustomDomain,
        aiWriterTier: planAiWriter,
      });
      showToast(`Updated ${planName.trim()} plan`);
    } else {
      addPlan({
        name: planName.trim(),
        slug: planName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        monthlyPrice: Number(planPrice) || 0,
        maxProducts: planMaxProducts.trim(),
        maxStaff: planMaxStaff.trim(),
        customDomainEnabled: planCustomDomain,
        aiWriterTier: planAiWriter,
        activeStores: 0,
      });
      showToast(`Created ${planName.trim()} plan`);
    }
    setPlanModalOpen(false);
  };

  const handleConfirmDeleteTenant = () => {
    if (!deleteTargetTenant) return;
    const res = deleteTenant(deleteTargetTenant.id);
    if (!res.ok) {
      showToast(res.error || 'Could not remove tenant.');
    } else {
      showToast(`Removed tenant store "${deleteTargetTenant.name}"`);
    }
    setDeleteTargetTenant(null);
  };

  const openHandoverModal = (tenant: Tenant) => {
    const cleanDomain = tenant.customDomain && tenant.customDomain !== '—' ? tenant.customDomain : '';
    const slug = tenant.name.toLowerCase().replace(/[^a-z0-9]+/g, '') || 'store';
    const host = cleanDomain ? cleanDomain.replace(/^www\./, '') : `${slug}.com`;
    setHandoverTenant(tenant);
    setHoStoreName(tenant.name);
    setHoCustomDomain(cleanDomain || tenant.subdomain);
    setHoWhatsapp('+974 5000 1234');
    setHoCurrency('QAR');
    setHoAdminName(`${tenant.name} Owner`);
    setHoAdminEmail(`admin@${host}`);
    setHoAdminPassword('ChangeMe123!');
    setCopiedHandover(false);
  };

  const handoverEnvText = handoverTenant
    ? buildFreshHandoverEnvText({
        storeName: hoStoreName,
        customDomain: hoCustomDomain,
        whatsappNumber: hoWhatsapp,
        currencyCode: hoCurrency,
        adminName: hoAdminName,
        adminEmail: hoAdminEmail,
        adminPassword: hoAdminPassword,
      })
    : '';

  const handleCopyHandoverEnv = async () => {
    if (!handoverEnvText) return;
    try {
      await navigator.clipboard.writeText(handoverEnvText);
      setCopiedHandover(true);
      showToast(`Copied fresh .env handover config for ${hoStoreName}`);
      window.setTimeout(() => setCopiedHandover(false), 2500);
    } catch {
      showToast('Copy failed — please copy manually from the box below.');
    }
  };

  return (
    <SidebarShell
      shell="admin"
      title="Super Admin Portal"
      subtitle="Global SaaS tenants, subscription tiers & white-label configuration"
    >
      <main className="flex-1 p-page-margin pb-24 flex flex-col gap-section max-w-7xl w-full mx-auto">
        {/* 4-Column Platform KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md items-stretch">
          <article className="h-full bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
            <header className="flex items-center justify-between gap-gutter-sm">
              <h2 className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Active Tenant Stores
              </h2>
              <span
                className="material-symbols-outlined text-light-primary dark:text-dark-primary text-title-lg"
                aria-hidden="true"
              >
                store
              </span>
            </header>
            <div className="flex items-center justify-between gap-gutter-sm">
              <p className="font-headline text-headline-lg tabular-nums text-light-on-surface dark:text-dark-on-surface">
                {activeCount}
              </p>
              <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                {suspendedCount} suspended
              </span>
            </div>
          </article>

          <article className="h-full bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
            <header className="flex items-center justify-between gap-gutter-sm">
              <h2 className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Monthly Revenue
              </h2>
              <span
                className="material-symbols-outlined text-light-primary dark:text-dark-primary text-title-lg"
                aria-hidden="true"
              >
                payments
              </span>
            </header>
            <div className="flex items-center justify-between gap-gutter-sm">
              <p className="font-headline text-headline-lg tabular-nums text-light-on-surface dark:text-dark-on-surface">
                ${liveMonthlyRevenue.toLocaleString()}
              </p>
              <span className="font-label text-label-md text-success tabular-nums">
                {activeCount} active {activeCount === 1 ? 'plan' : 'plans'}
              </span>
            </div>
          </article>

          <article className="h-full bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
            <header className="flex items-center justify-between gap-gutter-sm">
              <h2 className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Storefront Orders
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
                {totalLiveOrders.toLocaleString()}
              </p>
              <span className="font-label text-label-md text-success tabular-nums">
                {storeCustomers.length} {storeCustomers.length === 1 ? 'customer' : 'customers'}
              </span>
            </div>
          </article>

          <article className="h-full bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
            <header className="flex items-center justify-between gap-gutter-sm">
              <h2 className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Subscription Plans
              </h2>
              <span
                className="material-symbols-outlined text-light-primary dark:text-dark-primary text-title-lg"
                aria-hidden="true"
              >
                workspace_premium
              </span>
            </header>
            <div className="flex items-center justify-between gap-gutter-sm">
              <p className="font-headline text-headline-lg tabular-nums text-light-on-surface dark:text-dark-on-surface">
                {plans.length}
              </p>
              <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {plans.map((p) => p.name).join(', ')}
              </span>
            </div>
          </article>
        </div>

        {/* Stores & Companies Manager */}
        <section className="flex flex-col gap-gutter-md">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-gutter-md">
            <div>
              <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                Stores &amp; Companies Manager
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Activate, suspend, or configure multi-tenant grocery storefronts.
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
                  placeholder="Search store or slug..."
                  className="pl-10 pr-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface font-body text-body-md focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary"
                />
              </div>

              <div
                className="inline-flex rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container p-gutter-xs gap-gutter-xs"
                role="group"
                aria-label="Filter stores by status"
              >
                {(['ALL', 'ACTIVE', 'SUSPENDED'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-gutter-sm py-gutter-xs rounded-sm font-label text-label-md transition-colors duration-state-change whitespace-nowrap shrink-0 ${
                      statusFilter === st
                        ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                    }`}
                  >
                    {st === 'ALL' ? 'All' : st === 'ACTIVE' ? 'Active' : 'Suspended'}
                  </button>
                ))}
              </div>

              {!isFreshStoreMode && (
                <button
                  type="button"
                  onClick={() => restoreDailyEssentialsStore()}
                  className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high font-label text-label-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-title-md text-light-primary dark:text-dark-primary" aria-hidden="true">
                    restart_alt
                  </span>
                  <span>Restore Daily Essentials</span>
                </button>
              )}

              <button
                type="button"
                onClick={openAddTenant}
                className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary transition-colors duration-state-change whitespace-nowrap shrink-0"
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  add
                </span>
                <span className="font-label text-label-lg">Add Tenant</span>
              </button>
            </div>
          </div>

          <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low dark:bg-dark-surface-container border-b border-light-outline-variant dark:border-dark-outline-variant">
                <tr>
                  <th scope="col" className="px-gutter-md py-gutter-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <span className="font-label text-label-md">Store &amp; Subdomain</span>
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <span className="font-label text-label-md">Custom Domain</span>
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <span className="font-label text-label-md">Plan</span>
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <span className="font-label text-label-md">Orders</span>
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
                {filteredTenants.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-gutter-md py-gutter-xl text-center font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant"
                    >
                      No tenant stores found. Click Add Tenant to create a store.
                    </td>
                  </tr>
                ) : (
                  filteredTenants.map((tenant) => {
                    const isActive = tenant.status === 'ACTIVE';
                    return (
                      <tr
                        key={tenant.id}
                        className="hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container transition-colors duration-state-change"
                      >
                        <td className="px-gutter-md py-gutter-md">
                          <div className="flex flex-col">
                            <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                              {tenant.name}
                            </span>
                            <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              {tenant.subdomain}
                            </span>
                          </div>
                        </td>
                        <td className="px-gutter-md py-gutter-md">
                          <div className="flex flex-col gap-1">
                            <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              {tenant.customDomain}
                            </span>
                            {tenant.customDomain && tenant.customDomain !== '—' && (
                              <span
                                className={`inline-flex w-fit items-center gap-1 px-1.5 py-0.5 rounded font-label text-[11px] ${
                                  tenant.customDomainStatus === 'CONNECTED'
                                    ? 'bg-success-container text-on-success-container'
                                    : 'bg-warning-container text-on-warning-container'
                                }`}
                              >
                                {tenant.customDomainStatus === 'CONNECTED'
                                  ? 'DNS Connected'
                                  : 'Pending DNS'}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-gutter-md py-gutter-md">
                          <span
                            className={`font-label text-label-md px-gutter-sm py-gutter-xs rounded ${
                              tenant.plan === 'Starter'
                                ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant'
                                : 'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container'
                            }`}
                          >
                            {tenant.plan}
                          </span>
                        </td>
                        <td className="px-gutter-md py-gutter-md">
                          <span className="font-body text-body-md tabular-nums text-light-on-surface dark:text-dark-on-surface">
                            {(() => {
                              const count = getTenantOrderCount(tenant);
                              return `${count} ${count === 1 ? 'order' : 'orders'}`;
                            })()}
                          </span>
                        </td>
                        <td className="px-gutter-md py-gutter-md">
                          <span
                            role="status"
                            className={`inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full ${
                              isActive
                                ? 'bg-success-container text-on-success-container'
                                : 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container'
                            }`}
                          >
                            <span className="font-label text-label-md">{tenant.status}</span>
                          </span>
                        </td>
                        <td className="px-gutter-md py-gutter-md text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-gutter-xs">
                            <button
                              type="button"
                              onClick={() => {
                                switchStoreWorkspace(
                                  { name: tenant.name, customDomain: tenant.customDomain },
                                  '/merchant',
                                );
                                showToast(`Switched workspace to ${tenant.name}`);
                              }}
                              className="px-gutter-sm py-gutter-xs rounded bg-light-primary/10 dark:bg-dark-primary/15 border border-light-primary/40 dark:border-dark-primary/40 text-light-primary dark:text-dark-primary hover:bg-light-primary/20 font-label text-label-md transition-colors duration-state-change cursor-pointer"
                            >
                              Open Store
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                toggleTenantStatus(tenant.id);
                                showToast(isActive ? `Suspended ${tenant.name}` : `Activated ${tenant.name}`);
                              }}
                              className={`px-gutter-sm py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md transition-colors duration-state-change cursor-pointer ${
                                isActive
                                  ? 'text-warning hover:bg-warning-container'
                                  : 'text-success hover:bg-success-container'
                              }`}
                            >
                              {isActive ? 'Suspend' : 'Activate'}
                            </button>
                            <button
                              type="button"
                              onClick={() => openHandoverModal(tenant)}
                              className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high font-label text-label-md transition-colors duration-state-change cursor-pointer"
                            >
                              Handover (.env)
                            </button>
                            <button
                              type="button"
                              onClick={() => openConfigureTenant(tenant)}
                              className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high font-label text-label-md transition-colors duration-state-change cursor-pointer"
                            >
                              Configure
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTargetTenant(tenant)}
                              className="px-gutter-sm py-gutter-xs rounded border border-light-error/40 dark:border-dark-error/40 text-light-error dark:text-dark-error hover:bg-light-error-container dark:hover:bg-dark-error-container font-label text-label-md transition-colors duration-state-change cursor-pointer"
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

        {/* Subscription Plans & Feature Gating */}
        <section className="flex flex-col gap-gutter-lg">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
            <div>
              <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                Subscription Plans
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Configure SaaS tiers, product and staff quotas, and custom domain eligibility.
              </p>
            </div>
            <button
              type="button"
              onClick={openCreatePlan}
              className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary transition-colors duration-state-change whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                add
              </span>
              <span className="font-label text-label-lg">Create Plan</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md items-stretch">
            {plans.map((plan) => (
              <article
                key={plan.id}
                className={`h-full bg-light-surface-container-lowest dark:bg-dark-surface-container-low rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md ${
                  plan.featured
                    ? 'border border-light-primary dark:border-dark-primary'
                    : 'border border-light-outline-variant dark:border-dark-outline-variant'
                }`}
              >
                <header className="flex items-start justify-between gap-gutter-sm">
                  <div>
                    <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                      {plan.name}
                    </h3>
                    <p className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      slug: {plan.slug}
                    </p>
                  </div>
                  <span className="font-headline text-title-lg tabular-nums text-light-primary dark:text-dark-primary">
                    ${plan.monthlyPrice}/mo
                  </span>
                </header>

                <div className="flex flex-col gap-gutter-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <p className="font-body text-body-md tabular-nums">Max Products: {plan.maxProducts}</p>
                  <p className="font-body text-body-md tabular-nums">Max Staff Accounts: {plan.maxStaff}</p>
                  <p className="font-body text-body-md">
                    Custom Domain: {plan.customDomainEnabled ? 'Enabled' : 'Disabled'}
                  </p>
                  <p
                    className={`font-body text-body-md ${
                      plan.aiWriterTier !== 'Disabled'
                        ? 'text-light-primary dark:text-dark-primary'
                        : ''
                    }`}
                  >
                    Built-In AI Writer: {plan.aiWriterTier}
                  </p>
                  <p className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                    {(() => {
                      const count = tenants.filter(
                        (t) =>
                          t.status === 'ACTIVE' &&
                          t.plan.toLowerCase() === plan.name.toLowerCase(),
                      ).length;
                      return `${count} active ${count === 1 ? 'store' : 'stores'}`;
                    })()}
                  </p>
                </div>

                <footer className="pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-end">
                  <button
                    type="button"
                    onClick={() => openEditPlan(plan)}
                    className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high font-label text-label-lg transition-colors duration-state-change"
                  >
                    Edit Plan
                  </button>
                </footer>
              </article>
            ))}
          </div>
        </section>
      </main>

      {/* Tenant Modal */}
      {tenantModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-gutter-md">
          <div
            role="dialog"
            aria-label={editingTenant ? 'Configure Tenant' : 'Add Tenant'}
            className="w-full max-w-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md shadow-xl"
          >
            <header className="flex items-center justify-between">
              <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                {editingTenant ? `Configure ${editingTenant.name}` : 'Provision New Tenant Store'}
              </h3>
              <button
                type="button"
                onClick={() => setTenantModalOpen(false)}
                aria-label="Close modal"
                className="text-light-on-surface-variant dark:text-dark-on-surface-variant"
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  close
                </span>
              </button>
            </header>
            <form onSubmit={handleSaveTenant} className="flex flex-col gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Store Name
                </span>
                <input
                  required
                  type="text"
                  value={tenName}
                  onChange={(e) => setTenName(e.target.value)}
                  placeholder="Your Store Name"
                  className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-body text-body-md"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Subdomain
                </span>
                <input
                  type="text"
                  value={tenSubdomain}
                  onChange={(e) => setTenSubdomain(e.target.value)}
                  placeholder="yourstore.grocerflow.app"
                  className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-mono text-mono-sm"
                />
              </label>
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Custom Domain (Any Domain / Subdomain)
                </span>
                <div className="flex gap-gutter-xs">
                  <input
                    type="text"
                    value={tenCustomDomain}
                    onChange={(e) => {
                      setTenCustomDomain(e.target.value);
                      setTenCustomDomainStatus(
                        normalizeDomainInput(e.target.value) ? 'PENDING_DNS' : 'NOT_CONFIGURED',
                      );
                      setTenantDomainNote(null);
                    }}
                    placeholder="shop.yourstore.com"
                    className="flex-1 min-w-0 px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-mono text-mono-sm"
                  />
                  <button
                    type="button"
                    disabled={isVerifyingTenantDomain || !tenCustomDomain.trim()}
                    onClick={() => void handleVerifyTenantCustomDomain()}
                    className="px-gutter-sm py-gutter-sm rounded border border-light-primary/40 dark:border-dark-primary/40 bg-light-primary/10 dark:bg-dark-primary/15 text-light-primary dark:text-dark-primary font-label text-label-md hover:bg-light-primary/20 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                  >
                    {isVerifyingTenantDomain ? 'Checking...' : 'Auto-Connect'}
                  </button>
                </div>
                {tenantDomainNote && (
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {tenantDomainNote}
                  </p>
                )}
                {isValidHostname(normalizeDomainInput(tenCustomDomain)) && (
                  <div className="px-gutter-sm py-1.5 rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/60 text-[11px] font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {(() => {
                      const rec = buildDnsInstructions(
                        normalizeDomainInput(tenCustomDomain),
                        edgeInfo.edgeHost || systemSettings.cnameTarget,
                        undefined,
                        edgeInfo.edgeIps[0],
                      )[0];
                      return rec
                        ? `Set ${rec.type} (${rec.host}) -> ${rec.value} (TTL ${rec.ttl}) • Status: ${tenCustomDomainStatus}`
                        : null;
                    })()}
                  </div>
                )}
              </div>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Subscription Plan
                </span>
                <select
                  value={tenPlan}
                  onChange={(e) => setTenPlan(e.target.value)}
                  className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-body text-body-md"
                >
                  {plans.map((p) => (
                    <option key={p.id} value={p.name}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              {!editingTenant && (
                <label className="flex items-center justify-between gap-gutter-md cursor-pointer p-gutter-sm rounded border border-light-outline-variant/60 dark:border-dark-outline-variant/60 bg-light-surface-container-low dark:bg-dark-surface-container">
                  <span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                    Open empty store workspace immediately
                  </span>
                  <input
                    type="checkbox"
                    checked={openStoreAfterCreate}
                    onChange={(e) => setOpenStoreAfterCreate(e.target.checked)}
                    className="rounded border-light-outline-variant dark:border-dark-outline-variant text-light-primary dark:text-dark-primary"
                  />
                </label>
              )}
              <div className="flex justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant">
                <button
                  type="button"
                  onClick={() => setTenantModalOpen(false)}
                  className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md"
                >
                  {editingTenant ? 'Save Configuration' : 'Provision Store'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Plan Modal */}
      {planModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-gutter-md">
          <div
            role="dialog"
            aria-label={editingPlan ? 'Edit Plan' : 'Create Plan'}
            className="w-full max-w-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md shadow-xl"
          >
            <header className="flex items-center justify-between">
              <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                {editingPlan ? `Edit ${editingPlan.name} Plan` : 'Create Subscription Plan'}
              </h3>
              <button
                type="button"
                onClick={() => setPlanModalOpen(false)}
                aria-label="Close modal"
                className="text-light-on-surface-variant dark:text-dark-on-surface-variant"
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  close
                </span>
              </button>
            </header>
            <form onSubmit={handleSavePlan} className="flex flex-col gap-gutter-md">
              <div className="grid grid-cols-2 gap-gutter-md">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Plan Name
                  </span>
                  <input
                    required
                    type="text"
                    value={planName}
                    onChange={(e) => setPlanName(e.target.value)}
                    className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-body text-body-md"
                  />
                </label>
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Monthly Price ($)
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={planPrice}
                    onChange={(e) => setPlanPrice(Number(e.target.value))}
                    className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-body text-body-md tabular-nums"
                  />
                </label>
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Max Products
                  </span>
                  <input
                    type="text"
                    value={planMaxProducts}
                    onChange={(e) => setPlanMaxProducts(e.target.value)}
                    className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-body text-body-md"
                  />
                </label>
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Max Staff
                  </span>
                  <input
                    type="text"
                    value={planMaxStaff}
                    onChange={(e) => setPlanMaxStaff(e.target.value)}
                    className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-body text-body-md"
                  />
                </label>
              </div>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Built-In AI Writer
                </span>
                <select
                  value={planAiWriter}
                  onChange={(e) => setPlanAiWriter(e.target.value)}
                  className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-body text-body-md"
                >
                  <option value="Disabled">Disabled</option>
                  <option value="Enabled">Enabled</option>
                  <option value="Unlimited">Unlimited</option>
                </select>
              </label>
              <label className="flex items-center justify-between gap-gutter-md cursor-pointer">
                <span className="font-body text-body-md">Custom Domain Eligibility</span>
                <input
                  type="checkbox"
                  checked={planCustomDomain}
                  onChange={(e) => setPlanCustomDomain(e.target.checked)}
                  className="rounded border-light-outline-variant dark:border-dark-outline-variant text-light-primary dark:text-dark-primary"
                />
              </label>
              <div className="flex justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant">
                <button
                  type="button"
                  onClick={() => setPlanModalOpen(false)}
                  className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md"
                >
                  Save Plan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Remove Tenant Confirmation Modal */}
      {deleteTargetTenant && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-gutter-md">
          <div
            role="dialog"
            aria-label="Remove Tenant Store"
            className="w-full max-w-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md shadow-xl"
          >
            <header className="flex items-center justify-between">
              <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                Remove Tenant Store
              </h3>
              <button
                type="button"
                onClick={() => setDeleteTargetTenant(null)}
                aria-label="Close modal"
                className="text-light-on-surface-variant dark:text-dark-on-surface-variant cursor-pointer"
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  close
                </span>
              </button>
            </header>

            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Are you sure you want to remove <strong>{deleteTargetTenant.name}</strong> (
              <span className="font-mono text-mono-sm">{deleteTargetTenant.subdomain}</span>)? This deletes the tenant record and its saved workspace catalog and orders.
            </p>

            <div className="flex justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant">
              <button
                type="button"
                onClick={() => setDeleteTargetTenant(null)}
                className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteTenant}
                className="px-gutter-md py-gutter-xs rounded bg-light-error dark:bg-dark-error text-light-on-error dark:text-dark-on-error font-label text-label-md cursor-pointer"
              >
                Remove Tenant
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fresh Store Customer Handover Modal */}
      {handoverTenant && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-gutter-md overflow-y-auto">
          <div
            role="dialog"
            aria-label="Fresh Store Customer Handover"
            className="w-full max-w-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md shadow-xl my-auto"
          >
            <header className="flex items-center justify-between gap-gutter-md">
              <div>
                <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  Fresh Store Handover (.env) — {handoverTenant.name}
                </h3>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Deploy a clean, zero-demo instance for your customer on their domain with all 3 portals ready.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHandoverTenant(null)}
                aria-label="Close modal"
                className="text-light-on-surface-variant dark:text-dark-on-surface-variant cursor-pointer"
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  close
                </span>
              </button>
            </header>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Customer Store Name
                </span>
                <input
                  type="text"
                  value={hoStoreName}
                  onChange={(e) => setHoStoreName(e.target.value)}
                  className="px-gutter-sm py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-body text-body-md"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Customer Domain
                </span>
                <input
                  type="text"
                  value={hoCustomDomain}
                  onChange={(e) => setHoCustomDomain(e.target.value)}
                  className="px-gutter-sm py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-mono text-mono-sm"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  WhatsApp Number
                </span>
                <input
                  type="text"
                  value={hoWhatsapp}
                  onChange={(e) => setHoWhatsapp(e.target.value)}
                  className="px-gutter-sm py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-mono text-mono-sm"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Currency Code
                </span>
                <input
                  type="text"
                  value={hoCurrency}
                  onChange={(e) => setHoCurrency(e.target.value)}
                  className="px-gutter-sm py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-mono text-mono-sm"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Customer Owner Email
                </span>
                <input
                  type="email"
                  value={hoAdminEmail}
                  onChange={(e) => setHoAdminEmail(e.target.value)}
                  className="px-gutter-sm py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-mono text-mono-sm"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Initial Admin Password
                </span>
                <input
                  type="text"
                  value={hoAdminPassword}
                  onChange={(e) => setHoAdminPassword(e.target.value)}
                  className="px-gutter-sm py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-mono text-mono-sm"
                />
              </label>
            </div>

            <div className="p-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex flex-col gap-1">
              <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                Handover Portal URLs on {hoCustomDomain || 'customer-domain.com'}
              </span>
              <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                1. Customer Storefront: https://{hoCustomDomain || 'customer-domain.com'}/
              </span>
              <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                2. Merchant &amp; Orders: https://{hoCustomDomain || 'customer-domain.com'}/merchant &amp; /orders
              </span>
              <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                3. Store Admin Portal: https://{hoCustomDomain || 'customer-domain.com'}/admin
              </span>
            </div>

            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  Netlify / Cloud Run Environment Variables (.env)
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyHandoverEnv()}
                  className="px-gutter-sm py-1 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md cursor-pointer"
                >
                  {copiedHandover ? 'Copied!' : 'Copy .env'}
                </button>
              </div>
              <pre className="p-gutter-sm rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-sm overflow-x-auto select-all whitespace-pre-wrap">
                {handoverEnvText}
              </pre>
            </div>

            <div className="flex justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant">
              <button
                type="button"
                onClick={() => setHandoverTenant(null)}
                className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </SidebarShell>
  );
}
