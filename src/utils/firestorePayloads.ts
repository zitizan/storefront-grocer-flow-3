import type {
  CatalogCategory,
  CatalogDepartment,
  Coupon,
  DomainConnectionStatus,
  Order,
  PlatformUser,
  Product,
  ShippingMethod,
  SlideBanner,
  StoreBranding,
  SystemSettingsState,
  Tenant,
} from '../types';
import { cleanDomainForEnv } from './freshStoreConfig';

export function sanitizeDocId(raw: string, fallbackPrefix = 'doc'): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 128);
  return cleaned || `${fallbackPrefix}_${Date.now()}`;
}

export function toDomainBindingKey(domain: string): string {
  const host = cleanDomainForEnv(domain);
  return sanitizeDocId(host, 'domain');
}

export function clampStr(val: string | undefined | null, maxLen: number): string {
  return String(val ?? '').trim().slice(0, maxLen);
}

export function clampNonEmptyStr(
  val: string | undefined | null,
  maxLen: number,
  fallback: string,
): string {
  const trimmed = String(val ?? '').trim().slice(0, maxLen);
  return trimmed || fallback.slice(0, maxLen);
}

export function sanitizeUrlForFirestore(val: string | undefined | null, maxLen = 2000): string {
  const trimmed = String(val ?? '').trim();
  if (!trimmed) return '';
  if (trimmed.length > maxLen) {
    // Avoid exceeding Firestore field bounds with oversized inline data URLs
    return '';
  }
  return trimmed;
}

export function sanitizeStringList(
  items: string[] | undefined | null,
  maxItems: number,
  maxItemLen = 120,
): string[] {
  if (!Array.isArray(items)) return [];
  const out: string[] = [];
  for (const item of items) {
    const clean = clampStr(item, maxItemLen);
    if (clean) {
      out.push(clean);
    }
    if (out.length >= maxItems) break;
  }
  return out;
}

export function buildStoreUpdateFields<TStamp>(
  branding: StoreBranding,
  isCustomStore: boolean,
  updatedAt: TStamp,
) {
  const domainStatus: DomainConnectionStatus =
    branding.customDomainStatus ||
    (cleanDomainForEnv(branding.customDomain) && cleanDomainForEnv(branding.customDomain) !== '—'
      ? 'PENDING_DNS'
      : 'NOT_CONFIGURED');

  return {
    storeName: clampNonEmptyStr(branding.storeName, 120, 'Fresh Grocery Store'),
    tagline: clampStr(branding.tagline, 200),
    customDomain: clampStr(branding.customDomain, 253),
    customDomainStatus: domainStatus,
    primaryColorLight: clampStr(branding.primaryColorLight || '#006E0E', 16),
    primaryColorDark: clampStr(branding.primaryColorDark || '#4CE349', 16),
    accentColor: clampStr(branding.accentColor || '#1CC029', 16),
    lightLogoUrl: sanitizeUrlForFirestore(branding.lightLogoUrl, 2000),
    darkLogoUrl: sanitizeUrlForFirestore(branding.darkLogoUrl, 2000),
    faviconUrl: sanitizeUrlForFirestore(branding.faviconUrl, 2000),
    appIconUrl: sanitizeUrlForFirestore(branding.appIconUrl, 2000),
    whatsappNumber: clampStr(branding.whatsappNumber, 40),
    supportPhone: clampStr(branding.supportPhone, 40),
    secondaryPhone: clampStr(branding.secondaryPhone, 40),
    storeEmail: clampStr(branding.storeEmail, 160),
    storeAddress: clampStr(branding.storeAddress, 240),
    openingHours: clampStr(branding.openingHours, 120),
    currencyCode: clampStr(branding.currencyCode || 'QAR', 12),
    instagramUrl: clampStr(branding.instagramUrl, 160),
    freeDeliveryThreshold: clampStr(branding.freeDeliveryThreshold, 60),
    orderTemplate: clampStr(branding.orderTemplate, 600),
    isCustomStore: Boolean(isCustomStore),
    isPublic: true,
    updatedAt,
  };
}

