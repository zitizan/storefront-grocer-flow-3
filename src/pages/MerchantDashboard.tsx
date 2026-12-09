import { useCallback, useEffect, useMemo, useState } from 'react';
import { AiWriterModal } from '../components/AiWriterModal';
import { CategoryManager } from '../components/CategoryManager';
import { GoogleSheetsBackendManager } from '../components/GoogleSheetsBackendManager';
import { ResilientImage } from '../components/ResilientImage';
import { SidebarShell } from '../components/SidebarShell';
import { useAppState } from '../context/AppStateContext';
import {
  BANNER_DAIRY_URL,
  BANNER_PRODUCE_URL,
  HERO_IMAGE_URL,
} from '../data/initialData';
import type { Product, SlideBanner } from '../types';
import {
  getReadableContrastColor,
  isValidHexColor,
  normalizeHexColor,
} from '../utils/brandColor';
import {
  buildDnsInstructions,
  isValidHostname,
  normalizeDomainInput,
} from '../utils/customDomain';
import { formatCatalogPriceInput } from '../utils/catalogCrud';

type CmsTab = 'catalog' | 'banners' | 'branding' | 'coupons';

const BRAND_COLOR_PRESETS = [
  { name: 'GrocerFlow Emerald', light: '#006E0E', dark: '#4CE349', accent: '#1CC029' },
  { name: 'Fresh Olive', light: '#3F6212', dark: '#A3E635', accent: '#65A30D' },
  { name: 'Ocean Market', light: '#0369A1', dark: '#38BDF8', accent: '#0EA5E9' },
  { name: 'Berry Artisan', light: '#9D174D', dark: '#F472B6', accent: '#DB2777' },
  { name: 'Saffron Spice', light: '#B45309', dark: '#FBBF24', accent: '#D97706' },
  { name: 'Royal Indigo', light: '#4338CA', dark: '#818CF8', accent: '#4F46E5' },
] as const;

function convertDriveUrlIfNeeded(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (match?.[1]) {
    return `https://drive.google.com/uc?export=view&id=${match[1]}`;
  }
  return trimmed;
}

