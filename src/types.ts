export type AppRoute =
  | '/'
  | '/login'
  | '/store'
  | '/merchant'
  | '/orders'
  | '/admin'
  | '/admin/users'
  | '/admin/analytics'
  | '/admin/settings';

export type OrderStatus =
  | 'PENDING_WHATSAPP'
  | 'CONFIRMED'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED';

export type PaymentChannel = 'WhatsApp' | 'COD' | 'Stripe';

export interface Product {
  id: string;
  name: string;
  sku: string;
  category: string;
  subcategory?: string;
  variants: string[];
  basePrice: string;
  oldPrice?: string;
  badge?: string;
  stock: number;
  available?: boolean;
  description: string;
  origin?: string;
  nutritionNote?: string;
  imageUrl?: string;
}

export interface CatalogDepartment {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
}

export interface CatalogCategory {
  id: string;
  name: string;
  department: string;
  imageUrl: string;
  subcategories: string[];
  active: boolean;
}

export interface GoogleSheetSyncConfig {
  sheetUrl: string;
  autoSyncEnabled: boolean;
  lastSyncedAt: string | null;
  lastSyncSummary: string | null;
}

export interface SlideBanner {
  id: string;
  title: string;
  tag: string;
  cta: string;
  imageUrl: string;
  active: boolean;
}

export type DomainConnectionStatus = 'NOT_CONFIGURED' | 'PENDING_DNS' | 'CONNECTED';

export interface StoreBranding {
  storeName: string;
  tagline?: string;
  customDomain: string;
  customDomainStatus?: DomainConnectionStatus;
  customDomainVerifiedAt?: string | null;
  customDomainTxtToken?: string;
  customDomainAutoSsl?: boolean;
  primaryColorLight?: string;
  primaryColorDark?: string;
  accentColor?: string;
  logoFilename: string;
  lightLogoUrl?: string;
  darkLogoFilename?: string;
  darkLogoUrl?: string;
  faviconFilename: string;
  faviconUrl?: string;
  appIconFilename?: string;
  appIconUrl?: string;
  whatsappNumber: string;
  supportPhone?: string;
  secondaryPhone?: string;
  storeEmail?: string;
  storeAddress?: string;
  openingHours?: string;
  currencyCode?: string;
  instagramUrl?: string;
  freeDeliveryThreshold: string;
  orderTemplate: string;
}

export interface Coupon {
  id: string;
  code: string;
  description: string;
  active: boolean;
}

export interface ShippingMethod {
  id: string;
  name: string;
  regionNote: string;
  rate: string;
  isFree: boolean;
}

export interface OrderLineItem {
  name: string;
  variantQty: string;
  amount: string;
}

export interface Order {
  id: string;
  orderNo: string;
  customer: string;
  phone: string;
  status: OrderStatus;
  total: string;
  address: string;
  itemsCount: number;
  channel: PaymentChannel;
  deliveryFee: string;
  lineItems: OrderLineItem[];
  timestamp: string;
}

export type TenantStatus = 'ACTIVE' | 'SUSPENDED';

export interface Tenant {
  id: string;
  name: string;
  subdomain: string;
  customDomain: string;
  customDomainStatus?: DomainConnectionStatus;
  plan: string;
  ordersLabel: string;
  status: TenantStatus;
}

export interface SubscriptionPlan {
  id: string;
  name: string;
  slug: string;
  monthlyPrice: number;
  maxProducts: string;
  maxStaff: string;
  customDomainEnabled: boolean;
  aiWriterTier: string;
  activeStores: number;
  featured?: boolean;
}

export type UserRole = 'SUPER_ADMIN' | 'MERCHANT' | 'STAFF';
export type UserStatus = 'ACTIVE' | 'DISABLED';

export interface PlatformUser {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: UserRole;
  tenantStore: string;
  lastActive: string;
  status: UserStatus;
  password?: string;
  inviteToken?: string;
}

export interface StoreCustomer {
  id: string;
  name: string;
  phone: string;
  email?: string;
  authProvider?: 'mobile' | 'email' | 'google';
  tenantStore: string;
  storeKey: string;
  status: UserStatus;
  ordersCount: number;
  totalSpentNumeric: number;
  lastOrderNo?: string;
  lastActive: string;
  createdAt: string;
}

export interface SystemSettingsState {
  platformName: string;
  currencySymbol: string;
  primaryColorHex: string;
  faviconFile: string;
  lightLogoFile: string;
  darkLogoFile: string;
  rootDomain: string;
  cnameTarget: string;
  wildcardSubdomains: boolean;
  dynamicPwaManifests: boolean;
  smtpHost: string;
  smtpUser: string;
  smtpToken: string;
  stripeMode: 'Live' | 'Test';
  stripeWebhookStatus: string;
  inMemoryFallback: boolean;
  enabledChannels: string[];
  defaultLanguage: string;
  aiWriterMode: string;
}

export type AnalyticsRange = '7d' | '30d' | '90d';

export interface OnboardingStep {
  id: string;
  label: string;
  completed: boolean;
  targetTab: 'catalog' | 'banners' | 'branding' | 'coupons';
}