export function buildStoreCreatePayload<TStamp>(
  storeId: string,
  ownerUid: string,
  branding: StoreBranding,
  isCustomStore: boolean,
  createdAt: TStamp,
  updatedAt: TStamp,
) {
  return {
    storeId: sanitizeDocId(storeId, 'store'),
    ownerUid: sanitizeDocId(ownerUid, 'owner'),
    ...buildStoreUpdateFields(branding, isCustomStore, updatedAt),
    createdAt,
  };
}

export function buildTenantUpdateFields<TStamp>(tenant: Tenant, updatedAt: TStamp) {
  const domainStatus: DomainConnectionStatus =
    tenant.customDomainStatus ||
    (tenant.customDomain && tenant.customDomain !== '—' ? 'PENDING_DNS' : 'NOT_CONFIGURED');
  return {
    name: clampNonEmptyStr(tenant.name, 120, 'Store'),
    subdomain: clampNonEmptyStr(tenant.subdomain, 160, 'store.grocerflow.app'),
    customDomain: clampNonEmptyStr(tenant.customDomain, 253, '—'),
    customDomainStatus: domainStatus,
    plan: clampNonEmptyStr(tenant.plan, 60, 'Pro'),
    status: tenant.status === 'SUSPENDED' ? ('SUSPENDED' as const) : ('ACTIVE' as const),
    updatedAt,
  };
}

export function buildTenantCreatePayload<TStamp>(
  tenant: Tenant,
  ownerUid: string,
  createdAt: TStamp,
  updatedAt: TStamp,
) {
  return {
    id: sanitizeDocId(tenant.id, 'ten'),
    ownerUid: sanitizeDocId(ownerUid, 'owner'),
    ...buildTenantUpdateFields(tenant, updatedAt),
    createdAt,
  };
}

export function buildDomainBindingPayload<TStamp>(
  customDomain: string,
  storeId: string,
  storeName: string,
  ownerUid: string,
  updatedAt: TStamp,
) {
  const cleanDomain = clampNonEmptyStr(cleanDomainForEnv(customDomain), 253, 'store.local');
  const domainKey = toDomainBindingKey(cleanDomain);
  return {
    domainKey,
    customDomain: cleanDomain,
    storeId: sanitizeDocId(storeId, 'store'),
    storeName: clampNonEmptyStr(storeName, 120, 'Store'),
    ownerUid: sanitizeDocId(ownerUid, 'owner'),
    isPublic: true,
    updatedAt,
  };
}

export function buildDepartmentUpdateFields<TStamp>(dept: CatalogDepartment, updatedAt: TStamp) {
  return {
    title: clampNonEmptyStr(dept.title, 100, 'General'),
    subtitle: clampStr(dept.subtitle, 160),
    badge: clampStr(dept.badge, 40),
    isPublic: true,
    updatedAt,
  };
}

export function buildDepartmentCreatePayload<TStamp>(
  dept: CatalogDepartment,
  storeId: string,
  ownerUid: string,
  createdAt: TStamp,
  updatedAt: TStamp,
) {
  return {
    id: sanitizeDocId(dept.id, 'dept'),
    storeId: sanitizeDocId(storeId, 'store'),
    ownerUid: sanitizeDocId(ownerUid, 'owner'),
    ...buildDepartmentUpdateFields(dept, updatedAt),
    createdAt,
  };
}

export function buildCategoryUpdateFields<TStamp>(cat: CatalogCategory, updatedAt: TStamp) {
  return {
    name: clampNonEmptyStr(cat.name, 100, 'Category'),
    department: clampNonEmptyStr(cat.department, 100, 'General'),
    imageUrl: sanitizeUrlForFirestore(cat.imageUrl, 2000),
    subcategories: sanitizeStringList(cat.subcategories, 30, 120),
    active: Boolean(cat.active),
    isPublic: true,
    updatedAt,
  };
}