export function MerchantDashboard() {
  const {
    isCustomStore,
    onboardingSteps,
    toggleOnboardingStep,
    categories,
    products,
    addProduct,
    updateProduct,
    deleteProduct,
    upsertProductsFromSheet,
    sheetSyncConfig,
    saveSheetSyncConfig,
    banners,
    addBanner,
    updateBanner,
    deleteBanner,
    branding,
    saveBranding,
    connectCustomDomain,
    disconnectCustomDomain,
    systemSettings,
    coupons,
    addCoupon,
    toggleCoupon,
    shippingMethods,
    addShippingMethod,
    updateShippingMethod,
    deleteShippingMethod,
    orders,
    navigate,
    showToast,
  } = useAppState();

  const [activeTab, setActiveTab] = useState<CmsTab>('catalog');
  const [showExtraCatalogTools, setShowExtraCatalogTools] = useState(true);

  // Google Sheets Auto-Sync state
  const [sheetUrlInput, setSheetUrlInput] = useState(sheetSyncConfig.sheetUrl || '');
  const [isSyncingSheet, setIsSyncingSheet] = useState(false);
  const [sheetSyncError, setSheetSyncError] = useState<string | null>(null);

  useEffect(() => {
    setSheetUrlInput(sheetSyncConfig.sheetUrl || '');
  }, [sheetSyncConfig.sheetUrl]);

  // Product modal state
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [prodName, setProdName] = useState('');
  const [prodSku, setProdSku] = useState('');
  const [prodCategory, setProdCategory] = useState('Fruits & Vegetables');
  const [customCategoryInput, setCustomCategoryInput] = useState('');
  const [prodSubcategory, setProdSubcategory] = useState('Fresh Fruits');
  const [customSubcategoryInput, setCustomSubcategoryInput] = useState('');
  const [prodVariants, setProdVariants] = useState('500g, 1 kg');
  const [prodPrice, setProdPrice] = useState('QAR 22.00');
  const [prodOldPrice, setProdOldPrice] = useState('QAR 26.00');
  const [prodBadge, setProdBadge] = useState('-15%');
  const [prodStock, setProdStock] = useState(50);
  const [prodOrigin, setProdOrigin] = useState('Al Khor Organic Farm, Qatar');
  const [prodNutrition, setProdNutrition] = useState('100% Organic • Chilled 4°C • Certified Halal');
  const [prodDesc, setProdDesc] = useState('');
  const [prodImageUrl, setProdImageUrl] = useState(BANNER_PRODUCE_URL);

  // Banner modal state
  const [bannerModalOpen, setBannerModalOpen] = useState(false);
  const [editingBanner, setEditingBanner] = useState<SlideBanner | null>(null);
  const [bannerTitle, setBannerTitle] = useState('');
  const [bannerTag, setBannerTag] = useState('');
  const [bannerCta, setBannerCta] = useState('');
  const [bannerImageUrl, setBannerImageUrl] = useState(BANNER_PRODUCE_URL);
  const [bannerActive, setBannerActive] = useState(true);

  // Branding local form state
  const [brandingForm, setBrandingForm] = useState(branding);

  // Custom domain auto-connect state
  const [domainInput, setDomainInput] = useState(branding.customDomain || '');
  const [autoSslEnabled, setAutoSslEnabled] = useState(branding.customDomainAutoSsl !== false);
  const [isConnectingDomain, setIsConnectingDomain] = useState(false);
  const [domainError, setDomainError] = useState<string | null>(null);
  const [domainVerifyResult, setDomainVerifyResult] = useState<{
    message?: string;
    targetHost?: string;
    edgeIps?: string[];
    dnsRecords?: { cnames: string[]; aRecords: string[]; txtRecords: string[] };
  } | null>(null);
  const [edgeInfo, setEdgeInfo] = useState<{ edgeHost: string; edgeIps: string[] }>({
    edgeHost: '',
    edgeIps: [],
  });

  useEffect(() => {
    setBrandingForm(branding);
    setDomainInput(branding.customDomain || '');
    setAutoSslEnabled(branding.customDomainAutoSsl !== false);
  }, [branding]);

  useEffect(() => {
    if (activeTab !== 'branding') return;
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
        // ignore transient network errors
      });
    return () => {
      cancelled = true;
    };
  }, [activeTab, systemSettings.cnameTarget]);

  const handleAutoConnectDomain = async (overrideDomain?: string) => {
    const candidate = normalizeDomainInput(overrideDomain ?? domainInput);
    if (!isValidHostname(candidate)) {
      setDomainError(
        'Enter a valid domain or subdomain (e.g., shop.yourstore.com or yourstore.com).',
      );
      return;
    }
    setDomainError(null);
    setIsConnectingDomain(true);
    try {
      const res = await connectCustomDomain(candidate, { autoSsl: autoSslEnabled });
      if (!res.ok) {
        setDomainError(res.error || 'Could not connect this domain.');
        showToast(res.error || 'Could not connect domain');
        return;
      }
      setDomainInput(res.domain || candidate);
      setDomainVerifyResult({
        message: res.message,
        targetHost: res.targetHost,
        edgeIps: res.edgeIps,
        dnsRecords: res.dnsRecords,
      });
      if (res.targetHost || (res.edgeIps && res.edgeIps.length > 0)) {
        setEdgeInfo((prev) => ({
          edgeHost: res.targetHost || prev.edgeHost,
          edgeIps: res.edgeIps && res.edgeIps.length > 0 ? res.edgeIps : prev.edgeIps,
        }));
      }
      if (res.status === 'CONNECTED') {
        showToast(`${res.domain} verified & connected!`);
      } else {
        showToast(`${res.domain} bound — add DNS record below to finish`);
      }
    } finally {
      setIsConnectingDomain(false);
    }
  };

  const handleCopyDnsText = (value: string, label: string) => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(value).then(
        () => showToast(`Copied ${label}: ${value}`),
        () => showToast(`Copy ${label}: ${value}`),
      );
    } else {
      showToast(`${label}: ${value}`);
    }
  };

  const handlePreviewDomainRouting = () => {
    const targetDomain = normalizeDomainInput(branding.customDomain || domainInput);
    if (!isValidHostname(targetDomain)) {
      showToast('Connect a valid domain first to test domain routing.');
      return;
    }
    const url = new URL(window.location.href);
    url.searchParams.set('domain', targetDomain);
    url.pathname = '/store';
    window.history.pushState({}, '', `${url.pathname}${url.search}`);
    navigate('/store');
    showToast(`Previewing storefront routed via ${targetDomain}`);
  };

  // Coupon modal state
  const [couponModalOpen, setCouponModalOpen] = useState(false);
  const [couponCode, setCouponCode] = useState('');
  const [couponDesc, setCouponDesc] = useState('');

  // Shipping edit & add modal state
  const [editingShippingId, setEditingShippingId] = useState<string | null>(null);
  const [shipRate, setShipRate] = useState('');
  const [shipRegionModalOpen, setShipRegionModalOpen] = useState(false);
  const [shipRegionName, setShipRegionName] = useState('');
  const [shipRegionRate, setShipRegionRate] = useState('QAR 10.00');
  const [shipRegionNote, setShipRegionNote] = useState('');

  const subcategoriesForSelectedCategory = useMemo(() => {
    const found = categories.find(
      (c) =>
        c.name.toLowerCase() === prodCategory.toLowerCase() ||
        (prodCategory === 'Produce' && c.name === 'Fruits & Vegetables'),
    );
    return found && found.subcategories.length > 0
      ? found.subcategories
      : ['General', 'Organic', 'Local Harvest', 'Family Pack'];
  }, [categories, prodCategory]);

  const completedStepsCount = onboardingSteps.filter((s) => s.completed).length;
  const pendingOrdersCount = orders.filter((o) => o.status === 'PENDING_WHATSAPP').length;
  const activeProductsCount = products.filter((p) => p.available !== false && p.stock > 0).length;
  const activeCategoriesCount = categories.filter((c) => c.active !== false).length;
  const totalVariantCount = products.reduce((sum, p) => sum + p.variants.length, 0);
  const grossSalesNumeric = useMemo(
    () =>
      orders.reduce((sum, o) => {
        const val = parseFloat(o.total.replace(/[^0-9.]/g, '')) || 0;
        return sum + val;
      }, 0),
    [orders],
  );
  const currencyLabel = branding.currencyCode || 'QAR';

  const handleSyncGoogleSheet = useCallback(
    async (silent = false) => {
      const targetUrl = sheetUrlInput.trim();
      if (!targetUrl) {
        setSheetSyncError('Paste a valid Google Sheet link first.');
        return;
      }
      setIsSyncingSheet(true);
      setSheetSyncError(null);
      try {
        const res = await fetch('/api/sync-google-sheet', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sheetUrl: targetUrl,
            currencyCode: branding.currencyCode || 'QAR',
          }),
        });
        const data = (await res.json()) as {
          products?: Omit<Product, 'id'>[];
          syncedAt?: string;
          error?: string;
        };
        if (!res.ok || !data.products) {
          setSheetSyncError(data.error || 'Failed to sync Google Sheet.');
          return;
        }
        const { added, updated } = upsertProductsFromSheet(data.products);
        const summary = `Synced ${data.products.length} rows (${added} new, ${updated} updated with images)`;
        saveSheetSyncConfig({
          ...sheetSyncConfig,
          sheetUrl: targetUrl,
          lastSyncedAt: data.syncedAt || new Date().toLocaleTimeString(),
          lastSyncSummary: summary,
        });
        if (!silent) {
          showToast(summary);
        }
      } catch (err: unknown) {
        setSheetSyncError(
          err instanceof Error ? err.message : 'Network error syncing Google Sheet.',
        );
      } finally {
        setIsSyncingSheet(false);
      }
    },
    [
      sheetUrlInput,
      branding.currencyCode,
      sheetSyncConfig,
      upsertProductsFromSheet,
      saveSheetSyncConfig,
      showToast,
    ],
  );

  // Background 60-second Google Sheet & Firestore pull now runs silently at app root without flickering UI spinner

  const handleProductImageFileSelect = (file: File, onLoaded: (dataUrl: string) => void) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onLoaded(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const openAddProductModal = (presetCategory?: string, presetSubcategory?: string) => {
    const hasCategories = categories.length > 0;
    const defaultCat = presetCategory || categories[0]?.name || '__custom__';
    const matchedCat = categories.find((c) => c.name === defaultCat);
    const defaultSub =
      presetSubcategory ||
      matchedCat?.subcategories[0] ||
      (hasCategories ? 'General' : '__custom__');
    setEditingProduct(null);
    setProdName('');
    setProdSku(`GF-PRD-${Math.floor(300 + Math.random() * 600)}`);
    setProdCategory(defaultCat);
    setCustomCategoryInput('');
    setProdSubcategory(defaultSub);
    setCustomSubcategoryInput('');
    setProdVariants('500g, 1 kg');
    setProdPrice(`${currencyLabel} 18.00`);
    setProdOldPrice(isCustomStore ? '' : 'QAR 26.00');
    setProdBadge(isCustomStore ? '' : '-15%');
    setProdStock(40);
    setProdOrigin(isCustomStore ? '' : 'Al Khor Organic Farm, Qatar');
    setProdNutrition(isCustomStore ? '' : '100% Organic • Chilled 4°C • Certified Halal');
    setProdDesc('');
    setProdImageUrl(matchedCat?.imageUrl || BANNER_PRODUCE_URL);
    setProductModalOpen(true);
  };

  const openEditProductModal = (product: Product) => {
    setEditingProduct(product);
    setProdName(product.name);
    setProdSku(product.sku);
    const normalizedCat =
      product.category === 'Produce' ? 'Fruits & Vegetables' : product.category;
    const isKnownCat = categories.some((c) => c.name === normalizedCat);
    setProdCategory(isKnownCat ? normalizedCat : '__custom__');
    setCustomCategoryInput(isKnownCat ? '' : product.category);

    const catMeta = categories.find((c) => c.name === normalizedCat);
    const defaultSub = product.subcategory || catMeta?.subcategories[0] || 'General';
    const isKnownSub = catMeta ? catMeta.subcategories.includes(defaultSub) : false;
    setProdSubcategory(isKnownSub ? defaultSub : '__custom__');
    setCustomSubcategoryInput(isKnownSub ? '' : defaultSub);

    setProdVariants(product.variants.join(', '));
    setProdPrice(product.basePrice);
    setProdOldPrice(product.oldPrice || '');
    setProdBadge(product.badge || '');
    setProdStock(product.stock);
    setProdOrigin(product.origin || 'Al Khor Organic Farm, Qatar');
    setProdNutrition(product.nutritionNote || '100% Organic • Chilled 4°C • Certified Halal');
    setProdDesc(product.description);
    setProdImageUrl(product.imageUrl || BANNER_PRODUCE_URL);
    setProductModalOpen(true);
  };

  const handleSaveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!prodName.trim() || !prodSku.trim()) return;
    const variantsList = prodVariants
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean);
    const finalCategory =
      prodCategory === '__custom__'
        ? customCategoryInput.trim() || 'Fruits & Vegetables'
        : prodCategory;
    const finalSubcategory =
      prodSubcategory === '__custom__'
        ? customSubcategoryInput.trim() || finalCategory
        : prodSubcategory;
    const cleanImageUrl = convertDriveUrlIfNeeded(prodImageUrl) || BANNER_PRODUCE_URL;
    const currencyCode = branding.currencyCode || 'QAR';
    const normalizedPrice =
      formatCatalogPriceInput(prodPrice, currencyCode) || `${currencyCode} 18.00`;
    const normalizedOldPrice =
      formatCatalogPriceInput(prodOldPrice, currencyCode) || undefined;
    if (editingProduct) {
      updateProduct({
        ...editingProduct,
        name: prodName.trim(),
        sku: prodSku.trim(),
        category: finalCategory,
        subcategory: finalSubcategory,
        variants: variantsList.length > 0 ? variantsList : ['Standard'],
        basePrice: normalizedPrice,
        oldPrice: normalizedOldPrice,
        badge: prodBadge.trim() || undefined,
        stock: Number(prodStock) || 0,
        origin: prodOrigin.trim() || undefined,
        nutritionNote: prodNutrition.trim() || undefined,
        description: prodDesc.trim(),
        imageUrl: cleanImageUrl,
      });
      showToast(`Updated ${prodName.trim()} (${finalCategory} › ${finalSubcategory})`);
    } else {
      addProduct({
        name: prodName.trim(),
        sku: prodSku.trim(),
        category: finalCategory,
        subcategory: finalSubcategory,
        variants: variantsList.length > 0 ? variantsList : ['Standard'],
        basePrice: normalizedPrice,
        oldPrice: normalizedOldPrice,
        badge: prodBadge.trim() || undefined,
        stock: Number(prodStock) || 0,
        origin: prodOrigin.trim() || undefined,
        nutritionNote: prodNutrition.trim() || undefined,
        description:
          prodDesc.trim() ||
          `Fresh ${prodName.trim()} in ${finalSubcategory} (${finalCategory}), available for 30-min Doha delivery.`,
        imageUrl: cleanImageUrl,
      });
      showToast(`Added ${prodName.trim()} to ${finalCategory} › ${finalSubcategory}`);
    }
    setProductModalOpen(false);
  };

  const openAddBannerModal = () => {
    setEditingBanner(null);
    setBannerTitle('');
    setBannerTag('NEW OFFER');
    setBannerCta('/store');
    setBannerImageUrl(BANNER_PRODUCE_URL);
    setBannerActive(true);
    setBannerModalOpen(true);
  };

  const openEditBanner = (banner: SlideBanner) => {
    setEditingBanner(banner);
    setBannerTitle(banner.title);
    setBannerTag(banner.tag);
    setBannerCta(banner.cta);
    setBannerImageUrl(banner.imageUrl || BANNER_PRODUCE_URL);
    setBannerActive(banner.active);
    setBannerModalOpen(true);
  };

  const handleSaveBanner = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = bannerTitle.trim();
    if (!cleanTitle) return;
    const cleanImg = convertDriveUrlIfNeeded(bannerImageUrl) || BANNER_PRODUCE_URL;
    if (editingBanner) {
      updateBanner({
        ...editingBanner,
        title: cleanTitle,
        tag: bannerTag.trim() || editingBanner.tag,
        cta: bannerCta.trim() || editingBanner.cta,
        imageUrl: cleanImg,
        active: bannerActive,
      });
      showToast(`Updated banner "${cleanTitle}"`);
    } else {
      addBanner({
        title: cleanTitle,
        tag: bannerTag.trim() || 'PROMO',
        cta: bannerCta.trim() || '/store',
        imageUrl: cleanImg,
        active: bannerActive,
      });
      showToast(`Created slide banner "${cleanTitle}"`);
    }
    setBannerModalOpen(false);
    setEditingBanner(null);
  };

  const handleCreateShippingRegion = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = shipRegionName.trim();
    if (!cleanName) return;
    const cleanRate = shipRegionRate.trim() || `${currencyLabel} 10.00`;
    addShippingMethod({
      name: cleanName,
      rate: cleanRate,
      regionNote: shipRegionNote.trim() || 'Standard delivery zone',
      isFree: cleanRate.toUpperCase() === 'FREE',
    });
    showToast(`Added shipping region "${cleanName}"`);
    setShipRegionName('');
    setShipRegionRate(`${currencyLabel} 10.00`);
    setShipRegionNote('');
    setShipRegionModalOpen(false);
  };

  const handleCreateCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    if (!couponCode.trim()) return;
    addCoupon({
      code: couponCode.trim().toUpperCase(),
      description: couponDesc.trim() || '10% off storewide',
      active: true,
    });
    showToast(`Created coupon ${couponCode.trim().toUpperCase()}`);
    setCouponCode('');
    setCouponDesc('');
    setCouponModalOpen(false);
  };

  return (
    <SidebarShell
      shell="merchant"
      title="Merchant Dashboard"
      subtitle="Product & weight variant catalog CMS, slide banners & onboarding"
    >
      <main className="flex-1 p-page-margin pb-24 flex flex-col gap-section max-w-7xl w-full mx-auto">
        {/* 4-Column Merchant KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md items-stretch">
          <article className="h-full bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
            <header className="flex items-center justify-between gap-gutter-sm">
              <h2 className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Gross Sales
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
                {`${currencyLabel} ${grossSalesNumeric.toFixed(2)}`}
              </p>
              <span className="font-label text-label-md text-success tabular-nums">
                {orders.length} {orders.length === 1 ? 'order' : 'orders'}
              </span>
            </div>
          </article>

          <article className="h-full bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
            <header className="flex items-center justify-between gap-gutter-sm">
              <h2 className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Total Orders
              </h2>
              <span
                className="material-symbols-outlined text-light-primary dark:text-dark-primary text-title-lg"
                aria-hidden="true"
              >
                shopping_cart
              </span>
            </header>
            <div className="flex items-center justify-between gap-gutter-sm">
              <p className="font-headline text-headline-lg tabular-nums text-light-on-surface dark:text-dark-on-surface">
                {orders.length.toLocaleString()}
              </p>
              <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                {pendingOrdersCount} pending
              </span>
            </div>
          </article>

          <article className="h-full bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
            <header className="flex items-center justify-between gap-gutter-sm">
              <h2 className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Live Products
              </h2>
              <span
                className="material-symbols-outlined text-light-primary dark:text-dark-primary text-title-lg"
                aria-hidden="true"
              >
                nutrition
              </span>
            </header>
            <div className="flex items-center justify-between gap-gutter-sm">
              <p className="font-headline text-headline-lg tabular-nums text-light-on-surface dark:text-dark-on-surface">
                {activeProductsCount}
              </p>
              <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                {activeCategoriesCount} categories
              </span>
            </div>
          </article>

          <article className="h-full bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
            <header className="flex items-center justify-between gap-gutter-sm">
              <h2 className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Weight Variants
              </h2>
              <span
                className="material-symbols-outlined text-light-primary dark:text-dark-primary text-title-lg"
                aria-hidden="true"
              >
                scale
              </span>
            </header>
            <div className="flex items-center justify-between gap-gutter-sm">
              <p className="font-headline text-headline-lg tabular-nums text-light-on-surface dark:text-dark-on-surface">
                {totalVariantCount}
              </p>
              <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {products.length} total SKUs
              </span>
            </div>
          </article>
        </div>

        {/* 4-Step Onboarding Wizard Strip */}
        <section className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
            <div>
              <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                Store Setup Progress
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                4-step merchant onboarding checklist for {branding.storeName}
              </p>
            </div>
            <span className="font-label text-label-md px-gutter-sm py-gutter-xs rounded-full bg-success-container text-on-success-container self-start sm:self-auto tabular-nums">
              {completedStepsCount} of {onboardingSteps.length} Complete
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-sm">
            {onboardingSteps.map((step) => (
              <button
                key={step.id}
                type="button"
                onClick={() => {
                  toggleOnboardingStep(step.id);
                  setActiveTab(step.targetTab);
                }}
                className="p-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high flex items-center gap-gutter-sm text-left transition-colors duration-state-change"
              >
                <span
                  className={`material-symbols-outlined text-title-lg ${
                    step.completed
                      ? 'text-success'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                  aria-hidden="true"
                >
                  {step.completed ? 'check_circle' : 'radio_button_unchecked'}
                </span>
                <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  {step.label}
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* CMS Switcher Tabs */}
        <div className="flex flex-col gap-gutter-md">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-gutter-md border-b border-light-outline-variant dark:border-dark-outline-variant pb-gutter-sm">
            <div className="flex flex-wrap items-center gap-gutter-sm" role="tablist" aria-label="Merchant CMS modules">
              {(
                [
                  { id: 'catalog', label: 'CategoryManager' },
                  { id: 'banners', label: 'Slide Banners CMS' },
                  { id: 'branding', label: 'Store Brand Identity' },
                  { id: 'coupons', label: 'Coupons & Shipping' },
                ] as const
              ).map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-gutter-md py-gutter-sm rounded font-label text-label-lg transition-colors duration-state-change whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-gutter-sm">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('catalog');
                  setShowExtraCatalogTools(true);
                  window.setTimeout(() => {
                    document
                      .getElementById('google-sheets-backend-section')
                      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }, 60);
                }}
                className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container transition-colors duration-state-change whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="material-symbols-outlined text-title-md text-light-primary dark:text-dark-primary" aria-hidden="true">
                  table_view
                </span>
                <span className="font-label text-label-lg">Google Sheets Sync</span>
              </button>

              <button
                type="button"
                onClick={() => openAddProductModal()}
                className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary transition-colors duration-state-change whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  add
                </span>
                <span className="font-label text-label-lg">Add Product</span>
              </button>
            </div>
          </div>

          {/* CMS TAB 1: Unified CategoryManager & Product Catalog */}
          {activeTab === 'catalog' && (
            <section className="flex flex-col gap-gutter-md">
              <CategoryManager
                onCreateProductInHierarchy={openAddProductModal}
                onEditProduct={openEditProductModal}
              />

              {/* Optional Google Sheets Sync & Export Panel */}
              <div className="flex items-center justify-between px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Google Sheets Bulk Sync &amp; Export
                </span>
                <button
                  type="button"
                  onClick={() => setShowExtraCatalogTools((prev) => !prev)}
                  className="px-gutter-sm py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-label text-label-md text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container cursor-pointer"
                >
                  {showExtraCatalogTools ? 'Hide Sheets Sync' : 'Show Sheets Sync'}
                </button>
              </div>

              {showExtraCatalogTools && (
                <div className="flex flex-col gap-gutter-sm">
                  <GoogleSheetsBackendManager
                    sheetUrlInput={sheetUrlInput}
                    onSheetUrlChange={setSheetUrlInput}
                    onTriggerCsvSync={() => handleSyncGoogleSheet(false)}
                    isSyncingCsv={isSyncingSheet}
                  />
                  {sheetSyncError && (
                    <div
                      role="alert"
                      className="px-gutter-md py-gutter-xs rounded bg-warning-container text-on-warning-container font-body text-body-md flex items-center justify-between gap-gutter-sm"
                    >
                      <span>{sheetSyncError}</span>
                      <button
                        type="button"
                        onClick={() => setSheetSyncError(null)}
                        className="font-label text-label-md underline"
                      >
                        Dismiss
                      </button>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {/* CMS TAB 2: Slide Banners CMS */}
          {activeTab === 'banners' && (
            <section className="flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md">
                <div>
                  <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                    Promotional Slide Banners ({banners.length})
                  </h3>
                  <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Manage hero carousel slides displayed at the top of {branding.storeName}.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openAddBannerModal}
                  className="inline-flex items-center gap-1.5 px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    add_photo_alternate
                  </span>
                  <span>+ Add Slide Banner</span>
                </button>
              </div>

              {banners.length === 0 ? (
                <div className="p-gutter-xl rounded-md border border-dashed border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-center flex flex-col items-center gap-gutter-sm">
                  <span
                    className="material-symbols-outlined text-4xl text-light-on-surface-variant/60"
                    aria-hidden="true"
                  >
                    view_carousel
                  </span>
                  <h4 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                    No Slide Banners Yet
                  </h4>
                  <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-md">
                    This new store has no promotional banners yet. Add your first slide banner to showcase deals on the storefront.
                  </p>
                  <button
                    type="button"
                    onClick={openAddBannerModal}
                    className="px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg cursor-pointer"
                  >
                    + Add First Slide Banner
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg items-stretch">
                  {banners.map((banner, index) => (
                    <article
                      key={banner.id}
                      className="h-full bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md overflow-hidden flex flex-col justify-between"
                    >
                      <ResilientImage
                        src={banner.imageUrl}
                        alt={banner.title}
                        className="w-full h-48 object-cover"
                        fallbackLabel={banner.title}
                      />
                      <div className="p-gutter-lg flex flex-col gap-gutter-sm">
                        <div className="flex items-center justify-between gap-gutter-sm flex-wrap">
                          <span
                            className={`font-label text-label-md px-gutter-sm py-gutter-xs rounded-full ${
                              banner.active
                                ? 'bg-success-container text-on-success-container'
                                : 'bg-warning-container text-on-warning-container'
                            }`}
                          >
                            Slide {index + 1} · {banner.active ? 'Active' : 'Paused'}
                          </span>
                          <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            Tag: {banner.tag}
                          </span>
                        </div>
                        <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                          {banner.title}
                        </h3>
                        <p className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          CTA: {banner.cta}
                        </p>
                      </div>
                      <footer className="px-gutter-lg py-gutter-md border-t border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-gutter-sm">
                        <button
                          type="button"
                          onClick={() => {
                            deleteBanner(banner.id);
                            showToast(`Deleted slide "${banner.title}"`);
                          }}
                          className="px-gutter-sm py-gutter-xs rounded border border-light-error/40 text-light-error dark:text-dark-error hover:bg-light-error-container/30 font-label text-label-md cursor-pointer"
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditBanner(banner)}
                          className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high font-label text-label-lg cursor-pointer"
                        >
                          Edit Slide
                        </button>
                      </footer>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* CMS TAB 3: Store Brand Identity, Colors, Logos, Icons & Contact Details */}
          {activeTab === 'branding' && (
            <section aria-label="Store Brand Identity Settings" className="flex flex-col gap-gutter-lg">
              {/* Top Action Banner */}
              <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
                <div>
                  <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                    Store Brand Identity &amp; White-Label Assets
                  </h3>
                  <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Customize brand colors, light &amp; dark logos, favicon, PWA app icon, store details, and phone numbers.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-gutter-sm shrink-0">
                  <button
                    type="button"
                    onClick={() => navigate('/store')}
                    className="inline-flex items-center gap-1.5 px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-label text-label-md hover:bg-light-surface-container cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      open_in_new
                    </span>
                    <span>Preview Storefront</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const normalizedBranding = {
                        ...brandingForm,
                        primaryColorLight: normalizeHexColor(
                          brandingForm.primaryColorLight,
                          '#006E0E',
                        ),
                        primaryColorDark: normalizeHexColor(
                          brandingForm.primaryColorDark,
                          '#4CE349',
                        ),
                        accentColor: normalizeHexColor(brandingForm.accentColor, '#1CC029'),
                        lightLogoUrl: convertDriveUrlIfNeeded(brandingForm.lightLogoUrl || ''),
                        darkLogoUrl: convertDriveUrlIfNeeded(brandingForm.darkLogoUrl || ''),
                        faviconUrl: convertDriveUrlIfNeeded(brandingForm.faviconUrl || ''),
                        appIconUrl: convertDriveUrlIfNeeded(brandingForm.appIconUrl || ''),
                      };
                      setBrandingForm(normalizedBranding);
                      saveBranding(normalizedBranding);
                      showToast('Saved & applied Store Brand Identity');
                    }}
                    className="inline-flex items-center gap-1.5 px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      save
                    </span>
                    <span>Save Brand Identity</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg">
                {/* CARD 1: Brand Colors & Live Light/Dark Preview */}
                {(() => {
                  const safeLightHex = normalizeHexColor(
                    brandingForm.primaryColorLight,
                    '#006E0E',
                  );
                  const safeDarkHex = normalizeHexColor(
                    brandingForm.primaryColorDark,
                    '#4CE349',
                  );
                  const safeAccentHex = normalizeHexColor(brandingForm.accentColor, '#1CC029');
                  const lightTextOnPrimary = getReadableContrastColor(
                    safeLightHex,
                    '#091308',
                    '#FFFFFF',
                  );
                  const darkTextOnPrimary = getReadableContrastColor(
                    safeDarkHex,
                    '#003A04',
                    '#FFFFFF',
                  );
                  const accentTextInk = getReadableContrastColor(
                    safeAccentHex,
                    '#003A04',
                    '#FFFFFF',
                  );
                  const lightHexValid = isValidHexColor(brandingForm.primaryColorLight);
                  const darkHexValid = isValidHexColor(brandingForm.primaryColorDark);
                  const accentHexValid = isValidHexColor(brandingForm.accentColor);

                  return (
                    <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
                      <header className="flex items-center justify-between gap-gutter-sm border-b border-light-outline-variant/50 dark:border-dark-outline-variant/50 pb-gutter-xs">
                        <div>
                          <h4 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                            Brand Colors &amp; Theme
                          </h4>
                          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            Updates buttons, badges, links, and browser theme color live
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setBrandingForm((prev) => ({
                              ...prev,
                              primaryColorLight: '#006E0E',
                              primaryColorDark: '#4CE349',
                              accentColor: '#1CC029',
                            }));
                            showToast('Reset colors to GrocerFlow Emerald — save to apply');
                          }}
                          className="px-gutter-sm py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container cursor-pointer shrink-0 transition-colors"
                        >
                          Reset Default
                        </button>
                      </header>

                      {/* Color Presets */}
                      <div className="flex flex-col gap-1.5">
                        <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Quick Brand Palettes
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {BRAND_COLOR_PRESETS.map((preset) => {
                            const isActive =
                              safeLightHex === preset.light.toUpperCase() &&
                              safeDarkHex === preset.dark.toUpperCase() &&
                              safeAccentHex === preset.accent.toUpperCase();
                            return (
                              <button
                                key={preset.name}
                                type="button"
                                aria-pressed={isActive}
                                onClick={() =>
                                  setBrandingForm((prev) => ({
                                    ...prev,
                                    primaryColorLight: preset.light,
                                    primaryColorDark: preset.dark,
                                    accentColor: preset.accent,
                                  }))
                                }
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-label text-label-sm transition-colors cursor-pointer ${
                                  isActive
                                    ? 'border-light-primary dark:border-dark-primary bg-light-secondary-container/60 dark:bg-dark-secondary-container/60 text-light-on-surface dark:text-dark-on-surface font-semibold'
                                    : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high'
                                }`}
                              >
                                <span className="inline-flex items-center -space-x-1 shrink-0" aria-hidden="true">
                                  <span
                                    className="w-2.5 h-2.5 rounded-full border border-black/15 dark:border-white/20"
                                    style={{ backgroundColor: preset.light }}
                                  />
                                  <span
                                    className="w-2.5 h-2.5 rounded-full border border-black/15 dark:border-white/20"
                                    style={{ backgroundColor: preset.dark }}
                                  />
                                  <span
                                    className="w-2.5 h-2.5 rounded-full border border-black/15 dark:border-white/20"
                                    style={{ backgroundColor: preset.accent }}
                                  />
                                </span>
                                <span>{preset.name}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Individual Light, Dark, Accent Color Pickers */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
                        <label className="flex flex-col gap-1">
                          <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            Light Primary Color
                          </span>
                          <div
                            className={`flex items-center gap-1.5 px-2 py-1.5 rounded border bg-light-surface dark:bg-dark-surface transition-colors ${
                              lightHexValid
                                ? 'border-light-outline-variant dark:border-dark-outline-variant focus-within:border-light-primary dark:focus-within:border-dark-primary'
                                : 'border-light-error dark:border-dark-error'
                            }`}
                          >
                            <input
                              type="color"
                              aria-label="Light Primary Color Picker"
                              value={safeLightHex}
                              onChange={(e) =>
                                setBrandingForm((prev) => ({
                                  ...prev,
                                  primaryColorLight: e.target.value.toUpperCase(),
                                }))
                              }
                              className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent p-0 shrink-0"
                            />
                            <input
                              type="text"
                              aria-label="Light Primary Hex"
                              maxLength={7}
                              value={brandingForm.primaryColorLight ?? '#006E0E'}
                              onChange={(e) =>
                                setBrandingForm((prev) => ({
                                  ...prev,
                                  primaryColorLight: e.target.value,
                                }))
                              }
                              onBlur={(e) =>
                                setBrandingForm((prev) => ({
                                  ...prev,
                                  primaryColorLight: normalizeHexColor(e.target.value, '#006E0E'),
                                }))
                              }
                              className="w-full min-w-0 bg-transparent font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface focus:outline-none uppercase"
                            />
                          </div>
                          {!lightHexValid && (
                            <span className="font-mono text-[10px] text-light-error dark:text-dark-error">
                              Enter hex like #006E0E
                            </span>
                          )}
                        </label>

                        <label className="flex flex-col gap-1">
                          <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            Dark Primary Color
                          </span>
                          <div
                            className={`flex items-center gap-1.5 px-2 py-1.5 rounded border bg-light-surface dark:bg-dark-surface transition-colors ${
                              darkHexValid
                                ? 'border-light-outline-variant dark:border-dark-outline-variant focus-within:border-light-primary dark:focus-within:border-dark-primary'
                                : 'border-light-error dark:border-dark-error'
                            }`}
                          >
                            <input
                              type="color"
                              aria-label="Dark Primary Color Picker"
                              value={safeDarkHex}
                              onChange={(e) =>
                                setBrandingForm((prev) => ({
                                  ...prev,
                                  primaryColorDark: e.target.value.toUpperCase(),
                                }))
                              }
                              className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent p-0 shrink-0"
                            />
                            <input
                              type="text"
                              aria-label="Dark Primary Hex"
                              maxLength={7}
                              value={brandingForm.primaryColorDark ?? '#4CE349'}
                              onChange={(e) =>
                                setBrandingForm((prev) => ({
                                  ...prev,
                                  primaryColorDark: e.target.value,
                                }))
                              }
                              onBlur={(e) =>
                                setBrandingForm((prev) => ({
                                  ...prev,
                                  primaryColorDark: normalizeHexColor(e.target.value, '#4CE349'),
                                }))
                              }
                              className="w-full min-w-0 bg-transparent font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface focus:outline-none uppercase"
                            />
                          </div>
                          {!darkHexValid && (
                            <span className="font-mono text-[10px] text-light-error dark:text-dark-error">
                              Enter hex like #4CE349
                            </span>
                          )}
                        </label>

                        <label className="flex flex-col gap-1">
                          <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            Accent / Badge Color
                          </span>
                          <div
                            className={`flex items-center gap-1.5 px-2 py-1.5 rounded border bg-light-surface dark:bg-dark-surface transition-colors ${
                              accentHexValid
                                ? 'border-light-outline-variant dark:border-dark-outline-variant focus-within:border-light-primary dark:focus-within:border-dark-primary'
                                : 'border-light-error dark:border-dark-error'
                            }`}
                          >
                            <input
                              type="color"
                              aria-label="Accent Color Picker"
                              value={safeAccentHex}
                              onChange={(e) =>
                                setBrandingForm((prev) => ({
                                  ...prev,
                                  accentColor: e.target.value.toUpperCase(),
                                }))
                              }
                              className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent p-0 shrink-0"
                            />
                            <input
                              type="text"
                              aria-label="Accent Hex"
                              maxLength={7}
                              value={brandingForm.accentColor ?? '#1CC029'}
                              onChange={(e) =>
                                setBrandingForm((prev) => ({
                                  ...prev,
                                  accentColor: e.target.value,
                                }))
                              }
                              onBlur={(e) =>
                                setBrandingForm((prev) => ({
                                  ...prev,
                                  accentColor: normalizeHexColor(e.target.value, '#1CC029'),
                                }))
                              }
                              className="w-full min-w-0 bg-transparent font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface focus:outline-none uppercase"
                            />
                          </div>
                          {!accentHexValid && (
                            <span className="font-mono text-[10px] text-light-error dark:text-dark-error">
                              Enter hex like #1CC029
                            </span>
                          )}
                        </label>
                      </div>

                      {/* Live Light & Dark Brand Preview */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm pt-1">
                        <div className="p-3 rounded-lg bg-white border border-gray-200 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <div
                              className="w-8 h-8 rounded flex items-center justify-center shrink-0 overflow-hidden"
                              style={{
                                backgroundColor: safeLightHex,
                                color: lightTextOnPrimary,
                              }}
                            >
                              {brandingForm.lightLogoUrl ? (
                                <img
                                  src={brandingForm.lightLogoUrl}
                                  alt="Light logo preview"
                                  className="w-full h-full object-cover bg-white"
                                />
                              ) : (
                                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                                  shopping_basket
                                </span>
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="font-headline text-[13px] font-bold text-gray-900 truncate">
                                {brandingForm.storeName || 'Store Name'}
                              </p>
                              <p className="font-mono text-[10px] text-gray-500">Light Theme Preview</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <span
                              className="px-1.5 py-0.5 rounded text-[9px] font-mono font-semibold"
                              style={{
                                backgroundColor: safeAccentHex,
                                color: accentTextInk,
                              }}
                            >
                              NEW
                            </span>
                            <span
                              className="px-2 py-0.5 rounded text-[10px] font-mono font-semibold"
                              style={{
                                backgroundColor: safeLightHex,
                                color: lightTextOnPrimary,
                              }}
                            >
                              Shop
                            </span>
                          </div>
                        </div>

                        <div className="p-3 rounded-lg bg-[#0E150C] border border-[#3D4A39] flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <div
                              className="w-8 h-8 rounded flex items-center justify-center shrink-0 overflow-hidden"
                              style={{
                                backgroundColor: safeDarkHex,
                                color: darkTextOnPrimary,
                              }}
                            >
                              {brandingForm.darkLogoUrl || brandingForm.lightLogoUrl ? (
                                <img
                                  src={brandingForm.darkLogoUrl || brandingForm.lightLogoUrl}
                                  alt="Dark logo preview"
                                  className="w-full h-full object-cover bg-[#161E13]"
                                />
                              ) : (
                                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                                  shopping_basket
                                </span>
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="font-headline text-[13px] font-bold text-[#DCE5D5] truncate">
                                {brandingForm.storeName || 'Store Name'}
                              </p>
                              <p className="font-mono text-[10px] text-[#BCCBB4]">Dark Theme Preview</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <span
                              className="px-1.5 py-0.5 rounded text-[9px] font-mono font-semibold"
                              style={{
                                backgroundColor: safeAccentHex,
                                color: accentTextInk,
                              }}
                            >
                              NEW
                            </span>
                            <span
                              className="px-2 py-0.5 rounded text-[10px] font-mono font-semibold"
                              style={{
                                backgroundColor: safeDarkHex,
                                color: darkTextOnPrimary,
                              }}
                            >
                              Shop
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* CARD 2: Logos (Light & Dark), Favicon & App Icon */}
                <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
                  <header className="flex items-center justify-between gap-gutter-sm border-b border-light-outline-variant/50 pb-gutter-xs">
                    <div>
                      <h4 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                        Logos, Favicon &amp; App Icon
                      </h4>
                      <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Upload files or paste URLs for Light/Dark logos, browser favicon &amp; PWA icon
                      </p>
                    </div>
                    <span
                      className="material-symbols-outlined text-light-primary dark:text-dark-primary text-title-lg"
                      aria-hidden="true"
                    >
                      image
                    </span>
                  </header>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                    {/* Light Mode Logo */}
                    <div className="p-gutter-sm rounded border border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-light-surface-container-low dark:bg-dark-surface-container flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                          Light Mode Logo
                        </span>
                        {brandingForm.lightLogoUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              setBrandingForm((prev) => ({
                                ...prev,
                                lightLogoUrl: '',
                                logoFilename: 'default-logo.svg',
                              }))
                            }
                            className="font-mono text-[11px] text-light-error hover:underline cursor-pointer"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="w-11 h-11 rounded border border-gray-200 bg-white flex items-center justify-center shrink-0 overflow-hidden">
                          {brandingForm.lightLogoUrl ? (
                            <img
                              src={brandingForm.lightLogoUrl}
                              alt="Light store logo"
                              className="w-full h-full object-contain"
                            />
                          ) : (
                            <span className="material-symbols-outlined text-gray-400 text-[20px]" aria-hidden="true">
                              light_mode
                            </span>
                          )}
                        </div>
                        <div className="flex-1 min-w-0 flex flex-col gap-1">
                          <input
                            type="text"
                            aria-label="Light Logo URL"
                            value={brandingForm.lightLogoUrl || ''}
                            onChange={(e) =>
                              setBrandingForm((prev) => ({
                                ...prev,
                                lightLogoUrl: e.target.value,
                              }))
                            }
                            placeholder="Paste URL or upload..."
                            className="w-full px-2 py-1 rounded border border-light-outline-variant bg-light-surface dark:bg-dark-surface font-mono text-[11px]"
                          />
                          <label className="cursor-pointer inline-flex items-center justify-between gap-1 px-2 py-1 rounded border border-dashed border-light-outline-variant bg-light-surface dark:bg-dark-surface hover:border-light-primary font-mono text-[11px]">
                            <span className="truncate">{brandingForm.logoFilename}</span>
                            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                              upload
                            </span>
                            <input
                              type="file"
                              accept="image/*"
                              className="sr-only"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                handleProductImageFileSelect(file, (dataUrl) => {
                                  setBrandingForm((prev) => ({
                                    ...prev,
                                    logoFilename: file.name,
                                    lightLogoUrl: dataUrl,
                                  }));
                                  showToast(`Loaded Light Logo: ${file.name}`);
                                });
                              }}
                            />
                          </label>
                        </div>
                      </div>
                    </div>

                    {/* Dark Mode Logo */}
                    <div className="p-gutter-sm rounded border border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-light-surface-container-low dark:bg-dark-surface-container flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                          Dark Mode Logo
                        </span>
                        {brandingForm.darkLogoUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              setBrandingForm((prev) => ({
                                ...prev,
                                darkLogoUrl: '',
                                darkLogoFilename: 'default-dark-logo.svg',
                              }))
                            }
                            className="font-mono text-[11px] text-light-error hover:underline cursor-pointer"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="w-11 h-11 rounded border border-[#3D4A39] bg-[#0E150C] flex items-center justify-center shrink-0 overflow-hidden">
                          {brandingForm.darkLogoUrl ? (
                            <img
                              src={brandingForm.darkLogoUrl}
                              alt="Dark store logo"
                              className="w-full h-full object-contain"
                            />
                          ) : (
                            <span className="material-symbols-outlined text-[#869580] text-[20px]" aria-hidden="true">
                              dark_mode
                            </span>
                          )}
                        </div>
                        <div className="flex-1 min-w-0 flex flex-col gap-1">
                          <input
                            type="text"
                            aria-label="Dark Logo URL"
                            value={brandingForm.darkLogoUrl || ''}
                            onChange={(e) =>
                              setBrandingForm((prev) => ({
                                ...prev,
                                darkLogoUrl: e.target.value,
                              }))
                            }
                            placeholder="Paste URL or upload..."
                            className="w-full px-2 py-1 rounded border border-light-outline-variant bg-light-surface dark:bg-dark-surface font-mono text-[11px]"
                          />
                          <label className="cursor-pointer inline-flex items-center justify-between gap-1 px-2 py-1 rounded border border-dashed border-light-outline-variant bg-light-surface dark:bg-dark-surface hover:border-light-primary font-mono text-[11px]">
                            <span className="truncate">
                              {brandingForm.darkLogoFilename || 'dark-logo.svg'}
                            </span>
                            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                              upload
                            </span>
                            <input
                              type="file"
                              accept="image/*"
                              className="sr-only"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                handleProductImageFileSelect(file, (dataUrl) => {
                                  setBrandingForm((prev) => ({
                                    ...prev,
                                    darkLogoFilename: file.name,
                                    darkLogoUrl: dataUrl,
                                  }));
                                  showToast(`Loaded Dark Logo: ${file.name}`);
                                });
                              }}
                            />
                          </label>
                        </div>
                      </div>
                    </div>

                    {/* Browser Favicon Logo */}
                    <div className="p-gutter-sm rounded border border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-light-surface-container-low dark:bg-dark-surface-container flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                          Favicon (Browser Tab)
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setBrandingForm((prev) => ({
                              ...prev,
                              faviconUrl: '/icon.svg',
                              faviconFilename: 'icon.svg',
                            }))
                          }
                          className="font-mono text-[11px] text-light-primary hover:underline cursor-pointer"
                        >
                          Default
                        </button>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="w-11 h-11 rounded border border-light-outline-variant bg-light-surface flex items-center justify-center shrink-0 overflow-hidden p-1.5">
                          <img
                            src={brandingForm.faviconUrl || '/icon.svg'}
                            alt="Favicon preview"
                            className="w-full h-full object-contain"
                          />
                        </div>
                        <div className="flex-1 min-w-0 flex flex-col gap-1">
                          <input
                            type="text"
                            aria-label="Favicon URL"
                            value={brandingForm.faviconUrl || ''}
                            onChange={(e) =>
                              setBrandingForm((prev) => ({
                                ...prev,
                                faviconUrl: e.target.value,
                              }))
                            }
                            placeholder="/icon.svg or image URL..."
                            className="w-full px-2 py-1 rounded border border-light-outline-variant bg-light-surface dark:bg-dark-surface font-mono text-[11px]"
                          />
                          <label className="cursor-pointer inline-flex items-center justify-between gap-1 px-2 py-1 rounded border border-dashed border-light-outline-variant bg-light-surface dark:bg-dark-surface hover:border-light-primary font-mono text-[11px]">
                            <span className="truncate">{brandingForm.faviconFilename}</span>
                            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                              upload
                            </span>
                            <input
                              type="file"
                              accept="image/*"
                              className="sr-only"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                handleProductImageFileSelect(file, (dataUrl) => {
                                  setBrandingForm((prev) => ({
                                    ...prev,
                                    faviconFilename: file.name,
                                    faviconUrl: dataUrl,
                                  }));
                                  showToast(`Loaded Favicon: ${file.name}`);
                                });
                              }}
                            />
                          </label>
                        </div>
                      </div>
                    </div>

                    {/* PWA App Icon */}
                    <div className="p-gutter-sm rounded border border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-light-surface-container-low dark:bg-dark-surface-container flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                          App Icon (PWA / Mobile)
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setBrandingForm((prev) => ({
                              ...prev,
                              appIconUrl: '/pwa-512x512.png',
                              appIconFilename: 'pwa-512x512.png',
                            }))
                          }
                          className="font-mono text-[11px] text-light-primary hover:underline cursor-pointer"
                        >
                          Default
                        </button>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="w-11 h-11 rounded-xl border border-light-outline-variant bg-light-surface flex items-center justify-center shrink-0 overflow-hidden">
                          <img
                            src={brandingForm.appIconUrl || '/pwa-512x512.png'}
                            alt="PWA App icon preview"
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="flex-1 min-w-0 flex flex-col gap-1">
                          <input
                            type="text"
                            aria-label="App Icon URL"
                            value={brandingForm.appIconUrl || ''}
                            onChange={(e) =>
                              setBrandingForm((prev) => ({
                                ...prev,
                                appIconUrl: e.target.value,
                              }))
                            }
                            placeholder="/pwa-512x512.png or URL..."
                            className="w-full px-2 py-1 rounded border border-light-outline-variant bg-light-surface dark:bg-dark-surface font-mono text-[11px]"
                          />
                          <label className="cursor-pointer inline-flex items-center justify-between gap-1 px-2 py-1 rounded border border-dashed border-light-outline-variant bg-light-surface dark:bg-dark-surface hover:border-light-primary font-mono text-[11px]">
                            <span className="truncate">
                              {brandingForm.appIconFilename || 'pwa-512x512.png'}
                            </span>
                            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                              upload
                            </span>
                            <input
                              type="file"
                              accept="image/*"
                              className="sr-only"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                handleProductImageFileSelect(file, (dataUrl) => {
                                  setBrandingForm((prev) => ({
                                    ...prev,
                                    appIconFilename: file.name,
                                    appIconUrl: dataUrl,
                                  }));
                                  showToast(`Loaded App Icon: ${file.name}`);
                                });
                              }}
                            />
                          </label>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* CARD 3: Store Name, Tagline, Phone Numbers & All Contact Details */}
                <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
                  <header className="flex items-center justify-between gap-gutter-sm border-b border-light-outline-variant/50 pb-gutter-xs">
                    <div>
                      <h4 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                        Store Name, Phones &amp; Business Details
                      </h4>
                      <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Displayed in Storefront header, footer, WhatsApp messages &amp; receipts
                      </p>
                    </div>
                    <span
                      className="material-symbols-outlined text-light-primary dark:text-dark-primary text-title-lg"
                      aria-hidden="true"
                    >
                      storefront
                    </span>
                  </header>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Store Name *
                      </span>
                      <input
                        type="text"
                        value={brandingForm.storeName}
                        onChange={(e) =>
                          setBrandingForm((prev) => ({ ...prev, storeName: e.target.value }))
                        }
                        className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-body text-body-md"
                      />
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Custom Domain / Store URL
                      </span>
                      <input
                        type="text"
                        value={brandingForm.customDomain}
                        onChange={(e) => {
                          setBrandingForm((prev) => ({ ...prev, customDomain: e.target.value }));
                          setDomainInput(e.target.value);
                        }}
                        placeholder="shop.yourstore.com"
                        className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-mono text-mono-sm"
                      />
                    </label>

                    <label className="sm:col-span-2 flex flex-col gap-1">
                      <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Store Tagline / Subtitle
                      </span>
                      <input
                        type="text"
                        value={brandingForm.tagline || ''}
                        onChange={(e) =>
                          setBrandingForm((prev) => ({ ...prev, tagline: e.target.value }))
                        }
                        placeholder="e.g., Fresh Organic Groceries Delivered in 30 Mins"
                        className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-body text-body-md"
                      />
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        WhatsApp Business Number *
                      </span>
                      <input
                        type="text"
                        value={brandingForm.whatsappNumber}
                        onChange={(e) =>
                          setBrandingForm((prev) => ({ ...prev, whatsappNumber: e.target.value }))
                        }
                        placeholder="+974 5000 1234"
                        className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-mono text-mono-sm"
                      />
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Customer Support Phone
                      </span>
                      <input
                        type="text"
                        value={brandingForm.supportPhone || ''}
                        onChange={(e) =>
                          setBrandingForm((prev) => ({ ...prev, supportPhone: e.target.value }))
                        }
                        placeholder="+974 4400 8899"
                        className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-mono text-mono-sm"
                      />
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Secondary / Dispatch Phone
                      </span>
                      <input
                        type="text"
                        value={brandingForm.secondaryPhone || ''}
                        onChange={(e) =>
                          setBrandingForm((prev) => ({ ...prev, secondaryPhone: e.target.value }))
                        }
                        placeholder="+974 5511 2233"
                        className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-mono text-mono-sm"
                      />
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Store Email
                      </span>
                      <input
                        type="email"
                        value={brandingForm.storeEmail || ''}
                        onChange={(e) =>
                          setBrandingForm((prev) => ({ ...prev, storeEmail: e.target.value }))
                        }
                        placeholder="hello@dailyessentials.com"
                        className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-body text-body-md"
                      />
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Opening Hours
                      </span>
                      <input
                        type="text"
                        value={brandingForm.openingHours || ''}
                        onChange={(e) =>
                          setBrandingForm((prev) => ({ ...prev, openingHours: e.target.value }))
                        }
                        placeholder="Daily · 7:00 AM – 11:30 PM"
                        className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-body text-body-md"
                      />
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Instagram / Social Handle
                      </span>
                      <input
                        type="text"
                        value={brandingForm.instagramUrl || ''}
                        onChange={(e) =>
                          setBrandingForm((prev) => ({ ...prev, instagramUrl: e.target.value }))
                        }
                        placeholder="@dailyessentials.qa"
                        className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-mono text-mono-sm"
                      />
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Store Address / Branch Location
                      </span>
                      <input
                        type="text"
                        value={brandingForm.storeAddress || ''}
                        onChange={(e) =>
                          setBrandingForm((prev) => ({ ...prev, storeAddress: e.target.value }))
                        }
                        placeholder="Al Sadd St, Building 14, Doha, Qatar"
                        className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-body text-body-md"
                      />
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Currency Code
                      </span>
                      <input
                        type="text"
                        value={brandingForm.currencyCode || 'QAR'}
                        onChange={(e) =>
                          setBrandingForm((prev) => ({
                            ...prev,
                            currencyCode: e.target.value.toUpperCase(),
                          }))
                        }
                        placeholder="QAR"
                        className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-mono text-mono-sm"
                      />
                    </label>
                  </div>
                </div>

                {/* CARD 4: WhatsApp Checkout & Order Message Template */}
                <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md">
                  <div className="flex flex-col gap-gutter-md">
                    <header className="flex items-center justify-between gap-gutter-sm border-b border-light-outline-variant/50 pb-gutter-xs">
                      <div>
                        <h4 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                          WhatsApp Checkout &amp; Order Template
                        </h4>
                        <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Configure free delivery rule and automated order format
                        </p>
                      </div>
                      <span
                        className="material-symbols-outlined text-light-primary dark:text-dark-primary text-title-lg"
                        aria-hidden="true"
                      >
                        chat
                      </span>
                    </header>

                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Free Delivery Threshold
                      </span>
                      <input
                        type="text"
                        value={brandingForm.freeDeliveryThreshold}
                        onChange={(e) =>
                          setBrandingForm((prev) => ({
                            ...prev,
                            freeDeliveryThreshold: e.target.value,
                          }))
                        }
                        className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-body text-body-md tabular-nums"
                      />
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Order Message Template ({'{order_no}'}, {'{customer_name}'}, {'{items_list}'},{' '}
                        {'{final_total}'})
                      </span>
                      <textarea
                        rows={5}
                        value={brandingForm.orderTemplate}
                        onChange={(e) =>
                          setBrandingForm((prev) => ({ ...prev, orderTemplate: e.target.value }))
                        }
                        className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-mono text-mono-sm"
                      />
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant/50">
                    <span className="font-mono text-mono-sm text-light-on-surface-variant">
                      Changes apply immediately across Storefront &amp; Portal
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const normalizedDomain =
                          normalizeDomainInput(brandingForm.customDomain || '') ||
                          branding.customDomain;
                        const sameDomain =
                          normalizedDomain === normalizeDomainInput(branding.customDomain || '');
                        const normalizedBranding = {
                          ...brandingForm,
                          customDomain: normalizedDomain,
                          customDomainStatus: sameDomain
                            ? branding.customDomainStatus
                            : isValidHostname(normalizedDomain)
                              ? ('PENDING_DNS' as const)
                              : ('NOT_CONFIGURED' as const),
                          customDomainVerifiedAt: sameDomain
                            ? branding.customDomainVerifiedAt
                            : null,
                          customDomainTxtToken: branding.customDomainTxtToken,
                          customDomainAutoSsl: autoSslEnabled,
                          primaryColorLight: normalizeHexColor(
                            brandingForm.primaryColorLight,
                            '#006E0E',
                          ),
                          primaryColorDark: normalizeHexColor(
                            brandingForm.primaryColorDark,
                            '#4CE349',
                          ),
                          accentColor: normalizeHexColor(brandingForm.accentColor, '#1CC029'),
                          lightLogoUrl: convertDriveUrlIfNeeded(brandingForm.lightLogoUrl || ''),
                          darkLogoUrl: convertDriveUrlIfNeeded(brandingForm.darkLogoUrl || ''),
                          faviconUrl: convertDriveUrlIfNeeded(brandingForm.faviconUrl || ''),
                          appIconUrl: convertDriveUrlIfNeeded(brandingForm.appIconUrl || ''),
                        };
                        setBrandingForm(normalizedBranding);
                        saveBranding(normalizedBranding);
                        showToast('Saved & applied Store Brand Identity');
                      }}
                      className="px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 cursor-pointer"
                    >
                      Save Branding
                    </button>
                  </div>
                </div>
              </div>

              {/* CARD 5: Auto-Connect Any Custom Domain & Live DNS Verification */}
              {(() => {
                const boundDomain = normalizeDomainInput(branding.customDomain);
                const previewDomain = normalizeDomainInput(domainInput) || boundDomain;
                const domainStatus = branding.customDomainStatus || 'NOT_CONFIGURED';
                const targetCname =
                  domainVerifyResult?.targetHost ||
                  edgeInfo.edgeHost ||
                  normalizeDomainInput(systemSettings.cnameTarget) ||
                  'cname.grocerflow.app';
                const edgeIp = domainVerifyResult?.edgeIps?.[0] || edgeInfo.edgeIps?.[0];
                const txtToken =
                  branding.customDomainTxtToken ||
                  `gf-verify-${branding.storeName.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12) || 'store'}`;
                const dnsRows = isValidHostname(previewDomain)
                  ? buildDnsInstructions(previewDomain, targetCname, txtToken, edgeIp)
                  : [];

                return (
                  <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
                    <header className="flex flex-wrap items-center justify-between gap-gutter-sm border-b border-light-outline-variant/50 pb-gutter-sm">
                      <div className="flex items-center gap-gutter-sm">
                        <span
                          className="material-symbols-outlined text-light-primary dark:text-dark-primary text-headline-sm"
                          aria-hidden="true"
                        >
                          language
                        </span>
                        <div>
                          <h4 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                            Auto-Connect Custom Domain &amp; SSL
                          </h4>
                          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            Bind any custom domain or subdomain to this store with live DNS verification and automatic routing
                          </p>
                        </div>
                      </div>
                      <span
                        role="status"
                        className={`inline-flex items-center gap-1.5 px-gutter-sm py-1 rounded-full font-label text-label-md ${
                          domainStatus === 'CONNECTED'
                            ? 'bg-success-container text-on-success-container'
                            : domainStatus === 'PENDING_DNS'
                              ? 'bg-warning-container text-on-warning-container'
                              : 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          {domainStatus === 'CONNECTED'
                            ? 'verified'
                            : domainStatus === 'PENDING_DNS'
                              ? 'schedule'
                              : 'link_off'}
                        </span>
                        {domainStatus === 'CONNECTED'
                          ? 'Connected • SSL Active'
                          : domainStatus === 'PENDING_DNS'
                            ? 'Bound • Awaiting DNS'
                            : 'Not Configured'}
                      </span>
                    </header>

                    <div className="flex flex-col lg:flex-row lg:items-end gap-gutter-sm">
                      <label className="flex-1 flex flex-col gap-1">
                        <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Any Custom Domain or Subdomain
                        </span>
                        <input
                          type="text"
                          value={domainInput}
                          onChange={(e) => {
                            setDomainInput(e.target.value);
                            setDomainError(null);
                          }}
                          placeholder="e.g., shop.mygrocery.com or mygrocery.com"
                          className="px-gutter-sm py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-mono text-mono-sm"
                        />
                      </label>

                      <label className="inline-flex items-center gap-2 px-gutter-sm py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container cursor-pointer shrink-0">
                        <input
                          type="checkbox"
                          checked={autoSslEnabled}
                          onChange={(e) => setAutoSslEnabled(e.target.checked)}
                          className="rounded border-light-outline-variant text-light-primary"
                        />
                        <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                          Auto-Provision SSL
                        </span>
                      </label>

                      <div className="flex flex-wrap items-center gap-gutter-xs shrink-0">
                        <button
                          type="button"
                          disabled={isConnectingDomain}
                          onClick={() => void handleAutoConnectDomain()}
                          className="inline-flex items-center gap-1.5 px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 disabled:opacity-60 cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                            {isConnectingDomain ? 'sync' : 'bolt'}
                          </span>
                          <span>
                            {isConnectingDomain ? 'Verifying DNS...' : 'Auto-Connect Domain'}
                          </span>
                        </button>

                        {isValidHostname(boundDomain) && domainStatus !== 'NOT_CONFIGURED' && (
                          <>
                            <button
                              type="button"
                              disabled={isConnectingDomain}
                              onClick={() => void handleAutoConnectDomain(boundDomain)}
                              className="inline-flex items-center gap-1 px-gutter-sm py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container font-label text-label-md cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                                refresh
                              </span>
                              <span>Re-Check DNS</span>
                            </button>
                            <button
                              type="button"
                              onClick={handlePreviewDomainRouting}
                              className="inline-flex items-center gap-1 px-gutter-sm py-gutter-sm rounded border border-light-primary/40 dark:border-dark-primary/40 text-light-primary dark:text-dark-primary hover:bg-light-primary/10 font-label text-label-md cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                                open_in_new
                              </span>
                              <span>Test Store Routing</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                disconnectCustomDomain();
                                setDomainVerifyResult(null);
                                showToast('Disconnected custom domain');
                              }}
                              className="inline-flex items-center gap-1 px-gutter-sm py-gutter-sm rounded border border-light-error/40 text-light-error dark:text-dark-error hover:bg-light-error-container/40 font-label text-label-md cursor-pointer"
                            >
                              Disconnect
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {domainError && (
                      <p className="font-body text-body-md text-light-error dark:text-dark-error bg-light-error-container/40 dark:bg-dark-error-container/30 px-gutter-sm py-gutter-xs rounded">
                        {domainError}
                      </p>
                    )}

                    {(domainVerifyResult?.message || branding.customDomainVerifiedAt) && (
                      <div className="flex flex-wrap items-center justify-between gap-gutter-sm px-gutter-sm py-gutter-xs rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/60">
                        <span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                          {domainVerifyResult?.message ||
                            `${boundDomain} is bound to ${branding.storeName}.`}
                        </span>
                        {branding.customDomainVerifiedAt && (
                          <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            Verified {new Date(branding.customDomainVerifiedAt).toLocaleString()}
                          </span>
                        )}
                      </div>
                    )}

                    {dnsRows.length > 0 && (
                      <div className="flex flex-col gap-gutter-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                            DNS Zone Records for <span className="font-mono">{previewDomain}</span>
                          </span>
                          <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            {edgeIp ? `Edge IP: ${edgeIp} · Host: ${targetCname}` : `Edge Host: ${targetCname}`}
                          </span>
                        </div>
                        <div className="overflow-x-auto rounded border border-light-outline-variant/70 dark:border-dark-outline-variant/70">
                          <table className="w-full text-left border-collapse">
                            <thead className="bg-light-surface-container-low dark:bg-dark-surface-container border-b border-light-outline-variant/70 dark:border-dark-outline-variant/70">
                              <tr>
                                <th className="px-gutter-sm py-2 font-label text-label-md text-light-on-surface-variant">
                                  Type
                                </th>
                                <th className="px-gutter-sm py-2 font-label text-label-md text-light-on-surface-variant">
                                  Name
                                </th>
                                <th className="px-gutter-sm py-2 font-label text-label-md text-light-on-surface-variant">
                                  Content
                                </th>
                                <th className="px-gutter-sm py-2 font-label text-label-md text-light-on-surface-variant">
                                  TTL
                                </th>
                                <th className="px-gutter-sm py-2 font-label text-label-md text-light-on-surface-variant">
                                  Notes
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-light-outline-variant/50 dark:divide-dark-outline-variant/50">
                              {dnsRows.map((row) => (
                                <tr key={`${row.type}-${row.host}`}>
                                  <td className="px-gutter-sm py-2 font-mono text-mono-sm font-semibold text-light-primary dark:text-dark-primary">
                                    {row.type}
                                  </td>
                                  <td className="px-gutter-sm py-2">
                                    <div className="inline-flex items-center gap-1.5">
                                      <code className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                                        {row.host}
                                      </code>
                                      <button
                                        type="button"
                                        onClick={() => handleCopyDnsText(row.host, `${row.type} Name`)}
                                        className="px-1.5 py-0.5 rounded border border-light-outline-variant text-[11px] font-mono hover:bg-light-surface-container-low cursor-pointer"
                                      >
                                        Copy
                                      </button>
                                    </div>
                                  </td>
                                  <td className="px-gutter-sm py-2">
                                    <div className="inline-flex items-center gap-1.5">
                                      <code className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface break-all">
                                        {row.value}
                                      </code>
                                      <button
                                        type="button"
                                        onClick={() => handleCopyDnsText(row.value, `${row.type} Content`)}
                                        className="px-1.5 py-0.5 rounded border border-light-outline-variant text-[11px] font-mono hover:bg-light-surface-container-low cursor-pointer shrink-0"
                                      >
                                        Copy
                                      </button>
                                    </div>
                                  </td>
                                  <td className="px-gutter-sm py-2 font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                    {row.ttl}
                                  </td>
                                  <td className="px-gutter-sm py-2 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                    {row.note}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    {domainVerifyResult?.dnsRecords &&
                      (domainVerifyResult.dnsRecords.cnames.length > 0 ||
                        domainVerifyResult.dnsRecords.aRecords.length > 0 ||
                        domainVerifyResult.dnsRecords.txtRecords.length > 0) && (
                        <div className="flex flex-wrap gap-gutter-sm text-[12px] font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {domainVerifyResult.dnsRecords.cnames.length > 0 && (
                            <span className="px-2 py-1 rounded bg-light-surface-container-low dark:bg-dark-surface-container">
                              Live CNAME: {domainVerifyResult.dnsRecords.cnames.join(', ')}
                            </span>
                          )}
                          {domainVerifyResult.dnsRecords.aRecords.length > 0 && (
                            <span className="px-2 py-1 rounded bg-light-surface-container-low dark:bg-dark-surface-container">
                              Live A/AAAA: {domainVerifyResult.dnsRecords.aRecords.join(', ')}
                            </span>
                          )}
                          {domainVerifyResult.dnsRecords.txtRecords.length > 0 && (
                            <span className="px-2 py-1 rounded bg-light-surface-container-low dark:bg-dark-surface-container">
                              Live TXT: {domainVerifyResult.dnsRecords.txtRecords.join(', ')}
                            </span>
                          )}
                        </div>
                      )}
                  </div>
                );
              })()}
            </section>
          )}

          {/* CMS TAB 4: Coupons & Shipping Engine */}
          {activeTab === 'coupons' && (
            <section className="flex flex-col gap-gutter-lg">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg">
                {/* Active Coupons */}
                <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
                  <header className="flex items-center justify-between gap-gutter-sm">
                    <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                      Coupons &amp; Discount Codes ({coupons.length})
                    </h3>
                    <button
                      type="button"
                      onClick={() => setCouponModalOpen(true)}
                      className="px-gutter-sm py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md hover:opacity-90 cursor-pointer"
                    >
                      New Coupon
                    </button>
                  </header>
                  {coupons.length === 0 ? (
                    <div className="p-gutter-lg rounded border border-dashed border-light-outline-variant dark:border-dark-outline-variant text-center flex flex-col items-center gap-gutter-xs">
                      <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        No promo coupons created yet.
                      </p>
                      <button
                        type="button"
                        onClick={() => setCouponModalOpen(true)}
                        className="px-gutter-sm py-1 rounded border border-light-outline-variant font-label text-label-md cursor-pointer"
                      >
                        + Create First Coupon
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                      {coupons.map((coupon) => (
                        <div key={coupon.id} className="py-gutter-sm flex items-center justify-between gap-gutter-sm">
                          <div className="flex flex-col">
                            <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary">
                              {coupon.code}
                            </span>
                            <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              {coupon.description}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              toggleCoupon(coupon.id);
                              showToast(
                                `${coupon.code} ${coupon.active ? 'paused' : 'activated'}`,
                              );
                            }}
                            className={`font-label text-label-md px-gutter-sm py-gutter-xs rounded-full transition-colors duration-state-change cursor-pointer ${
                              coupon.active
                                ? 'bg-success-container text-on-success-container'
                                : 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant'
                            }`}
                          >
                            {coupon.active ? 'ACTIVE' : 'PAUSED'}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Shipping Methods */}
                <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
                  <header className="flex items-center justify-between gap-gutter-sm">
                    <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                      Shipping Regions &amp; Rates ({shippingMethods.length})
                    </h3>
                    <button
                      type="button"
                      onClick={() => setShipRegionModalOpen(true)}
                      className="px-gutter-sm py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md hover:opacity-90 cursor-pointer"
                    >
                      New Region
                    </button>
                  </header>
                  {shippingMethods.length === 0 ? (
                    <div className="p-gutter-lg rounded border border-dashed border-light-outline-variant dark:border-dark-outline-variant text-center flex flex-col items-center gap-gutter-xs">
                      <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        No delivery zones or shipping rates configured yet.
                      </p>
                      <button
                        type="button"
                        onClick={() => setShipRegionModalOpen(true)}
                        className="px-gutter-sm py-1 rounded border border-light-outline-variant font-label text-label-md cursor-pointer"
                      >
                        + Add Delivery Region
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                      {shippingMethods.map((method) => (
                        <div key={method.id} className="py-gutter-sm flex items-center justify-between gap-gutter-sm">
                          <div className="flex flex-col">
                            <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                              {method.name}
                            </span>
                            <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              {method.regionNote}
                            </span>
                          </div>
                          {editingShippingId === method.id ? (
                            <div className="flex items-center gap-gutter-xs">
                              <input
                                type="text"
                                value={shipRate}
                                onChange={(e) => setShipRate(e.target.value)}
                                className="w-24 px-gutter-sm py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-mono text-mono-sm"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  updateShippingMethod({
                                    ...method,
                                    rate: shipRate.trim() || method.rate,
                                    isFree: shipRate.trim().toUpperCase() === 'FREE',
                                  });
                                  setEditingShippingId(null);
                                  showToast(`Updated ${method.name} rate`);
                                }}
                                className="px-gutter-sm py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md cursor-pointer"
                              >
                                Save
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-gutter-sm">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingShippingId(method.id);
                                  setShipRate(method.rate);
                                }}
                                title="Click to edit shipping rate"
                                className={`font-title text-title-md tabular-nums hover:underline cursor-pointer ${
                                  method.isFree
                                    ? 'text-success font-label text-label-md'
                                    : 'text-light-on-surface dark:text-dark-on-surface'
                                }`}
                              >
                                {method.rate}
                              </button>
                              <button
                                type="button"
                                aria-label={`Delete ${method.name}`}
                                onClick={() => {
                                  deleteShippingMethod(method.id);
                                  showToast(`Removed shipping region ${method.name}`);
                                }}
                                className="text-light-on-surface-variant hover:text-light-error p-1 cursor-pointer"
                              >
                                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                                  delete
                                </span>
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </section>
          )}
        </div>
      </main>

      {/* Add / Edit Product Modal */}
      {productModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-gutter-md overflow-y-auto">
          <div
            role="dialog"
            aria-label={editingProduct ? 'Edit Product' : 'Add Product'}
            className="w-full max-w-2xl max-h-[92vh] overflow-y-auto bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md shadow-xl"
          >
            <header className="flex items-center justify-between">
              <div>
                <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  {editingProduct
                    ? `Edit ${editingProduct.name}`
                    : 'Add Product, Category, Subcategory & Details'}
                </h3>
                <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Syncs immediately to Storefront App Popular Grid &amp; Category Aisle Drawers
                </p>
              </div>
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                aria-label="Close modal"
                className="text-light-on-surface-variant dark:text-dark-on-surface-variant cursor-pointer"
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  close
                </span>
              </button>
            </header>

            <form onSubmit={handleSaveProduct} className="flex flex-col gap-gutter-md">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Product Name *
                  </span>
                  <input
                    required
                    type="text"
                    value={prodName}
                    onChange={(e) => setProdName(e.target.value)}
                    placeholder="e.g. Organic Baby Spinach"
                    className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-body text-body-md"
                  />
                </label>
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    SKU Code *
                  </span>
                  <input
                    required
                    type="text"
                    value={prodSku}
                    onChange={(e) => setProdSku(e.target.value)}
                    placeholder="GF-PRD-301"
                    className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-mono text-mono-sm"
                  />
                </label>

                {/* Category Selector (Linked to CategoryManager Hierarchy + Custom) */}
                <div className="flex flex-col gap-gutter-xs">
                  <label className="flex flex-col gap-gutter-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                        Parent Category ({categories.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setProductModalOpen(false);
                          setActiveTab('catalog');
                        }}
                        className="font-mono text-[11px] text-light-primary dark:text-dark-primary underline whitespace-nowrap shrink-0"
                      >
                        Manage Hierarchy
                      </button>
                    </div>
                    <select
                      aria-label="Product Parent Category"
                      value={prodCategory}
                      onChange={(e) => {
                        const val = e.target.value;
                        setProdCategory(val);
                        const found = categories.find((c) => c.name === val);
                        if (found && found.subcategories.length > 0) {
                          setProdSubcategory(found.subcategories[0]);
                        } else if (val === '__custom__') {
                          setProdSubcategory('__custom__');
                        }
                      }}
                      className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-body text-body-md"
                    >
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.name}>
                          {cat.name} ({cat.department})
                        </option>
                      ))}
                      <option value="__custom__">+ Custom Category...</option>
                    </select>
                  </label>
                  {prodCategory === '__custom__' && (
                    <input
                      type="text"
                      required
                      value={customCategoryInput}
                      onChange={(e) => setCustomCategoryInput(e.target.value)}
                      placeholder="Enter custom category name..."
                      aria-label="Custom Category Name"
                      className="px-gutter-md py-gutter-xs rounded border border-light-primary bg-light-surface dark:bg-dark-surface font-body text-body-md"
                    />
                  )}
                </div>

                {/* Subcategory Selector (Dynamically linked to CategoryManager + Custom) */}
                <div className="flex flex-col gap-gutter-xs">
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Child Subcategory ({subcategoriesForSelectedCategory.length} linked)
                    </span>
                    <select
                      aria-label="Product Child Subcategory"
                      value={prodSubcategory}
                      onChange={(e) => setProdSubcategory(e.target.value)}
                      className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-body text-body-md"
                    >
                      {subcategoriesForSelectedCategory.map((sub) => (
                        <option key={sub} value={sub}>
                          {sub}
                        </option>
                      ))}
                      <option value="__custom__">+ Custom Subcategory...</option>
                    </select>
                  </label>
                  {prodSubcategory === '__custom__' && (
                    <input
                      type="text"
                      required
                      value={customSubcategoryInput}
                      onChange={(e) => setCustomSubcategoryInput(e.target.value)}
                      placeholder="Enter custom subcategory name..."
                      aria-label="Custom Subcategory Name"
                      className="px-gutter-md py-gutter-xs rounded border border-light-primary bg-light-surface dark:bg-dark-surface font-body text-body-md"
                    />
                  )}
                </div>

                {/* Price & Compare-At Old Price */}
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Selling Price (QAR)
                  </span>
                  <input
                    type="text"
                    value={prodPrice}
                    onChange={(e) => setProdPrice(e.target.value)}
                    placeholder="QAR 22.00"
                    className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-mono text-mono-sm"
                  />
                </label>
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Old / Compare-at Price (Optional)
                  </span>
                  <input
                    type="text"
                    value={prodOldPrice}
                    onChange={(e) => setProdOldPrice(e.target.value)}
                    placeholder="QAR 26.00"
                    className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-mono text-mono-sm"
                  />
                </label>

                {/* Weight / Pack Variants & Promo Badge */}
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Unit / Weight Variants (comma-separated)
                  </span>
                  <input
                    type="text"
                    value={prodVariants}
                    onChange={(e) => setProdVariants(e.target.value)}
                    placeholder="500g, 1 kg, Family Pack"
                    className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-mono text-mono-sm"
                  />
                </label>
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Promo / Discount Badge (e.g. -15%, LOCAL, DEAL)
                  </span>
                  <input
                    type="text"
                    value={prodBadge}
                    onChange={(e) => setProdBadge(e.target.value)}
                    placeholder="-15% or LOCAL or BAKED TODAY"
                    className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-mono text-mono-sm"
                  />
                </label>

                {/* Stock Count & Farm/Origin Source */}
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Stock Count
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={prodStock}
                    onChange={(e) => setProdStock(Number(e.target.value))}
                    className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-body text-body-md tabular-nums"
                  />
                </label>
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Origin / Farm Source
                  </span>
                  <input
                    type="text"
                    value={prodOrigin}
                    onChange={(e) => setProdOrigin(e.target.value)}
                    placeholder="Al Khor Organic Farm, Qatar"
                    className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-body text-body-md"
                  />
                </label>
              </div>

              {/* Storage / Dietary / Nutrition Highlights */}
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Dietary, Storage &amp; Nutrition Highlights
                </span>
                <input
                  type="text"
                  value={prodNutrition}
                  onChange={(e) => setProdNutrition(e.target.value)}
                  placeholder="100% Organic • Chilled 4°C • Certified Halal"
                  className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-body text-body-md"
                />
              </label>

              {/* Product Image URL Input & Live Catalog Preview */}
              <div className="flex flex-col gap-gutter-sm p-gutter-md rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Product Image URL (or Google Drive share link)
                  </span>
                  <input
                    type="text"
                    inputMode="url"
                    name="imageUrl"
                    aria-label="Product Image URL"
                    value={prodImageUrl}
                    onChange={(e) => setProdImageUrl(e.target.value)}
                    placeholder="https://cdn.grocerflow.app/products/avocados.jpg"
                    className="w-full px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-mono text-mono-sm focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary"
                  />
                </label>

                <div className="flex flex-wrap items-center gap-gutter-xs">
                  <label className="cursor-pointer inline-flex items-center gap-1 px-gutter-sm py-1 rounded bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-label text-label-md">
                    <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                      upload
                    </span>
                    <span>Upload Local Image</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        handleProductImageFileSelect(file, (dataUrl) => {
                          setProdImageUrl(dataUrl);
                          showToast(`Loaded image ${file.name}`);
                        });
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setProdImageUrl(BANNER_PRODUCE_URL)}
                    className="px-2 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-sm hover:bg-light-surface dark:hover:bg-dark-surface"
                  >
                    Produce URL
                  </button>
                  <button
                    type="button"
                    onClick={() => setProdImageUrl(BANNER_DAIRY_URL)}
                    className="px-2 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-sm hover:bg-light-surface dark:hover:bg-dark-surface"
                  >
                    Dairy URL
                  </button>
                  <button
                    type="button"
                    onClick={() => setProdImageUrl(HERO_IMAGE_URL)}
                    className="px-2 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-sm hover:bg-light-surface dark:hover:bg-dark-surface"
                  >
                    Bakery URL
                  </button>
                </div>

                {/* Live Catalog Card Preview inside Modal */}
                <div className="flex items-center gap-gutter-md p-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low">
                  <div className="w-16 h-16 rounded overflow-hidden border border-light-outline-variant dark:border-dark-outline-variant shrink-0 bg-light-surface dark:bg-dark-surface">
                    <ResilientImage
                      src={convertDriveUrlIfNeeded(prodImageUrl) || BANNER_PRODUCE_URL}
                      alt={prodName || 'Product catalog preview'}
                      className="w-16 h-16 object-cover"
                      fallbackLabel={prodName || 'Catalog Preview'}
                    />
                  </div>
                  <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                    <div className="flex items-center justify-between gap-gutter-xs">
                      <span className="font-label text-label-md text-light-primary dark:text-dark-primary truncate">
                        {prodCategory === '__custom__' ? customCategoryInput || 'Custom' : prodCategory}{' '}
                        ›{' '}
                        {prodSubcategory === '__custom__'
                          ? customSubcategoryInput || 'Custom'
                          : prodSubcategory}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {prodBadge && (
                          <span className="px-1.5 py-0.5 rounded bg-light-primary-container text-light-on-primary-container font-mono text-[10px] font-bold">
                            {prodBadge}
                          </span>
                        )}
                        <span className="font-title text-title-md tabular-nums text-light-on-surface dark:text-dark-on-surface">
                          {prodPrice || 'QAR 0.00'}
                        </span>
                      </div>
                    </div>
                    <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface truncate">
                      {prodName || 'Untitled Product'}
                    </span>
                    <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                      SKU: {prodSku || 'GF-PRD-000'} · {prodVariants || 'Standard'}
                    </span>
                  </div>
                </div>
              </div>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Full Product Details &amp; Description
                </span>
                <textarea
                  rows={2}
                  value={prodDesc}
                  onChange={(e) => setProdDesc(e.target.value)}
                  placeholder="Describe freshness, harvest origin, pack details, and culinary uses..."
                  className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-body text-body-md"
                />
              </label>

              <div className="flex items-center justify-between gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant">
                {editingProduct ? (
                  <button
                    type="button"
                    onClick={() => {
                      deleteProduct(editingProduct.id);
                      showToast(`Removed ${editingProduct.name}`);
                      setProductModalOpen(false);
                    }}
                    className="px-gutter-md py-gutter-xs rounded border border-light-error dark:border-dark-error text-light-error dark:text-dark-error font-label text-label-md cursor-pointer"
                  >
                    Delete
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-gutter-sm">
                  <button
                    type="button"
                    onClick={() => setProductModalOpen(false)}
                    className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md cursor-pointer"
                  >
                    {editingProduct ? 'Save Changes' : 'Create Product'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Slide Banner Modal */}
      {bannerModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-gutter-md">
          <div
            role="dialog"
            aria-label={editingBanner ? 'Edit Slide Banner' : 'Add Slide Banner'}
            className="w-full max-w-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md shadow-xl"
          >
            <header className="flex items-center justify-between">
              <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                {editingBanner ? 'Edit Slide Banner' : 'New Slide Banner'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setBannerModalOpen(false);
                  setEditingBanner(null);
                }}
                aria-label="Close modal"
                className="text-light-on-surface-variant dark:text-dark-on-surface-variant cursor-pointer"
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  close
                </span>
              </button>
            </header>
            <form onSubmit={handleSaveBanner} className="flex flex-col gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Headline *
                </span>
                <input
                  required
                  type="text"
                  value={bannerTitle}
                  onChange={(e) => setBannerTitle(e.target.value)}
                  placeholder="e.g. Fresh Weekend Organic Harvest"
                  className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-body text-body-md"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Promotional Tag
                </span>
                <input
                  type="text"
                  value={bannerTag}
                  onChange={(e) => setBannerTag(e.target.value)}
                  placeholder="FRESH OFFER"
                  className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-mono text-mono-sm"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  CTA Path
                </span>
                <input
                  type="text"
                  value={bannerCta}
                  onChange={(e) => setBannerCta(e.target.value)}
                  placeholder="/store"
                  className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-mono text-mono-sm"
                />
              </label>
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Banner Image URL or Upload
                </span>
                <div className="flex items-center gap-gutter-xs">
                  <input
                    type="text"
                    value={bannerImageUrl}
                    onChange={(e) => setBannerImageUrl(e.target.value)}
                    placeholder="https://cdn.grocerflow.app/banners/produce.jpg"
                    className="flex-1 min-w-0 px-gutter-sm py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-mono text-mono-sm"
                  />
                  <label className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface dark:bg-dark-surface font-label text-label-md cursor-pointer shrink-0">
                    Upload
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          handleProductImageFileSelect(file, (url) => setBannerImageUrl(url));
                        }
                      }}
                    />
                  </label>
                </div>
              </div>
              <label className="flex items-center justify-between gap-gutter-md cursor-pointer">
                <span className="font-body text-body-md">Active on Storefront</span>
                <input
                  type="checkbox"
                  checked={bannerActive}
                  onChange={(e) => setBannerActive(e.target.checked)}
                  className="rounded border-light-outline-variant dark:border-dark-outline-variant text-light-primary dark:text-dark-primary"
                />
              </label>
              <div className="flex justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant">
                <button
                  type="button"
                  onClick={() => {
                    setBannerModalOpen(false);
                    setEditingBanner(null);
                  }}
                  className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md cursor-pointer"
                >
                  {editingBanner ? 'Save Slide' : 'Create Slide'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Coupon Modal */}
      {couponModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-gutter-md">
          <div
            role="dialog"
            aria-label="Create Coupon"
            className="w-full max-w-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md shadow-xl"
          >
            <header className="flex items-center justify-between">
              <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                New Coupon Code
              </h3>
              <button
                type="button"
                onClick={() => setCouponModalOpen(false)}
                aria-label="Close modal"
                className="text-light-on-surface-variant dark:text-dark-on-surface-variant cursor-pointer"
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  close
                </span>
              </button>
            </header>
            <form onSubmit={handleCreateCoupon} className="flex flex-col gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Coupon Code
                </span>
                <input
                  required
                  type="text"
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value)}
                  placeholder="WEEKEND10"
                  className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-mono text-mono-sm uppercase"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Terms &amp; Limit
                </span>
                <input
                  type="text"
                  value={couponDesc}
                  onChange={(e) => setCouponDesc(e.target.value)}
                  placeholder="10% off orders over $30"
                  className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-body text-body-md"
                />
              </label>
              <div className="flex justify-end gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => setCouponModalOpen(false)}
                  className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md cursor-pointer"
                >
                  Create Coupon
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Shipping Region Modal */}
      {shipRegionModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-gutter-md">
          <div
            role="dialog"
            aria-label="New Shipping Region"
            className="w-full max-w-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md shadow-xl"
          >
            <header className="flex items-center justify-between">
              <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                New Shipping Region
              </h3>
              <button
                type="button"
                onClick={() => setShipRegionModalOpen(false)}
                aria-label="Close modal"
                className="text-light-on-surface-variant dark:text-dark-on-surface-variant cursor-pointer"
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  close
                </span>
              </button>
            </header>
            <form onSubmit={handleCreateShippingRegion} className="flex flex-col gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Region / Delivery Tier Name *
                </span>
                <input
                  required
                  type="text"
                  value={shipRegionName}
                  onChange={(e) => setShipRegionName(e.target.value)}
                  placeholder="e.g. City Express Zone"
                  className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-body text-body-md"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Delivery Fee (or FREE)
                </span>
                <input
                  type="text"
                  value={shipRegionRate}
                  onChange={(e) => setShipRegionRate(e.target.value)}
                  placeholder="QAR 10.00"
                  className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-mono text-mono-sm"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Zone / ETA Note
                </span>
                <input
                  type="text"
                  value={shipRegionNote}
                  onChange={(e) => setShipRegionNote(e.target.value)}
                  placeholder="30-45 mins local courier"
                  className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-body text-body-md"
                />
              </label>
              <div className="flex justify-end gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => setShipRegionModalOpen(false)}
                  className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md cursor-pointer"
                >
                  Add Region
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <AiWriterModal />
    </SidebarShell>
  );
}
