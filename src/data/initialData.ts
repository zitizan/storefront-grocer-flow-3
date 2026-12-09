import type {
  AnalyticsRange,
  Coupon,
  GoogleSheetSyncConfig,
  OnboardingStep,
  Order,
  PlatformUser,
  Product,
  ShippingMethod,
  SlideBanner,
  StoreBranding,
  SubscriptionPlan,
  SystemSettingsState,
  Tenant,
} from '../types';

export const HERO_IMAGE_URL = '/src/assets/images/landing_hero_storefront_1795867571903.jpg';
export const BANNER_PRODUCE_URL = '/src/assets/images/banner_organic_produce_1795867572679.jpg';
export const BANNER_DAIRY_URL = '/src/assets/images/banner_weekend_dairy_1795867573216.jpg';

export const DEMO_GOOGLE_SHEET_LINK =
  'https://docs.google.com/spreadsheets/d/1GrocerFlowCatalogAutoSyncDemoSheet2026/edit#gid=0';

export const INITIAL_SHEET_SYNC_CONFIG: GoogleSheetSyncConfig = {
  sheetUrl: DEMO_GOOGLE_SHEET_LINK,
  autoSyncEnabled: false,
  lastSyncedAt: null,
  lastSyncSummary: null,
};

export const INITIAL_ONBOARDING_STEPS: OnboardingStep[] = [
  { id: 'step-1', label: '1. Store Identity & Slugs', completed: true, targetTab: 'branding' },
  { id: 'step-2', label: '2. Grocery Theme & Content', completed: true, targetTab: 'banners' },
  { id: 'step-3', label: '3. Product & Variant Catalog', completed: true, targetTab: 'catalog' },
  { id: 'step-4', label: '4. WhatsApp Checkout', completed: true, targetTab: 'branding' },
];

export const INITIAL_PRODUCTS: Product[] = [
  {
    id: 'prd-104',
    name: 'Organic Hass Avocados',
    sku: 'GF-PRD-104',
    category: 'Produce',
    variants: ['500g', '1 kg', '2 kg'],
    basePrice: '$4.50 / kg',
    stock: 124,
    imageUrl: BANNER_PRODUCE_URL,
    description:
      'Hand-picked Organic Hass Avocados, rich in creamy flavor and delivered fresh in 500g, 1 kg, or 2 kg packs.',
  },
  {
    id: 'prd-209',
    name: 'Pasture-Raised Farm Eggs',
    sku: 'GF-DAI-209',
    category: 'Dairy & Eggs',
    variants: ['Pack of 6', 'Pack of 12'],
    basePrice: '$3.80 / pack',
    stock: 86,
    imageUrl: BANNER_DAIRY_URL,
    description:
      'Golden-yolk eggs sourced daily from free-roaming hens raised on open green pastures.',
  },
  {
    id: 'prd-088',
    name: 'Artisan Sourdough Loaf',
    sku: 'GF-BAK-088',
    category: 'Bakery',
    variants: ['500g', '900g'],
    basePrice: '$5.25 / pcs',
    stock: 9,
    imageUrl: HERO_IMAGE_URL,
    description:
      'Slow-fermented 36-hour stoneground sourdough baked every morning for a blistered crust and open crumb.',
  },
];

export const INITIAL_BANNERS: SlideBanner[] = [
  {
    id: 'slide-1',
    title: 'Farm-to-Door Organic Produce',
    tag: 'FRESH HARVEST',
    cta: '/store?cat=produce',
    imageUrl: BANNER_PRODUCE_URL,
    active: true,
  },
  {
    id: 'slide-2',
    title: 'Weekend Dairy & Sourdough',
    tag: 'MORNING BUNDLE',
    cta: '/store?cat=dairy',
    imageUrl: BANNER_DAIRY_URL,
    active: true,
  },
];

export const INITIAL_BRANDING: StoreBranding = {
  storeName: 'Daily Essentials',
  tagline: 'Fresh Organic Groceries Delivered in 30 Mins',
  customDomain: 'storefront.technzones.com',
  customDomainStatus: 'PENDING_DNS',
  primaryColorLight: '#006E0E',
  primaryColorDark: '#4CE349',
  accentColor: '#1CC029',
  logoFilename: 'daily-logo-light.svg',
  lightLogoUrl: '',
  darkLogoFilename: 'daily-logo-dark.svg',
  darkLogoUrl: '',
  faviconFilename: 'icon.svg',
  faviconUrl: '/icon.svg',
  appIconFilename: 'pwa-512x512.png',
  appIconUrl: '/pwa-512x512.png',
  whatsappNumber: '+974 5000 1234',
  supportPhone: '+974 4400 8899',
  secondaryPhone: '+974 5511 2233',
  storeEmail: 'hello@dailyessentials.com',
  storeAddress: 'Al Sadd St, Building 14, Doha, Qatar',
  openingHours: 'Daily · 7:00 AM – 11:30 PM',
  currencyCode: 'QAR',
  instagramUrl: '@dailyessentials.qa',
  freeDeliveryThreshold: 'QAR 100.00',
  orderTemplate: 'New Order {order_no} from {customer_name}:\n{items_list}\nTotal: {final_total}',
};

export const INITIAL_COUPONS: Coupon[] = [
  {
    id: 'cup-1',
    code: 'FRESH15',
    description: '15% off produce · Limit 100 uses',
    active: true,
  },
  {
    id: 'cup-2',
    code: 'WELCOME5',
    description: '$5.00 flat off · Min order $25',
    active: true,
  },
];

