import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import { auth, googleProvider } from '../firebase';
import {
  clearExpiredGoogleSheetsToken,
  extractSpreadsheetIdFromUrl,
  getGoogleSheetsAccessToken,
} from '../services/googleSheetsWorkspace';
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
import {
  getCategoryProducts,
  POPULAR_STOREFRONT_PRODUCTS,
  STORE_CATEGORIES,
  STORE_DEPARTMENTS,
} from '../data/storefrontData';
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
  StoreCustomer,
  SubscriptionPlan,
  SystemSettingsState,
  Tenant,
} from '../types';
import {
  addSubcategoryToCategory,
  createCatalogCategory,
  deleteCatalogCategoryWithProducts,
  ensureCategoryAndSubcategoryHierarchy,
  mergeCloudCatalogWithLocalEdits,
  mergeSyncedCatalogProducts,
  removeSubcategoryFromCategory,
  renameSubcategoryInCategory,
  type SyncedProductEntry,
  updateProductPricingAndAvailability,
  validateAndUpdateCatalogCategory,
} from '../utils/catalogCrud';
import { getReadableContrastColor, normalizeHexColor } from '../utils/brandColor';
import { isValidHostname, normalizeDomainInput, stripWwwPrefix } from '../utils/customDomain';
import {
  BACKEND_AUTO_SYNC_INTERVAL_MS,
  hasSnapshotChanged,
  shouldRunBackgroundPull,
} from '../utils/backgroundSync';
import { deriveFreshStoreBootConfig } from '../utils/freshStoreConfig';
import {
  findPlatformUserByIdentifier,
  formatLoginPhone,
  normalizeLoginEmail,
  normalizeLoginPhone,
} from '../utils/authCredentials';
import {
  mergeOrdersLists,
  mergeStoreCustomersLists,
  normalizePhoneKey,
} from '../utils/storeSync';
import type {
  SheetCategoryInput,
  SheetDepartmentInput,
  SheetProductInput,
  SheetSubcategoryRow,
} from '../utils/sheetWorkbook';
import { generateOrderNumber } from '../utils/whatsappOrder';
import {
  cleanupStoreByKeywordInFirestore,
  deleteBannerFromFirestore,
  deleteCategoryFromFirestore,
  canCurrentUserWriteStoreInFirestore,
  deleteDepartmentFromFirestore,
  deleteProductFromFirestore,
  deleteShippingMethodFromFirestore,
  deleteTenantFromFirestore,
  fetchAllTenantsForAdminFromFirestore,
  isCurrentUserAdminInFirestore,
  isFirebaseVerifiedSession,
  pullPublicStorefrontFromFirestore,
  pullStoreOrdersFromFirestore,
  resolveStoreIdByDomainFromFirestore,
  subscribeToPublicStorefront,
  subscribeToStoreOrders,
  syncBannerToFirestore,
  syncCategoryToFirestore,
  syncCouponToFirestore,
  syncDepartmentToFirestore,
  syncNewOrderToFirestore,
  syncOrderStatusToFirestore,
  syncProductToFirestore,
  syncShippingMethodToFirestore,
  syncSignedInUserProfile,
  syncStoreBrandingToFirestore,
  syncSystemSettingsToFirestore,
  syncTenantToFirestore,
} from '../utils/firestoreSync';
import { logger } from '../utils/logger';