export function buildCategoryCreatePayload<TStamp>(
  cat: CatalogCategory,
  storeId: string,
  ownerUid: string,
  createdAt: TStamp,
  updatedAt: TStamp,
) {
  return {
    id: sanitizeDocId(cat.id, 'cat'),
    storeId: sanitizeDocId(storeId, 'store'),
    ownerUid: sanitizeDocId(ownerUid, 'owner'),
    ...buildCategoryUpdateFields(cat, updatedAt),
    createdAt,
  };
}

export function buildProductUpdateFields<TStamp>(prod: Product, updatedAt: TStamp) {
  const safeStock = Math.min(1000000, Math.max(0, Math.round(Number(prod.stock) || 0)));
  return {
    name: clampNonEmptyStr(prod.name, 160, 'Product'),
    sku: clampNonEmptyStr(prod.sku, 64, 'SKU-001'),
    category: clampNonEmptyStr(prod.category, 100, 'General'),
    subcategory: clampStr(prod.subcategory, 100),
    variants: sanitizeStringList(prod.variants, 15, 120),
    basePrice: clampNonEmptyStr(prod.basePrice, 40, 'QAR 0.00'),
    oldPrice: clampStr(prod.oldPrice, 40),
    badge: clampStr(prod.badge, 40),
    stock: safeStock,
    available: prod.available !== undefined ? Boolean(prod.available) : safeStock > 0,
    description: clampStr(prod.description, 800),
    origin: clampStr(prod.origin, 160),
    nutritionNote: clampStr(prod.nutritionNote, 200),
    imageUrl: sanitizeUrlForFirestore(prod.imageUrl, 2000),
    isPublic: true,
    updatedAt,
  };
}

export function buildProductCreatePayload<TStamp>(
  prod: Product,
  storeId: string,
  ownerUid: string,
  createdAt: TStamp,
  updatedAt: TStamp,
) {
  return {
    id: sanitizeDocId(prod.id, 'prd'),
    storeId: sanitizeDocId(storeId, 'store'),
    ownerUid: sanitizeDocId(ownerUid, 'owner'),
    ...buildProductUpdateFields(prod, updatedAt),
    createdAt,
  };
}

export function buildBannerUpdateFields<TStamp>(banner: SlideBanner, updatedAt: TStamp) {
  return {
    title: clampNonEmptyStr(banner.title, 160, 'Featured Promotion'),
    tag: clampStr(banner.tag, 60),
    cta: clampStr(banner.cta, 200),
    imageUrl: sanitizeUrlForFirestore(banner.imageUrl, 2000),
    active: Boolean(banner.active),
    isPublic: true,
    updatedAt,
  };
}

export function buildBannerCreatePayload<TStamp>(
  banner: SlideBanner,
  storeId: string,
  ownerUid: string,
  createdAt: TStamp,
  updatedAt: TStamp,
) {
  return {
    id: sanitizeDocId(banner.id, 'slide'),
    storeId: sanitizeDocId(storeId, 'store'),
    ownerUid: sanitizeDocId(ownerUid, 'owner'),
    ...buildBannerUpdateFields(banner, updatedAt),
    createdAt,
  };
}

export function buildCouponUpdateFields<TStamp>(coupon: Coupon, updatedAt: TStamp) {
  return {
    code: clampNonEmptyStr(coupon.code, 40, 'PROMO'),
    description: clampStr(coupon.description, 200),
    active: Boolean(coupon.active),
    isPublic: true,
    updatedAt,
  };
}

export function buildCouponCreatePayload<TStamp>(
  coupon: Coupon,
  storeId: string,
  ownerUid: string,
  createdAt: TStamp,
  updatedAt: TStamp,
) {
  return {
    id: sanitizeDocId(coupon.id, 'cup'),
    storeId: sanitizeDocId(storeId, 'store'),
    ownerUid: sanitizeDocId(ownerUid, 'owner'),
    ...buildCouponUpdateFields(coupon, updatedAt),
    createdAt,
  };
}