export const INITIAL_SHIPPING_METHODS: ShippingMethod[] = [
  {
    id: 'ship-1',
    name: 'Same-Day Local Van',
    regionNote: 'Metro Zone · Free over $35',
    rate: '$4.00',
    isFree: false,
  },
  {
    id: 'ship-2',
    name: 'Store Pickup',
    regionNote: 'Ready in 30 mins',
    rate: 'FREE',
    isFree: true,
  },
];

export const INITIAL_ORDERS: Order[] = [];

export const INITIAL_TENANTS: Tenant[] = [
  {
    id: 'ten-1',
    name: 'Daily Essentials',
    subdomain: 'dailyessentials.grocerflow.app',
    customDomain: 'storefront.technzones.com',
    customDomainStatus: 'PENDING_DNS',
    plan: 'Pro',
    ordersLabel: '0 orders',
    status: 'ACTIVE',
  },
];

export const INITIAL_PLANS: SubscriptionPlan[] = [
  {
    id: 'plan-starter',
    name: 'Starter',
    slug: 'starter',
    monthlyPrice: 19,
    maxProducts: '15 (Free) / 150',
    maxStaff: '2',
    customDomainEnabled: false,
    aiWriterTier: 'Disabled',
    activeStores: 0,
  },
  {
    id: 'plan-pro',
    name: 'Pro',
    slug: 'pro',
    monthlyPrice: 49,
    maxProducts: '1,500',
    maxStaff: '10',
    customDomainEnabled: true,
    aiWriterTier: 'Enabled',
    activeStores: 1,
    featured: true,
  },
  {
    id: 'plan-enterprise',
    name: 'Enterprise',
    slug: 'enterprise',
    monthlyPrice: 129,
    maxProducts: 'Unlimited',
    maxStaff: 'Unlimited',
    customDomainEnabled: true,
    aiWriterTier: 'Unlimited',
    activeStores: 0,
  },
];

export const INITIAL_USERS: PlatformUser[] = [
  {
    id: 'usr-1',
    name: 'Amina Khalid',
    email: 'amina@grocerflow.app',
    phone: '+974 5000 0001',
    role: 'SUPER_ADMIN',
    tenantStore: 'Global Platform',
    lastActive: 'Active',
    status: 'ACTIVE',
    password: 'grocerflow123',
  },
  {
    id: 'usr-2',
    name: 'Tariq Mansour',
    email: 'tariq@dailyessentials.com',
    phone: '+974 5555 0101',
    role: 'MERCHANT',
    tenantStore: 'Daily Essentials',
    lastActive: 'Active',
    status: 'ACTIVE',
    password: 'grocerflow123',
  },
];

export const INITIAL_SYSTEM_SETTINGS: SystemSettingsState = {
  platformName: 'GrocerFlow SaaS',
  currencySymbol: '$',
  primaryColorHex: '#1CC029',
  faviconFile: 'favicon.svg',
  lightLogoFile: 'logo-light.svg',
  darkLogoFile: 'logo-dark.svg',
  rootDomain: 'grocerflow.app',
  cnameTarget: 'cname.grocerflow.app',
  wildcardSubdomains: true,
  dynamicPwaManifests: true,
  smtpHost: 'smtp.postmarkapp.com',
  smtpUser: 'noreply@grocerflow.app',
  smtpToken: 'pm_live_••••••••••••••',
  stripeMode: 'Live',
  stripeWebhookStatus: 'Verified · whsec_••••••',
  inMemoryFallback: true,
  enabledChannels: ['WhatsApp', 'COD', 'Stripe'],
  defaultLanguage: 'English (en)',
  aiWriterMode: 'Gemini 4 Hydrogen (Server-Managed)',
};

export interface AnalyticsSnapshot {
  gmv: string;
  gmvDelta: string;
  aov: string;
  aovDelta: string;
  whatsappShare: string;
  whatsappOrders: string;
  deliveryRate: string;
  deliveryDelta: string;
  totalOrdersLabel: string;
  pipeline: { label: string; count: string; pct: string; widthPct: number; colorClass: string }[];
  channels: { label: string; pct: string; amount: string; textColorClass: string }[];
  templateConversion: string;
  topStores: { name: string; plan: string; orders: string; gmv: string; growth: string }[];
}

export const ANALYTICS_BY_RANGE: Record<AnalyticsRange, AnalyticsSnapshot> = {
  '7d': {
    gmv: '$0.00',
    gmvDelta: 'Live',
    aov: '$0.00',
    aovDelta: 'Live',
    whatsappShare: '0.0%',
    whatsappOrders: '0 orders',
    deliveryRate: '0.0%',
    deliveryDelta: 'Live',
    totalOrdersLabel: '0 total',
    pipeline: [],
    channels: [],
    templateConversion: '0.0%',
    topStores: [],
  },
  '30d': {
    gmv: '$0.00',
    gmvDelta: 'Live',
    aov: '$0.00',
    aovDelta: 'Live',
    whatsappShare: '0.0%',
    whatsappOrders: '0 orders',
    deliveryRate: '0.0%',
    deliveryDelta: 'Live',
    totalOrdersLabel: '0 total',
    pipeline: [],
    channels: [],
    templateConversion: '0.0%',
    topStores: [],
  },
  '90d': {
    gmv: '$0.00',
    gmvDelta: 'Live',
    aov: '$0.00',
    aovDelta: 'Live',
    whatsappShare: '0.0%',
    whatsappOrders: '0 orders',
    deliveryRate: '0.0%',
    deliveryDelta: 'Live',
    totalOrdersLabel: '0 total',
    pipeline: [],
    channels: [],
    templateConversion: '0.0%',
    topStores: [],
  },
};
