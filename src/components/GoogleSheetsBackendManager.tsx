import React, { useEffect, useMemo, useState } from 'react';
import { useAppState } from '../context/AppStateContext';
import { POPULAR_STOREFRONT_PRODUCTS } from '../data/storefrontData';
import {
  extractSpreadsheetIdFromUrl,
  getGoogleSheetsAccessToken,
  type GoogleWorkspaceUser,
  initGoogleSheetsAuth,
  signInWithGoogleForSheets,
  signOutGoogleSheets,
} from '../services/googleSheetsWorkspace';

type SheetPreviewTab =
  | 'Products_Catalog'
  | 'Categories_Hierarchy'
  | 'Orders_Ledger'
  | 'Store_Settings';

export function GoogleSheetsBackendManager({
  sheetUrlInput,
  onSheetUrlChange,
  onTriggerCsvSync,
  isSyncingCsv,
}: {
  sheetUrlInput: string;
  onSheetUrlChange: (nextUrl: string) => void;
  onTriggerCsvSync: () => Promise<void>;
  isSyncingCsv: boolean;
}) {
  const {
    products,
    categories,
    orders,
    branding,
    isCustomStore,
    sheetSyncConfig,
    saveSheetSyncConfig,
    upsertProductsFromSheet,
    showToast,
  } = useAppState();

  const [googleUser, setGoogleUser] = useState<GoogleWorkspaceUser | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [needsAuth, setNeedsAuth] = useState<boolean>(true);
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);

  const [isCreatingSheet, setIsCreatingSheet] = useState<boolean>(false);
  const [isPushingSheet, setIsPushingSheet] = useState<boolean>(false);
  const [isPullingApiSheet, setIsPullingApiSheet] = useState<boolean>(false);
  const [confirmPushOpen, setConfirmPushOpen] = useState<boolean>(false);
  const [showSchemaPreview, setShowSchemaPreview] = useState<boolean>(true);
  const [activePreviewTab, setActivePreviewTab] =
    useState<SheetPreviewTab>('Products_Catalog');
  const [apiStatusMessage, setApiStatusMessage] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = initGoogleSheetsAuth(
      (user, token) => {
        setGoogleUser(user);
        setAccessToken(token);
        setNeedsAuth(false);
      },
      () => {
        setGoogleUser(null);
        setAccessToken(null);
        setNeedsAuth(true);
      },
    );
    return () => unsubscribe();
  }, []);

  // Merge Merchant CMS products + Popular Storefront products (only for demo store)
  const fullStoreProducts = useMemo(() => {
    const normalizedMerchant = products.map((p) => ({
      sku: p.sku,
      name: p.name,
      category: p.category,
      subcategory: p.subcategory || '',
      variants: p.variants,
      basePrice: p.basePrice,
      oldPrice: p.oldPrice || '',
      badge: p.badge || '',
      stock: p.stock,
      available: p.available !== false,
      origin: p.origin || '',
      nutritionNote: p.nutritionNote || '',
      imageUrl: p.imageUrl || '',
      description: p.description || '',
    }));

    if (isCustomStore) {
      return normalizedMerchant;
    }

    const seenNames = new Set(products.map((p) => p.name.toLowerCase()));
    const storefrontExtras = POPULAR_STOREFRONT_PRODUCTS.filter(
      (sp) => !seenNames.has(sp.name.toLowerCase()),
    ).map((sp, idx) => ({
      sku: `GF-STR-${200 + idx}`,
      name: sp.name,
      category: sp.category || sp.sub || 'Fruits & Vegetables',
      subcategory: sp.sub || 'Fresh Produce',
      variants: [sp.unit],
      basePrice: `QAR ${sp.price.toFixed(2)}`,
      oldPrice: sp.oldPrice ? `QAR ${sp.oldPrice.toFixed(2)}` : '',
      badge: sp.badge || '',
      stock: 80,
      available: true,
      origin: 'Doha Local & Organic Farms, Qatar',
      nutritionNote: 'Chilled 4°C • Certified Halal',
      imageUrl: sp.img,
      description: `Fresh ${sp.name} (${sp.unit}) available on ${branding.storeName}.`,
    }));

    return [...normalizedMerchant, ...storefrontExtras];
  }, [products, branding.storeName, isCustomStore]);

  const linkedSpreadsheetId = useMemo(
    () => extractSpreadsheetIdFromUrl(sheetUrlInput),
    [sheetUrlInput],
  );

  const handleGoogleLogin = async () => {
    setIsSigningIn(true);
    setApiError(null);
    try {
      const res = await signInWithGoogleForSheets();
      if (res) {
        setGoogleUser(res.user);
        setAccessToken(res.accessToken);
        setNeedsAuth(false);
        showToast(`Connected Google Sheets as ${res.user.email || res.user.displayName}`);
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Google sign-in was cancelled or failed.';
      setApiError(msg);
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleGoogleLogout = async () => {
    await signOutGoogleSheets();
    setGoogleUser(null);
    setAccessToken(null);
    setNeedsAuth(true);
    showToast('Disconnected Google Sheets account');
  };

  // Create a brand-new 4-tab Google Sheet in the user's Google account and link it to the store
  const handleCreateStoreGoogleSheet = async () => {
    const token = accessToken || (await getGoogleSheetsAccessToken());
    if (!token) {
      setNeedsAuth(true);
      setApiError('Please sign in with Google first to create a Google Sheet in your account.');
      return;
    }

    setIsCreatingSheet(true);
    setApiError(null);
    setApiStatusMessage(null);

    try {
      const response = await fetch('/api/google-sheets/create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          storeName: branding.storeName,
          products: fullStoreProducts,
          categories,
          orders,
          branding,
        }),
      });

      const data = (await response.json()) as {
        spreadsheetId?: string;
        spreadsheetUrl?: string;
        title?: string;
        tabs?: string[];
        counts?: { products: number; categories: number; orders: number };
        syncedAt?: string;
        error?: string;
      };

      if (response.status === 401) {
        setNeedsAuth(true);
        setApiError(data.error || 'Session expired. Please sign in with Google again.');
        return;
      }

      if (!response.ok || !data.spreadsheetUrl) {
        setApiError(data.error || 'Failed to create Google Sheet.');
        return;
      }

      onSheetUrlChange(data.spreadsheetUrl);
      const summary = `Created "${data.title}" (${data.counts?.products ?? fullStoreProducts.length} products, ${data.counts?.categories ?? categories.length} categories, ${data.counts?.orders ?? orders.length} orders)`;
      saveSheetSyncConfig({
        ...sheetSyncConfig,
        sheetUrl: data.spreadsheetUrl,
        lastSyncedAt: data.syncedAt || new Date().toLocaleTimeString(),
        lastSyncSummary: summary,
      });
      setApiStatusMessage(summary);
      showToast('Created and linked new Google Sheet for your store!');
    } catch (err: unknown) {
      setApiError(
        err instanceof Error ? err.message : 'Network error creating Google Sheet.',
      );
    } finally {
      setIsCreatingSheet(false);
    }
  };

  // Push store data to existing linked Google Sheet (requires explicit user confirmation modal)
  const handleExecuteConfirmedPush = async () => {
    setConfirmPushOpen(false);
    const token = accessToken || (await getGoogleSheetsAccessToken());
    if (!token) {
      setNeedsAuth(true);
      setApiError('Please sign in with Google first to update your linked Google Sheet.');
      return;
    }

    if (!linkedSpreadsheetId) {
      setApiError('Please enter a valid Google Sheet link or create a new Google Sheet first.');
      return;
    }

    setIsPushingSheet(true);
    setApiError(null);
    setApiStatusMessage(null);

    try {
      const response = await fetch('/api/google-sheets/push', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          spreadsheetId: linkedSpreadsheetId,
          products: fullStoreProducts,
          categories,
          orders,
          branding,
        }),
      });

      const data = (await response.json()) as {
        ok?: boolean;
        spreadsheetId?: string;
        syncedAt?: string;
        counts?: { products: number; categories: number; orders: number };
        error?: string;
      };

      if (response.status === 401) {
        setNeedsAuth(true);
        setApiError(data.error || 'Session expired. Please sign in with Google again.');
        return;
      }

      if (!response.ok || data.error) {
        setApiError(data.error || 'Failed to update linked Google Sheet.');
        return;
      }

      const summary = `Pushed ${data.counts?.products ?? fullStoreProducts.length} products, ${data.counts?.categories ?? categories.length} categories & ${data.counts?.orders ?? orders.length} orders to Google Sheet`;
      saveSheetSyncConfig({
        ...sheetSyncConfig,
        sheetUrl: sheetUrlInput.trim(),
        lastSyncedAt: data.syncedAt || new Date().toLocaleTimeString(),
        lastSyncSummary: summary,
      });
      setApiStatusMessage(summary);
      showToast('Updated linked Google Sheet with latest store data!');
    } catch (err: unknown) {
      setApiError(
        err instanceof Error ? err.message : 'Network error updating Google Sheet.',
      );
    } finally {
      setIsPushingSheet(false);
    }
  };

  // Pull products from linked Google Sheet via Google Sheets API v4 (or fallback to public CSV sync)
  const handlePullFromGoogleSheetApi = async () => {
    const token = accessToken || (await getGoogleSheetsAccessToken());
    if (!token || !linkedSpreadsheetId || linkedSpreadsheetId.includes('1GrocerFlowCatalogAutoSyncDemoSheet2026')) {
      await onTriggerCsvSync();
      return;
    }

    setIsPullingApiSheet(true);
    setApiError(null);
    setApiStatusMessage(null);

    try {
      const response = await fetch('/api/google-sheets/pull', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          spreadsheetId: linkedSpreadsheetId,
        }),
      });

      const data = (await response.json()) as {
        spreadsheetTitle?: string;
        activeTab?: string;
        products?: Array<{
          sku: string;
          name: string;
          category: string;
          subcategory?: string;
          variants: string[];
          basePrice: string;
          stock: number;
          imageUrl?: string;
          description: string;
        }>;
        syncedAt?: string;
        error?: string;
      };

      if (!response.ok || data.error || !data.products) {
        // Fallback to CSV sync if sheet is public link
        await onTriggerCsvSync();
        return;
      }

      const { added, updated } = upsertProductsFromSheet(data.products);
      const summary = `Pulled ${data.products.length} rows from "${data.spreadsheetTitle}" (${data.activeTab}): ${added} added, ${updated} updated`;
      saveSheetSyncConfig({
        ...sheetSyncConfig,
        sheetUrl: sheetUrlInput.trim(),
        lastSyncedAt: data.syncedAt || new Date().toLocaleTimeString(),
        lastSyncSummary: summary,
      });
      setApiStatusMessage(summary);
      showToast(summary);
    } catch {
      await onTriggerCsvSync();
    } finally {
      setIsPullingApiSheet(false);
    }
  };

  // Build CSV string for whichever preview tab is active so merchants can copy/download any of the 4 backend tabs
  const activeTabCsvText = useMemo(() => {
    const escapeCsv = (val: string) => {
      if (val.includes(',') || val.includes('"') || val.includes('\n')) {
        return `"${val.replace(/"/g, '""')}"`;
      }
      return val;
    };

    if (activePreviewTab === 'Products_Catalog') {
      const header = [
        'sku',
        'name',
        'category',
        'subcategory',
        'variants',
        'basePrice',
        'oldPrice',
        'badge',
        'stock',
        'available',
        'origin',
        'nutritionNote',
        'imageUrl',
        'description',
      ];
      const rows = fullStoreProducts.map((p) =>
        [
          p.sku,
          p.name,
          p.category,
          p.subcategory || '',
          p.variants.join(' | '),
          p.basePrice,
          p.oldPrice || '',
          p.badge || '',
          String(p.stock),
          p.available ? 'TRUE' : 'FALSE',
          p.origin || '',
          p.nutritionNote || '',
          p.imageUrl || '',
          p.description || '',
        ]
          .map(escapeCsv)
          .join(','),
      );
      return [header.join(','), ...rows].join('\n');
    }

    if (activePreviewTab === 'Categories_Hierarchy') {
      const header = ['id', 'name', 'department', 'subcategories', 'active', 'imageUrl'];
      const rows = categories.map((c) =>
        [
          c.id,
          c.name,
          c.department,
          c.subcategories.join(' | '),
          c.active ? 'TRUE' : 'FALSE',
          c.imageUrl || '',
        ]
          .map(escapeCsv)
          .join(','),
      );
      return [header.join(','), ...rows].join('\n');
    }

    if (activePreviewTab === 'Orders_Ledger') {
      const header = [
        'orderNo',
        'customer',
        'phone',
        'status',
        'total',
        'address',
        'itemsCount',
        'channel',
        'deliveryFee',
        'timestamp',
      ];
      const rows = orders.map((o) =>
        [
          o.orderNo,
          o.customer,
          o.phone,
          o.status,
          o.total,
          o.address,
          String(o.itemsCount),
          o.channel,
          o.deliveryFee,
          o.timestamp,
        ]
          .map(escapeCsv)
          .join(','),
      );
      return [header.join(','), ...rows].join('\n');
    }

    const header = ['settingKey', 'settingValue'];
    const rows = [
      ['storeName', branding.storeName],
      ['customDomain', branding.customDomain],
      ['whatsappNumber', branding.whatsappNumber],
      ['freeDeliveryThreshold', branding.freeDeliveryThreshold],
      ['orderTemplate', branding.orderTemplate.replace(/\n/g, ' \\n ')],
    ].map((r) => r.map(escapeCsv).join(','));
    return [header.join(','), ...rows].join('\n');
  }, [activePreviewTab, fullStoreProducts, categories, orders, branding]);

  const handleDownloadActiveTabCsv = () => {
    const blob = new Blob([activeTabCsvText], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `grocerflow-${activePreviewTab.toLowerCase()}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
    showToast(`Downloaded ${activePreviewTab}.csv`);
  };

  return (
    <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
      {/* Header Row: Title + Google Workspace Connection Status */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-md border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60 pb-gutter-md">
        <div className="flex items-start gap-gutter-sm">
          <span
            className="material-symbols-outlined text-light-primary dark:text-dark-primary text-title-lg mt-0.5"
            aria-hidden="true"
          >
            table_view
          </span>
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-gutter-sm flex-wrap">
              <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                Full Backend Google Sheet Generator &amp; Two-Way Store Sync
              </h3>
              <span className="font-mono text-mono-sm px-gutter-sm py-0.5 rounded bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container">
                4 Tabs: Products_Catalog · Categories_Hierarchy · Orders_Ledger · Store_Settings
              </span>
            </div>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Create a complete 4-tab Google Sheet for <strong>{branding.storeName}</strong> directly in your Google account, or paste any existing Google Sheet link below to link and sync products, categories, stock, prices, and orders.
            </p>
          </div>
        </div>

        {/* Google Workspace OAuth Sign-In / Connected Account Pill */}
        <div className="flex flex-wrap items-center gap-gutter-sm shrink-0">
          {needsAuth || !accessToken ? (
            <button
              type="button"
              onClick={() => void handleGoogleLogin()}
              disabled={isSigningIn}
              className="inline-flex items-center gap-2.5 px-4 py-2 rounded-md bg-white text-[#1f1f1f] border border-[#747775] hover:bg-neutral-50 font-label text-label-lg shadow-xs transition-colors cursor-pointer disabled:opacity-60"
            >
              <svg
                version="1.1"
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 48 48"
                className="w-4 h-4 block shrink-0"
              >
                <path
                  fill="#EA4335"
                  d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                />
                <path
                  fill="#4285F4"
                  d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                />
                <path
                  fill="#FBBC05"
                  d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                />
                <path
                  fill="#34A853"
                  d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                />
                <path fill="none" d="M0 0h48v48H0z" />
              </svg>
              <span>{isSigningIn ? 'Connecting Google...' : 'Sign in with Google'}</span>
            </button>
          ) : (
            <div className="flex items-center gap-gutter-xs flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-gutter-sm py-gutter-xs rounded bg-success-container text-on-success-container font-mono text-mono-sm">
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  verified
                </span>
                <span>Google Connected: {googleUser?.email || 'Workspace User'}</span>
              </span>
              <button
                type="button"
                onClick={() => void handleGoogleLogout()}
                className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface font-label text-label-md cursor-pointer"
              >
                Disconnect
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Primary Action Strip: Create New Store Google Sheet + Push to Sheet + Pull from Sheet */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-sm">
        <button
          type="button"
          disabled={isCreatingSheet}
          onClick={() => void handleCreateStoreGoogleSheet()}
          className="p-gutter-md rounded border border-light-primary/40 dark:border-dark-primary/40 bg-light-primary-container/40 dark:bg-dark-primary-container/30 hover:bg-light-primary-container/70 text-left flex items-start gap-gutter-sm transition-colors cursor-pointer disabled:opacity-50"
        >
          <span
            className="material-symbols-outlined text-light-primary dark:text-dark-primary text-title-lg shrink-0 mt-0.5"
            aria-hidden="true"
          >
            add_chart
          </span>
          <div className="flex flex-col">
            <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
              {isCreatingSheet
                ? 'Creating Store Google Sheet...'
                : '1. Create Google Sheet for Store'}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Auto-creates a 4-tab Google Sheet with {fullStoreProducts.length} products,{' '}
              {categories.length} categories &amp; {orders.length} orders and links it below.
            </span>
          </div>
        </button>

        <button
          type="button"
          disabled={isPushingSheet || !linkedSpreadsheetId}
          onClick={() => setConfirmPushOpen(true)}
          className="p-gutter-md rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container text-left flex items-start gap-gutter-sm transition-colors cursor-pointer disabled:opacity-50"
        >
          <span
            className="material-symbols-outlined text-light-primary dark:text-dark-primary text-title-lg shrink-0 mt-0.5"
            aria-hidden="true"
          >
            cloud_upload
          </span>
          <div className="flex flex-col">
            <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
              {isPushingSheet
                ? 'Pushing Store Data...'
                : '2. Push Store Catalog to Linked Sheet'}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Exports your current products, {categories.length} categories, orders &amp; branding to the linked Google Sheet.
            </span>
          </div>
        </button>

        <button
          type="button"
          disabled={isPullingApiSheet || isSyncingCsv}
          onClick={() => void handlePullFromGoogleSheetApi()}
          className="p-gutter-md rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container text-left flex items-start gap-gutter-sm transition-colors cursor-pointer disabled:opacity-50"
        >
          <span
            className="material-symbols-outlined text-light-primary dark:text-dark-primary text-title-lg shrink-0 mt-0.5"
            aria-hidden="true"
          >
            cloud_download
          </span>
          <div className="flex flex-col">
            <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
              {isPullingApiSheet || isSyncingCsv
                ? 'Pulling from Google Sheet...'
                : '3. Pull / Sync Changes from Sheet'}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Reads updated prices, stock counts, new SKUs &amp; image links from your Google Sheet into the store.
            </span>
          </div>
        </button>
      </div>

      {/* Linked Google Sheet URL Bar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center gap-gutter-sm">
        <div className="relative flex-1">
          <span
            className="material-symbols-outlined text-title-md text-light-on-surface-variant dark:text-dark-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          >
            link
          </span>
          <input
            type="url"
            value={sheetUrlInput}
            onChange={(e) => onSheetUrlChange(e.target.value)}
            placeholder="https://docs.google.com/spreadsheets/d/YOUR_SHEET_ID/edit#gid=0"
            aria-label="Google Sheet URL for store backend link"
            className="w-full pl-10 pr-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-mono text-mono-sm focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary"
          />
        </div>

        <button
          type="button"
          onClick={() => {
            void navigator.clipboard?.writeText(sheetUrlInput.trim());
            showToast('Copied linked Google Sheet URL to clipboard');
          }}
          className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container font-label text-label-md whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span className="material-symbols-outlined text-body-md" aria-hidden="true">
            content_copy
          </span>
          <span>Copy Sheet Link</span>
        </button>

        {sheetUrlInput.trim().startsWith('https://docs.google.com/spreadsheets/') &&
          !sheetUrlInput.includes('1GrocerFlowCatalogAutoSyncDemoSheet2026') && (
            <a
              href={sheetUrlInput.trim()}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md hover:opacity-90 whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                open_in_new
              </span>
              <span>Open in Google Sheets</span>
            </a>
          )}

        <label className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container cursor-pointer whitespace-nowrap shrink-0">
          <input
            type="checkbox"
            checked={sheetSyncConfig.autoSyncEnabled}
            onChange={(e) => {
              const enabled = e.target.checked;
              saveSheetSyncConfig({
                ...sheetSyncConfig,
                sheetUrl: sheetUrlInput.trim(),
                autoSyncEnabled: enabled,
              });
              showToast(
                enabled
                  ? 'Enabled Google Sheet auto-sync (every 60s)'
                  : 'Paused automatic Google Sheet polling',
              );
              if (enabled) {
                void handlePullFromGoogleSheetApi();
              }
            }}
            className="rounded border-light-outline-variant dark:border-dark-outline-variant text-light-primary dark:text-dark-primary"
          />
          <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
            Auto-Sync (60s)
          </span>
        </label>
      </div>

      {/* Status & Error Banners */}
      {apiError && (
        <div
          role="alert"
          className="px-gutter-md py-gutter-xs rounded bg-warning-container text-on-warning-container font-body text-body-md flex items-center justify-between gap-gutter-sm"
        >
          <span>{apiError}</span>
          <button
            type="button"
            onClick={() => setApiError(null)}
            className="font-label text-label-md underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {(apiStatusMessage || sheetSyncConfig.lastSyncedAt) && (
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm text-light-on-surface-variant dark:text-dark-on-surface-variant font-mono text-mono-sm">
          <span>
            {apiStatusMessage
              ? apiStatusMessage
              : `Last Synced: ${sheetSyncConfig.lastSyncedAt} · ${sheetSyncConfig.lastSyncSummary}`}
          </span>
          <button
            type="button"
            onClick={() => setShowSchemaPreview((prev) => !prev)}
            className="font-label text-label-md text-light-primary dark:text-dark-primary underline cursor-pointer"
          >
            {showSchemaPreview
              ? 'Hide 4-Tab Backend Sheet Data'
              : 'Show 4-Tab Backend Sheet Data'}
          </button>
        </div>
      )}

      {/* Interactive 4-Tab Full Backend Google Sheet Preview & CSV Export */}
      {showSchemaPreview && (
        <div className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container p-gutter-md flex flex-col gap-gutter-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
            <div className="flex flex-wrap items-center gap-1.5" role="tablist">
              {(
                [
                  {
                    id: 'Products_Catalog',
                    label: `Tab 1: Products_Catalog (${fullStoreProducts.length})`,
                  },
                  {
                    id: 'Categories_Hierarchy',
                    label: `Tab 2: Categories_Hierarchy (${categories.length})`,
                  },
                  {
                    id: 'Orders_Ledger',
                    label: `Tab 3: Orders_Ledger (${orders.length})`,
                  },
                  {
                    id: 'Store_Settings',
                    label: 'Tab 4: Store_Settings (5)',
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activePreviewTab === tab.id}
                  onClick={() => setActivePreviewTab(tab.id)}
                  className={`px-gutter-sm py-gutter-xs rounded font-mono text-mono-sm transition-colors cursor-pointer ${
                    activePreviewTab === tab.id
                      ? 'bg-light-primary text-light-on-primary font-bold'
                      : 'bg-light-surface-container-lowest dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant/60'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-gutter-xs">
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(activeTabCsvText);
                  showToast(`Copied ${activePreviewTab} rows — paste directly into Google Sheets`);
                }}
                className="inline-flex items-center gap-1 px-gutter-sm py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-label text-label-md cursor-pointer"
              >
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  content_copy
                </span>
                <span>Copy {activePreviewTab} Rows</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadActiveTabCsv}
                className="inline-flex items-center gap-1 px-gutter-sm py-gutter-xs rounded bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-label text-label-md cursor-pointer"
              >
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  download
                </span>
                <span>Download {activePreviewTab}.csv</span>
              </button>
            </div>
          </div>

          <pre className="max-h-48 overflow-auto p-gutter-sm rounded bg-light-surface-container-lowest dark:bg-dark-surface border border-light-outline-variant/60 dark:border-dark-outline-variant/60 font-mono text-[11px] leading-relaxed text-light-on-surface dark:text-dark-on-surface">
            {activeTabCsvText}
          </pre>
        </div>
      )}

      {/* Mandatory User Confirmation Modal before Mutating/Updating Existing Linked Google Sheet */}
      {confirmPushOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-sheet-push-title"
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-gutter-md"
        >
          <div className="w-full max-w-md rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg shadow-xl flex flex-col gap-gutter-md">
            <div className="flex items-start gap-gutter-sm">
              <span
                className="material-symbols-outlined text-light-primary dark:text-dark-primary text-title-lg mt-0.5"
                aria-hidden="true"
              >
                cloud_upload
              </span>
              <div>
                <h4
                  id="confirm-sheet-push-title"
                  className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface"
                >
                  Update Linked Google Sheet?
                </h4>
                <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
                  This will overwrite and update the contents of your linked Google Sheet (
                  <code className="font-mono text-mono-sm">{linkedSpreadsheetId}</code>) with:
                </p>
              </div>
            </div>

            <ul className="p-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/50 font-mono text-mono-sm space-y-1 text-light-on-surface dark:text-dark-on-surface">
              <li>• Products_Catalog: {fullStoreProducts.length} product rows</li>
              <li>• Categories_Hierarchy: {categories.length} category rows</li>
              <li>• Orders_Ledger: {orders.length} order rows</li>
              <li>• Store_Settings: 5 store configuration rows</li>
            </ul>

            <div className="flex items-center justify-end gap-gutter-sm pt-gutter-xs">
              <button
                type="button"
                onClick={() => setConfirmPushOpen(false)}
                className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-md cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleExecuteConfirmedPush()}
                className="px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md hover:opacity-90 cursor-pointer"
              >
                Confirm &amp; Update Google Sheet
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
