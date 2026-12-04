import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  BANNER_DAIRY_URL,
  BANNER_PRODUCE_URL,
  HERO_IMAGE_URL,
  INITIAL_BANNERS,
  INITIAL_BRANDING,
  INITIAL_COUPONS,
  INITIAL_ONBOARDING_STEPS,
  INITIAL_ORDERS,
  INITIAL_PLANS,
  INITIAL_PRODUCTS,
  INITIAL_SHEET_SYNC_CONFIG,
  INITIAL_SHIPPING_METHODS,
  INITIAL_SYSTEM_SETTINGS,
  INITIAL_TENANTS,
  INITIAL_USERS,
} from '../data/initialData';
import { getCategoryProducts, STORE_CATEGORIES, STORE_DEPARTMENTS } from '../data/storefrontData';
import type {
  AppRoute,
  CatalogCategory,
  CatalogDepartment,
  Coupon,
  DomainConnectionStatus,
  GoogleSheetSyncConfig,
  OnboardingStep,
  Order,
  OrderStatus,
  PlatformUser,
  Product,
  ShippingMethod,
  SlideBanner,
  StoreBranding,
  SubscriptionPlan,
  SystemSettingsState,
  Tenant,
} from '../types';
import {
  addSubcategoryToCategory,
  createCatalogCategory,
  deleteCatalogCategoryWithProducts,
  ensureCategoryAndSubcategoryHierarchy,
  removeSubcategoryFromCategory,
  renameSubcategoryInCategory,
  updateProductPricingAndAvailability,
  validateAndUpdateCatalogCategory,
} from '../utils/catalogCrud';
import { getReadableContrastColor, normalizeHexColor } from '../utils/brandColor';
import { isValidHostname, normalizeDomainInput, stripWwwPrefix } from '../utils/customDomain';
import { logger } from '../utils/logger';

const INITIAL_CATALOG_DEPARTMENTS: CatalogDepartment[] = STORE_DEPARTMENTS.map((dept, idx) => ({
  id: `dept-init-${idx + 1}`,
  title: dept.title,
  subtitle: dept.subtitle,
  badge: dept.badge,
}));

const INITIAL_CATALOG_CATEGORIES: CatalogCategory[] = STORE_CATEGORIES.map((cat, idx) => {
  const dept =
    STORE_DEPARTMENTS.find((d) => d.items.includes(cat.name))?.title || 'Fresh & Daily Staples';
  return {
    id: `cat-init-${idx + 1}`,
    name: cat.name,
    department: dept,
    imageUrl: cat.img,
    subcategories: [...cat.subcategories],
    active: true,
  };
});

const INITIAL_FULL_CATALOG_PRODUCTS: Product[] = (() => {
  const catalogList: Product[] = [];
  const seenNames = new Set<string>();

  STORE_CATEGORIES.forEach((cat, catIdx) => {
    const prefix = cat.name
      .replace(/[^A-Za-z]/g, '')
      .slice(0, 3)
      .toUpperCase()
      .padEnd(3, 'X');
    const items = getCategoryProducts(cat.name);
    items.forEach((item, itemIdx) => {
      const key = item.name.toLowerCase();
      if (seenNames.has(key)) return;
      seenNames.add(key);
      catalogList.push({
        id: `prd-seed-${catIdx + 1}-${itemIdx + 1}`,
        name: item.name,
        sku: `GF-${prefix}-${101 + catIdx * 10 + itemIdx}`,
        category: cat.name,
        subcategory: item.sub || cat.subcategories[0] || 'General',
        variants: [item.unit],
        basePrice: `QAR ${item.price.toFixed(2)}`,
        oldPrice: item.oldPrice ? `QAR ${item.oldPrice.toFixed(2)}` : undefined,
        badge: item.badge || undefined,
        stock: 48 - ((itemIdx * 5) % 30),
        available: true,
        description: `Fresh ${item.name} (${item.unit}) in ${item.sub || cat.name}, available for 30-min Doha delivery.`,
        origin: 'Doha Local & Imported Selection',
        nutritionNote: 'Quality Checked • Fast 30-Min Delivery',
        imageUrl: item.img,
      });
    });
  });

  // Include any legacy INITIAL_PRODUCTS not already covered by STORE_CATEGORIES
  INITIAL_PRODUCTS.forEach((legacy) => {
    const key = legacy.name.toLowerCase();
    if (seenNames.has(key)) return;
    seenNames.add(key);
    const normalizedCat = legacy.category === 'Produce' ? 'Fruits & Vegetables' : legacy.category;
    const matchedCat = STORE_CATEGORIES.find((c) => c.name === normalizedCat);
    catalogList.push({
      ...legacy,
      category: normalizedCat,
      subcategory: legacy.subcategory || matchedCat?.subcategories[0] || 'General',
      available: legacy.available !== undefined ? legacy.available : legacy.stock > 0,
    });
  });

  return catalogList;
})();

const VALID_ROUTES: AppRoute[] = [
  '/',
  '/login',
  '/store',
  '/merchant',
  '/orders',
  '/admin',
  '/admin/users',
  '/admin/analytics',
  '/admin/settings',
];

function parseRoute(pathname: string): AppRoute {
  if (VALID_ROUTES.includes(pathname as AppRoute)) {
    return pathname as AppRoute;
  }
  return '/';
}

interface AppStateContextValue {
  route: AppRoute;
  navigate: (to: AppRoute) => void;
  isDark: boolean;
  toggleTheme: () => void;
  toastMessage: string | null;
  showToast: (msg: string) => void;

  // Authentication & Session
  authUser: PlatformUser | null;
  pendingRedirectRoute: AppRoute | null;
  setPendingRedirectRoute: (route: AppRoute | null) => void;
  loginWithCredentials: (
    email: string,
    password: string,
    targetRoute?: AppRoute,
  ) => { ok: boolean; error?: string; user?: PlatformUser };
  completeInvitedUserPassword: (
    email: string,
    inviteToken: string,
    newPassword: string,
  ) => { ok: boolean; error?: string; user?: PlatformUser };
  registerMerchantAccount: (input: {
    name: string;
    email: string;
    password: string;
    storeName: string;
    whatsappNumber: string;
  }) => { ok: boolean; error?: string; user?: PlatformUser };
  logout: () => void;

  // Store Workspace Isolation
  activeStoreKey: string;
  isCustomStore: boolean;
  switchStoreWorkspace: (
    store: { name: string; customDomain?: string; whatsappNumber?: string },
    targetRoute?: AppRoute,
  ) => void;

  // Merchant data
  onboardingSteps: OnboardingStep[];
  toggleOnboardingStep: (id: string) => void;
  departments: CatalogDepartment[];
  addDepartment: (input: {
    title: string;
    subtitle?: string;
    badge?: string;
  }) => { ok: boolean; error?: string; created?: CatalogDepartment };
  updateDepartment: (
    departmentId: string,
    updates: Partial<Pick<CatalogDepartment, 'title' | 'subtitle' | 'badge'>>,
  ) => { ok: boolean; error?: string };
  deleteDepartment: (departmentId: string, reassignToDepartment?: string) => void;
  categories: CatalogCategory[];
  addCategory: (input: {
    name: string;
    department: string;
    imageUrl?: string;
    subcategories?: string[];
  }) => { ok: boolean; error?: string; created?: CatalogCategory };
  updateCategory: (
    categoryId: string,
    updates: Partial<Pick<CatalogCategory, 'name' | 'department' | 'imageUrl' | 'subcategories' | 'active'>>,
  ) => { ok: boolean; error?: string };
  deleteCategory: (categoryId: string, reassignToCategory?: string) => void;
  addSubcategory: (categoryId: string, subcategoryName: string) => { ok: boolean; error?: string };
  renameSubcategory: (
    categoryId: string,
    oldSubcategoryName: string,
    newSubcategoryName: string,
  ) => { ok: boolean; error?: string };
  deleteSubcategory: (categoryId: string, subcategoryName: string) => void;
  products: Product[];
  addProduct: (product: Omit<Product, 'id'>) => void;
  updateProduct: (product: Product) => void;
  updateProductPricingAvailability: (
    productId: string,
    updates: {
      basePrice?: string;
      oldPrice?: string;
      stock?: number;
      available?: boolean;
    },
  ) => void;
  deleteProduct: (id: string) => void;
  upsertProductsFromSheet: (incoming: Omit<Product, 'id'>[]) => { added: number; updated: number };
  sheetSyncConfig: GoogleSheetSyncConfig;
  saveSheetSyncConfig: (config: GoogleSheetSyncConfig) => void;
  banners: SlideBanner[];
  addBanner: (banner: Omit<SlideBanner, 'id'>) => void;
  updateBanner: (banner: SlideBanner) => void;
  deleteBanner: (id: string) => void;
  branding: StoreBranding;
  saveBranding: (branding: StoreBranding) => void;
  connectCustomDomain: (
    domainInput: string,
    options?: { autoSsl?: boolean },
  ) => Promise<{
    ok: boolean;
    domain?: string;
    status?: DomainConnectionStatus;
    targetHost?: string;
    edgeIps?: string[];
    verifiedAt?: string | null;
    txtToken?: string;
    dnsRecords?: { cnames: string[]; aRecords: string[]; txtRecords: string[] };
    message?: string;
    error?: string;
  }>;
  disconnectCustomDomain: () => void;
  coupons: Coupon[];
  addCoupon: (coupon: Omit<Coupon, 'id'>) => void;
  toggleCoupon: (id: string) => void;
  shippingMethods: ShippingMethod[];
  addShippingMethod: (method: Omit<ShippingMethod, 'id'>) => void;
  updateShippingMethod: (method: ShippingMethod) => void;
  deleteShippingMethod: (id: string) => void;