export function buildShippingMethodUpdateFields<TStamp>(method: ShippingMethod, updatedAt: TStamp) {
  return {
    name: clampNonEmptyStr(method.name, 100, 'Standard Delivery'),
    regionNote: clampStr(method.regionNote, 160),
    rate: clampNonEmptyStr(method.rate, 40, 'FREE'),
    isFree: Boolean(method.isFree),
    isPublic: true,
    updatedAt,
  };
}

export function buildShippingMethodCreatePayload<TStamp>(
  method: ShippingMethod,
  storeId: string,
  ownerUid: string,
  createdAt: TStamp,
  updatedAt: TStamp,
) {
  return {
    id: sanitizeDocId(method.id, 'ship'),
    storeId: sanitizeDocId(storeId, 'store'),
    ownerUid: sanitizeDocId(ownerUid, 'owner'),
    ...buildShippingMethodUpdateFields(method, updatedAt),
    createdAt,
  };
}

export function buildOrderCreatePayload<TStamp>(
  order: Order,
  storeId: string,
  storeOwnerUid: string,
  customerUid: string,
  createdAt: TStamp,
  updatedAt: TStamp,
) {
  const safeCount = Math.min(500, Math.max(1, Math.round(Number(order.itemsCount) || 1)));
  const itemsSummary = JSON.stringify(order.lineItems || []).slice(0, 2000);
  const safeChannel =
    order.channel === 'COD' || order.channel === 'Stripe' ? order.channel : 'WhatsApp';

  return {
    id: sanitizeDocId(order.id, 'ord'),
    storeId: sanitizeDocId(storeId, 'store'),
    storeOwnerUid: sanitizeDocId(storeOwnerUid, 'owner'),
    customerUid: sanitizeDocId(customerUid, 'cust'),
    orderNo: clampNonEmptyStr(order.orderNo, 40, '#ORD-NEW'),
    customer: clampNonEmptyStr(order.customer, 120, 'Customer'),
    phone: clampNonEmptyStr(order.phone, 40, '+974 0000 0000'),
    status: 'PENDING_WHATSAPP' as const,
    total: clampNonEmptyStr(order.total, 40, 'QAR 0.00'),
    address: clampNonEmptyStr(order.address, 240, 'Delivery address'),
    itemsCount: safeCount,
    channel: safeChannel,
    deliveryFee: clampStr(order.deliveryFee || 'FREE', 40),
    itemsSummary,
    timestamp: clampStr(order.timestamp || 'Just now', 80),
    createdAt,
    updatedAt,
  };
}

export function buildPlatformUserPayload<TStamp>(
  user: PlatformUser,
  uid: string,
  createdAt: TStamp,
  updatedAt: TStamp,
) {
  return {
    uid: sanitizeDocId(uid, 'usr'),
    name: clampNonEmptyStr(user.name, 120, 'Workspace User'),
    email: clampNonEmptyStr(user.email.toLowerCase(), 160, 'user@store.local'),
    role:
      user.role === 'SUPER_ADMIN' || user.role === 'STAFF'
        ? user.role
        : ('MERCHANT' as const),
    tenantStore: clampNonEmptyStr(user.tenantStore, 120, 'Global Platform'),
    status: user.status === 'DISABLED' ? ('DISABLED' as const) : ('ACTIVE' as const),
    createdAt,
    updatedAt,
  };
}

export function buildSystemSettingsPayload<TStamp>(
  settings: SystemSettingsState,
  updatedAt: TStamp,
) {
  return {
    platformName: clampNonEmptyStr(settings.platformName, 120, 'GrocerFlow SaaS'),
    rootDomain: clampNonEmptyStr(settings.rootDomain, 253, 'grocerflow.app'),
    cnameTarget: clampNonEmptyStr(settings.cnameTarget, 253, 'cname.grocerflow.app'),
    defaultLanguage: clampStr(settings.defaultLanguage || 'English (en)', 60),
    updatedAt,
  };
}