const FRESH_BOOT_CONFIG = deriveFreshStoreBootConfig(
  ((import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {}),
);
const BOOTSTRAP_ADMIN_EMAIL = 'murshid.lk@gmail.com';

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

  // Ensure every Popular Storefront item is also editable inside CategoryManager & Product Catalog
  POPULAR_STOREFRONT_PRODUCTS.forEach((popItem) => {
    const key = popItem.name.toLowerCase();
    if (seenNames.has(key)) return;
    seenNames.add(key);
    const normalizedCat = popItem.category || 'Fruits & Vegetables';
    const matchedCat = STORE_CATEGORIES.find((c) => c.name === normalizedCat);
    catalogList.push({
      id: `prd-seed-${popItem.id}`,
      name: popItem.name,
      sku: `GF-POP-${popItem.id.replace(/[^0-9]/g, '').padStart(3, '0')}`,
      category: normalizedCat,
      subcategory: matchedCat?.subcategories[0] || popItem.sub || 'General',
      variants: [popItem.unit],
      basePrice: `QAR ${popItem.price.toFixed(2)}`,
      oldPrice: popItem.oldPrice ? `QAR ${popItem.oldPrice.toFixed(2)}` : undefined,
      badge: popItem.badge || undefined,
      stock: 42,
      available: true,
      description: `Fresh ${popItem.name} (${popItem.unit}) available for 30-min Doha delivery.`,
      origin: 'Doha Local & Imported Selection',
      nutritionNote: 'Quality Checked • Fast 30-Min Delivery',
      imageUrl: popItem.img,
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
  firebaseUser: {
    uid: string;
    email: string | null;
    displayName: string | null;
    emailVerified: boolean;
  } | null;
  firebaseAuthReady: boolean;
  cloudSyncActive: boolean;
  isFreshStoreMode: boolean;
  signInWithGoogle: (targetRoute?: AppRoute) => Promise<{ ok: boolean; error?: string }>;
  syncWorkspaceToCloudNow: () => Promise<void>;
  loginWithCredentials: (
    identifier: string,
    password: string,
    targetRoute?: AppRoute,
    method?: 'email' | 'mobile',
  ) => { ok: boolean; error?: string; user?: PlatformUser };
  loginWithMultiMethod: (input: {
    method: 'email' | 'mobile';
    identifier: string;
    password: string;
    targetRoute?: AppRoute;
  }) => Promise<{ ok: boolean; error?: string; user?: PlatformUser }>;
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
  restoreDailyEssentialsStore: (targetRoute?: AppRoute) => void;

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
  upsertCatalogFromSheet: (payload: {
    departments?: SheetDepartmentInput[];
    categories?: SheetCategoryInput[];
    subcategories?: SheetSubcategoryRow[];
    products?: SheetProductInput[];
  }) => { added: number; updated: number; categoriesSynced: number; departmentsSynced: number };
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

  // Storefront Customers (auto-synced from storefront signup & orders)
  storeCustomers: StoreCustomer[];
  registerOrSyncStoreCustomer: (input: {
    name: string;
    phone?: string;
    email?: string;
    authProvider?: 'mobile' | 'email' | 'google';
  }) => { ok: boolean; error?: string; customer?: StoreCustomer };
  toggleStoreCustomerStatus: (customerId: string) => void;
  deleteStoreCustomer: (customerId: string) => void;
  storeOrdersByKey: Record<string, Order[]>;
  syncStoreOrdersAndProfilesNow: () => Promise<void>;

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
  updateUserCredentials: (
    userId: string,
    updates: { password?: string; phone?: string },
  ) => { ok: boolean; error?: string };
  deleteUser: (userId: string) => { ok: boolean; error?: string };
  toggleUserStatus: (id: string) => void;
  systemSettings: SystemSettingsState;
  saveSystemSettings: (settings: SystemSettingsState) => void;
}

const DEMO_STORE_KEY = 'dailyessentials';
const STORE_WORKSPACES_STORAGE_KEY = 'gf_tenant_workspaces_v1';
const ACTIVE_STORE_STORAGE_KEY = 'gf_active_store_key_v1';
const STORE_CUSTOMERS_STORAGE_KEY = 'gf_store_customers_v1';
const CUSTOMER_ACCOUNTS_STORAGE_KEY = 'gf_customer_accounts_v1';

const DUMMY_ORDER_IDS = new Set([
  'ord-7824',
  'ord-7823',
  'ord-7821',
  'ord-7819',
  'ord-7815',
]);
const DUMMY_TENANT_IDS = new Set(['ten-2', 'ten-3', 'ten-4', 'ten-5']);
const DUMMY_USER_IDS = new Set(['usr-3', 'usr-4', 'usr-5']);

function normalizeCustomerPhoneKey(rawPhone: string): string {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  if (digits.startsWith('974') && digits.length > 8) {
    return digits.slice(3);
  }
  return digits;
}

function formatCustomerPhoneDisplay(rawPhone: string): string {
  const key = normalizeCustomerPhoneKey(rawPhone);
  if (key.length === 8) {
    return `+974 ${key.slice(0, 4)} ${key.slice(4, 8)}`;
  }
  return rawPhone.trim();
}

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

function buildFreshBootWorkspace(): StoreWorkspaceSnapshot {
  const base = buildEmptyStoreWorkspace({
    storeName: FRESH_BOOT_CONFIG.storeName,
    customDomain: FRESH_BOOT_CONFIG.customDomain,
    whatsappNumber: FRESH_BOOT_CONFIG.whatsappNumber,
  });
  return {
    ...base,
    branding: {
      ...base.branding,
      customDomainStatus:
        FRESH_BOOT_CONFIG.customDomain !== '—' ? 'PENDING_DNS' : 'NOT_CONFIGURED',
      currencyCode: FRESH_BOOT_CONFIG.currencyCode,
    },
  };
}

function buildFreshBootTenants(): Tenant[] {
  return [
    {
      id: `ten-${FRESH_BOOT_CONFIG.storeSlugKey}`,
      name: FRESH_BOOT_CONFIG.storeName,
      subdomain: FRESH_BOOT_CONFIG.subdomain,
      customDomain: FRESH_BOOT_CONFIG.customDomain,
      customDomainStatus:
        FRESH_BOOT_CONFIG.customDomain !== '—' ? 'PENDING_DNS' : 'NOT_CONFIGURED',
      plan: 'Pro',
      ordersLabel: '0 / 0',
      status: 'ACTIVE',
    },
  ];
}

function buildFreshBootUsers(): PlatformUser[] {
  return [
    {
      id: 'usr-owner-1',
      name: FRESH_BOOT_CONFIG.adminName,
      email: FRESH_BOOT_CONFIG.adminEmail,
      role: 'SUPER_ADMIN',
      tenantStore: FRESH_BOOT_CONFIG.storeName,
      lastActive: 'Today',
      status: 'ACTIVE',
      password: FRESH_BOOT_CONFIG.adminPassword,
    },
  ];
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
  // One-time startup migration / boot check:
  // 1) Clear demo cache in Fresh-Store mode
  // 2) Otherwise remove any leftover "Khan" tenant/store cache and restore Daily Essentials
  useState(() => {
    try {
      if (FRESH_BOOT_CONFIG.enabled) {
        const markerKey = 'gf_fresh_boot_key_v1';
        if (localStorage.getItem(markerKey) !== FRESH_BOOT_CONFIG.storeSlugKey) {
          [
            ACTIVE_STORE_STORAGE_KEY,
            STORE_WORKSPACES_STORAGE_KEY,
            'gf_is_custom_store_v1',
            'gf_onboarding_v1',
            'gf_departments_v1',
            'gf_categories_v1',
            'gf_products_v2',
            'gf_products_v1',
            'gf_sheet_sync_v1',
            'gf_banners_v1',
            'gf_branding_v1',
            'gf_coupons_v1',
            'gf_shipping_v1',
            'gf_orders_v1',
            'gf_tenants_v1',
            'gf_users_v1',
            'gf_settings_v1',
            'gf_auth_user_v1',
            STORE_CUSTOMERS_STORAGE_KEY,
            CUSTOMER_ACCOUNTS_STORAGE_KEY,
            'gf_customer_session_v2',
            'gf_customer_name_v2',
            'gf_customer_phone_v2',
            'gf_customer_addresses_v1',
            'gf_customer_selected_address_v1',
          ].forEach((k) => localStorage.removeItem(k));
          localStorage.setItem(markerKey, FRESH_BOOT_CONFIG.storeSlugKey);
        }
        return true;
      }

      const restoreMarker = 'gf_restore_dailyessentials_v1';
      if (!localStorage.getItem(restoreMarker)) {
        const matchesKhan = (val?: string | null) => Boolean(val && /khan/i.test(val));
        const activeKey = localStorage.getItem(ACTIVE_STORE_STORAGE_KEY);
        const storedBranding = loadStored<Partial<StoreBranding> | null>('gf_branding_v1', null);
        const wasOnKhan = matchesKhan(activeKey) || matchesKhan(storedBranding?.storeName);

        const storedTenants = loadStored<Tenant[] | null>('gf_tenants_v1', null);
        if (Array.isArray(storedTenants)) {
          const filtered = storedTenants.filter(
            (t) =>
              !matchesKhan(t.name) &&
              !matchesKhan(t.subdomain) &&
              !matchesKhan(t.customDomain),
          );
          if (!filtered.some((t) => toStoreSlugKey(t.name) === DEMO_STORE_KEY)) {
            filtered.unshift(INITIAL_TENANTS[0]);
          }
          localStorage.setItem('gf_tenants_v1', JSON.stringify(filtered));
        }

        const storedWorkspaces = loadStored<Record<string, StoreWorkspaceSnapshot> | null>(
          STORE_WORKSPACES_STORAGE_KEY,
          null,
        );
        if (storedWorkspaces && typeof storedWorkspaces === 'object') {
          let changed = false;
          Object.keys(storedWorkspaces).forEach((k) => {
            if (matchesKhan(k) || matchesKhan(storedWorkspaces[k]?.branding?.storeName)) {
              delete storedWorkspaces[k];
              changed = true;
            }
          });
          if (changed) {
            localStorage.setItem(STORE_WORKSPACES_STORAGE_KEY, JSON.stringify(storedWorkspaces));
          }
        }

        const storedUsers = loadStored<PlatformUser[] | null>('gf_users_v1', null);
        if (Array.isArray(storedUsers)) {
          const filteredUsers = storedUsers.filter(
            (u) => !matchesKhan(u.tenantStore) && !matchesKhan(u.email) && !matchesKhan(u.name),
          );
          localStorage.setItem('gf_users_v1', JSON.stringify(filteredUsers));
        }

        if (wasOnKhan) {
          [
            ACTIVE_STORE_STORAGE_KEY,
            'gf_is_custom_store_v1',
            'gf_onboarding_v1',
            'gf_departments_v1',
            'gf_categories_v1',
            'gf_products_v2',
            'gf_products_v1',
            'gf_sheet_sync_v1',
            'gf_banners_v1',
            'gf_branding_v1',
            'gf_coupons_v1',
            'gf_shipping_v1',
            'gf_orders_v1',
          ].forEach((k) => localStorage.removeItem(k));
        }

        localStorage.setItem(restoreMarker, 'done');
      }

      // One-time cleanup of legacy dummy orders, dummy tenants, dummy users, and dummy storefront customer
      const dummyCleanupMarker = 'gf_clean_dummy_records_v1';
      if (!localStorage.getItem(dummyCleanupMarker)) {
        const storedOrders = loadStored<Order[] | null>('gf_orders_v1', null);
        if (Array.isArray(storedOrders)) {
          const realOrders = storedOrders.filter((o) => !DUMMY_ORDER_IDS.has(o.id));
          localStorage.setItem('gf_orders_v1', JSON.stringify(realOrders));
        }

        const storedWorkspaces = loadStored<Record<string, StoreWorkspaceSnapshot> | null>(
          STORE_WORKSPACES_STORAGE_KEY,
          null,
        );
        if (storedWorkspaces && typeof storedWorkspaces === 'object') {
          let wsChanged = false;
          Object.keys(storedWorkspaces).forEach((k) => {
            const ws = storedWorkspaces[k];
            if (ws && Array.isArray(ws.orders)) {
              const filteredWsOrders = ws.orders.filter((o) => !DUMMY_ORDER_IDS.has(o.id));
              if (filteredWsOrders.length !== ws.orders.length) {
                ws.orders = filteredWsOrders;
                wsChanged = true;
              }
            }
          });
          if (wsChanged) {
            localStorage.setItem(STORE_WORKSPACES_STORAGE_KEY, JSON.stringify(storedWorkspaces));
          }
        }

        const storedTenants = loadStored<Tenant[] | null>('gf_tenants_v1', null);
        if (Array.isArray(storedTenants)) {
          const cleanedTenants = storedTenants
            .filter((t) => !DUMMY_TENANT_IDS.has(t.id))
            .map((t) =>
              t.id === 'ten-1' && (t.ordersLabel === '342 / 4,180' || t.ordersLabel === '0 / 0')
                ? { ...t, ordersLabel: '0 orders' }
                : t,
            );
          localStorage.setItem('gf_tenants_v1', JSON.stringify(cleanedTenants));
        }

        const storedUsers = loadStored<PlatformUser[] | null>('gf_users_v1', null);
        if (Array.isArray(storedUsers)) {
          const cleanedUsers = storedUsers.filter((u) => !DUMMY_USER_IDS.has(u.id));
          localStorage.setItem('gf_users_v1', JSON.stringify(cleanedUsers));
        }

        const storedAccounts = loadStored<Record<string, { name: string; pin: string }> | null>(
          CUSTOMER_ACCOUNTS_STORAGE_KEY,
          null,
        );
        if (storedAccounts && typeof storedAccounts === 'object') {
          let accChanged = false;
          Object.keys(storedAccounts).forEach((digits) => {
            if (
              digits === '55441122' ||
              /karim rashid/i.test(storedAccounts[digits]?.name || '')
            ) {
              delete storedAccounts[digits];
              accChanged = true;
            }
          });
          if (accChanged) {
            localStorage.setItem(CUSTOMER_ACCOUNTS_STORAGE_KEY, JSON.stringify(storedAccounts));
          }
        }

        if (/karim rashid/i.test(localStorage.getItem('gf_customer_name_v2') || '')) {
          localStorage.removeItem('gf_customer_session_v2');
          localStorage.removeItem('gf_customer_name_v2');
          localStorage.removeItem('gf_customer_phone_v2');
        }

        localStorage.setItem(dummyCleanupMarker, 'done');
      }
    } catch {
      // ignore storage failure
    }
    return true;
  });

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
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(
    () => auth.currentUser,
  );
  const [firebaseAuthReady, setFirebaseAuthReady] = useState<boolean>(false);
  const storeOwnerUidRef = useRef<string>('');

  const [activeStoreKey, setActiveStoreKey] = useState<string>(() => {
    try {
      return (
        localStorage.getItem(ACTIVE_STORE_STORAGE_KEY) ||
        (FRESH_BOOT_CONFIG.enabled ? FRESH_BOOT_CONFIG.storeSlugKey : DEMO_STORE_KEY)
      );
    } catch {
      return FRESH_BOOT_CONFIG.enabled ? FRESH_BOOT_CONFIG.storeSlugKey : DEMO_STORE_KEY;
    }
  });
  const [isCustomStore, setIsCustomStore] = useState<boolean>(() =>
    loadStored<boolean>('gf_is_custom_store_v1', FRESH_BOOT_CONFIG.enabled),
  );

  const [onboardingSteps, setOnboardingSteps] = useState<OnboardingStep[]>(() =>
    loadStored(
      'gf_onboarding_v1',
      FRESH_BOOT_CONFIG.enabled ? buildFreshBootWorkspace().onboardingSteps : INITIAL_ONBOARDING_STEPS,
    ),
  );
  const [departments, setDepartments] = useState<CatalogDepartment[]>(() => {
    const isCustom = loadStored<boolean>('gf_is_custom_store_v1', FRESH_BOOT_CONFIG.enabled);
    const stored = loadStored<CatalogDepartment[] | null>('gf_departments_v1', null);
    if (stored !== null) return stored;
    return isCustom || FRESH_BOOT_CONFIG.enabled ? [] : INITIAL_CATALOG_DEPARTMENTS;
  });
  const [categories, setCategories] = useState<CatalogCategory[]>(() => {
    const stored = loadStored<CatalogCategory[] | null>('gf_categories_v1', null);
    if (stored !== null) return stored;
    return FRESH_BOOT_CONFIG.enabled ? [] : INITIAL_CATALOG_CATEGORIES;
  });
  const [products, setProducts] = useState<Product[]>(() => {
    const isCustom = loadStored<boolean>('gf_is_custom_store_v1', FRESH_BOOT_CONFIG.enabled);
    const storedV2 = loadStored<Product[] | null>('gf_products_v2', null);
    if (storedV2 !== null) {
      const normalized = storedV2.map((p) => ({
        ...p,
        available: p.available !== undefined ? p.available : p.stock > 0,
        imageUrl: p.imageUrl || defaultImageForCategory(p.category),
      }));
      if (!isCustom && !FRESH_BOOT_CONFIG.enabled) {
        try {
          if (!localStorage.getItem('gf_pop_backfill_v1')) {
            const existingNames = new Set(normalized.map((p) => p.name.trim().toLowerCase()));
            const missingPopular = INITIAL_FULL_CATALOG_PRODUCTS.filter(
              (seed) =>
                seed.id.startsWith('prd-seed-pop_') &&
                !existingNames.has(seed.name.trim().toLowerCase()),
            );
            localStorage.setItem('gf_pop_backfill_v1', '1');
            if (missingPopular.length > 0) {
              return [...missingPopular, ...normalized];
            }
          }
        } catch {
          // ignore storage errors
        }
      }
      return normalized;
    }
    const legacyV1 = loadStored<Product[] | null>('gf_products_v1', null);
    if (legacyV1 && legacyV1.length > 3) {
      return legacyV1.map((p) => ({
        ...p,
        available: p.available !== undefined ? p.available : p.stock > 0,
        imageUrl: p.imageUrl || defaultImageForCategory(p.category),
      }));
    }
    return FRESH_BOOT_CONFIG.enabled ? [] : INITIAL_FULL_CATALOG_PRODUCTS;
  });
  const [sheetSyncConfig, setSheetSyncConfig] = useState<GoogleSheetSyncConfig>(() =>
    loadStored(
      'gf_sheet_sync_v1',
      FRESH_BOOT_CONFIG.enabled ? buildFreshBootWorkspace().sheetSyncConfig : INITIAL_SHEET_SYNC_CONFIG,
    ),
  );
  const [banners, setBanners] = useState<SlideBanner[]>(() => {
    const stored = loadStored<SlideBanner[] | null>('gf_banners_v1', null);
    if (stored !== null) return stored;
    return FRESH_BOOT_CONFIG.enabled ? [] : INITIAL_BANNERS;
  });
  const [branding, setBranding] = useState<StoreBranding>(() => {
    const isCustom = loadStored<boolean>('gf_is_custom_store_v1', FRESH_BOOT_CONFIG.enabled);
    const stored = loadStored<Partial<StoreBranding>>('gf_branding_v1', {});
    if (FRESH_BOOT_CONFIG.enabled && !stored.storeName) {
      return buildFreshBootWorkspace().branding;
    }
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
    if (stored !== null) return stored;
    return FRESH_BOOT_CONFIG.enabled ? [] : INITIAL_COUPONS;
  });
  const [shippingMethods, setShippingMethods] = useState<ShippingMethod[]>(() => {
    const stored = loadStored<ShippingMethod[] | null>('gf_shipping_v1', null);
    if (stored !== null) return stored;
    return FRESH_BOOT_CONFIG.enabled ? [] : INITIAL_SHIPPING_METHODS;
  });
  const [orders, setOrders] = useState<Order[]>(() => {
    const stored = loadStored<Order[] | null>('gf_orders_v1', null);
    if (stored !== null) return stored;
    return FRESH_BOOT_CONFIG.enabled ? [] : INITIAL_ORDERS;
  });
  const [storeCustomers, setStoreCustomers] = useState<StoreCustomer[]>(() => {
    const stored = loadStored<StoreCustomer[] | null>(STORE_CUSTOMERS_STORAGE_KEY, null);
    const list = Array.isArray(stored) ? [...stored] : [];
    const byPhone = new Map<string, StoreCustomer>();
    list.forEach((c) => {
      const phoneKey = normalizeCustomerPhoneKey(c.phone);
      if (phoneKey) {
        byPhone.set(phoneKey, c);
      }
    });

    const accounts = loadStored<Record<string, { name: string; pin: string }>>(
      CUSTOMER_ACCOUNTS_STORAGE_KEY,
      {},
    );
    const initialStoreKey =
      (typeof window !== 'undefined' ? localStorage.getItem(ACTIVE_STORE_STORAGE_KEY) : null) ||
      (FRESH_BOOT_CONFIG.enabled ? FRESH_BOOT_CONFIG.storeSlugKey : DEMO_STORE_KEY);
    const initialBranding = loadStored<Partial<StoreBranding>>('gf_branding_v1', {});
    const initialStoreName =
      initialBranding.storeName ||
      (FRESH_BOOT_CONFIG.enabled ? FRESH_BOOT_CONFIG.storeName : INITIAL_BRANDING.storeName);

    Object.entries(accounts).forEach(([digits, acct]) => {
      const phoneKey = normalizeCustomerPhoneKey(digits);
      if (!phoneKey || byPhone.has(phoneKey)) return;
      const nowLabel = new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
      byPhone.set(phoneKey, {
        id: `cust-${phoneKey}`,
        name: acct.name?.trim() || 'Storefront Customer',
        phone: formatCustomerPhoneDisplay(phoneKey),
        tenantStore: initialStoreName,
        storeKey: initialStoreKey,
        status: 'ACTIVE',
        ordersCount: 0,
        totalSpentNumeric: 0,
        lastActive: nowLabel,
        createdAt: nowLabel,
      });
    });

    const existingOrders = loadStored<Order[] | null>('gf_orders_v1', []) || [];
    existingOrders.forEach((ord) => {
      const phoneKey = normalizeCustomerPhoneKey(ord.phone);
      if (!phoneKey) return;
      const amount = parseFloat(String(ord.total || '').replace(/[^0-9.]/g, '')) || 0;
      const prev = byPhone.get(phoneKey);
      if (prev) {
        prev.ordersCount += 1;
        prev.totalSpentNumeric += amount;
        if (!prev.lastOrderNo) prev.lastOrderNo = ord.orderNo;
      } else {
        byPhone.set(phoneKey, {
          id: `cust-${phoneKey}`,
          name: ord.customer || 'Storefront Customer',
          phone: formatCustomerPhoneDisplay(ord.phone),
          tenantStore: initialStoreName,
          storeKey: initialStoreKey,
          status: 'ACTIVE',
          ordersCount: 1,
          totalSpentNumeric: amount,
          lastOrderNo: ord.orderNo,
          lastActive: ord.timestamp || 'Recent',
          createdAt: ord.timestamp || 'Recent',
        });
      }
    });

    return Array.from(byPhone.values());
  });
  const [tenants, setTenants] = useState<Tenant[]>(() =>
    loadStored(
      'gf_tenants_v1',
      FRESH_BOOT_CONFIG.enabled ? buildFreshBootTenants() : INITIAL_TENANTS,
    ),
  );
  const [plans, setPlans] = useState<SubscriptionPlan[]>(() =>
    loadStored('gf_plans_v1', INITIAL_PLANS),
  );
  const [users, setUsers] = useState<PlatformUser[]>(() => {
    const stored = loadStored(
      'gf_users_v1',
      FRESH_BOOT_CONFIG.enabled ? buildFreshBootUsers() : INITIAL_USERS,
    );
    return stored.map((u) => {
      const seedMatch = INITIAL_USERS.find(
        (seed) => seed.email.toLowerCase() === u.email.toLowerCase(),
      );
      return {
        ...u,
        phone: u.phone || seedMatch?.phone,
        password: u.password || 'grocerflow123',
      };
    });
  });
  const [systemSettings, setSystemSettings] = useState<SystemSettingsState>(() =>
    loadStored(
      'gf_settings_v1',
      FRESH_BOOT_CONFIG.enabled
        ? {
            ...INITIAL_SYSTEM_SETTINGS,
            platformName: FRESH_BOOT_CONFIG.storeName,
            currencySymbol: FRESH_BOOT_CONFIG.currencyCode,
          }
        : INITIAL_SYSTEM_SETTINGS,
    ),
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
      appTitleMeta.content = branding.storeName.trim().slice(0, 12);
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
      localStorage.setItem(STORE_CUSTOMERS_STORAGE_KEY, JSON.stringify(storeCustomers));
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
    storeCustomers,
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

  const runCloudSync = useCallback((task: () => Promise<unknown>) => {
    if (!isFirebaseVerifiedSession()) return;
    void task().catch((err) => {
      console.error('Firestore cloud sync error:', err);
    });
  }, []);

  // Track Firebase Google Auth state for live cloud database sync
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setFirebaseUser(fbUser);
      setFirebaseAuthReady(true);
      if (fbUser && fbUser.emailVerified && fbUser.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL) {
        void (async () => {
          try {
            await cleanupStoreByKeywordInFirestore('khan');
            const cloudTenants = await fetchAllTenantsForAdminFromFirestore();
            if (cloudTenants && cloudTenants.length > 0) {
              setTenants((prev) => {
                const byId = new Map(prev.map((t) => [t.id, t]));
                cloudTenants
                  .filter((ct) => !/khan/i.test(ct.name))
                  .forEach((ct) => byId.set(ct.id, ct));
                return Array.from(byId.values());
              });
            }
          } catch (err) {
            console.error('Admin tenant fetch error:', err);
          }
        })();
      }
    });
    return () => unsub();
  }, []);

  const localCatalogTimestampsRef = useRef<Record<string, number>>(
    loadStored<Record<string, number>>('gf_catalog_sync_ts_v1', {}),
  );
  const deletedProductIdsRef = useRef<Set<string>>(
    new Set(loadStored<string[]>('gf_deleted_product_ids_v1', [])),
  );

  const persistCatalogSyncMetadata = useCallback(() => {
    try {
      localStorage.setItem(
        'gf_catalog_sync_ts_v1',
        JSON.stringify(localCatalogTimestampsRef.current),
      );
      localStorage.setItem(
        'gf_deleted_product_ids_v1',
        JSON.stringify(Array.from(deletedProductIdsRef.current)),
      );
    } catch {
      // ignore storage failure
    }
  }, []);

  const pushCatalogProductsToServer = useCallback(
    (storeKey: string, entries: SyncedProductEntry[]) => {
      if (typeof window === 'undefined' || !navigator.onLine || entries.length === 0) return;
      void fetch('/api/store-sync/catalog-product', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        keepalive: true,
        body: JSON.stringify({
          storeKey,
          products: entries,
        }),
      }).catch(() => {
        // Keep optimistic local state when offline
      });
    },
    [],
  );

  const pushCatalogProductDeleteToServer = useCallback(
    (storeKey: string, productId: string, deletedAt: number) => {
      if (typeof window === 'undefined' || !navigator.onLine || !productId) return;
      void fetch('/api/store-sync/catalog-product-delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        keepalive: true,
        body: JSON.stringify({
          storeKey,
          productId,
          deletedAt,
        }),
      }).catch(() => {
        // Keep optimistic local state when offline
      });
    },
    [],
  );

  // Real-time public storefront sync from Firestore (works across devices without sign-in)
  useEffect(() => {
    const unsub = subscribeToPublicStorefront(activeStoreKey, {
      onStoreBranding: ({ branding: cloudBranding, ownerUid, isCustomStore: cloudCustom }) => {
        if (ownerUid) {
          storeOwnerUidRef.current = ownerUid;
        }
        if (typeof cloudCustom === 'boolean') {
          setIsCustomStore(cloudCustom);
        }
        setBranding((prev) => ({
          ...prev,
          ...cloudBranding,
          storeName: cloudBranding.storeName || prev.storeName,
        }));
      },
      onDepartments: (items) => setDepartments(items),
      onCategories: (items) => setCategories(items),
      onProducts: (items) =>
        setProducts((prev) => {
          const merged = mergeCloudCatalogWithLocalEdits(
            prev,
            items,
            localCatalogTimestampsRef.current,
            deletedProductIdsRef.current,
            isFirebaseVerifiedSession(),
          );
          return hasSnapshotChanged(prev, merged) ? merged : prev;
        }),
      onBanners: (items) => setBanners(items),
      onCoupons: (items) => setCoupons(items),
      onShippingMethods: (items) => setShippingMethods(items),
    });
    return () => unsub();
  }, [activeStoreKey]);

  const deletedCustomerPhonesRef = useRef<Set<string>>(new Set());

  // Real-time private store orders sync when authenticated & email-verified
  useEffect(() => {
    if (!firebaseAuthReady || !firebaseUser || !firebaseUser.emailVerified) return;
    const unsub = subscribeToStoreOrders(
      activeStoreKey,
      storeOwnerUidRef.current || firebaseUser.uid,
      (cloudOrders) => {
        setOrders((prev) => {
          const merged = mergeOrdersLists(prev, cloudOrders);
          return hasSnapshotChanged(prev, merged) ? merged : prev;
        });
      },
    );
    return () => unsub();
  }, [activeStoreKey, firebaseAuthReady, firebaseUser]);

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
      runCloudSync(() => syncDepartmentToFirestore(activeStoreKey, created, branding, isCustomStore));
      logger.trackStateTransition('CATALOG', 'DEPARTMENT_ADDED', {
        departmentId: created.id,
        title: created.title,
      });
      return { ok: true, created };
    },
    [departments, activeStoreKey, branding, isCustomStore, runCloudSync],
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
      runCloudSync(() =>
        syncDepartmentToFirestore(activeStoreKey, updatedDept, branding, isCustomStore),
      );
      if (nextTitle !== existing.title) {
        setCategories((prev) =>
          prev.map((c) => {
            if (c.department.toLowerCase() === existing.title.toLowerCase()) {
              const updatedCat = { ...c, department: nextTitle };
              runCloudSync(() =>
                syncCategoryToFirestore(activeStoreKey, updatedCat, branding, isCustomStore),
              );
              return updatedCat;
            }
            return c;
          }),
        );
      }
      logger.trackStateTransition('CATALOG', 'DEPARTMENT_UPDATED', {
        departmentId,
        title: nextTitle,
      });
      return { ok: true };
    },
    [departments, activeStoreKey, branding, isCustomStore, runCloudSync],
  );

  const deleteDepartment = useCallback(
    (departmentId: string, reassignToDepartment?: string) => {
      const target = departments.find((d) => d.id === departmentId);
      if (!target) return;
      const remaining = departments.filter((d) => d.id !== departmentId);
      setDepartments(remaining);
      runCloudSync(() => deleteDepartmentFromFirestore(activeStoreKey, departmentId));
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
    [departments, activeStoreKey, runCloudSync],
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
        const autoDept: CatalogDepartment = {
          id: `dept-${Date.now()}`,
          title: cleanDept,
          subtitle: 'Fresh selection & curated store aisles',
          badge: 'Featured',
        };
        setDepartments((prev) => [...prev, autoDept]);
        runCloudSync(() => syncDepartmentToFirestore(activeStoreKey, autoDept, branding, isCustomStore));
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
      runCloudSync(() =>
        syncCategoryToFirestore(activeStoreKey, result.created!, branding, isCustomStore),
      );
      logger.trackStateTransition('CATALOG', 'CATEGORY_ADDED', {
        name: input.name,
        department: cleanDept,
      });
      return { ok: true, created: result.created };
    },
    [categories, departments, activeStoreKey, branding, isCustomStore, runCloudSync],
  );

  const updateCategory = useCallback(
    (
      categoryId: string,
      updates: Partial<Pick<CatalogCategory, 'name' | 'department' | 'imageUrl' | 'subcategories' | 'active'>>,
    ) => {
      const cleanDept = updates.department?.trim();
      if (cleanDept && !departments.some((d) => d.title.toLowerCase() === cleanDept.toLowerCase())) {
        const autoDept: CatalogDepartment = {
          id: `dept-${Date.now()}`,
          title: cleanDept,
          subtitle: 'Fresh selection & curated store aisles',
          badge: 'Featured',
        };
        setDepartments((prev) => [...prev, autoDept]);
        runCloudSync(() => syncDepartmentToFirestore(activeStoreKey, autoDept, branding, isCustomStore));
      }
      const result = validateAndUpdateCatalogCategory(categories, categoryId, updates);
      if (!result.updated) {
        return { ok: false, error: result.error };
      }
      setCategories(result.categories);
      runCloudSync(() =>
        syncCategoryToFirestore(activeStoreKey, result.updated!, branding, isCustomStore),
      );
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
    [categories, departments, activeStoreKey, branding, isCustomStore, runCloudSync],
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
      runCloudSync(() => deleteCategoryFromFirestore(activeStoreKey, categoryId));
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
    [categories, products, activeStoreKey, runCloudSync],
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

  const addProduct = useCallback(
    (product: Omit<Product, 'id'>) => {
      const nowTs = Date.now();
      const id = `prd-${nowTs}`;
      const resolvedImage = product.imageUrl || defaultImageForCategory(product.category);
      const created: Product = {
        ...product,
        available: product.available !== undefined ? product.available : product.stock > 0,
        imageUrl: resolvedImage,
        id,
      };
      localCatalogTimestampsRef.current[id] = nowTs;
      deletedProductIdsRef.current.delete(id);
      persistCatalogSyncMetadata();

      setCategories((prev) =>
        ensureCategoryAndSubcategoryHierarchy(prev, {
          categoryName: product.category,
          subcategoryName: product.subcategory,
          imageUrl: resolvedImage,
        }),
      );
      setProducts((prev) => [created, ...prev]);
      pushCatalogProductsToServer(activeStoreKey, [{ ...created, updatedAt: nowTs }]);
      runCloudSync(() => syncProductToFirestore(activeStoreKey, created, branding, isCustomStore));
      logger.trackStateTransition('CATALOG', 'PRODUCT_ADDED', {
        productId: id,
        sku: product.sku,
        name: product.name,
        category: product.category,
      });
    },
    [
      activeStoreKey,
      branding,
      isCustomStore,
      persistCatalogSyncMetadata,
      pushCatalogProductsToServer,
      runCloudSync,
    ],
  );

  const updateProduct = useCallback(
    (product: Product) => {
      const nowTs = Date.now();
      localCatalogTimestampsRef.current[product.id] = nowTs;
      deletedProductIdsRef.current.delete(product.id);
      persistCatalogSyncMetadata();

      setCategories((prev) =>
        ensureCategoryAndSubcategoryHierarchy(prev, {
          categoryName: product.category,
          subcategoryName: product.subcategory,
          imageUrl: product.imageUrl || defaultImageForCategory(product.category),
        }),
      );
      setProducts((prev) => prev.map((p) => (p.id === product.id ? product : p)));
      pushCatalogProductsToServer(activeStoreKey, [{ ...product, updatedAt: nowTs }]);
      runCloudSync(() => syncProductToFirestore(activeStoreKey, product, branding, isCustomStore));
      logger.trackStateTransition('CATALOG', 'PRODUCT_UPDATED', {
        productId: product.id,
        sku: product.sku,
        name: product.name,
      });
    },
    [
      activeStoreKey,
      branding,
      isCustomStore,
      persistCatalogSyncMetadata,
      pushCatalogProductsToServer,
      runCloudSync,
    ],
  );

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
      const nowTs = Date.now();
      localCatalogTimestampsRef.current[productId] = nowTs;
      deletedProductIdsRef.current.delete(productId);
      persistCatalogSyncMetadata();

      setProducts((prev) => {
        const next = updateProductPricingAndAvailability(prev, productId, updates);
        const updatedItem = next.find((p) => p.id === productId);
        if (updatedItem) {
          pushCatalogProductsToServer(activeStoreKey, [{ ...updatedItem, updatedAt: nowTs }]);
          runCloudSync(() =>
            syncProductToFirestore(activeStoreKey, updatedItem, branding, isCustomStore),
          );
        }
        return next;
      });
      logger.trackStateTransition('CATALOG', 'PRODUCT_PRICING_AVAILABILITY_UPDATED', {
        productId,
        updates,
      });
    },
    [
      activeStoreKey,
      branding,
      isCustomStore,
      persistCatalogSyncMetadata,
      pushCatalogProductsToServer,
      runCloudSync,
    ],
  );

  const deleteProduct = useCallback(
    (id: string) => {
      const nowTs = Date.now();
      localCatalogTimestampsRef.current[id] = nowTs;
      deletedProductIdsRef.current.add(id);
      persistCatalogSyncMetadata();

      setProducts((prev) => prev.filter((p) => p.id !== id));
      pushCatalogProductDeleteToServer(activeStoreKey, id, nowTs);
      runCloudSync(() => deleteProductFromFirestore(activeStoreKey, id));
      logger.trackStateTransition('CATALOG', 'PRODUCT_DELETED', { productId: id });
    },
    [activeStoreKey, persistCatalogSyncMetadata, pushCatalogProductDeleteToServer, runCloudSync],
  );

  const upsertCatalogFromSheet = useCallback(
    (payload: {
      departments?: SheetDepartmentInput[];
      categories?: SheetCategoryInput[];
      subcategories?: SheetSubcategoryRow[];
      products?: SheetProductInput[];
    }) => {
      let added = 0;
      let updated = 0;
      let categoriesSynced = 0;
      let departmentsSynced = 0;
      const nowTs = Date.now();
      const changedEntries: SyncedProductEntry[] = [];
      const incomingProducts = payload.products ?? [];
      const incomingDepts = payload.departments ?? [];
      const incomingCats = payload.categories ?? [];
      const incomingSubs = payload.subcategories ?? [];

      if (incomingDepts.length > 0) {
        setDepartments((prev) => {
          const next = [...prev];
          incomingDepts.forEach((dept, idx) => {
            const matchIdx = next.findIndex(
              (d) =>
                (dept.id && d.id === dept.id) ||
                d.title.trim().toLowerCase() === dept.title.trim().toLowerCase(),
            );
            if (matchIdx >= 0) {
              const mergedDept: CatalogDepartment = {
                ...next[matchIdx],
                title: dept.title.trim(),
                subtitle: dept.subtitle || next[matchIdx].subtitle,
                badge: dept.badge || next[matchIdx].badge,
              };
              if (hasSnapshotChanged(next[matchIdx], mergedDept)) {
                next[matchIdx] = mergedDept;
                departmentsSynced += 1;
                runCloudSync(() =>
                  syncDepartmentToFirestore(activeStoreKey, mergedDept, branding, isCustomStore),
                );
              }
            } else {
              const createdDept: CatalogDepartment = {
                id: dept.id || `dept-sheet-${nowTs}-${idx}`,
                title: dept.title.trim(),
                subtitle: dept.subtitle || 'Curated grocery aisles',
                badge: dept.badge || 'Featured',
              };
              next.push(createdDept);
              departmentsSynced += 1;
              runCloudSync(() =>
                syncDepartmentToFirestore(activeStoreKey, createdDept, branding, isCustomStore),
              );
            }
          });
          return hasSnapshotChanged(prev, next) ? next : prev;
        });
      }

      if (incomingCats.length > 0 || incomingSubs.length > 0 || incomingProducts.length > 0) {
        setCategories((prev) => {
          let next = [...prev];

          incomingCats.forEach((cat, idx) => {
            const matchIdx = next.findIndex(
              (c) =>
                (cat.id && c.id === cat.id) ||
                c.name.trim().toLowerCase() === cat.name.trim().toLowerCase(),
            );
            if (matchIdx >= 0) {
              const mergedSubs =
                cat.subcategories.length > 0 ? cat.subcategories : next[matchIdx].subcategories;
              const mergedCat: CatalogCategory = {
                ...next[matchIdx],
                name: cat.name.trim(),
                department: cat.department || next[matchIdx].department,
                subcategories: mergedSubs,
                active: cat.active,
                imageUrl: cat.imageUrl || next[matchIdx].imageUrl,
              };
              if (hasSnapshotChanged(next[matchIdx], mergedCat)) {
                next[matchIdx] = mergedCat;
                categoriesSynced += 1;
                runCloudSync(() =>
                  syncCategoryToFirestore(activeStoreKey, mergedCat, branding, isCustomStore),
                );
              }
            } else {
              const createdCat: CatalogCategory = {
                id: cat.id || `cat-sheet-${nowTs}-${idx}`,
                name: cat.name.trim(),
                department: cat.department || 'Fresh & Daily Staples',
                subcategories: cat.subcategories.length > 0 ? cat.subcategories : ['General'],
                active: cat.active,
                imageUrl: cat.imageUrl || defaultImageForCategory(cat.name),
              };
              next.push(createdCat);
              categoriesSynced += 1;
              runCloudSync(() =>
                syncCategoryToFirestore(activeStoreKey, createdCat, branding, isCustomStore),
              );
            }
          });

          incomingSubs.forEach((subRow) => {
            next = ensureCategoryAndSubcategoryHierarchy(next, {
              categoryName: subRow.category,
              subcategoryName: subRow.subcategory,
              department: subRow.department,
              imageUrl: defaultImageForCategory(subRow.category),
            });
          });

          incomingProducts.forEach((item) => {
            next = ensureCategoryAndSubcategoryHierarchy(next, {
              categoryName: item.category,
              subcategoryName: item.subcategory,
              department: item.department,
              imageUrl: item.imageUrl || defaultImageForCategory(item.category),
            });
          });

          return hasSnapshotChanged(prev, next) ? next : prev;
        });
      }

      if (incomingProducts.length > 0) {
        setProducts((prev) => {
          const next = [...prev];
          incomingProducts.forEach((item, idx) => {
            const { department: _ignoredDept, ...productFields } = item;
            const existingIndex = next.findIndex(
              (p) => p.sku.toLowerCase() === productFields.sku.toLowerCase(),
            );
            const resolvedImg =
              productFields.imageUrl || defaultImageForCategory(productFields.category);
            if (existingIndex >= 0) {
              const mergedItem: Product = {
                ...next[existingIndex],
                ...productFields,
                oldPrice: productFields.oldPrice || undefined,
                imageUrl: productFields.imageUrl || next[existingIndex].imageUrl || resolvedImg,
              };
              if (hasSnapshotChanged(next[existingIndex], mergedItem)) {
                updated += 1;
                next[existingIndex] = mergedItem;
                localCatalogTimestampsRef.current[mergedItem.id] = nowTs;
                deletedProductIdsRef.current.delete(mergedItem.id);
                changedEntries.push({ ...mergedItem, updatedAt: nowTs });
                runCloudSync(() =>
                  syncProductToFirestore(activeStoreKey, mergedItem, branding, isCustomStore),
                );
              }
            } else {
              added += 1;
              const created: Product = {
                ...productFields,
                imageUrl: resolvedImg,
                id: `prd-sheet-${nowTs}-${idx}`,
              };
              next.push(created);
              localCatalogTimestampsRef.current[created.id] = nowTs;
              deletedProductIdsRef.current.delete(created.id);
              changedEntries.push({ ...created, updatedAt: nowTs });
              runCloudSync(() =>
                syncProductToFirestore(activeStoreKey, created, branding, isCustomStore),
              );
            }
          });
          if (!hasSnapshotChanged(prev, next)) {
            return prev;
          }
          persistCatalogSyncMetadata();
          pushCatalogProductsToServer(activeStoreKey, changedEntries);
          return next;
        });
      }

      logger.trackStateTransition('CATALOG', 'SHEET_CATALOG_UPSERTED', {
        incomingProducts: incomingProducts.length,
        incomingCategories: incomingCats.length,
        incomingDepartments: incomingDepts.length,
        added,
        updated,
        categoriesSynced,
        departmentsSynced,
      });
      return { added, updated, categoriesSynced, departmentsSynced };
    },
    [
      activeStoreKey,
      branding,
      isCustomStore,
      persistCatalogSyncMetadata,
      pushCatalogProductsToServer,
      runCloudSync,
    ],
  );

  const upsertProductsFromSheet = useCallback(
    (incoming: Omit<Product, 'id'>[]) => {
      const { added, updated } = upsertCatalogFromSheet({ products: incoming });
      return { added, updated };
    },
    [upsertCatalogFromSheet],
  );

  const saveSheetSyncConfig = useCallback((config: GoogleSheetSyncConfig) => {
    setSheetSyncConfig(config);
    logger.trackStateTransition('CATALOG', 'SHEET_SYNC_CONFIG_SAVED', {
      sheetUrl: config.sheetUrl,
      autoSyncEnabled: config.autoSyncEnabled,
    });
  }, []);

  const backgroundPullStateRef = useRef({
    activeStoreKey,
    firebaseUser,
    sheetSyncConfig,
    isPullInFlight: false,
    lastPullCompletedAt: 0,
  });
  backgroundPullStateRef.current = {
    ...backgroundPullStateRef.current,
    activeStoreKey,
    firebaseUser,
    sheetSyncConfig,
  };

  const syncStoreOrdersAndProfilesNow = useCallback(async () => {
    if (typeof window === 'undefined' || !navigator.onLine) return;
    try {
      const storeKey = backgroundPullStateRef.current.activeStoreKey || activeStoreKey;
      const phoneDigits = normalizePhoneKey(
        localStorage.getItem('gf_customer_phone_v2') || '',
      );
      const queryParams = new URLSearchParams({ storeKey });
      if (phoneDigits) {
        queryParams.set('phoneKey', phoneDigits);
      }
      const res = await fetch(`/api/store-sync/pull?${queryParams.toString()}`, {
        cache: 'no-store',
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        ok?: boolean;
        orders?: Order[];
        storeCustomers?: StoreCustomer[];
        catalogProducts?: SyncedProductEntry[];
        deletedProductIds?: string[];
        customerProfile?: {
          name?: string;
          phone?: string;
          status?: 'ACTIVE' | 'DISABLED';
          addresses?: unknown[];
          selectedAddressId?: string;
        } | null;
      };

      const incomingOrders = Array.isArray(data.orders) ? data.orders : [];
      const incomingCustomers = Array.isArray(data.storeCustomers) ? data.storeCustomers : [];
      const incomingCatalogProducts = Array.isArray(data.catalogProducts) ? data.catalogProducts : [];
      const incomingDeletedIds = Array.isArray(data.deletedProductIds) ? data.deletedProductIds : [];

      incomingDeletedIds.forEach((delId) => {
        if (!localCatalogTimestampsRef.current[delId]) {
          deletedProductIdsRef.current.add(delId);
        }
      });

      if (incomingCatalogProducts.length > 0 || incomingDeletedIds.length > 0) {
        setProducts((prev) => {
          const mergedRes = mergeSyncedCatalogProducts(
            prev,
            incomingCatalogProducts,
            deletedProductIdsRef.current,
            localCatalogTimestampsRef.current,
          );
          localCatalogTimestampsRef.current = mergedRes.nextTimestamps;
          persistCatalogSyncMetadata();
          return hasSnapshotChanged(prev, mergedRes.products) ? mergedRes.products : prev;
        });
      }

      let latestOrders = incomingOrders;
      setOrders((prev) => {
        const merged = mergeOrdersLists(prev, incomingOrders);
        latestOrders = merged;
        return hasSnapshotChanged(prev, merged) ? merged : prev;
      });

      setStoreCustomers((prev) => {
        const merged = mergeStoreCustomersLists(
          prev,
          incomingCustomers,
          latestOrders,
          deletedCustomerPhonesRef.current,
        );
        return hasSnapshotChanged(prev, merged) ? merged : prev;
      });

      if (data.customerProfile) {
        window.dispatchEvent(
          new CustomEvent('gf-customer-profile-synced', { detail: data.customerProfile }),
        );
      }
    } catch {
      // Keep local state resilient when offline
    }
  }, [activeStoreKey, persistCatalogSyncMetadata]);

  // Pull shared orders, customer profiles & catalog price overrides immediately on mount / store switch, and sync across same-browser tabs
  useEffect(() => {
    if (typeof window === 'undefined') return;
    void syncStoreOrdersAndProfilesNow();

    const handleStorageSync = (e: StorageEvent) => {
      if (!e.key || e.newValue === null) return;
      if (e.key === 'gf_orders_v1') {
        try {
          const parsed = JSON.parse(e.newValue) as Order[];
          if (Array.isArray(parsed)) {
            setOrders((prev) => (hasSnapshotChanged(prev, parsed) ? parsed : prev));
          }
        } catch {
          // ignore
        }
      } else if (e.key === STORE_CUSTOMERS_STORAGE_KEY) {
        try {
          const parsed = JSON.parse(e.newValue) as StoreCustomer[];
          if (Array.isArray(parsed)) {
            setStoreCustomers((prev) => (hasSnapshotChanged(prev, parsed) ? parsed : prev));
          }
        } catch {
          // ignore
        }
      } else if (e.key === 'gf_products_v2') {
        try {
          const parsed = JSON.parse(e.newValue) as Product[];
          if (Array.isArray(parsed)) {
            setProducts((prev) => (hasSnapshotChanged(prev, parsed) ? parsed : prev));
          }
        } catch {
          // ignore
        }
      } else if (e.key === 'gf_categories_v1') {
        try {
          const parsed = JSON.parse(e.newValue) as CatalogCategory[];
          if (Array.isArray(parsed)) {
            setCategories((prev) => (hasSnapshotChanged(prev, parsed) ? parsed : prev));
          }
        } catch {
          // ignore
        }
      } else if (e.key === 'gf_departments_v1') {
        try {
          const parsed = JSON.parse(e.newValue) as CatalogDepartment[];
          if (Array.isArray(parsed)) {
            setDepartments((prev) => (hasSnapshotChanged(prev, parsed) ? parsed : prev));
          }
        } catch {
          // ignore
        }
      } else if (e.key === 'gf_banners_v1') {
        try {
          const parsed = JSON.parse(e.newValue) as SlideBanner[];
          if (Array.isArray(parsed)) {
            setBanners((prev) => (hasSnapshotChanged(prev, parsed) ? parsed : prev));
          }
        } catch {
          // ignore
        }
      } else if (e.key === 'gf_branding_v1') {
        try {
          const parsed = JSON.parse(e.newValue) as StoreBranding;
          if (parsed && typeof parsed === 'object') {
            setBranding((prev) => (hasSnapshotChanged(prev, parsed) ? parsed : prev));
          }
        } catch {
          // ignore
        }
      } else if (e.key === 'gf_coupons_v1') {
        try {
          const parsed = JSON.parse(e.newValue) as Coupon[];
          if (Array.isArray(parsed)) {
            setCoupons((prev) => (hasSnapshotChanged(prev, parsed) ? parsed : prev));
          }
        } catch {
          // ignore
        }
      } else if (e.key === 'gf_shipping_v1') {
        try {
          const parsed = JSON.parse(e.newValue) as ShippingMethod[];
          if (Array.isArray(parsed)) {
            setShippingMethods((prev) => (hasSnapshotChanged(prev, parsed) ? parsed : prev));
          }
        } catch {
          // ignore
        }
      } else if (e.key === 'gf_catalog_sync_ts_v1') {
        try {
          const parsed = JSON.parse(e.newValue) as Record<string, number>;
          if (parsed && typeof parsed === 'object') {
            localCatalogTimestampsRef.current = parsed;
          }
        } catch {
          // ignore
        }
      } else if (e.key === 'gf_deleted_product_ids_v1') {
        try {
          const parsed = JSON.parse(e.newValue) as string[];
          if (Array.isArray(parsed)) {
            deletedProductIdsRef.current = new Set(parsed);
          }
        } catch {
          // ignore
        }
      }
    };

    const handleFastStoreSync = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        void syncStoreOrdersAndProfilesNow();
      }
    };

    const fastSyncInterval = window.setInterval(handleFastStoreSync, 15000);
    window.addEventListener('storage', handleStorageSync);
    window.addEventListener('focus', handleFastStoreSync);
    document.addEventListener('visibilitychange', handleFastStoreSync);
    return () => {
      window.clearInterval(fastSyncInterval);
      window.removeEventListener('storage', handleStorageSync);
      window.removeEventListener('focus', handleFastStoreSync);
      document.removeEventListener('visibilitychange', handleFastStoreSync);
    };
  }, [syncStoreOrdersAndProfilesNow]);

  // Silent 1-minute background pull across mobile, tablet, and desktop web without interrupting UI
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const runSilentBackgroundPull = async () => {
      const state = backgroundPullStateRef.current;
      const canPull = shouldRunBackgroundPull({
        isOnline: navigator.onLine,
        visibilityState: document.visibilityState,
        isPullInFlight: state.isPullInFlight,
        lastPullCompletedAt: state.lastPullCompletedAt,
        now: Date.now(),
      });
      if (!canPull) return;

      backgroundPullStateRef.current.isPullInFlight = true;
      try {
        // 1. Pull latest public storefront catalog, categories, banners, coupons, shipping & branding from Firestore
        const pulled = await pullPublicStorefrontFromFirestore(state.activeStoreKey);
        if (pulled) {
          if (pulled.storeInfo.ownerUid) {
            storeOwnerUidRef.current = pulled.storeInfo.ownerUid;
          }
          if (typeof pulled.storeInfo.isCustomStore === 'boolean') {
            setIsCustomStore((prev) =>
              prev === pulled.storeInfo.isCustomStore ? prev : pulled.storeInfo.isCustomStore!,
            );
          }
          setBranding((prev) => {
            const merged: StoreBranding = {
              ...prev,
              ...pulled.storeInfo.branding,
              storeName: pulled.storeInfo.branding.storeName || prev.storeName,
            };
            return hasSnapshotChanged(prev, merged) ? merged : prev;
          });
          setDepartments((prev) =>
            hasSnapshotChanged(prev, pulled.departments) ? pulled.departments : prev,
          );
          setCategories((prev) =>
            hasSnapshotChanged(prev, pulled.categories) ? pulled.categories : prev,
          );
          setProducts((prev) => {
            const merged = mergeCloudCatalogWithLocalEdits(
              prev,
              pulled.products,
              localCatalogTimestampsRef.current,
              deletedProductIdsRef.current,
              isFirebaseVerifiedSession(),
            );
            return hasSnapshotChanged(prev, merged) ? merged : prev;
          });
          setBanners((prev) => (hasSnapshotChanged(prev, pulled.banners) ? pulled.banners : prev));
          setCoupons((prev) => (hasSnapshotChanged(prev, pulled.coupons) ? pulled.coupons : prev));
          setShippingMethods((prev) =>
            hasSnapshotChanged(prev, pulled.shippingMethods) ? pulled.shippingMethods : prev,
          );
        }

        // 2. Pull shared backend orders, customer profiles & catalog price overrides across mobile, tablet, and web
        await syncStoreOrdersAndProfilesNow();

        // 3. Pull latest private orders & admin tenants silently when Firebase session is verified
        const fbUser = backgroundPullStateRef.current.firebaseUser;
        if (fbUser && fbUser.emailVerified) {
          const pulledOrders = await pullStoreOrdersFromFirestore(
            state.activeStoreKey,
            storeOwnerUidRef.current || fbUser.uid,
          );
          if (pulledOrders) {
            setOrders((prev) => {
              const merged = mergeOrdersLists(prev, pulledOrders);
              return hasSnapshotChanged(prev, merged) ? merged : prev;
            });
          }
          if (fbUser.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL) {
            const cloudTenants = await fetchAllTenantsForAdminFromFirestore();
            if (cloudTenants && cloudTenants.length > 0) {
              setTenants((prev) => {
                const byId = new Map(prev.map((t) => [t.id, t]));
                cloudTenants.forEach((ct) => byId.set(ct.id, ct));
                const nextList = Array.from(byId.values());
                return hasSnapshotChanged(prev, nextList) ? nextList : prev;
              });
            }
          }
        }

        // 4. Pull linked Google Sheet backend catalog silently if Auto-Sync is enabled
        const sheetCfg = backgroundPullStateRef.current.sheetSyncConfig;
        if (sheetCfg.autoSyncEnabled && sheetCfg.sheetUrl.trim()) {
          try {
            const sheetsToken = await getGoogleSheetsAccessToken();
            const spreadsheetId = extractSpreadsheetIdFromUrl(sheetCfg.sheetUrl);
            if (
              sheetsToken &&
              spreadsheetId &&
              !spreadsheetId.includes('1GrocerFlowCatalogAutoSyncDemoSheet2026')
            ) {
              const res = await fetch('/api/google-sheets/pull', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${sheetsToken}`,
                },
                cache: 'no-store',
                body: JSON.stringify({
                  spreadsheetId,
                  currencyCode: branding.currencyCode || 'QAR',
                }),
              });
              if (res.status === 401) {
                clearExpiredGoogleSheetsToken();
              } else if (res.ok) {
                const data = (await res.json()) as {
                  products?: SheetProductInput[];
                  departments?: SheetDepartmentInput[];
                  categories?: SheetCategoryInput[];
                  subcategories?: SheetSubcategoryRow[];
                  syncedAt?: string;
                };
                const { added, updated, categoriesSynced, departmentsSynced } =
                  upsertCatalogFromSheet({
                    departments: data.departments,
                    categories: data.categories,
                    subcategories: data.subcategories,
                    products: data.products,
                  });
                if (added > 0 || updated > 0 || categoriesSynced > 0 || departmentsSynced > 0) {
                  setSheetSyncConfig((prev) => ({
                    ...prev,
                    lastSyncedAt: data.syncedAt || new Date().toLocaleTimeString(),
                    lastSyncSummary: `Auto-synced ${data.products?.length ?? 0} products (${added} new, ${updated} updated, ${categoriesSynced} categories, ${departmentsSynced} departments)`,
                  }));
                }
              }
            } else {
              const res = await fetch('/api/sync-google-sheet', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                cache: 'no-store',
                body: JSON.stringify({
                  sheetUrl: sheetCfg.sheetUrl.trim(),
                  currencyCode: branding.currencyCode || 'QAR',
                }),
              });
              if (res.ok) {
                const data = (await res.json()) as {
                  products?: SheetProductInput[];
                  syncedAt?: string;
                };
                if (Array.isArray(data.products) && data.products.length > 0) {
                  const { added, updated } = upsertCatalogFromSheet({ products: data.products });
                  if (added > 0 || updated > 0) {
                    setSheetSyncConfig((prev) => ({
                      ...prev,
                      lastSyncedAt: data.syncedAt || new Date().toLocaleTimeString(),
                      lastSyncSummary: `Auto-pulled ${data.products!.length} rows (${added} new, ${updated} updated)`,
                    }));
                  }
                }
              }
            }
          } catch {
            // Silent ignore so transient backend/offline blips never disturb active users
          }
        }
      } catch {
        // Silent ignore during background refresh
      } finally {
        backgroundPullStateRef.current.isPullInFlight = false;
        backgroundPullStateRef.current.lastPullCompletedAt = Date.now();
      }
    };

    const intervalId = window.setInterval(() => {
      void runSilentBackgroundPull();
    }, BACKEND_AUTO_SYNC_INTERVAL_MS);

    const handleVisibilityOrOnline = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        void runSilentBackgroundPull();
      }
    };

    window.addEventListener('online', handleVisibilityOrOnline);
    window.addEventListener('focus', handleVisibilityOrOnline);
    document.addEventListener('visibilitychange', handleVisibilityOrOnline);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('online', handleVisibilityOrOnline);
      window.removeEventListener('focus', handleVisibilityOrOnline);
      document.removeEventListener('visibilitychange', handleVisibilityOrOnline);
    };
  }, [upsertCatalogFromSheet, syncStoreOrdersAndProfilesNow, branding.currencyCode]);

  const addBanner = useCallback(
    (banner: Omit<SlideBanner, 'id'>) => {
      const id = `slide-${Date.now()}`;
      const created: SlideBanner = { ...banner, id };
      setBanners((prev) => [...prev, created]);
      runCloudSync(() => syncBannerToFirestore(activeStoreKey, created, branding, isCustomStore));
      logger.trackStateTransition('STATE', 'BANNER_ADDED', { bannerId: id, title: banner.title });
    },
    [activeStoreKey, branding, isCustomStore, runCloudSync],
  );

  const updateBanner = useCallback(
    (banner: SlideBanner) => {
      setBanners((prev) => prev.map((b) => (b.id === banner.id ? banner : b)));
      runCloudSync(() => syncBannerToFirestore(activeStoreKey, banner, branding, isCustomStore));
      logger.trackStateTransition('STATE', 'BANNER_UPDATED', {
        bannerId: banner.id,
        title: banner.title,
        active: banner.active,
      });
    },
    [activeStoreKey, branding, isCustomStore, runCloudSync],
  );

  const deleteBanner = useCallback(
    (id: string) => {
      setBanners((prev) => prev.filter((b) => b.id !== id));
      runCloudSync(() => deleteBannerFromFirestore(activeStoreKey, id));
      logger.trackStateTransition('STATE', 'BANNER_DELETED', { bannerId: id });
    },
    [activeStoreKey, runCloudSync],
  );

  const saveBranding = useCallback(
    (next: StoreBranding) => {
      setBranding(next);
      runCloudSync(() => syncStoreBrandingToFirestore(activeStoreKey, next, isCustomStore));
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
    [activeStoreKey, isCustomStore, runCloudSync],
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
      runCloudSync(() => syncStoreBrandingToFirestore(activeStoreKey, nextBranding, isCustomStore));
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
    [tenants, activeStoreKey, branding, isCustomStore, runCloudSync, systemSettings.cnameTarget],
  );

  const disconnectCustomDomain = useCallback(() => {
    const fallbackDomain = `store.${activeStoreKey}.com`;
    const nextBranding: StoreBranding = {
      ...branding,
      customDomain: fallbackDomain,
      customDomainStatus: 'NOT_CONFIGURED',
      customDomainVerifiedAt: null,
    };
    setBranding(nextBranding);
    runCloudSync(() => syncStoreBrandingToFirestore(activeStoreKey, nextBranding, isCustomStore));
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
  }, [activeStoreKey, branding, isCustomStore, runCloudSync]);

  const addCoupon = useCallback(
    (coupon: Omit<Coupon, 'id'>) => {
      const id = `cup-${Date.now()}`;
      const created: Coupon = { ...coupon, id };
      setCoupons((prev) => [created, ...prev]);
      runCloudSync(() => syncCouponToFirestore(activeStoreKey, created, branding, isCustomStore));
      logger.trackStateTransition('STATE', 'COUPON_ADDED', { couponId: id, code: coupon.code });
    },
    [activeStoreKey, branding, isCustomStore, runCloudSync],
  );

  const toggleCoupon = useCallback(
    (id: string) => {
      setCoupons((prev) =>
        prev.map((c) => {
          if (c.id === id) {
            const updated = { ...c, active: !c.active };
            runCloudSync(() => syncCouponToFirestore(activeStoreKey, updated, branding, isCustomStore));
            return updated;
          }
          return c;
        }),
      );
      logger.trackStateTransition('STATE', 'COUPON_TOGGLED', { couponId: id });
    },
    [activeStoreKey, branding, isCustomStore, runCloudSync],
  );

  const addShippingMethod = useCallback(
    (method: Omit<ShippingMethod, 'id'>) => {
      const id = `ship-${Date.now()}`;
      const created: ShippingMethod = { ...method, id };
      setShippingMethods((prev) => [...prev, created]);
      runCloudSync(() =>
        syncShippingMethodToFirestore(activeStoreKey, created, branding, isCustomStore),
      );
      logger.trackStateTransition('STATE', 'SHIPPING_METHOD_ADDED', {
        methodId: id,
        name: method.name,
        rate: method.rate,
      });
    },
    [activeStoreKey, branding, isCustomStore, runCloudSync],
  );

  const updateShippingMethod = useCallback(
    (method: ShippingMethod) => {
      setShippingMethods((prev) => prev.map((m) => (m.id === method.id ? method : m)));
      runCloudSync(() =>
        syncShippingMethodToFirestore(activeStoreKey, method, branding, isCustomStore),
      );
      logger.trackStateTransition('STATE', 'SHIPPING_METHOD_UPDATED', {
        methodId: method.id,
        name: method.name,
        rate: method.rate,
        isFree: method.isFree,
      });
    },
    [activeStoreKey, branding, isCustomStore, runCloudSync],
  );

  const deleteShippingMethod = useCallback(
    (id: string) => {
      setShippingMethods((prev) => prev.filter((m) => m.id !== id));
      runCloudSync(() => deleteShippingMethodFromFirestore(activeStoreKey, id));
      logger.trackStateTransition('STATE', 'SHIPPING_METHOD_DELETED', { methodId: id });
    },
    [activeStoreKey, runCloudSync],
  );

  const updateOrderStatus = useCallback(
    (orderId: string, status: OrderStatus) => {
      setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, status } : o)));
      runCloudSync(() => syncOrderStatusToFirestore(activeStoreKey, orderId, status));
      void fetch('/api/store-sync/order-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ storeKey: activeStoreKey, orderId, status }),
      }).catch(() => {});
      logger.trackStateTransition('ORDER', 'ORDER_STATUS_UPDATED', { orderId, status });
    },
    [activeStoreKey, runCloudSync],
  );

  const registerOrSyncStoreCustomer = useCallback(
    (input: {
      name: string;
      phone?: string;
      email?: string;
      authProvider?: 'mobile' | 'email' | 'google';
    }): { ok: boolean; error?: string; customer?: StoreCustomer } => {
      const phoneKey = normalizeCustomerPhoneKey(input.phone || '');
      const formattedPhone = phoneKey ? formatCustomerPhoneDisplay(input.phone || '') : '';
      const cleanEmail = normalizeLoginEmail(input.email || '');
      if (!phoneKey && !cleanEmail) {
        return { ok: false, error: 'Valid mobile number or email address is required.' };
      }

      if (phoneKey) {
        deletedCustomerPhonesRef.current.delete(phoneKey);
      }
      const existing = storeCustomers.find((c) => {
        if (phoneKey && normalizeCustomerPhoneKey(c.phone) === phoneKey) return true;
        if (cleanEmail && c.email && normalizeLoginEmail(c.email) === cleanEmail) return true;
        return false;
      });
      if (existing && existing.status === 'DISABLED') {
        return {
          ok: false,
          error: 'Your customer account has been disabled by the store administrator.',
        };
      }

      const nowLabel = new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
      const cleanName = input.name.trim();
      const resolvedProvider =
        input.authProvider ||
        existing?.authProvider ||
        (cleanEmail && !phoneKey ? 'email' : 'mobile');

      const resolvedCustomer: StoreCustomer = existing
        ? {
            ...existing,
            name: cleanName && cleanName !== 'Customer' ? cleanName : existing.name,
            phone: formattedPhone || existing.phone,
            email: cleanEmail || existing.email,
            authProvider: resolvedProvider,
            tenantStore: branding.storeName || existing.tenantStore,
            storeKey: activeStoreKey,
            lastActive: nowLabel,
          }
        : {
            id: `cust-${(phoneKey || cleanEmail.replace(/[^a-z0-9]/g, '')).slice(0, 16)}-${Date.now().toString(36)}`,
            name: cleanName || (cleanEmail ? cleanEmail.split('@')[0] : 'Storefront Customer'),
            phone: formattedPhone,
            email: cleanEmail || undefined,
            authProvider: resolvedProvider,
            tenantStore: branding.storeName || 'Daily Essentials',
            storeKey: activeStoreKey,
            status: 'ACTIVE',
            ordersCount: 0,
            totalSpentNumeric: 0,
            lastActive: nowLabel,
            createdAt: nowLabel,
          };

      if (existing) {
        setStoreCustomers((prev) =>
          prev.map((c) => (c.id === existing.id ? resolvedCustomer : c)),
        );
      } else {
        setStoreCustomers((prev) => [resolvedCustomer, ...prev]);
        logger.trackStateTransition('STATE', 'STORE_CUSTOMER_REGISTERED', {
          customerId: resolvedCustomer.id,
          storeKey: activeStoreKey,
        });
      }

      if (formattedPhone || cleanEmail) {
        void fetch('/api/store-sync/customer-profile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            storeKey: activeStoreKey,
            storeName: branding.storeName || 'Daily Essentials',
            phone: formattedPhone,
            email: cleanEmail || undefined,
            name: resolvedCustomer.name,
          }),
        }).catch(() => {});
      }

      return { ok: true, customer: resolvedCustomer };
    },
    [storeCustomers, branding.storeName, activeStoreKey],
  );

  const toggleStoreCustomerStatus = useCallback(
    (customerId: string) => {
      const target = storeCustomers.find((c) => c.id === customerId);
      const nextStatus: 'ACTIVE' | 'DISABLED' =
        target?.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE';
      setStoreCustomers((prev) =>
        prev.map((c) =>
          c.id === customerId
            ? { ...c, status: c.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE' }
            : c,
        ),
      );
      void fetch('/api/store-sync/customer-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerId,
          phone: target?.phone || '',
          email: target?.email || '',
          status: nextStatus,
        }),
      }).catch(() => {});
      logger.trackStateTransition('ADMIN', 'STORE_CUSTOMER_STATUS_TOGGLED', { customerId });
    },
    [storeCustomers],
  );

  const deleteStoreCustomer = useCallback(
    (customerId: string) => {
      const target = storeCustomers.find((c) => c.id === customerId);
      setStoreCustomers((prev) => prev.filter((c) => c.id !== customerId));
      if (target) {
        const phoneKey = normalizeCustomerPhoneKey(target.phone);
        if (phoneKey) {
          deletedCustomerPhonesRef.current.add(phoneKey);
        }
        void fetch('/api/store-sync/customer-delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            customerId,
            phone: target.phone,
            email: target.email,
          }),
        }).catch(() => {});
        try {
          const accounts = loadStored<Record<string, { name: string; pin: string }>>(
            CUSTOMER_ACCOUNTS_STORAGE_KEY,
            {},
          );
          if (phoneKey && accounts[phoneKey]) {
            delete accounts[phoneKey];
            localStorage.setItem(CUSTOMER_ACCOUNTS_STORAGE_KEY, JSON.stringify(accounts));
          }
          const currentSessionPhone = normalizeCustomerPhoneKey(
            localStorage.getItem('gf_customer_phone_v2') || '',
          );
          if (phoneKey && currentSessionPhone === phoneKey) {
            localStorage.setItem('gf_customer_session_v2', 'false');
            localStorage.removeItem('gf_customer_name_v2');
            localStorage.removeItem('gf_customer_phone_v2');
          }
        } catch {
          // ignore storage errors
        }
      }
      logger.trackStateTransition('ADMIN', 'STORE_CUSTOMER_DELETED', { customerId });
    },
    [storeCustomers],
  );

  const createStoreOrder = useCallback(
    (order: Omit<Order, 'id'>): Order => {
      const resolvedOrderNo =
        order.orderNo && order.orderNo.trim() && order.orderNo !== '#ORD-NEW'
          ? order.orderNo
          : generateOrderNumber();
      const newOrder: Order = {
        ...order,
        orderNo: resolvedOrderNo,
        id: `ord-${Date.now()}`,
      };
      const nextOrderCount = orders.length + 1;
      const orderAmount = parseFloat(String(newOrder.total || '').replace(/[^0-9.]/g, '')) || 0;
      const phoneKey = normalizeCustomerPhoneKey(newOrder.phone);
      const formattedPhone = formatCustomerPhoneDisplay(newOrder.phone);
      const nowLabel = new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });

      setOrders((prev) => [newOrder, ...prev]);

      if (phoneKey) {
        setStoreCustomers((prev) => {
          const idx = prev.findIndex((c) => normalizeCustomerPhoneKey(c.phone) === phoneKey);
          if (idx >= 0) {
            return prev.map((c, i) =>
              i === idx
                ? {
                    ...c,
                    name:
                      newOrder.customer && newOrder.customer !== newOrder.phone
                        ? newOrder.customer
                        : c.name,
                    tenantStore: branding.storeName || c.tenantStore,
                    storeKey: activeStoreKey,
                    ordersCount: c.ordersCount + 1,
                    totalSpentNumeric: c.totalSpentNumeric + orderAmount,
                    lastOrderNo: newOrder.orderNo,
                    lastActive: 'Just now',
                  }
                : c,
            );
          }
          return [
            {
              id: `cust-${phoneKey}-${Date.now().toString(36)}`,
              name: newOrder.customer || formattedPhone || 'Customer',
              phone: formattedPhone || newOrder.phone,
              tenantStore: branding.storeName || 'Daily Essentials',
              storeKey: activeStoreKey,
              status: 'ACTIVE',
              ordersCount: 1,
              totalSpentNumeric: orderAmount,
              lastOrderNo: newOrder.orderNo,
              lastActive: 'Just now',
              createdAt: nowLabel,
            },
            ...prev,
          ];
        });
      }

      setTenants((prev) =>
        prev.map((t) =>
          toStoreSlugKey(t.name) === activeStoreKey
            ? {
                ...t,
                ordersLabel: `${nextOrderCount} ${nextOrderCount === 1 ? 'order' : 'orders'}`,
              }
            : t,
        ),
      );

      runCloudSync(() => syncNewOrderToFirestore(activeStoreKey, newOrder, branding, isCustomStore));
      void fetch('/api/store-sync/order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          storeKey: activeStoreKey,
          storeName: branding.storeName || 'Daily Essentials',
          order: newOrder,
        }),
      }).catch(() => {});
      logger.trackStateTransition('ORDER', 'ORDER_CREATED', {
        orderId: newOrder.id,
        orderNo: newOrder.orderNo,
        total: newOrder.total,
        itemsCount: newOrder.itemsCount,
      });
      return newOrder;
    },
    [orders.length, activeStoreKey, branding, isCustomStore, runCloudSync],
  );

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
    if (!matchedTenant) {
      let cancelled = false;
      void resolveStoreIdByDomainFromFirestore(incomingDomain)
        .then((binding) => {
          if (cancelled || !binding) return;
          if (binding.storeId !== activeStoreKey) {
            switchStoreWorkspace(
              { name: binding.storeName, customDomain: binding.customDomain },
              window.location.pathname === '/' ? '/store' : undefined,
            );
          }
        })
        .catch(() => {
          // ignore if domain not yet bound in Firestore
        });
      return () => {
        cancelled = true;
      };
    }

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

  const addTenant = useCallback(
    (tenant: Omit<Tenant, 'id'>) => {
      const id = `ten-${Date.now()}`;
      const created: Tenant = { ...tenant, id };
      setTenants((prev) => [created, ...prev]);
      const targetKey = toStoreSlugKey(tenant.name);
      runCloudSync(() => syncTenantToFirestore(created, targetKey));

      // Pre-seed a completely empty workspace for newly provisioned tenant stores
      try {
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
    },
    [runCloudSync],
  );

  const updateTenant = useCallback(
    (tenant: Tenant) => {
      setTenants((prev) => prev.map((t) => (t.id === tenant.id ? tenant : t)));
      runCloudSync(() => syncTenantToFirestore(tenant, toStoreSlugKey(tenant.name)));
      logger.trackStateTransition('ADMIN', 'TENANT_UPDATED', {
        tenantId: tenant.id,
        name: tenant.name,
        status: tenant.status,
      });
    },
    [runCloudSync],
  );

  const toggleTenantStatus = useCallback(
    (id: string) => {
      setTenants((prev) =>
        prev.map((t) => {
          if (t.id === id) {
            const updated: Tenant = {
              ...t,
              status: t.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE',
            };
            runCloudSync(() => syncTenantToFirestore(updated, toStoreSlugKey(updated.name)));
            return updated;
          }
          return t;
        }),
      );
      logger.trackStateTransition('ADMIN', 'TENANT_STATUS_TOGGLED', { tenantId: id });
    },
    [runCloudSync],
  );

  const deleteTenant = useCallback(
    (id: string): { ok: boolean; error?: string } => {
      const target = tenants.find((t) => t.id === id);
      if (!target) {
        return { ok: false, error: 'Tenant store not found.' };
      }

      const targetKey = toStoreSlugKey(target.name);
      const remainingTenants = tenants.filter((t) => t.id !== id);
      setTenants(remainingTenants);
      runCloudSync(() => deleteTenantFromFirestore(id, target.customDomain));

      if (activeStoreKey === targetKey) {
        const nextTenant = remainingTenants[0];
        const fallbackKey = nextTenant
          ? toStoreSlugKey(nextTenant.name)
          : FRESH_BOOT_CONFIG.enabled
            ? FRESH_BOOT_CONFIG.storeSlugKey
            : DEMO_STORE_KEY;
        const workspaces = loadStored<Record<string, StoreWorkspaceSnapshot>>(
          STORE_WORKSPACES_STORAGE_KEY,
          {},
        );
        const fallbackSnapshot =
          workspaces[fallbackKey] ||
          (nextTenant
            ? buildEmptyStoreWorkspace({
                storeName: nextTenant.name,
                customDomain: nextTenant.customDomain,
              })
            : FRESH_BOOT_CONFIG.enabled
              ? buildFreshBootWorkspace()
              : buildDemoStoreWorkspace());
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
    [tenants, activeStoreKey, applyWorkspaceSnapshot, runCloudSync],
  );

  const restoreDailyEssentialsStore = useCallback(
    (targetRoute?: AppRoute) => {
      const demoSnapshot = buildDemoStoreWorkspace();
      setTenants((prev) => {
        const withoutKhan = prev.filter(
          (t) => !/khan/i.test(t.name) && !/khan/i.test(t.subdomain),
        );
        if (withoutKhan.some((t) => toStoreSlugKey(t.name) === DEMO_STORE_KEY)) {
          return withoutKhan;
        }
        return [INITIAL_TENANTS[0], ...withoutKhan];
      });
      setUsers((prev) =>
        prev.filter((u) => !/khan/i.test(u.tenantStore) && !/khan/i.test(u.email)),
      );
      applyWorkspaceSnapshot(DEMO_STORE_KEY, demoSnapshot);

      try {
        const workspaces = loadStored<Record<string, StoreWorkspaceSnapshot>>(
          STORE_WORKSPACES_STORAGE_KEY,
          {},
        );
        Object.keys(workspaces).forEach((k) => {
          if (/khan/i.test(k) || /khan/i.test(workspaces[k]?.branding?.storeName || '')) {
            delete workspaces[k];
          }
        });
        workspaces[DEMO_STORE_KEY] = demoSnapshot;
        localStorage.setItem(STORE_WORKSPACES_STORAGE_KEY, JSON.stringify(workspaces));
      } catch {
        // ignore storage errors
      }

      if (isFirebaseVerifiedSession()) {
        void (async () => {
          try {
            await cleanupStoreByKeywordInFirestore('khan');
            await syncStoreBrandingToFirestore(DEMO_STORE_KEY, demoSnapshot.branding, false);
            await syncTenantToFirestore(INITIAL_TENANTS[0], DEMO_STORE_KEY);
          } catch {
            // non-blocking cloud restore
          }
        })();
      }

      if (targetRoute) {
        navigate(targetRoute);
      }
      showToast('Restored Daily Essentials store');
    },
    [applyWorkspaceSnapshot, navigate, showToast],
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

      const cleanPhone = user.phone?.trim() ? formatLoginPhone(user.phone) : undefined;
      if (
        cleanPhone &&
        users.some(
          (u) => u.phone && normalizeLoginPhone(u.phone) === normalizeLoginPhone(cleanPhone),
        )
      ) {
        return { ok: false, error: 'An account with this mobile number already exists.' };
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
        phone: cleanPhone,
        password: trimmedPassword || undefined,
        inviteToken,
        id,
        lastActive: nowLabel,
        status: 'ACTIVE',
      };

      setUsers((prev) => [createdUser, ...prev]);
      if (trimmedPassword) {
        void fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: createdUser.name,
            email: createdUser.email,
            phone: createdUser.phone,
            password: trimmedPassword,
            role: createdUser.role,
            tenantStore: createdUser.tenantStore,
          }),
        }).catch(() => {});
      }
      logger.trackStateTransition('ADMIN', 'USER_INVITED', {
        userId: id,
        email: createdUser.email,
        phone: createdUser.phone,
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

  const updateUserCredentials = useCallback(
    (
      userId: string,
      updates: { password?: string; phone?: string },
    ): { ok: boolean; error?: string } => {
      const target = users.find((u) => u.id === userId);
      if (!target) {
        return { ok: false, error: 'User account not found.' };
      }
      const trimmedPass = updates.password?.trim() || '';
      if (trimmedPass && trimmedPass.length < 4) {
        return { ok: false, error: 'Password must be at least 4 characters.' };
      }
      const rawPhone = updates.phone !== undefined ? updates.phone.trim() : target.phone || '';
      const phoneDigits = normalizeLoginPhone(rawPhone);
      if (updates.phone !== undefined && rawPhone && phoneDigits.length < 8) {
        return { ok: false, error: 'Mobile number must contain at least 8 digits.' };
      }
      const formattedPhone = rawPhone ? formatLoginPhone(rawPhone) : undefined;
      if (
        phoneDigits &&
        users.some(
          (u) => u.id !== userId && u.phone && normalizeLoginPhone(u.phone) === phoneDigits,
        )
      ) {
        return { ok: false, error: 'Another user already has this mobile number.' };
      }

      setUsers((prev) =>
        prev.map((u) =>
          u.id === userId
            ? {
                ...u,
                phone: updates.phone !== undefined ? formattedPhone : u.phone,
                password: trimmedPass || u.password,
                inviteToken: trimmedPass ? undefined : u.inviteToken,
              }
            : u,
        ),
      );
      if (authUser?.id === userId) {
        setAuthUser((prev) =>
          prev
            ? {
                ...prev,
                phone: updates.phone !== undefined ? formattedPhone : prev.phone,
                password: trimmedPass || prev.password,
                inviteToken: trimmedPass ? undefined : prev.inviteToken,
              }
            : prev,
        );
      }
      logger.trackStateTransition('ADMIN', 'USER_CREDENTIALS_UPDATED', {
        userId,
        email: target.email,
        phoneUpdated: updates.phone !== undefined,
        passwordUpdated: Boolean(trimmedPass),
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

  const saveSystemSettings = useCallback(
    (settings: SystemSettingsState) => {
      setSystemSettings(settings);
      runCloudSync(() => syncSystemSettingsToFirestore(settings));
      logger.trackStateTransition('ADMIN', 'SYSTEM_SETTINGS_SAVED', {
        platformName: settings.platformName,
        rootDomain: settings.rootDomain,
      });
    },
    [runCloudSync],
  );

  const completePlatformSessionLogin = useCallback(
    (matched: PlatformUser, targetRoute?: AppRoute): PlatformUser => {
      const nowLabel = new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
      const updatedUser: PlatformUser = { ...matched, lastActive: nowLabel };
      setUsers((prev) => {
        const exists = prev.some((u) => u.id === matched.id || u.email.toLowerCase() === matched.email.toLowerCase());
        if (exists) {
          return prev.map((u) =>
            u.id === matched.id || u.email.toLowerCase() === matched.email.toLowerCase()
              ? updatedUser
              : u,
          );
        }
        return [updatedUser, ...prev];
      });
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
        phone: updatedUser.phone,
        role: updatedUser.role,
        tenantStore: updatedUser.tenantStore,
        destination,
      });

      setPendingRedirectRoute(null);
      navigate(destination);
      showToast(`Signed in as ${updatedUser.name} (${updatedUser.role})`);
      return updatedUser;
    },
    [
      tenants,
      activeStoreKey,
      applyWorkspaceSnapshot,
      pendingRedirectRoute,
      navigate,
      showToast,
    ],
  );

  const loginWithCredentials = useCallback(
    (
      identifier: string,
      password: string,
      targetRoute?: AppRoute,
      method?: 'email' | 'mobile',
    ): { ok: boolean; error?: string; user?: PlatformUser } => {
      const trimmedIdentifier = identifier.trim();
      const trimmedPass = password.trim();
      const inferredMethod: 'email' | 'mobile' =
        method || (trimmedIdentifier.includes('@') ? 'email' : 'mobile');

      if (!trimmedIdentifier) {
        logger.trackAuthEvent('LOGIN_FAILURE', { reason: 'EMPTY_IDENTIFIER', method: inferredMethod });
        return {
          ok: false,
          error:
            inferredMethod === 'mobile'
              ? 'Please enter your registered mobile number.'
              : 'Please enter your work email address.',
        };
      }
      if (!trimmedPass || trimmedPass.length < 4) {
        logger.trackAuthEvent('LOGIN_FAILURE', {
          identifier: trimmedIdentifier,
          reason: 'INVALID_PASSWORD_LENGTH',
        });
        return { ok: false, error: 'Please enter a valid password (minimum 4 characters).' };
      }

      const matched = findPlatformUserByIdentifier(users, trimmedIdentifier, inferredMethod);
      if (!matched) {
        logger.trackAuthEvent('LOGIN_FAILURE', {
          identifier: trimmedIdentifier,
          method: inferredMethod,
          reason: 'ACCOUNT_NOT_FOUND',
        });
        return {
          ok: false,
          error:
            inferredMethod === 'mobile'
              ? 'No account found with that mobile number. Check your number or register a store.'
              : 'No account found with that email. Please check your email address or register a new merchant store.',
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

      const updatedUser = completePlatformSessionLogin(matched, targetRoute);
      return { ok: true, user: updatedUser };
    },
    [users, completePlatformSessionLogin],
  );

  const loginWithMultiMethod = useCallback(
    async (input: {
      method: 'email' | 'mobile';
      identifier: string;
      password: string;
      targetRoute?: AppRoute;
    }): Promise<{ ok: boolean; error?: string; user?: PlatformUser }> => {
      const localAttempt = loginWithCredentials(
        input.identifier,
        input.password,
        input.targetRoute,
        input.method,
      );
      if (localAttempt.ok) {
        return localAttempt;
      }

      // Check server scrypt credentials ledger (supports cross-device registered merchants/staff)
      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            identifier: input.identifier,
            password: input.password,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          error?: string;
          user?: {
            email: string;
            phone?: string;
            name: string;
            role: 'SUPER_ADMIN' | 'MERCHANT' | 'STAFF';
            tenantStore: string;
          };
        };
        if (res.ok && data.ok && data.user) {
          const syncedUser: PlatformUser = {
            id: `usr-${Date.now()}`,
            name: data.user.name,
            email: data.user.email,
            phone: data.user.phone || undefined,
            role: data.user.role,
            tenantStore: data.user.tenantStore,
            lastActive: 'Active',
            status: 'ACTIVE',
            password: input.password.trim(),
          };
          const loggedIn = completePlatformSessionLogin(syncedUser, input.targetRoute);
          return { ok: true, user: loggedIn };
        }
        if (res.status === 401 && data.error) {
          return { ok: false, error: data.error };
        }
      } catch {
        // continue to Firebase Email/Password check below if configured
      }

      return localAttempt;
    },
    [loginWithCredentials, completePlatformSessionLogin],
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

      const cleanPhoneDigits = normalizeLoginPhone(cleanPhone);
      if (
        cleanPhoneDigits &&
        users.some(
          (u) => u.phone && normalizeLoginPhone(u.phone) === cleanPhoneDigits,
        )
      ) {
        return {
          ok: false,
          error: 'An account with this mobile number already exists. Please sign in.',
        };
      }

      const nowLabel = new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });

      const formattedPhone = cleanPhone ? formatLoginPhone(cleanPhone) : undefined;
      const newUser: PlatformUser = {
        id: `usr-${Date.now()}`,
        name: cleanName,
        email: cleanEmail,
        phone: formattedPhone,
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
      void fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newUser.name,
          email: newUser.email,
          phone: newUser.phone,
          password: cleanPass,
          role: newUser.role,
          tenantStore: newUser.tenantStore,
        }),
      }).catch(() => {});
      logger.trackAuthEvent('REGISTER_SUCCESS', {
        userId: newUser.id,
        email: newUser.email,
        phone: newUser.phone,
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

  const syncWorkspaceToCloudNow = useCallback(async () => {
    if (!isFirebaseVerifiedSession()) {
      showToast('Please sign in with Google first to sync to Cloud Database.');
      return;
    }
    try {
      const writeAccess = await canCurrentUserWriteStoreInFirestore(activeStoreKey);
      if (!writeAccess.canWrite) {
        showToast(
          `${branding.storeName} is owned in Cloud DB by another account. Sign in with the store owner account or create your own store to sync.`,
        );
        return;
      }

      const synced = await syncStoreBrandingToFirestore(activeStoreKey, branding, isCustomStore);
      if (!synced) {
        showToast(
          `${branding.storeName} is owned in Cloud DB by another account. Sign in with the store owner account or create your own store to sync.`,
        );
        return;
      }
      const matchedTenant = tenants.find((t) => toStoreSlugKey(t.name) === activeStoreKey);
      if (matchedTenant) {
        await syncTenantToFirestore(matchedTenant, activeStoreKey);
      }
      await Promise.all([
        ...departments.map((d) =>
          syncDepartmentToFirestore(activeStoreKey, d, branding, isCustomStore),
        ),
        ...categories.map((c) =>
          syncCategoryToFirestore(activeStoreKey, c, branding, isCustomStore),
        ),
        ...products.map((p) =>
          syncProductToFirestore(activeStoreKey, p, branding, isCustomStore),
        ),
        ...banners.map((b) => syncBannerToFirestore(activeStoreKey, b, branding, isCustomStore)),
        ...coupons.map((c) => syncCouponToFirestore(activeStoreKey, c, branding, isCustomStore)),
        ...shippingMethods.map((m) =>
          syncShippingMethodToFirestore(activeStoreKey, m, branding, isCustomStore),
        ),
      ]);
      if (await isCurrentUserAdminInFirestore()) {
        await syncSystemSettingsToFirestore(systemSettings);
      }
      showToast(`Synced ${branding.storeName} to Firebase Cloud Database`);
    } catch (err) {
      console.error('Manual cloud sync error:', err);
      showToast('Cloud sync failed. Check permissions for this store.');
    }
  }, [
    activeStoreKey,
    branding,
    isCustomStore,
    tenants,
    departments,
    categories,
    products,
    banners,
    coupons,
    shippingMethods,
    systemSettings,
    showToast,
  ]);

  const signInWithGoogle = useCallback(
    async (targetRoute?: AppRoute): Promise<{ ok: boolean; error?: string }> => {
      try {
        const result = await signInWithPopup(auth, googleProvider);
        const fbUser = result.user;
        const email = (fbUser.email || '').trim().toLowerCase();
        if (!email || !fbUser.emailVerified) {
          return { ok: false, error: 'Google account must have a verified email address.' };
        }

        const nowLabel = new Date().toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        });

        const existingUser = users.find((u) => u.email.toLowerCase() === email);
        if (existingUser && existingUser.status === 'DISABLED') {
          await signOut(auth);
          return {
            ok: false,
            error: `Account for ${existingUser.name} is currently disabled by Super Admin.`,
          };
        }

        const isBootAdmin = email === BOOTSTRAP_ADMIN_EMAIL;
        const resolvedRole = isBootAdmin
          ? 'SUPER_ADMIN'
          : existingUser?.role || 'MERCHANT';
        const resolvedUser: PlatformUser = existingUser
          ? {
              ...existingUser,
              role: resolvedRole,
              name: fbUser.displayName?.trim() || existingUser.name,
              lastActive: nowLabel,
            }
          : {
              id: `usr-${fbUser.uid.slice(0, 12)}`,
              name: fbUser.displayName?.trim() || email.split('@')[0] || 'Google User',
              email,
              role: resolvedRole,
              tenantStore: isBootAdmin ? 'Global Platform' : branding.storeName,
              lastActive: nowLabel,
              status: 'ACTIVE',
            };

        setUsers((prev) => {
          const idx = prev.findIndex((u) => u.email.toLowerCase() === email);
          if (idx >= 0) {
            return prev.map((u, i) => (i === idx ? resolvedUser : u));
          }
          return [resolvedUser, ...prev];
        });
        setAuthUser(resolvedUser);
        void syncSignedInUserProfile(resolvedUser).catch((err) => {
          console.error('Profile sync error:', err);
        });

        const requested = targetRoute || pendingRedirectRoute;
        let destination: AppRoute =
          resolvedUser.role === 'SUPER_ADMIN'
            ? '/admin'
            : resolvedUser.role === 'STAFF'
              ? '/orders'
              : '/merchant';
        if (requested && requested !== '/login' && requested !== '/') {
          const isAdminRoute = requested.startsWith('/admin');
          if (!isAdminRoute || resolvedUser.role === 'SUPER_ADMIN') {
            destination = requested;
          }
        }

        setPendingRedirectRoute(null);
        navigate(destination);
        showToast(`Connected Google Cloud Sync as ${resolvedUser.name}`);
        return { ok: true };
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Google Sign-In was cancelled or blocked.';
        return { ok: false, error: msg };
      }
    },
    [users, branding.storeName, pendingRedirectRoute, navigate, showToast],
  );

  const logout = useCallback(() => {
    const prevUser = authUser;
    setAuthUser(null);
    setPendingRedirectRoute(null);
    if (auth.currentUser) {
      void signOut(auth).catch(() => {
        // ignore signOut errors
      });
    }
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

  const serializedFirebaseUser = firebaseUser
    ? {
        uid: firebaseUser.uid,
        email: firebaseUser.email,
        displayName: firebaseUser.displayName,
        emailVerified: firebaseUser.emailVerified,
      }
    : null;

  const storeOrdersByKey = React.useMemo(() => {
    const map: Record<string, Order[]> = {};
    const workspaces = loadStored<Record<string, StoreWorkspaceSnapshot>>(
      STORE_WORKSPACES_STORAGE_KEY,
      {},
    );
    Object.entries(workspaces).forEach(([key, ws]) => {
      if (ws && Array.isArray(ws.orders)) {
        map[key] = ws.orders;
      }
    });
    map[activeStoreKey] = orders;
    return map;
  }, [activeStoreKey, orders]);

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
        firebaseUser: serializedFirebaseUser,
        firebaseAuthReady,
        cloudSyncActive: Boolean(firebaseUser && firebaseUser.emailVerified),
        isFreshStoreMode: FRESH_BOOT_CONFIG.enabled,
        signInWithGoogle,
        syncWorkspaceToCloudNow,
        loginWithCredentials,
        loginWithMultiMethod,
        completeInvitedUserPassword,
        registerMerchantAccount,
        logout,
        activeStoreKey,
        isCustomStore,
        switchStoreWorkspace,
        restoreDailyEssentialsStore,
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
        upsertCatalogFromSheet,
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
        storeCustomers,
        registerOrSyncStoreCustomer,
        toggleStoreCustomerStatus,
        deleteStoreCustomer,
        storeOrdersByKey,
        syncStoreOrdersAndProfilesNow,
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
        updateUserCredentials,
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