  // Orders
  orders: Order[];
  updateOrderStatus: (orderId: string, status: OrderStatus) => void;
  createStoreOrder: (order: Omit<Order, 'id'>) => Order;

  // Super Admin
  tenants: Tenant[];
  addTenant: (tenant: Omit<Tenant, 'id'>) => void;
  updateTenant: (tenant: Tenant) => void;
  toggleTenantStatus: (id: string) => void;
  deleteTenant: (id: string) => { ok: boolean; error?: string };
  plans: SubscriptionPlan[];
  addPlan: (plan: Omit<SubscriptionPlan, 'id'>) => void;
  updatePlan: (plan: SubscriptionPlan) => void;
  users: PlatformUser[];
  inviteUser: (
    user: Omit<PlatformUser, 'id' | 'lastActive' | 'status' | 'inviteToken'>,
  ) => { ok: boolean; error?: string; user?: PlatformUser };
  setUserPassword: (userId: string, newPassword: string) => { ok: boolean; error?: string };
  deleteUser: (userId: string) => { ok: boolean; error?: string };
  toggleUserStatus: (id: string) => void;
  systemSettings: SystemSettingsState;
  saveSystemSettings: (settings: SystemSettingsState) => void;
}

const DEMO_STORE_KEY = 'dailyessentials';
const STORE_WORKSPACES_STORAGE_KEY = 'gf_tenant_workspaces_v1';
const ACTIVE_STORE_STORAGE_KEY = 'gf_active_store_key_v1';

interface StoreWorkspaceSnapshot {
  isCustomStore: boolean;
  onboardingSteps: OnboardingStep[];
  departments?: CatalogDepartment[];
  categories: CatalogCategory[];
  products: Product[];
  sheetSyncConfig: GoogleSheetSyncConfig;
  banners: SlideBanner[];
  branding: StoreBranding;
  coupons: Coupon[];
  shippingMethods: ShippingMethod[];
  orders: Order[];
}

function toStoreSlugKey(name: string): string {
  const cleaned = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 28);
  return cleaned || 'newstore';
}

function buildEmptyStoreWorkspace(input: {
  storeName: string;
  customDomain?: string;
  whatsappNumber?: string;
}): StoreWorkspaceSnapshot {
  const cleanName = input.storeName.trim() || 'New Store';
  const slug = toStoreSlugKey(cleanName);
  const resolvedDomain =
    input.customDomain && input.customDomain !== '—' && input.customDomain.trim()
      ? input.customDomain.trim()
      : `store.${slug}.com`;

  return {
    isCustomStore: true,
    onboardingSteps: [
      { id: 'step-1', label: '1. Store Identity & Slugs', completed: false, targetTab: 'branding' },
      { id: 'step-2', label: '2. Grocery Theme & Content', completed: false, targetTab: 'banners' },
      { id: 'step-3', label: '3. Product & Variant Catalog', completed: false, targetTab: 'catalog' },
      { id: 'step-4', label: '4. WhatsApp Checkout', completed: false, targetTab: 'branding' },
    ],
    departments: [],
    categories: [],
    products: [],
    sheetSyncConfig: {
      sheetUrl: '',
      autoSyncEnabled: false,
      lastSyncedAt: null,
      lastSyncSummary: null,
    },
    banners: [],
    branding: {
      storeName: cleanName,
      tagline: '',
      customDomain: resolvedDomain,
      primaryColorLight: '#006E0E',
      primaryColorDark: '#4CE349',
      accentColor: '#1CC029',
      logoFilename: 'default-logo.svg',
      lightLogoUrl: '',
      darkLogoFilename: 'default-dark-logo.svg',
      darkLogoUrl: '',
      faviconFilename: 'icon.svg',
      faviconUrl: '/icon.svg',
      appIconFilename: 'pwa-512x512.png',
      appIconUrl: '/pwa-512x512.png',
      whatsappNumber: input.whatsappNumber?.trim() || '',
      supportPhone: '',
      secondaryPhone: '',
      storeEmail: '',
      storeAddress: '',
      openingHours: '',
      currencyCode: 'QAR',
      instagramUrl: '',
      freeDeliveryThreshold: '',
      orderTemplate:
        'New Order {order_no} from {customer_name}:\n{items_list}\nTotal: {final_total}',
    },
    coupons: [],
    shippingMethods: [],
    orders: [],
  };
}

function buildDemoStoreWorkspace(): StoreWorkspaceSnapshot {
  return {
    isCustomStore: false,
    onboardingSteps: INITIAL_ONBOARDING_STEPS,
    departments: INITIAL_CATALOG_DEPARTMENTS,
    categories: INITIAL_CATALOG_CATEGORIES,
    products: INITIAL_FULL_CATALOG_PRODUCTS,
    sheetSyncConfig: INITIAL_SHEET_SYNC_CONFIG,
    banners: INITIAL_BANNERS,
    branding: INITIAL_BRANDING,
    coupons: INITIAL_COUPONS,
    shippingMethods: INITIAL_SHIPPING_METHODS,
    orders: INITIAL_ORDERS,
  };
}

const AppStateContext = createContext<AppStateContextValue | null>(null);

