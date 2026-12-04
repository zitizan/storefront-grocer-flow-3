import { useState } from 'react';
import { SidebarShell } from '../components/SidebarShell';
import { useAppState } from '../context/AppStateContext';

const ALL_CHANNELS = ['WhatsApp', 'COD', 'Stripe', 'PayPal', 'Razorpay', 'Paystack', 'Telegram'];

export function SystemSettings() {
  const { systemSettings, saveSystemSettings, showToast } = useAppState();
  const [form, setForm] = useState(systemSettings);

  const toggleChannel = (channel: string) => {
    setForm((prev) => {
      const exists = prev.enabledChannels.includes(channel);
      return {
        ...prev,
        enabledChannels: exists
          ? prev.enabledChannels.filter((c) => c !== channel)
          : [...prev.enabledChannels, channel],
      };
    });
  };

  return (
    <SidebarShell
      shell="admin"
      title="System Settings"
      subtitle="White-label identity, multi-tenant routing, SMTP, Stripe & runtime controls"
    >
      <main className="flex-1 p-page-margin pb-24 flex flex-col gap-section max-w-7xl w-full mx-auto">
        {/* Page Action Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <div>
            <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
              Global Platform Configuration
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Changes apply across all white-label storefronts and edge middleware routes.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              saveSystemSettings(form);
              showToast('System settings saved');
            }}
            className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary transition-colors duration-state-change whitespace-nowrap shrink-0"
          >
            <span className="font-label text-label-lg">Save System Settings</span>
          </button>
        </div>

        {/* Grouped Settings Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg">
          {/* White-Label Identity */}
          <section className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
            <header className="flex items-center justify-between gap-gutter-sm">
              <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                White-Label Branding
              </h3>
              <span
                className="material-symbols-outlined text-light-primary dark:text-dark-primary text-title-lg"
                aria-hidden="true"
              >
                palette
              </span>
            </header>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Platform Name
                </span>
                <input
                  type="text"
                  value={form.platformName}
                  onChange={(e) => setForm((prev) => ({ ...prev, platformName: e.target.value }))}
                  className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-body text-body-md"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Currency Symbol
                </span>
                <input
                  type="text"
                  value={form.currencySymbol}
                  onChange={(e) => setForm((prev) => ({ ...prev, currencySymbol: e.target.value }))}
                  className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-body text-body-md"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Primary Color Token
                </span>
                <input
                  type="text"
                  value={form.primaryColorHex}
                  onChange={(e) => setForm((prev) => ({ ...prev, primaryColorHex: e.target.value }))}
                  className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-mono text-mono-sm"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Favicon (32×32 PNG/SVG)
                </span>
                <label className="cursor-pointer px-gutter-md py-gutter-sm rounded border border-dashed border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-light-primary dark:hover:border-dark-primary flex items-center justify-between gap-gutter-sm font-mono text-mono-sm">
                  <span className="truncate">{form.faviconFile}</span>
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    upload
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        setForm((prev) => ({ ...prev, faviconFile: f.name }));
                        showToast(`Selected ${f.name}`);
                      }
                    }}
                  />
                </label>
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Light Mode Logo
                </span>
                <label className="cursor-pointer px-gutter-md py-gutter-sm rounded border border-dashed border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-light-primary dark:hover:border-dark-primary flex items-center justify-between gap-gutter-sm font-mono text-mono-sm">
                  <span className="truncate">{form.lightLogoFile}</span>
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    upload
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        setForm((prev) => ({ ...prev, lightLogoFile: f.name }));
                        showToast(`Selected ${f.name}`);
                      }
                    }}
                  />
                </label>
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Dark Mode Logo
                </span>
                <label className="cursor-pointer px-gutter-md py-gutter-sm rounded border border-dashed border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-light-primary dark:hover:border-dark-primary flex items-center justify-between gap-gutter-sm font-mono text-mono-sm">
                  <span className="truncate">{form.darkLogoFile}</span>
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    upload
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        setForm((prev) => ({ ...prev, darkLogoFile: f.name }));
                        showToast(`Selected ${f.name}`);
                      }
                    }}
                  />
                </label>
              </label>
            </div>
          </section>

          {/* Multi-Tenant Routing & App */}
          <section className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
            <header className="flex items-center justify-between gap-gutter-sm">
              <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                Multi-Tenant Routing &amp; App
              </h3>
              <span
                className="material-symbols-outlined text-light-primary dark:text-dark-primary text-title-lg"
                aria-hidden="true"
              >
                dns
              </span>
            </header>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Root Domain
                </span>
                <input
                  type="text"
                  value={form.rootDomain}
                  onChange={(e) => setForm((prev) => ({ ...prev, rootDomain: e.target.value }))}
                  className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-mono text-mono-sm"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Custom Domain CNAME Target
                </span>
                <input
                  type="text"
                  value={form.cnameTarget}
                  onChange={(e) => setForm((prev) => ({ ...prev, cnameTarget: e.target.value }))}
                  className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-mono text-mono-sm"
                />
              </label>
            </div>
            <div className="flex flex-col gap-gutter-sm pt-gutter-xs">
              <label className="flex items-center justify-between gap-gutter-md cursor-pointer">
                <span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                  Enable wildcard subdomain rewrites (*.grocerflow.app)
                </span>
                <input
                  type="checkbox"
                  checked={form.wildcardSubdomains}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, wildcardSubdomains: e.target.checked }))
                  }
                  className="rounded border-light-outline-variant dark:border-dark-outline-variant text-light-primary dark:text-dark-primary focus:ring-light-primary dark:focus:ring-dark-primary"
                />
              </label>
              <label className="flex items-center justify-between gap-gutter-md cursor-pointer">
                <span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                  Serve dynamic tenant App manifests (/api/manifest/[slug])
                </span>
                <input
                  type="checkbox"
                  checked={form.dynamicPwaManifests}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, dynamicPwaManifests: e.target.checked }))
                  }
                  className="rounded border-light-outline-variant dark:border-dark-outline-variant text-light-primary dark:text-dark-primary focus:ring-light-primary dark:focus:ring-dark-primary"
                />
              </label>
            </div>
          </section>

          {/* SMTP Email Delivery */}
          <section className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
            <header className="flex items-center justify-between gap-gutter-sm">
              <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                SMTP Email Credentials
              </h3>
              <span
                className="material-symbols-outlined text-light-primary dark:text-dark-primary text-title-lg"
                aria-hidden="true"
              >
                mail
              </span>
            </header>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  SMTP Host
                </span>
                <input
                  type="text"
                  value={form.smtpHost}
                  onChange={(e) => setForm((prev) => ({ ...prev, smtpHost: e.target.value }))}
                  className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-mono text-mono-sm"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  SMTP User
                </span>
                <input
                  type="text"
                  value={form.smtpUser}
                  onChange={(e) => setForm((prev) => ({ ...prev, smtpUser: e.target.value }))}
                  className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-mono text-mono-sm"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs sm:col-span-2">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  SMTP Sender Domain Verification
                </span>
                <input
                  type="text"
                  value={form.smtpToken}
                  onChange={(e) => setForm((prev) => ({ ...prev, smtpToken: e.target.value }))}
                  className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-mono text-mono-sm"
                />
              </label>
            </div>
          </section>

          {/* Stripe & Persistence */}
          <section className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
            <header className="flex items-center justify-between gap-gutter-sm">
              <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                Stripe &amp; Persistence
              </h3>
              <span
                className="material-symbols-outlined text-light-primary dark:text-dark-primary text-title-lg"
                aria-hidden="true"
              >
                key
              </span>
            </header>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Stripe Billing Environment
                </span>
                <select
                  value={form.stripeMode}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, stripeMode: e.target.value as 'Live' | 'Test' }))
                  }
                  className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-body text-body-md"
                >
                  <option value="Live">Live Production</option>
                  <option value="Test">Test Sandbox</option>
                </select>
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Webhook Endpoint Status
                </span>
                <input
                  type="text"
                  readOnly
                  value={form.stripeWebhookStatus}
                  className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant font-mono text-mono-sm"
                />
              </label>
            </div>
            <div className="flex flex-col gap-gutter-sm pt-gutter-xs">
              <label className="flex items-center justify-between gap-gutter-md cursor-pointer">
                <span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                  In-memory store fallback (db-service.ts) if PostgreSQL is unreachable
                </span>
                <input
                  type="checkbox"
                  checked={form.inMemoryFallback}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, inMemoryFallback: e.target.checked }))
                  }
                  className="rounded border-light-outline-variant dark:border-dark-outline-variant text-light-primary dark:text-dark-primary focus:ring-light-primary dark:focus:ring-dark-primary"
                />
              </label>
            </div>
          </section>

          {/* Global Payment Gateways & Localization */}
          <section className="lg:col-span-2 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
            <header className="flex items-center justify-between gap-gutter-sm">
              <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                Global Payment Gateways &amp; Localization
              </h3>
              <span
                className="material-symbols-outlined text-light-primary dark:text-dark-primary text-title-lg"
                aria-hidden="true"
              >
                language
              </span>
            </header>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
              <div className="flex flex-col gap-gutter-sm">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Enabled Checkout Channels
                </span>
                <div className="flex flex-wrap gap-gutter-xs">
                  {ALL_CHANNELS.map((channel) => {
                    const enabled = form.enabledChannels.includes(channel);
                    return (
                      <button
                        key={channel}
                        type="button"
                        onClick={() => toggleChannel(channel)}
                        className={`font-label text-label-md px-gutter-sm py-gutter-xs rounded-full transition-colors duration-state-change whitespace-nowrap shrink-0 ${
                          enabled
                            ? 'bg-success-container text-on-success-container'
                            : 'bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        }`}
                      >
                        {channel}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Default Platform Language
                  </span>
                  <select
                    value={form.defaultLanguage}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, defaultLanguage: e.target.value }))
                    }
                    className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-body text-body-md"
                  >
                    <option value="English (en)">English (en)</option>
                    <option value="Arabic (ar)">Arabic (ar)</option>
                    <option value="Spanish (es)">Spanish (es)</option>
                    <option value="French (fr)">French (fr)</option>
                  </select>
                </label>
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Built-In AI Writer Engine
                  </span>
                  <select
                    value={form.aiWriterMode}
                    onChange={(e) => setForm((prev) => ({ ...prev, aiWriterMode: e.target.value }))}
                    className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-body text-body-md"
                  >
                    <option value="Gemini 4 Hydrogen (Server-Managed)">
                      Gemini 4 Hydrogen (Server-Managed)
                    </option>
                    <option value="Disabled Globally">Disabled Globally</option>
                  </select>
                </label>
              </div>
            </div>
          </section>
        </div>

        {/* Isolated Danger Zone */}
        <section className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-error dark:border-dark-error rounded-md p-gutter-lg flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <h3 className="font-headline text-title-lg text-light-error dark:text-dark-error">
              Danger Zone
            </h3>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Flush edge tenant cache across active multi-tenant storefronts.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <button
              type="button"
              onClick={() => showToast('Edge tenant cache purged')}
              className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-error dark:focus-visible:ring-dark-error transition-colors duration-state-change whitespace-nowrap shrink-0"
            >
              <span className="font-label text-label-lg">Purge Edge Cache</span>
            </button>
          </div>
        </section>
      </main>
    </SidebarShell>
  );
}
