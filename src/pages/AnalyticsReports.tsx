import { useMemo, useState } from 'react';
import { SidebarShell } from '../components/SidebarShell';
import { useAppState } from '../context/AppStateContext';
import type { AnalyticsRange, OrderStatus, PaymentChannel } from '../types';

function toSlugKey(name: string): string {
  return (
    name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '')
      .slice(0, 28) || 'newstore'
  );
}

function parseAmount(raw: string): number {
  return parseFloat(String(raw || '').replace(/[^0-9.]/g, '')) || 0;
}

export function AnalyticsReports() {
  const { storeOrdersByKey, tenants, branding, storeCustomers, showToast } = useAppState();
  const [range, setRange] = useState<AnalyticsRange>('30d');

  const currencyLabel = branding.currencyCode || 'QAR';

  const snapshot = useMemo(() => {
    const allOrders = Object.values(storeOrdersByKey).flat();
    const totalOrders = allOrders.length;
    const totalGmv = allOrders.reduce((sum, o) => sum + parseAmount(o.total), 0);
    const aovNumeric = totalOrders > 0 ? totalGmv / totalOrders : 0;

    const waOrders = allOrders.filter((o) => o.channel === 'WhatsApp');
    const waShare = totalOrders > 0 ? (waOrders.length / totalOrders) * 100 : 0;

    const deliveredCount = allOrders.filter((o) => o.status === 'DELIVERED').length;
    const nonCancelledCount = allOrders.filter((o) => o.status !== 'CANCELLED').length;
    const deliveryRate =
      nonCancelledCount > 0 ? (deliveredCount / nonCancelledCount) * 100 : 0;

    const statuses: { status: OrderStatus; colorClass: string }[] = [
      { status: 'DELIVERED', colorClass: 'bg-light-primary dark:bg-dark-primary' },
      { status: 'OUT_FOR_DELIVERY', colorClass: 'bg-light-secondary dark:bg-dark-secondary' },
      {
        status: 'CONFIRMED',
        colorClass: 'bg-light-primary-container dark:bg-dark-primary-container',
      },
      { status: 'PENDING_WHATSAPP', colorClass: 'bg-warning' },
      { status: 'CANCELLED', colorClass: 'bg-light-error dark:bg-dark-error' },
    ];

    const pipeline = statuses.map(({ status, colorClass }) => {
      const count = allOrders.filter((o) => o.status === status).length;
      const pct = totalOrders > 0 ? (count / totalOrders) * 100 : 0;
      return {
        label: status,
        count: `${count} (${pct.toFixed(1)}%)`,
        pct: `${pct.toFixed(1)}%`,
        widthPct: totalOrders > 0 ? Math.max(count > 0 ? 6 : 0, Math.round(pct)) : 0,
        colorClass,
      };
    });

    const channelDefs: { channel: PaymentChannel; label: string; textColorClass: string }[] = [
      {
        channel: 'WhatsApp',
        label: 'WHATSAPP',
        textColorClass: 'text-light-primary dark:text-dark-primary',
      },
      {
        channel: 'COD',
        label: 'COD',
        textColorClass: 'text-light-secondary dark:text-dark-secondary',
      },
      {
        channel: 'Stripe',
        label: 'STRIPE',
        textColorClass: 'text-light-on-surface-variant dark:text-dark-on-surface-variant',
      },
    ];

    const channels = channelDefs.map(({ channel, label, textColorClass }) => {
      const matching = allOrders.filter((o) => o.channel === channel);
      const pct = totalOrders > 0 ? (matching.length / totalOrders) * 100 : 0;
      const amount = matching.reduce((sum, o) => sum + parseAmount(o.total), 0);
      return {
        label,
        pct: `${pct.toFixed(1)}%`,
        amount: `${currencyLabel} ${amount.toFixed(2)}`,
        textColorClass,
      };
    });

    const topStores = tenants
      .map((tenant) => {
        const key = toSlugKey(tenant.name);
        const tenantOrders = storeOrdersByKey[key] ?? [];
        const gmv = tenantOrders.reduce((sum, o) => sum + parseAmount(o.total), 0);
        return {
          name: tenant.name,
          plan: tenant.plan,
          ordersCount: tenantOrders.length,
          orders: tenantOrders.length.toLocaleString(),
          gmvNumeric: gmv,
          gmv: `${currencyLabel} ${gmv.toFixed(2)}`,
          status: tenant.status,
        };
      })
      .sort((a, b) => b.gmvNumeric - a.gmvNumeric || b.ordersCount - a.ordersCount);

    const confirmedOrBeyond = allOrders.filter(
      (o) =>
        o.channel === 'WhatsApp' &&
        (o.status === 'CONFIRMED' ||
          o.status === 'OUT_FOR_DELIVERY' ||
          o.status === 'DELIVERED'),
    ).length;
    const templateConversion =
      waOrders.length > 0 ? `${((confirmedOrBeyond / waOrders.length) * 100).toFixed(1)}%` : '0.0%';

    return {
      gmv: `${currencyLabel} ${totalGmv.toFixed(2)}`,
      gmvDelta: `${storeCustomers.length} ${storeCustomers.length === 1 ? 'customer' : 'customers'}`,
      aov: `${currencyLabel} ${aovNumeric.toFixed(2)}`,
      aovDelta: `${totalOrders} ${totalOrders === 1 ? 'order' : 'orders'}`,
      whatsappShare: `${waShare.toFixed(1)}%`,
      whatsappOrders: `${waOrders.length} ${waOrders.length === 1 ? 'order' : 'orders'}`,
      deliveryRate: `${deliveryRate.toFixed(1)}%`,
      deliveryDelta: `${deliveredCount} delivered`,
      totalOrdersLabel: `${totalOrders} total`,
      pipeline,
      channels,
      templateConversion,
      topStores,
    };
  }, [storeOrdersByKey, tenants, currencyLabel, storeCustomers.length]);

  const handleExportCsv = () => {
    const rows = [
      ['Store', 'Plan', 'Orders', 'GMV', 'Status'],
      ...snapshot.topStores.map((s) => [s.name, s.plan, s.orders, s.gmv, s.status]),
    ];
    const csvContent = rows.map((r) => r.map((v) => `"${v}"`).join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `grocerflow-analytics-${range}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast(`Exported platform analytics CSV report (${range})`);
  };

  return (
    <SidebarShell
      shell="admin"
      title="Analytics & Reports"
      subtitle="Cross-tenant GMV, WhatsApp checkout funnel & store performance"
    >
      <main className="flex-1 p-page-margin pb-24 flex flex-col gap-section max-w-7xl w-full mx-auto">
        {/* Toolbar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <div
            className="inline-flex rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container p-gutter-xs gap-gutter-xs self-start"
            role="group"
            aria-label="Select reporting window"
          >
            {(
              [
                { id: '7d', label: '7 Days' },
                { id: '30d', label: '30 Days' },
                { id: '90d', label: '90 Days' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setRange(opt.id);
                  showToast(`Updated report range to ${opt.id}`);
                }}
                className={`px-gutter-sm py-gutter-xs rounded-sm font-label text-label-md transition-colors duration-state-change whitespace-nowrap shrink-0 ${
                  range === opt.id
                    ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary transition-colors duration-state-change whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              download
            </span>
            <span className="font-label text-label-lg">Export CSV Report</span>
          </button>
        </div>

        {/* 4-Column Analytics KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md items-stretch">
          <article className="h-full bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
            <header className="flex items-center justify-between gap-gutter-sm">
              <h2 className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Platform GMV
              </h2>
              <span
                className="material-symbols-outlined text-light-primary dark:text-dark-primary text-title-lg"
                aria-hidden="true"
              >
                trending_up
              </span>
            </header>
            <div className="flex items-center justify-between gap-gutter-sm">
              <p className="font-headline text-headline-lg tabular-nums text-light-on-surface dark:text-dark-on-surface">
                {snapshot.gmv}
              </p>
              <span className="font-label text-label-md text-success tabular-nums">
                {snapshot.gmvDelta}
              </span>
            </div>
          </article>

          <article className="h-full bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
            <header className="flex items-center justify-between gap-gutter-sm">
              <h2 className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Avg. Order Value
              </h2>
              <span
                className="material-symbols-outlined text-light-primary dark:text-dark-primary text-title-lg"
                aria-hidden="true"
              >
                receipt_long
              </span>
            </header>
            <div className="flex items-center justify-between gap-gutter-sm">
              <p className="font-headline text-headline-lg tabular-nums text-light-on-surface dark:text-dark-on-surface">
                {snapshot.aov}
              </p>
              <span className="font-label text-label-md text-success tabular-nums">
                {snapshot.aovDelta}
              </span>
            </div>
          </article>

          <article className="h-full bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
            <header className="flex items-center justify-between gap-gutter-sm">
              <h2 className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                WhatsApp Share
              </h2>
              <span
                className="material-symbols-outlined text-light-primary dark:text-dark-primary text-title-lg"
                aria-hidden="true"
              >
                chat
              </span>
            </header>
            <div className="flex items-center justify-between gap-gutter-sm">
              <p className="font-headline text-headline-lg tabular-nums text-light-on-surface dark:text-dark-on-surface">
                {snapshot.whatsappShare}
              </p>
              <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                {snapshot.whatsappOrders}
              </span>
            </div>
          </article>

          <article className="h-full bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
            <header className="flex items-center justify-between gap-gutter-sm">
              <h2 className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Delivery Rate
              </h2>
              <span
                className="material-symbols-outlined text-light-primary dark:text-dark-primary text-title-lg"
                aria-hidden="true"
              >
                local_shipping
              </span>
            </header>
            <div className="flex items-center justify-between gap-gutter-sm">
              <p className="font-headline text-headline-lg tabular-nums text-light-on-surface dark:text-dark-on-surface">
                {snapshot.deliveryRate}
              </p>
              <span className="font-label text-label-md text-success tabular-nums">
                {snapshot.deliveryDelta}
              </span>
            </div>
          </article>
        </div>

        {/* Middle Analytics Row: Order Status Funnel & Payment Channel Mix */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg items-stretch">
          <section className="h-full bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
            <header className="flex items-center justify-between gap-gutter-sm">
              <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                Order Status Pipeline
              </h2>
              <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                {snapshot.totalOrdersLabel}
              </span>
            </header>

            <div className="flex flex-col gap-gutter-md">
              {snapshot.pipeline.map((stage) => (
                <div key={stage.label} className="flex flex-col gap-gutter-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                      {stage.label}
                    </span>
                    <span className="font-body text-body-md tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {stage.count}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high overflow-hidden">
                    <div
                      className={`h-full rounded-full ${stage.colorClass}`}
                      style={{ width: `${stage.widthPct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="h-full bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md">
            <header className="flex items-center justify-between gap-gutter-sm">
              <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                Payment Channel Breakdown
              </h2>
              <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                By order volume
              </span>
            </header>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
              {snapshot.channels.map((ch) => (
                <div
                  key={ch.label}
                  className="p-gutter-md rounded bg-light-surface-container-low dark:bg-dark-surface-container flex flex-col gap-gutter-xs"
                >
                  <span className={`font-mono text-mono-sm ${ch.textColorClass}`}>{ch.label}</span>
                  <p className="font-headline text-headline-md tabular-nums text-light-on-surface dark:text-dark-on-surface">
                    {ch.pct}
                  </p>
                  <span className="font-label text-label-md tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {ch.amount}
                  </span>
                </div>
              ))}
            </div>

            <div className="p-gutter-md rounded border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-gutter-md">
              <div className="flex flex-col">
                <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                  WhatsApp Checkout Template Conversion
                </span>
                <span className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Carts compiled into wa.me dispatch links and confirmed
                </span>
              </div>
              <span className="font-headline text-headline-md tabular-nums text-success">
                {snapshot.templateConversion}
              </span>
            </div>
          </section>
        </div>

        {/* Top Performing Tenant Stores Table */}
        <section className="flex flex-col gap-gutter-md">
          <div>
            <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
              Tenant Store Performance
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Live order volume and Gross Merchandise Volume across active grocery storefronts.
            </p>
          </div>

          <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low dark:bg-dark-surface-container border-b border-light-outline-variant dark:border-dark-outline-variant">
                <tr>
                  <th scope="col" className="px-gutter-md py-gutter-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <span className="font-label text-label-md">Store</span>
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <span className="font-label text-label-md">Plan</span>
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <span className="font-label text-label-md">Orders</span>
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <span className="font-label text-label-md">GMV</span>
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm text-right text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <span className="font-label text-label-md">Status</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                {snapshot.topStores.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-gutter-md py-gutter-xl text-center font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant"
                    >
                      No tenant stores configured yet.
                    </td>
                  </tr>
                ) : (
                  snapshot.topStores.map((store) => (
                    <tr key={store.name}>
                      <td className="px-gutter-md py-gutter-md">
                        <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                          {store.name}
                        </span>
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        <span className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {store.plan}
                        </span>
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        <span className="font-body text-body-md tabular-nums text-light-on-surface dark:text-dark-on-surface">
                          {store.orders}
                        </span>
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        <span className="font-body text-body-md tabular-nums text-light-on-surface dark:text-dark-on-surface">
                          {store.gmv}
                        </span>
                      </td>
                      <td className="px-gutter-md py-gutter-md text-right">
                        <span className="font-label text-label-md tabular-nums text-success">
                          {store.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </SidebarShell>
  );
}