function loadStored<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function defaultImageForCategory(category: string): string {
  if (category.toLowerCase().includes('dairy')) return BANNER_DAIRY_URL;
  if (category.toLowerCase().includes('bakery')) return HERO_IMAGE_URL;
  return BANNER_PRODUCE_URL;
}

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const [route, setRoute] = useState<AppRoute>(() => parseRoute(window.location.pathname));
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem('grocerflow-theme') === 'dark';
    } catch {
      return false;
    }
  });
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<PlatformUser | null>(() => {
    const storedUser = loadStored<PlatformUser | null>('gf_auth_user_v1', null);
    if (storedUser) {
      logger.trackAuthEvent('SESSION_RESTORED', {
        userId: storedUser.id,
        email: storedUser.email,
        role: storedUser.role,
        tenantStore: storedUser.tenantStore,
      });
    }
    return storedUser;
  });
  const [pendingRedirectRoute, setPendingRedirectRoute] = useState<AppRoute | null>(null);

  const [activeStoreKey, setActiveStoreKey] = useState<string>(() => {
    try {
      return localStorage.getItem(ACTIVE_STORE_STORAGE_KEY) || DEMO_STORE_KEY;
    } catch {
      return DEMO_STORE_KEY;
    }
  });
  const [isCustomStore, setIsCustomStore] = useState<boolean>(() =>
    loadStored<boolean>('gf_is_custom_store_v1', false),
  );

  const [onboardingSteps, setOnboardingSteps] = useState<OnboardingStep[]>(() =>
    loadStored('gf_onboarding_v1', INITIAL_ONBOARDING_STEPS),
  );
  const [departments, setDepartments] = useState<CatalogDepartment[]>(() => {
    const isCustom = loadStored<boolean>('gf_is_custom_store_v1', false);
    const stored = loadStored<CatalogDepartment[] | null>('gf_departments_v1', null);
    if (stored !== null) return stored;
    return isCustom ? [] : INITIAL_CATALOG_DEPARTMENTS;
  });
  const [categories, setCategories] = useState<CatalogCategory[]>(() => {
    const stored = loadStored<CatalogCategory[] | null>('gf_categories_v1', null);
    return stored !== null ? stored : INITIAL_CATALOG_CATEGORIES;
  });
  const [products, setProducts] = useState<Product[]>(() => {
    const storedV2 = loadStored<Product[] | null>('gf_products_v2', null);
    if (storedV2 !== null) {
      return storedV2.map((p) => ({
        ...p,
        available: p.available !== undefined ? p.available : p.stock > 0,
        imageUrl: p.imageUrl || defaultImageForCategory(p.category),
      }));
    }
    const legacyV1 = loadStored<Product[] | null>('gf_products_v1', null);
    if (legacyV1 && legacyV1.length > 3) {
      return legacyV1.map((p) => ({
        ...p,
        available: p.available !== undefined ? p.available : p.stock > 0,
        imageUrl: p.imageUrl || defaultImageForCategory(p.category),
      }));
    }
    return INITIAL_FULL_CATALOG_PRODUCTS;
  });
  const [sheetSyncConfig, setSheetSyncConfig] = useState<GoogleSheetSyncConfig>(() =>
    loadStored('gf_sheet_sync_v1', INITIAL_SHEET_SYNC_CONFIG),
  );
  const [banners, setBanners] = useState<SlideBanner[]>(() => {
    const stored = loadStored<SlideBanner[] | null>('gf_banners_v1', null);
    return stored !== null ? stored : INITIAL_BANNERS;
  });
  const [branding, setBranding] = useState<StoreBranding>(() => {
    const isCustom = loadStored<boolean>('gf_is_custom_store_v1', false);
    const stored = loadStored<Partial<StoreBranding>>('gf_branding_v1', {});
    if (isCustom && stored.storeName) {
      return {
        ...buildEmptyStoreWorkspace({ storeName: stored.storeName }).branding,
        ...stored,
      };
    }
    return {
      ...INITIAL_BRANDING,
      ...stored,
    };
  });
  const [coupons, setCoupons] = useState<Coupon[]>(() => {
    const stored = loadStored<Coupon[] | null>('gf_coupons_v1', null);
    return stored !== null ? stored : INITIAL_COUPONS;
  });
  const [shippingMethods, setShippingMethods] = useState<ShippingMethod[]>(() => {
    const stored = loadStored<ShippingMethod[] | null>('gf_shipping_v1', null);
    return stored !== null ? stored : INITIAL_SHIPPING_METHODS;
  });
  const [orders, setOrders] = useState<Order[]>(() => {
    const stored = loadStored<Order[] | null>('gf_orders_v1', null);
    return stored !== null ? stored : INITIAL_ORDERS;
  });
  const [tenants, setTenants] = useState<Tenant[]>(() =>
    loadStored('gf_tenants_v1', INITIAL_TENANTS),
  );
  const [plans, setPlans] = useState<SubscriptionPlan[]>(() =>
    loadStored('gf_plans_v1', INITIAL_PLANS),
  );
  const [users, setUsers] = useState<PlatformUser[]>(() => {
    const stored = loadStored('gf_users_v1', INITIAL_USERS);
    return stored.map((u) => ({
      ...u,
      password: u.password || 'grocerflow123',
    }));
  });
  const [systemSettings, setSystemSettings] = useState<SystemSettingsState>(() =>
    loadStored('gf_settings_v1', INITIAL_SYSTEM_SETTINGS),
  );

  // Sync dark class on <html>
  useEffect(() => {
    const html = document.documentElement;
    if (isDark) {
      html.classList.add('dark');
    } else {
      html.classList.remove('dark');
    }
    try {
      localStorage.setItem('grocerflow-theme', isDark ? 'dark' : 'light');
    } catch {
      // ignore storage failure
    }
  }, [isDark]);

  // Apply store brand colors, contrast ink tokens, favicon & PWA app icon dynamically
  useEffect(() => {
    const root = document.documentElement;
    const lightPrimary = normalizeHexColor(branding.primaryColorLight, '#006E0E');
    const darkPrimary = normalizeHexColor(branding.primaryColorDark, '#4CE349');
    const accent = normalizeHexColor(branding.accentColor, '#1CC029');

    const lightOnPrimary = getReadableContrastColor(lightPrimary, '#091308', '#FFFFFF');
    const darkOnPrimary = getReadableContrastColor(darkPrimary, '#003A04', '#FFFFFF');
    const onAccent = getReadableContrastColor(accent, '#004606', '#FFFFFF');

    root.style.setProperty('--color-light-primary', lightPrimary);
    root.style.setProperty('--color-light-on-primary', lightOnPrimary);
    root.style.setProperty('--color-dark-primary', darkPrimary);
    root.style.setProperty('--color-dark-on-primary', darkOnPrimary);
    root.style.setProperty('--color-light-primary-container', accent);
    root.style.setProperty('--color-light-on-primary-container', onAccent);
    root.style.setProperty('--color-dark-primary-container', accent);
    root.style.setProperty('--color-dark-on-primary-container', onAccent);
    root.style.setProperty('--color-grocerflow-green', accent);

    const faviconHref = branding.faviconUrl?.trim() || '/icon.svg';
    const iconEl = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (iconEl) {
      iconEl.href = faviconHref;
    }

    const appleIconHref = branding.appIconUrl?.trim() || '/apple-touch-icon.png';
    const appleEl = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');
    if (appleEl) {
      appleEl.href = appleIconHref;
    }

    const themeMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.content = isDark ? darkPrimary : accent;
    }

    const appTitleMeta = document.querySelector<HTMLMetaElement>(
      'meta[name="apple-mobile-web-app-title"]',
    );
    if (appTitleMeta && branding.storeName.trim()) {
      appTitleMeta.content = branding.storeName.trim();
    }
  }, [branding, isDark]);

  // Listen to browser back/forward
  useEffect(() => {
    const handlePopState = () => {
      const nextRoute = parseRoute(window.location.pathname);
      logger.trackStateTransition('NAVIGATION', 'POPSTATE_ROUTE_CHANGE', { to: nextRoute });
      setRoute(nextRoute);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Persist collections & active store workspace snapshot
  useEffect(() => {
    try {
      localStorage.setItem(ACTIVE_STORE_STORAGE_KEY, activeStoreKey);
      localStorage.setItem('gf_is_custom_store_v1', JSON.stringify(isCustomStore));
      localStorage.setItem('gf_onboarding_v1', JSON.stringify(onboardingSteps));
      localStorage.setItem('gf_departments_v1', JSON.stringify(departments));
      localStorage.setItem('gf_categories_v1', JSON.stringify(categories));
      localStorage.setItem('gf_products_v2', JSON.stringify(products));
      localStorage.setItem('gf_sheet_sync_v1', JSON.stringify(sheetSyncConfig));
      localStorage.setItem('gf_banners_v1', JSON.stringify(banners));
      localStorage.setItem('gf_branding_v1', JSON.stringify(branding));
      localStorage.setItem('gf_coupons_v1', JSON.stringify(coupons));
      localStorage.setItem('gf_shipping_v1', JSON.stringify(shippingMethods));
      localStorage.setItem('gf_orders_v1', JSON.stringify(orders));
      localStorage.setItem('gf_tenants_v1', JSON.stringify(tenants));
      localStorage.setItem('gf_plans_v1', JSON.stringify(plans));
      localStorage.setItem('gf_users_v1', JSON.stringify(users));
      localStorage.setItem('gf_settings_v1', JSON.stringify(systemSettings));

      const workspaces = loadStored<Record<string, StoreWorkspaceSnapshot>>(
        STORE_WORKSPACES_STORAGE_KEY,
        {},
      );
      workspaces[activeStoreKey] = {
        isCustomStore,
        onboardingSteps,
        departments,
        categories,
        products,
        sheetSyncConfig,
        banners,
        branding,
        coupons,
        shippingMethods,
        orders,
      };
      localStorage.setItem(STORE_WORKSPACES_STORAGE_KEY, JSON.stringify(workspaces));

      if (authUser) {
        localStorage.setItem('gf_auth_user_v1', JSON.stringify(authUser));
      } else {
        localStorage.removeItem('gf_auth_user_v1');
      }
    } catch {
      // ignore storage quota errors
    }
  }, [
    activeStoreKey,
    isCustomStore,
    onboardingSteps,
    departments,
    categories,
    products,
    sheetSyncConfig,
    banners,
    branding,
    coupons,
    shippingMethods,
    orders,
    tenants,
    plans,
    users,
    systemSettings,
    authUser,
  ]);

  const navigate = useCallback((to: AppRoute) => {
    const from = window.location.pathname;
    if (from !== to) {
      window.history.pushState({}, '', to);
    }
    setRoute(to);
    logger.trackStateTransition('NAVIGATION', 'ROUTE_CHANGED', { from, to });
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  const toggleTheme = useCallback(() => {
    setIsDark((prev) => {
      const next = !prev;
      logger.trackStateTransition('SYSTEM', 'THEME_TOGGLED', {
        theme: next ? 'dark' : 'light',
      });
      return next;
    });
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 2800);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const toggleOnboardingStep = useCallback((id: string) => {
    setOnboardingSteps((prev) =>
      prev.map((s) => (s.id === id ? { ...s, completed: !s.completed } : s)),
    );
    logger.trackStateTransition('STATE', 'ONBOARDING_STEP_TOGGLED', { stepId: id });
  }, []);

  const addDepartment = useCallback(
    (input: { title: string; subtitle?: string; badge?: string }) => {
      const cleanTitle = input.title.trim();
      if (!cleanTitle) {
        return { ok: false, error: 'Department name is required.' };
      }
      if (departments.some((d) => d.title.toLowerCase() === cleanTitle.toLowerCase())) {
        return { ok: false, error: `Department "${cleanTitle}" already exists.` };
      }
      const created: CatalogDepartment = {
        id: `dept-${Date.now()}`,
        title: cleanTitle,
        subtitle: input.subtitle?.trim() || 'Fresh selection & curated store aisles',
        badge: input.badge?.trim() || 'Featured',
      };
      setDepartments((prev) => [...prev, created]);
      logger.trackStateTransition('CATALOG', 'DEPARTMENT_ADDED', {
        departmentId: created.id,
        title: created.title,
      });
      return { ok: true, created };
    },
    [departments],
  );

  const updateDepartment = useCallback(
    (
      departmentId: string,
      updates: Partial<Pick<CatalogDepartment, 'title' | 'subtitle' | 'badge'>>,
    ) => {
      const existing = departments.find((d) => d.id === departmentId);
      if (!existing) {
        return { ok: false, error: 'Department not found.' };
      }
      const nextTitle = updates.title !== undefined ? updates.title.trim() : existing.title;
      if (!nextTitle) {
        return { ok: false, error: 'Department name cannot be empty.' };
      }
      if (
        departments.some(
          (d) => d.id !== departmentId && d.title.toLowerCase() === nextTitle.toLowerCase(),
        )
      ) {
        return { ok: false, error: `Department "${nextTitle}" already exists.` };
      }
      const updatedDept: CatalogDepartment = {
        ...existing,
        title: nextTitle,
        subtitle: updates.subtitle !== undefined ? updates.subtitle.trim() : existing.subtitle,
        badge: updates.badge !== undefined ? updates.badge.trim() : existing.badge,
      };
      setDepartments((prev) => prev.map((d) => (d.id === departmentId ? updatedDept : d)));
      if (nextTitle !== existing.title) {
        setCategories((prev) =>
          prev.map((c) =>
            c.department.toLowerCase() === existing.title.toLowerCase()
              ? { ...c, department: nextTitle }
              : c,
          ),
        );
      }
      logger.trackStateTransition('CATALOG', 'DEPARTMENT_UPDATED', {
        departmentId,
        title: nextTitle,
      });
      return { ok: true };
    },
    [departments],
  );

  const deleteDepartment = useCallback(
    (departmentId: string, reassignToDepartment?: string) => {
      const target = departments.find((d) => d.id === departmentId);
      if (!target) return;
      const remaining = departments.filter((d) => d.id !== departmentId);
      setDepartments(remaining);
      const fallbackDept = reassignToDepartment?.trim() || remaining[0]?.title || 'General';
      setCategories((prev) =>
        prev.map((c) =>
          c.department.toLowerCase() === target.title.toLowerCase()
            ? { ...c, department: fallbackDept }
            : c,
        ),
      );
      logger.trackStateTransition('CATALOG', 'DEPARTMENT_DELETED', {
        departmentId,
        title: target.title,
        reassignToDepartment: fallbackDept,
      });
    },
    [departments],
  );

  const addCategory = useCallback(
    (input: {
      name: string;
      department: string;
      imageUrl?: string;
      subcategories?: string[];
    }) => {
      const cleanDept = input.department.trim() || departments[0]?.title || 'General';
      if (!departments.some((d) => d.title.toLowerCase() === cleanDept.toLowerCase())) {
        setDepartments((prev) => [
          ...prev,
          {
            id: `dept-${Date.now()}`,
            title: cleanDept,
            subtitle: 'Fresh selection & curated store aisles',
            badge: 'Featured',
          },
        ]);
      }
      const result = createCatalogCategory(categories, {
        ...input,
        department: cleanDept,
        imageUrl: input.imageUrl || defaultImageForCategory(input.name),
      });
      if (!result.created) {
        return { ok: false, error: result.error };
      }
      setCategories(result.categories);
      logger.trackStateTransition('CATALOG', 'CATEGORY_ADDED', {
        name: input.name,
        department: cleanDept,
      });
      return { ok: true, created: result.created };
    },
    [categories, departments],
  );

  const updateCategory = useCallback(
    (
      categoryId: string,
      updates: Partial<Pick<CatalogCategory, 'name' | 'department' | 'imageUrl' | 'subcategories' | 'active'>>,
    ) => {
      const cleanDept = updates.department?.trim();
      if (cleanDept && !departments.some((d) => d.title.toLowerCase() === cleanDept.toLowerCase())) {
        setDepartments((prev) => [
          ...prev,
          {
            id: `dept-${Date.now()}`,
            title: cleanDept,
            subtitle: 'Fresh selection & curated store aisles',
            badge: 'Featured',
          },
        ]);
      }
      const result = validateAndUpdateCatalogCategory(categories, categoryId, updates);
      if (!result.updated) {
        return { ok: false, error: result.error };
      }
      setCategories(result.categories);
      if (result.previousName && result.updated.name !== result.previousName) {
        const prevName = result.previousName;
        const nextName = result.updated.name;
        setProducts((prev) =>
          prev.map((p) =>
            p.category.toLowerCase() === prevName.toLowerCase() ||
            (prevName === 'Fruits & Vegetables' && p.category === 'Produce')
              ? { ...p, category: nextName }
              : p,
          ),
        );
      }
      logger.trackStateTransition('CATALOG', 'CATEGORY_UPDATED', {
        categoryId,
        updates,
      });
      return { ok: true };
    },
    [categories, departments],
  );

  const deleteCategory = useCallback(
    (categoryId: string, reassignToCategory?: string) => {
      const result = deleteCatalogCategoryWithProducts(
        categories,
        products,
        categoryId,
        reassignToCategory,
      );
      setCategories(result.categories);
      if (reassignToCategory && result.reassignedCount > 0) {
        setProducts(result.products);
      }
      logger.trackStateTransition('CATALOG', 'CATEGORY_DELETED', {
        categoryId,
        deletedName: result.deleted?.name,
        reassignToCategory,
        reassignedCount: result.reassignedCount,
      });
    },
    [categories, products],
  );

  const addSubcategory = useCallback(
    (categoryId: string, subcategoryName: string) => {
      const result = addSubcategoryToCategory(categories, categoryId, subcategoryName);
      if (!result.added) {
        return { ok: false, error: result.error };
      }
      setCategories(result.categories);
      logger.trackStateTransition('CATALOG', 'SUBCATEGORY_ADDED', {
        categoryId,
        subcategoryName,
      });
      return { ok: true };
    },
    [categories],
  );

  const renameSubcategory = useCallback(
    (categoryId: string, oldSubcategoryName: string, newSubcategoryName: string) => {
      const existing = categories.find((c) => c.id === categoryId);
      if (!existing) {
        return { ok: false, error: 'Category not found.' };
      }
      const cleanNew = newSubcategoryName.trim();
      if (!cleanNew) {
        return { ok: false, error: 'Subcategory name is required.' };
      }
      const nextCategories = renameSubcategoryInCategory(
        categories,
        categoryId,
        oldSubcategoryName,
        cleanNew,
      );
      setCategories(nextCategories);
      setProducts((prev) =>
        prev.map((p) =>
          p.category === existing.name && p.subcategory === oldSubcategoryName
            ? { ...p, subcategory: cleanNew }
            : p,
        ),
      );
      logger.trackStateTransition('CATALOG', 'SUBCATEGORY_RENAMED', {
        categoryId,
        oldSubcategoryName,
        newSubcategoryName: cleanNew,
      });
      return { ok: true };
    },
    [categories],
  );

  const deleteSubcategory = useCallback(
    (categoryId: string, subcategoryName: string) => {
      const targetCat = categories.find((c) => c.id === categoryId);
      const nextCategories = removeSubcategoryFromCategory(categories, categoryId, subcategoryName);
      setCategories(nextCategories);
      if (targetCat) {
        const updatedCat = nextCategories.find((c) => c.id === categoryId);
        const fallbackSub = updatedCat?.subcategories[0] || 'General';
        setProducts((prev) =>
          prev.map((p) =>
            (p.category.toLowerCase() === targetCat.name.toLowerCase() ||
              (targetCat.name === 'Fruits & Vegetables' && p.category === 'Produce')) &&
            (p.subcategory || '').toLowerCase() === subcategoryName.toLowerCase()
              ? { ...p, subcategory: fallbackSub }
              : p,
          ),
        );
      }
      logger.trackStateTransition('CATALOG', 'SUBCATEGORY_DELETED', {
        categoryId,
        subcategoryName,
      });
    },
    [categories],
  );

  const addProduct = useCallback((product: Omit<Product, 'id'>) => {
    const id = `prd-${Date.now()}`;
    const resolvedImage = product.imageUrl || defaultImageForCategory(product.category);
    setCategories((prev) =>
      ensureCategoryAndSubcategoryHierarchy(prev, {
        categoryName: product.category,
        subcategoryName: product.subcategory,
        imageUrl: resolvedImage,
      }),
    );
    setProducts((prev) => [
      {
        ...product,
        available: product.available !== undefined ? product.available : product.stock > 0,
        imageUrl: resolvedImage,
        id,
      },
      ...prev,
    ]);
    logger.trackStateTransition('CATALOG', 'PRODUCT_ADDED', {
      productId: id,
      sku: product.sku,
      name: product.name,
      category: product.category,
    });
  }, []);

  const updateProduct = useCallback((product: Product) => {
    setCategories((prev) =>
      ensureCategoryAndSubcategoryHierarchy(prev, {
        categoryName: product.category,
        subcategoryName: product.subcategory,
        imageUrl: product.imageUrl || defaultImageForCategory(product.category),
      }),
    );
    setProducts((prev) => prev.map((p) => (p.id === product.id ? product : p)));
    logger.trackStateTransition('CATALOG', 'PRODUCT_UPDATED', {
      productId: product.id,
      sku: product.sku,
      name: product.name,
    });
  }, []);

  const updateProductPricingAvailability = useCallback(
    (
      productId: string,
      updates: {
        basePrice?: string;
        oldPrice?: string;
        stock?: number;
        available?: boolean;
      },
    ) => {
      setProducts((prev) => updateProductPricingAndAvailability(prev, productId, updates));
      logger.trackStateTransition('CATALOG', 'PRODUCT_PRICING_AVAILABILITY_UPDATED', {
        productId,
        updates,
      });
    },
    [],
  );

  const deleteProduct = useCallback((id: string) => {
    setProducts((prev) => prev.filter((p) => p.id !== id));
    logger.trackStateTransition('CATALOG', 'PRODUCT_DELETED', { productId: id });
  }, []);

  const upsertProductsFromSheet = useCallback((incoming: Omit<Product, 'id'>[]) => {
    let added = 0;
    let updated = 0;
    setProducts((prev) => {
      const next = [...prev];
      incoming.forEach((item, idx) => {
        const existingIndex = next.findIndex(
          (p) => p.sku.toLowerCase() === item.sku.toLowerCase(),
        );
        const resolvedImg = item.imageUrl || defaultImageForCategory(item.category);
        if (existingIndex >= 0) {
          updated += 1;
          next[existingIndex] = {
            ...next[existingIndex],
            ...item,
            imageUrl: item.imageUrl || next[existingIndex].imageUrl || resolvedImg,
          };
        } else {
          added += 1;
          next.push({
            ...item,
            imageUrl: resolvedImg,
            id: `prd-sheet-${Date.now()}-${idx}`,
          });
        }
      });
      return next;
    });
    logger.trackStateTransition('CATALOG', 'SHEET_PRODUCTS_UPSERTED', {
      incomingCount: incoming.length,
      added,
      updated,
    });
    return { added, updated };
  }, []);

  const saveSheetSyncConfig = useCallback((config: GoogleSheetSyncConfig) => {
    setSheetSyncConfig(config);
    logger.trackStateTransition('CATALOG', 'SHEET_SYNC_CONFIG_SAVED', {
      sheetUrl: config.sheetUrl,
      autoSyncEnabled: config.autoSyncEnabled,
    });
  }, []);

  const addBanner = useCallback((banner: Omit<SlideBanner, 'id'>) => {
    const id = `slide-${Date.now()}`;
    setBanners((prev) => [...prev, { ...banner, id }]);
    logger.trackStateTransition('STATE', 'BANNER_ADDED', { bannerId: id, title: banner.title });
  }, []);

  const updateBanner = useCallback((banner: SlideBanner) => {
    setBanners((prev) => prev.map((b) => (b.id === banner.id ? banner : b)));
    logger.trackStateTransition('STATE', 'BANNER_UPDATED', {
      bannerId: banner.id,
      title: banner.title,
      active: banner.active,
    });
  }, []);

  const deleteBanner = useCallback((id: string) => {
    setBanners((prev) => prev.filter((b) => b.id !== id));
    logger.trackStateTransition('STATE', 'BANNER_DELETED', { bannerId: id });
  }, []);

  const saveBranding = useCallback(
    (next: StoreBranding) => {
      setBranding(next);
      const normalizedDomain = normalizeDomainInput(next.customDomain || '');
      if (normalizedDomain) {
        setTenants((prev) =>
          prev.map((t) =>
            toStoreSlugKey(t.name) === activeStoreKey
              ? {
                  ...t,
                  customDomain: normalizedDomain,
                  customDomainStatus: next.customDomainStatus || t.customDomainStatus,
                }
              : t,
          ),
        );
      }
      logger.trackStateTransition('STATE', 'BRANDING_UPDATED', {
        storeName: next.storeName,
        customDomain: next.customDomain,
      });
    },
    [activeStoreKey],
  );

  const connectCustomDomain = useCallback(
    async (domainInput: string, options?: { autoSsl?: boolean }) => {
      const normalized = normalizeDomainInput(domainInput);
      if (!isValidHostname(normalized)) {
        return {
          ok: false,
          error: 'Please enter a valid domain name (e.g., shop.yourstore.com or yourstore.com).',
        };
      }

      const conflictTenant = tenants.find(
        (t) =>
          toStoreSlugKey(t.name) !== activeStoreKey &&
          normalizeDomainInput(t.customDomain) === normalized,
      );
      if (conflictTenant) {
        return {
          ok: false,
          error: `Domain "${normalized}" is already connected to "${conflictTenant.name}".`,
        };
      }

      const txtToken =
        branding.customDomainTxtToken ||
        `gf-verify-${activeStoreKey}-${Math.random().toString(36).slice(2, 8)}`;

      let status: DomainConnectionStatus = 'PENDING_DNS';
      let verifiedAt: string | null = null;
      let targetHost = normalizeDomainInput(systemSettings.cnameTarget) || 'cname.grocerflow.app';
      let edgeIps: string[] = [];
      let dnsRecords: { cnames: string[]; aRecords: string[]; txtRecords: string[] } = {
        cnames: [],
        aRecords: [],
        txtRecords: [],
      };
      let message = `${normalized} is bound to your store. Add the DNS record below at your registrar to activate live traffic.`;

      try {
        const resp = await fetch('/api/domains/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            domain: normalized,
            cnameTarget: targetHost,
            txtToken,
          }),
        });
        const data = (await resp.json()) as {
          status?: DomainConnectionStatus;
          verifiedAt?: string | null;
          targetHost?: string;
          edgeIps?: string[];
          dnsRecords?: { cnames: string[]; aRecords: string[]; txtRecords: string[] };
          message?: string;
          error?: string;
        };
        if (resp.ok && data.status) {
          status = data.status;
          verifiedAt = data.verifiedAt ?? null;
          targetHost = data.targetHost || targetHost;
          if (Array.isArray(data.edgeIps)) edgeIps = data.edgeIps;
          if (data.dnsRecords) dnsRecords = data.dnsRecords;
          if (data.message) message = data.message;
        }
      } catch {
        // Keep domain bound in PENDING_DNS if verification endpoint is temporarily unreachable
      }

      const nextBranding: StoreBranding = {
        ...branding,
        customDomain: normalized,
        customDomainStatus: status,
        customDomainVerifiedAt: verifiedAt,
        customDomainTxtToken: txtToken,
        customDomainAutoSsl: options?.autoSsl !== undefined ? options.autoSsl : true,
      };
      setBranding(nextBranding);
      setTenants((prev) =>
        prev.map((t) =>
          toStoreSlugKey(t.name) === activeStoreKey
            ? { ...t, customDomain: normalized, customDomainStatus: status }
            : t,
        ),
      );

      logger.trackStateTransition('STATE', 'CUSTOM_DOMAIN_CONNECTED', {
        storeKey: activeStoreKey,
        domain: normalized,
        status,
      });

      return {
        ok: true,
        domain: normalized,
        status,
        targetHost,
        edgeIps,
        verifiedAt,
        txtToken,
        dnsRecords,
        message,
      };
    },
    [tenants, activeStoreKey, branding, systemSettings.cnameTarget],
  );

  const disconnectCustomDomain = useCallback(() => {
    const fallbackDomain = isCustomStore
      ? `store.${activeStoreKey}.com`
      : 'store.dailyessentials.com';
    setBranding((prev) => ({
      ...prev,
      customDomain: fallbackDomain,
      customDomainStatus: 'NOT_CONFIGURED',
      customDomainVerifiedAt: null,
    }));
    setTenants((prev) =>
      prev.map((t) =>
        toStoreSlugKey(t.name) === activeStoreKey
          ? { ...t, customDomain: '—', customDomainStatus: 'NOT_CONFIGURED' }
          : t,
      ),
    );
    logger.trackStateTransition('STATE', 'CUSTOM_DOMAIN_DISCONNECTED', {
      storeKey: activeStoreKey,
    });
  }, [activeStoreKey, isCustomStore]);

  const addCoupon = useCallback((coupon: Omit<Coupon, 'id'>) => {
    const id = `cup-${Date.now()}`;
    setCoupons((prev) => [{ ...coupon, id }, ...prev]);
    logger.trackStateTransition('STATE', 'COUPON_ADDED', { couponId: id, code: coupon.code });
  }, []);

  const toggleCoupon = useCallback((id: string) => {
    setCoupons((prev) =>
      prev.map((c) => (c.id === id ? { ...c, active: !c.active } : c)),
    );
    logger.trackStateTransition('STATE', 'COUPON_TOGGLED', { couponId: id });
  }, []);

  const addShippingMethod = useCallback((method: Omit<ShippingMethod, 'id'>) => {
    const id = `ship-${Date.now()}`;
    setShippingMethods((prev) => [...prev, { ...method, id }]);
    logger.trackStateTransition('STATE', 'SHIPPING_METHOD_ADDED', {
      methodId: id,
      name: method.name,
      rate: method.rate,
    });
  }, []);

  const updateShippingMethod = useCallback((method: ShippingMethod) => {
    setShippingMethods((prev) => prev.map((m) => (m.id === method.id ? method : m)));
    logger.trackStateTransition('STATE', 'SHIPPING_METHOD_UPDATED', {
      methodId: method.id,
      name: method.name,
      rate: method.rate,
      isFree: method.isFree,
    });
  }, []);

  const deleteShippingMethod = useCallback((id: string) => {
    setShippingMethods((prev) => prev.filter((m) => m.id !== id));
    logger.trackStateTransition('STATE', 'SHIPPING_METHOD_DELETED', { methodId: id });
  }, []);

  const updateOrderStatus = useCallback((orderId: string, status: OrderStatus) => {
    setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, status } : o)));
    logger.trackStateTransition('ORDER', 'ORDER_STATUS_UPDATED', { orderId, status });
  }, []);

  const createStoreOrder = useCallback((order: Omit<Order, 'id'>): Order => {
    const newOrder: Order = {
      ...order,
      id: `ord-${Date.now()}`,
    };
    setOrders((prev) => [newOrder, ...prev]);
    logger.trackStateTransition('ORDER', 'ORDER_CREATED', {
      orderId: newOrder.id,
      orderNo: newOrder.orderNo,
      total: newOrder.total,
      itemsCount: newOrder.itemsCount,
    });
    return newOrder;
  }, []);

  const applyWorkspaceSnapshot = useCallback(
    (targetKey: string, nextSnapshot: StoreWorkspaceSnapshot) => {
      try {
        const workspaces = loadStored<Record<string, StoreWorkspaceSnapshot>>(
          STORE_WORKSPACES_STORAGE_KEY,
          {},
        );
        workspaces[activeStoreKey] = {
          isCustomStore,
          onboardingSteps,
          departments,
          categories,
          products,
          sheetSyncConfig,
          banners,
          branding,
          coupons,
          shippingMethods,
          orders,
        };
        workspaces[targetKey] = nextSnapshot;
        localStorage.setItem(STORE_WORKSPACES_STORAGE_KEY, JSON.stringify(workspaces));
      } catch {
        // ignore storage failures
      }

      setActiveStoreKey(targetKey);
      setIsCustomStore(nextSnapshot.isCustomStore);
      setOnboardingSteps(nextSnapshot.onboardingSteps);
      setDepartments(
        nextSnapshot.departments ??
          (nextSnapshot.isCustomStore ? [] : INITIAL_CATALOG_DEPARTMENTS),
      );
      setCategories(nextSnapshot.categories);
      setProducts(nextSnapshot.products);
      setSheetSyncConfig(nextSnapshot.sheetSyncConfig);
      setBanners(nextSnapshot.banners);
      setBranding(nextSnapshot.branding);
      setCoupons(nextSnapshot.coupons);
      setShippingMethods(nextSnapshot.shippingMethods);
      setOrders(nextSnapshot.orders);
    },
    [
      activeStoreKey,
      isCustomStore,
      onboardingSteps,
      departments,
      categories,
      products,
      sheetSyncConfig,
      banners,
      branding,
      coupons,
      shippingMethods,
      orders,
    ],
  );

  const switchStoreWorkspace = useCallback(
    (
      store: { name: string; customDomain?: string; whatsappNumber?: string },
      targetRoute?: AppRoute,
    ) => {
      const targetKey = toStoreSlugKey(store.name);
      const workspaces = loadStored<Record<string, StoreWorkspaceSnapshot>>(
        STORE_WORKSPACES_STORAGE_KEY,
        {},
      );
      const existing = workspaces[targetKey];
      const snapshot =
        existing ||
        (targetKey === DEMO_STORE_KEY
          ? buildDemoStoreWorkspace()
          : buildEmptyStoreWorkspace({
              storeName: store.name,
              customDomain: store.customDomain,
              whatsappNumber: store.whatsappNumber,
            }));

      applyWorkspaceSnapshot(targetKey, snapshot);
      logger.trackStateTransition('ADMIN', 'STORE_WORKSPACE_SWITCHED', {
        targetKey,
        storeName: store.name,
        isCustomStore: snapshot.isCustomStore,
      });
      if (targetRoute) {
        navigate(targetRoute);
      }
    },
    [applyWorkspaceSnapshot, navigate],
  );

  // Automatic multi-tenant routing when visited via custom domain or ?domain=<host>
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const queryDomain = normalizeDomainInput(
      params.get('domain') || params.get('store_domain') || '',
    );
    const currentHost = normalizeDomainInput(window.location.hostname);
    const isPlatformHost =
      !currentHost ||
      currentHost === 'localhost' ||
      currentHost === '127.0.0.1' ||
      currentHost.endsWith('.run.app') ||
      currentHost.endsWith('.web.app') ||
      currentHost.endsWith('.firebaseapp.com');

    const incomingDomain = queryDomain || (!isPlatformHost ? currentHost : '');
    if (!incomingDomain) return;

    const matchedTenant =
      tenants.find(
        (t) =>
          normalizeDomainInput(t.customDomain) === incomingDomain ||
          normalizeDomainInput(t.subdomain) === incomingDomain,
      ) ||
      tenants.find(
        (t) =>
          stripWwwPrefix(t.customDomain) !== '' &&
          stripWwwPrefix(t.customDomain) !== '—' &&
          stripWwwPrefix(t.customDomain) === stripWwwPrefix(incomingDomain),
      );
    if (!matchedTenant) return;

    const targetKey = toStoreSlugKey(matchedTenant.name);
    if (targetKey !== activeStoreKey) {
      switchStoreWorkspace(
        { name: matchedTenant.name, customDomain: matchedTenant.customDomain },
        window.location.pathname === '/' ? '/store' : undefined,
      );
    } else if (
      window.location.pathname === '/' ||
      (queryDomain && window.location.pathname !== '/store')
    ) {
      navigate('/store');
    }
  }, [tenants, activeStoreKey, switchStoreWorkspace, navigate]);

  const addTenant = useCallback((tenant: Omit<Tenant, 'id'>) => {
    const id = `ten-${Date.now()}`;
    setTenants((prev) => [{ ...tenant, id }, ...prev]);

    // Pre-seed a completely empty workspace for newly provisioned tenant stores
    try {
      const targetKey = toStoreSlugKey(tenant.name);
      const workspaces = loadStored<Record<string, StoreWorkspaceSnapshot>>(
        STORE_WORKSPACES_STORAGE_KEY,
        {},
      );
      if (!workspaces[targetKey] && targetKey !== DEMO_STORE_KEY) {
        workspaces[targetKey] = buildEmptyStoreWorkspace({
          storeName: tenant.name,
          customDomain: tenant.customDomain,
        });
        localStorage.setItem(STORE_WORKSPACES_STORAGE_KEY, JSON.stringify(workspaces));
      }
    } catch {
      // ignore storage errors
    }

    logger.trackStateTransition('ADMIN', 'TENANT_ADDED', {
      tenantId: id,
      name: tenant.name,
      plan: tenant.plan,
    });
  }, []);

  const updateTenant = useCallback((tenant: Tenant) => {
    setTenants((prev) => prev.map((t) => (t.id === tenant.id ? tenant : t)));
    logger.trackStateTransition('ADMIN', 'TENANT_UPDATED', {
      tenantId: tenant.id,
      name: tenant.name,
      status: tenant.status,
    });
  }, []);

  const toggleTenantStatus = useCallback((id: string) => {
    setTenants((prev) =>
      prev.map((t) =>
        t.id === id
          ? { ...t, status: t.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE' }
          : t,
      ),
    );
    logger.trackStateTransition('ADMIN', 'TENANT_STATUS_TOGGLED', { tenantId: id });
  }, []);

  const deleteTenant = useCallback(
    (id: string): { ok: boolean; error?: string } => {
      const target = tenants.find((t) => t.id === id);
      if (!target) {
        return { ok: false, error: 'Tenant store not found.' };
      }

      const targetKey = toStoreSlugKey(target.name);
      const remainingTenants = tenants.filter((t) => t.id !== id);
      setTenants(remainingTenants);

      if (activeStoreKey === targetKey) {
        const nextTenant = remainingTenants[0];
        const fallbackKey = nextTenant ? toStoreSlugKey(nextTenant.name) : DEMO_STORE_KEY;
        const workspaces = loadStored<Record<string, StoreWorkspaceSnapshot>>(
          STORE_WORKSPACES_STORAGE_KEY,
          {},
        );
        const fallbackSnapshot =
          workspaces[fallbackKey] ||
          (fallbackKey === DEMO_STORE_KEY || !nextTenant
            ? buildDemoStoreWorkspace()
            : buildEmptyStoreWorkspace({
                storeName: nextTenant.name,
                customDomain: nextTenant.customDomain,
              }));
        applyWorkspaceSnapshot(fallbackKey, fallbackSnapshot);
      }

      try {
        const workspaces = loadStored<Record<string, StoreWorkspaceSnapshot>>(
          STORE_WORKSPACES_STORAGE_KEY,
          {},
        );
        if (workspaces[targetKey]) {
          delete workspaces[targetKey];
          localStorage.setItem(STORE_WORKSPACES_STORAGE_KEY, JSON.stringify(workspaces));
        }
      } catch {
        // ignore storage errors
      }

      logger.trackStateTransition('ADMIN', 'TENANT_DELETED', {
        tenantId: id,
        name: target.name,
      });
      return { ok: true };
    },
    [tenants, activeStoreKey, applyWorkspaceSnapshot],
  );

  const addPlan = useCallback((plan: Omit<SubscriptionPlan, 'id'>) => {
    const id = `plan-${Date.now()}`;
    setPlans((prev) => [...prev, { ...plan, id }]);
    logger.trackStateTransition('ADMIN', 'PLAN_ADDED', { planId: id, name: plan.name });
  }, []);

  const updatePlan = useCallback((plan: SubscriptionPlan) => {
    setPlans((prev) => prev.map((p) => (p.id === plan.id ? plan : p)));
    logger.trackStateTransition('ADMIN', 'PLAN_UPDATED', {
      planId: plan.id,
      name: plan.name,
      monthlyPrice: plan.monthlyPrice,
    });
  }, []);

  const inviteUser = useCallback(
    (
      user: Omit<PlatformUser, 'id' | 'lastActive' | 'status' | 'inviteToken'>,
    ): { ok: boolean; error?: string; user?: PlatformUser } => {
      const normalizedEmail = user.email.trim().toLowerCase();
      if (!user.name.trim() || !normalizedEmail) {
        return { ok: false, error: 'Name and email address are required.' };
      }
      if (users.some((u) => u.email.trim().toLowerCase() === normalizedEmail)) {
        return { ok: false, error: 'An account with this email address already exists.' };
      }
      const trimmedPassword = user.password?.trim() || '';
      if (trimmedPassword && trimmedPassword.length < 4) {
        return { ok: false, error: 'Password must be at least 4 characters.' };
      }

      const id = `usr-${Date.now()}`;
      const nowLabel = new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
      const inviteToken = trimmedPassword
        ? undefined
        : `inv_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;

      const createdUser: PlatformUser = {
        ...user,
        name: user.name.trim(),
        email: normalizedEmail,
        password: trimmedPassword || undefined,
        inviteToken,
        id,
        lastActive: nowLabel,
        status: 'ACTIVE',
      };

      setUsers((prev) => [createdUser, ...prev]);
      logger.trackStateTransition('ADMIN', 'USER_INVITED', {
        userId: id,
        email: createdUser.email,
        role: createdUser.role,
        tenantStore: createdUser.tenantStore,
        passwordSet: Boolean(trimmedPassword),
      });
      return { ok: true, user: createdUser };
    },
    [users],
  );

  const setUserPassword = useCallback(
    (userId: string, newPassword: string): { ok: boolean; error?: string } => {
      const trimmed = newPassword.trim();
      if (trimmed.length < 4) {
        return { ok: false, error: 'Password must be at least 4 characters.' };
      }
      const target = users.find((u) => u.id === userId);
      if (!target) {
        return { ok: false, error: 'User account not found.' };
      }
      setUsers((prev) =>
        prev.map((u) =>
          u.id === userId ? { ...u, password: trimmed, inviteToken: undefined } : u,
        ),
      );
      if (authUser?.id === userId) {
        setAuthUser((prev) =>
          prev ? { ...prev, password: trimmed, inviteToken: undefined } : prev,
        );
      }
      logger.trackStateTransition('ADMIN', 'USER_PASSWORD_UPDATED', {
        userId,
        email: target.email,
      });
      return { ok: true };
    },
    [users, authUser],
  );

  const deleteUser = useCallback(
    (userId: string): { ok: boolean; error?: string } => {
      const target = users.find((u) => u.id === userId);
      if (!target) {
        return { ok: false, error: 'User account not found.' };
      }
      if (target.role === 'SUPER_ADMIN') {
        return { ok: false, error: 'Super Admin accounts cannot be removed.' };
      }
      if (authUser?.id === userId) {
        return { ok: false, error: 'Cannot remove the currently signed-in account.' };
      }
      setUsers((prev) => prev.filter((u) => u.id !== userId));
      logger.trackStateTransition('ADMIN', 'USER_DELETED', {
        userId,
        email: target.email,
        role: target.role,
      });
      return { ok: true };
    },
    [users, authUser],
  );

  const toggleUserStatus = useCallback((id: string) => {
    setUsers((prev) =>
      prev.map((u) =>
        u.id === id
          ? { ...u, status: u.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE' }
          : u,
      ),
    );
    logger.trackStateTransition('ADMIN', 'USER_STATUS_TOGGLED', { userId: id });
  }, []);

  const saveSystemSettings = useCallback((settings: SystemSettingsState) => {
    setSystemSettings(settings);
    logger.trackStateTransition('ADMIN', 'SYSTEM_SETTINGS_SAVED', {
      platformName: settings.platformName,
      rootDomain: settings.rootDomain,
    });
  }, []);

  const loginWithCredentials = useCallback(
    (
      email: string,
      password: string,
      targetRoute?: AppRoute,
    ): { ok: boolean; error?: string; user?: PlatformUser } => {
      const normalizedEmail = email.trim().toLowerCase();
      const trimmedPass = password.trim();
      if (!normalizedEmail) {
        logger.trackAuthEvent('LOGIN_FAILURE', { reason: 'EMPTY_EMAIL' });
        return { ok: false, error: 'Please enter your work email address.' };
      }
      if (!trimmedPass || trimmedPass.length < 4) {
        logger.trackAuthEvent('LOGIN_FAILURE', {
          email: normalizedEmail,
          reason: 'INVALID_PASSWORD_LENGTH',
        });
        return { ok: false, error: 'Please enter a valid password (minimum 4 characters).' };
      }

      const matched = users.find((u) => u.email.toLowerCase() === normalizedEmail);
      if (!matched) {
        logger.trackAuthEvent('LOGIN_FAILURE', {
          email: normalizedEmail,
          reason: 'ACCOUNT_NOT_FOUND',
        });
        return {
          ok: false,
          error:
            'No account found with that email. Please check your email address or register a new merchant store.',
        };
      }

      if (matched.status === 'DISABLED') {
        logger.trackAuthEvent('LOGIN_FAILURE', {
          userId: matched.id,
          email: matched.email,
          reason: 'ACCOUNT_DISABLED',
        });
        return {
          ok: false,
          error: `Account for ${matched.name} (${matched.tenantStore}) is currently disabled by Super Admin.`,
        };
      }

      if (!matched.password && matched.inviteToken) {
        logger.trackAuthEvent('LOGIN_FAILURE', {
          userId: matched.id,
          email: matched.email,
          reason: 'INVITE_PASSWORD_NOT_SET',
        });
        return {
          ok: false,
          error:
            'No password has been set for this invited email yet. Open your invite link or ask Super Admin to set a password.',
        };
      }

      const expectedPassword = matched.password || 'grocerflow123';
      if (expectedPassword !== trimmedPass) {
        logger.trackAuthEvent('LOGIN_FAILURE', {
          userId: matched.id,
          email: matched.email,
          reason: 'PASSWORD_MISMATCH',
        });
        return { ok: false, error: 'Invalid password for this account. Please try again.' };
      }

      const nowLabel = new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
      const updatedUser: PlatformUser = { ...matched, lastActive: nowLabel };
      setUsers((prev) => prev.map((u) => (u.id === matched.id ? updatedUser : u)));
      setAuthUser(updatedUser);

      // Switch active store workspace when signing into a specific merchant/staff store
      if (updatedUser.role !== 'SUPER_ADMIN' && updatedUser.tenantStore) {
        const targetKey = toStoreSlugKey(updatedUser.tenantStore);
        if (targetKey !== activeStoreKey) {
          const workspaces = loadStored<Record<string, StoreWorkspaceSnapshot>>(
            STORE_WORKSPACES_STORAGE_KEY,
            {},
          );
          const matchedTenant = tenants.find(
            (t) => toStoreSlugKey(t.name) === targetKey,
          );
          const nextSnapshot =
            workspaces[targetKey] ||
            (targetKey === DEMO_STORE_KEY
              ? buildDemoStoreWorkspace()
              : buildEmptyStoreWorkspace({
                  storeName: updatedUser.tenantStore,
                  customDomain: matchedTenant?.customDomain,
                }));
          applyWorkspaceSnapshot(targetKey, nextSnapshot);
        }
      }

      // Determine destination route based on role and requested targetRoute
      const requested = targetRoute || pendingRedirectRoute;
      let destination: AppRoute =
        updatedUser.role === 'SUPER_ADMIN'
          ? '/admin'
          : updatedUser.role === 'STAFF'
            ? '/orders'
            : '/merchant';

      if (requested && requested !== '/login' && requested !== '/') {
        const isAdminRoute = requested.startsWith('/admin');
        if (!isAdminRoute || updatedUser.role === 'SUPER_ADMIN') {
          destination = requested;
        }
      }

      logger.trackAuthEvent('LOGIN_SUCCESS', {
        userId: updatedUser.id,
        email: updatedUser.email,
        role: updatedUser.role,
        tenantStore: updatedUser.tenantStore,
        destination,
      });

      setPendingRedirectRoute(null);
      navigate(destination);
      showToast(`Signed in as ${updatedUser.name} (${updatedUser.role})`);
      return { ok: true, user: updatedUser };
    },
    [
      users,
      tenants,
      activeStoreKey,
      applyWorkspaceSnapshot,
      pendingRedirectRoute,
      navigate,
      showToast,
    ],
  );

  const completeInvitedUserPassword = useCallback(
    (
      email: string,
      inviteToken: string,
      newPassword: string,
    ): { ok: boolean; error?: string; user?: PlatformUser } => {
      const normalizedEmail = email.trim().toLowerCase();
      const trimmedToken = inviteToken.trim();
      const trimmedPass = newPassword.trim();

      if (!normalizedEmail || !trimmedToken) {
        return { ok: false, error: 'Invalid or incomplete invite link.' };
      }
      if (trimmedPass.length < 4) {
        return { ok: false, error: 'Password must be at least 4 characters.' };
      }

      const matched = users.find((u) => u.email.toLowerCase() === normalizedEmail);
      if (!matched || !matched.inviteToken || matched.inviteToken !== trimmedToken) {
        return {
          ok: false,
          error: 'This invite link is invalid or has already been used.',
        };
      }
      if (matched.status === 'DISABLED') {
        return {
          ok: false,
          error: `Account for ${matched.name} is currently disabled by Super Admin.`,
        };
      }

      const nowLabel = new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
      const updatedUser: PlatformUser = {
        ...matched,
        password: trimmedPass,
        inviteToken: undefined,
        lastActive: nowLabel,
      };
      setUsers((prev) => prev.map((u) => (u.id === matched.id ? updatedUser : u)));
      setAuthUser(updatedUser);

      if (updatedUser.role !== 'SUPER_ADMIN' && updatedUser.tenantStore) {
        const targetKey = toStoreSlugKey(updatedUser.tenantStore);
        if (targetKey !== activeStoreKey) {
          const workspaces = loadStored<Record<string, StoreWorkspaceSnapshot>>(
            STORE_WORKSPACES_STORAGE_KEY,
            {},
          );
          const matchedTenant = tenants.find(
            (t) => toStoreSlugKey(t.name) === targetKey,
          );
          const nextSnapshot =
            workspaces[targetKey] ||
            (targetKey === DEMO_STORE_KEY
              ? buildDemoStoreWorkspace()
              : buildEmptyStoreWorkspace({
                  storeName: updatedUser.tenantStore,
                  customDomain: matchedTenant?.customDomain,
                }));
          applyWorkspaceSnapshot(targetKey, nextSnapshot);
        }
      }

      const destination: AppRoute =
        updatedUser.role === 'SUPER_ADMIN'
          ? '/admin'
          : updatedUser.role === 'STAFF'
            ? '/orders'
            : '/merchant';

      logger.trackAuthEvent('LOGIN_SUCCESS', {
        method: 'INVITE_PASSWORD_SET',
        userId: updatedUser.id,
        email: updatedUser.email,
        role: updatedUser.role,
        destination,
      });

      window.history.replaceState({}, '', destination);
      setRoute(destination);
      showToast(`Password set! Signed in as ${updatedUser.name}`);
      return { ok: true, user: updatedUser };
    },
    [users, tenants, activeStoreKey, applyWorkspaceSnapshot, showToast],
  );

  const registerMerchantAccount = useCallback(
    (input: {
      name: string;
      email: string;
      password: string;
      storeName: string;
      whatsappNumber: string;
    }): { ok: boolean; error?: string; user?: PlatformUser } => {
      const cleanName = input.name.trim();
      const cleanEmail = input.email.trim().toLowerCase();
      const cleanPass = input.password.trim();
      const cleanStore = input.storeName.trim();
      const cleanPhone = input.whatsappNumber.trim();

      if (!cleanName || !cleanEmail || !cleanStore) {
        logger.trackAuthEvent('REGISTER_FAILURE', {
          email: cleanEmail,
          reason: 'MISSING_REQUIRED_FIELDS',
        });
        return { ok: false, error: 'Name, email, and store name are required.' };
      }
      if (!cleanEmail.includes('@')) {
        logger.trackAuthEvent('REGISTER_FAILURE', {
          email: cleanEmail,
          reason: 'INVALID_EMAIL_FORMAT',
        });
        return { ok: false, error: 'Please enter a valid email address.' };
      }
      if (cleanPass.length < 4) {
        logger.trackAuthEvent('REGISTER_FAILURE', {
          email: cleanEmail,
          reason: 'PASSWORD_TOO_SHORT',
        });
        return { ok: false, error: 'Password must be at least 4 characters.' };
      }
      if (users.some((u) => u.email.toLowerCase() === cleanEmail)) {
        logger.trackAuthEvent('REGISTER_FAILURE', {
          email: cleanEmail,
          reason: 'DUPLICATE_EMAIL',
        });
        return { ok: false, error: 'An account with this email already exists. Please sign in.' };
      }

      const nowLabel = new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });

      const newUser: PlatformUser = {
        id: `usr-${Date.now()}`,
        name: cleanName,
        email: cleanEmail,
        role: 'MERCHANT',
        tenantStore: cleanStore,
        lastActive: nowLabel,
        status: 'ACTIVE',
        password: cleanPass,
      };

      const slug = toStoreSlugKey(cleanStore);
      const uniqueStoreKey =
        slug === DEMO_STORE_KEY ? `${slug}-${Date.now().toString(36)}` : slug;

      const emptyWorkspace = buildEmptyStoreWorkspace({
        storeName: cleanStore,
        customDomain: `store.${slug}.com`,
        whatsappNumber: cleanPhone,
      });

      setUsers((prev) => [newUser, ...prev]);
      setTenants((prev) => [
        {
          id: `ten-${Date.now()}`,
          name: cleanStore,
          subdomain: `${slug}.grocerflow.app`,
          customDomain: `store.${slug}.com`,
          plan: 'Pro',
          ordersLabel: '0 / 1,500',
          status: 'ACTIVE',
        },
        ...prev,
      ]);
      applyWorkspaceSnapshot(uniqueStoreKey, emptyWorkspace);
      setAuthUser(newUser);
      setPendingRedirectRoute(null);
      logger.trackAuthEvent('REGISTER_SUCCESS', {
        userId: newUser.id,
        email: newUser.email,
        role: newUser.role,
        tenantStore: newUser.tenantStore,
        emptyStoreInitialized: true,
      });
      navigate('/merchant');
      showToast(`Created new empty store "${cleanStore}". Ready to configure!`);
      return { ok: true, user: newUser };
    },
    [users, applyWorkspaceSnapshot, navigate, showToast],
  );

  const logout = useCallback(() => {
    const prevUser = authUser;
    setAuthUser(null);
    setPendingRedirectRoute(null);
    try {
      localStorage.removeItem('gf_auth_user_v1');
    } catch {
      // ignore storage errors
    }
    logger.trackAuthEvent('LOGOUT', {
      userId: prevUser?.id,
      email: prevUser?.email,
      role: prevUser?.role,
    });
    navigate('/login');
    showToast(prevUser?.name ? `Signed out of ${prevUser.name}'s session` : 'Signed out successfully');
  }, [authUser, navigate, showToast]);

  return (
    <AppStateContext.Provider
      value={{
        route,
        navigate,
        isDark,
        toggleTheme,
        toastMessage,
        showToast,
        authUser,
        pendingRedirectRoute,
        setPendingRedirectRoute,
        loginWithCredentials,
        completeInvitedUserPassword,
        registerMerchantAccount,
        logout,
        activeStoreKey,
        isCustomStore,
        switchStoreWorkspace,
        onboardingSteps,
        toggleOnboardingStep,
        departments,
        addDepartment,
        updateDepartment,
        deleteDepartment,
        categories,
        addCategory,
        updateCategory,
        deleteCategory,
        addSubcategory,
        renameSubcategory,
        deleteSubcategory,
        products,
        addProduct,
        updateProduct,
        updateProductPricingAvailability,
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
        coupons,
        addCoupon,
        toggleCoupon,
        shippingMethods,
        addShippingMethod,
        updateShippingMethod,
        deleteShippingMethod,
        orders,
        updateOrderStatus,
        createStoreOrder,
        tenants,
        addTenant,
        updateTenant,
        toggleTenantStatus,
        deleteTenant,
        plans,
        addPlan,
        updatePlan,
        users,
        inviteUser,
        setUserPassword,
        deleteUser,
        toggleUserStatus,
        systemSettings,
        saveSystemSettings,
      }}
    >
      {children}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 right-6 z-50 px-gutter-md py-gutter-sm rounded-md bg-light-inverse-surface dark:bg-dark-inverse-surface text-light-inverse-on-surface dark:text-dark-inverse-on-surface font-label text-label-lg shadow-lg border border-light-outline-variant/20 dark:border-dark-outline-variant/20"
        >
          {toastMessage}
        </div>
      )}
    </AppStateContext.Provider>
  );
}

export function useAppState(): AppStateContextValue {
  const ctx = useContext(AppStateContext);
  if (!ctx) {
    throw new Error('useAppState must be used within AppStateProvider');
  }
  return ctx;
}
