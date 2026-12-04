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
    cta: '/store/daily-essentials?cat=produce',
    imageUrl: BANNER_PRODUCE_URL,
    active: true,
  },
  {
    id: 'slide-2',
    title: 'Weekend Dairy & Sourdough',
    tag: 'MORNING BUNDLE',
    cta: '/store/daily-essentials?cat=dairy',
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

export const INITIAL_ORDERS: Order[] = [
  {
    id: 'ord-7824',
    orderNo: '#ORD-7824',
    customer: 'Layla Al-Harbi',
    phone: '+971 50 482 1190',
    status: 'PENDING_WHATSAPP',
    total: '$42.50',
    address: 'Villa 14, Al Wasl Rd',
    itemsCount: 4,
    channel: 'WhatsApp',
    deliveryFee: 'FREE',
    timestamp: '2 mins ago',
    lineItems: [
      { name: 'Organic Hass Avocados', variantQty: '1 kg × 2', amount: '$18.00' },
      { name: 'Pasture-Raised Eggs', variantQty: 'Pack of 12 × 2', amount: '$14.00' },
      { name: 'Artisan Sourdough Loaf', variantQty: '900g × 1', amount: '$10.50' },
    ],
  },
  {
    id: 'ord-7823',
    orderNo: '#ORD-7823',
    customer: 'Marcus Vance',
    phone: '+1 415 890 3312',
    status: 'PENDING_WHATSAPP',
    total: '$29.00',
    address: '742 Evergreen Terrace',
    itemsCount: 2,
    channel: 'COD',
    deliveryFee: '$4.00',
    timestamp: '9 mins ago',
    lineItems: [
      { name: 'Pasture-Raised Eggs', variantQty: 'Pack of 12 × 2', amount: '$15.20' },
      { name: 'Artisan Sourdough Loaf', variantQty: '500g × 2', amount: '$9.80' },
    ],
  },
  {
    id: 'ord-7821',
    orderNo: '#ORD-7821',
    customer: 'Priya Nair',
    phone: '+971 55 219 8840',
    status: 'CONFIRMED',
    total: '$64.80',
    address: 'Apt 902, Marina Tower',
    itemsCount: 7,
    channel: 'WhatsApp',
    deliveryFee: 'FREE',
    timestamp: '22 mins ago',
    lineItems: [
      { name: 'Organic Hass Avocados', variantQty: '2 kg × 2', amount: '$34.00' },
      { name: 'Pasture-Raised Eggs', variantQty: 'Pack of 12 × 3', amount: '$20.30' },
      { name: 'Artisan Sourdough Loaf', variantQty: '900g × 1', amount: '$10.50' },
    ],
  },
  {
    id: 'ord-7819',
    orderNo: '#ORD-7819',
    customer: 'Daniel Okafor',
    phone: '+44 7700 900123',
    status: 'OUT_FOR_DELIVERY',
    total: '$51.20',
    address: '22 Baker St, Flat 4',
    itemsCount: 5,
    channel: 'WhatsApp',
    deliveryFee: 'FREE',
    timestamp: '48 mins ago',
    lineItems: [
      { name: 'Organic Hass Avocados', variantQty: '1 kg × 3', amount: '$27.00' },
      { name: 'Pasture-Raised Eggs', variantQty: 'Pack of 6 × 2', amount: '$13.70' },
      { name: 'Artisan Sourdough Loaf', variantQty: '900g × 1', amount: '$10.50' },
    ],
  },
  {
    id: 'ord-7815',
    orderNo: '#ORD-7815',
    customer: 'Sara Haddad',
    phone: '+971 52 901 4421',
    status: 'DELIVERED',
    total: '$37.90',
    address: 'Jumeirah 1, St 8',
    itemsCount: 3,
    channel: 'Stripe',
    deliveryFee: 'FREE',
    timestamp: '2 hrs ago',
    lineItems: [
      { name: 'Organic Hass Avocados', variantQty: '1 kg × 2', amount: '$18.00' },
      { name: 'Artisan Sourdough Loaf', variantQty: '900g × 1', amount: '$10.50' },
      { name: 'Pasture-Raised Eggs', variantQty: 'Pack of 12 × 1', amount: '$9.40' },
    ],
  },
];

export const INITIAL_TENANTS: Tenant[] = [
  {
    id: 'ten-1',
    name: 'Daily Essentials',
    subdomain: 'dailyessentials.grocerflow.app',
    customDomain: 'storefront.technzones.com',
    customDomainStatus: 'PENDING_DNS',
    plan: 'Pro',
    ordersLabel: '342 / 4,180',
    status: 'ACTIVE',
  },
  {
    id: 'ten-2',
    name: 'FreshMart Organic',
    subdomain: 'freshmart.grocerflow.app',
    customDomain: 'shop.freshmart.io',
    plan: 'Enterprise',
    ordersLabel: '1,180 / 6,912',
    status: 'ACTIVE',
  },
  {
    id: 'ten-3',
    name: 'Al-Noor Hypermarket',
    subdomain: 'alnoor.grocerflow.app',
    customDomain: 'order.alnoorfresh.ae',
    plan: 'Enterprise',
    ordersLabel: '894 / 5,204',
    status: 'ACTIVE',
  },
  {
    id: 'ten-4',
    name: 'GreenBasket Produce',
    subdomain: 'greenbasket.grocerflow.app',
    customDomain: '—',
    plan: 'Starter',
    ordersLabel: '86 / 312',
    status: 'SUSPENDED',
  },
  {
    id: 'ten-5',
    name: 'Urban Pantry Co.',
    subdomain: 'urbanpantry.grocerflow.app',
    customDomain: 'market.urbanpantry.co',
    plan: 'Pro',
    ordersLabel: '510 / 1,884',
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
    activeStores: 9,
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
    activeStores: 14,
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
    activeStores: 5,
  },
];

export const INITIAL_USERS: PlatformUser[] = [
  {
    id: 'usr-1',
    name: 'Amina Khalid',
    email: 'amina@grocerflow.app',
    role: 'SUPER_ADMIN',
    tenantStore: 'Global Platform',
    lastActive: 'Nov 27, 2026',
    status: 'ACTIVE',
    password: 'grocerflow123',
  },
  {
    id: 'usr-2',
    name: 'Tariq Mansour',
    email: 'tariq@dailyessentials.com',
    role: 'MERCHANT',
    tenantStore: 'Daily Essentials',
    lastActive: 'Nov 27, 2026',
    status: 'ACTIVE',
    password: 'grocerflow123',
  },
  {
    id: 'usr-3',
    name: 'Elena Rostova',
    email: 'elena@freshmart.io',
    role: 'MERCHANT',
    tenantStore: 'FreshMart Organic',
    lastActive: 'Nov 26, 2026',
    status: 'ACTIVE',
    password: 'grocerflow123',
  },
  {
    id: 'usr-4',
    name: 'Omar Farooq',
    email: 'omar.ops@alnoorfresh.ae',
    role: 'STAFF',
    tenantStore: 'Al-Noor Hypermarket',
    lastActive: 'Nov 25, 2026',
    status: 'ACTIVE',
    password: 'grocerflow123',
  },
  {
    id: 'usr-5',
    name: 'Nadia Chen',
    email: 'nadia@greenbasket.org',
    role: 'MERCHANT',
    tenantStore: 'GreenBasket Produce',
    lastActive: 'Nov 12, 2026',
    status: 'DISABLED',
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
    gmv: '$36,410',
    gmvDelta: '+12.6%',
    aov: '$39.15',
    aovDelta: '+2.4%',
    whatsappShare: '73.2%',
    whatsappOrders: '3,412 orders',
    deliveryRate: '95.1%',
    deliveryDelta: '+1.8%',
    totalOrdersLabel: '4,661 total',
    pipeline: [
      { label: 'DELIVERED', count: '3,810 (81.7%)', pct: '81.7%', widthPct: 82, colorClass: 'bg-light-primary dark:bg-dark-primary' },
      { label: 'OUT_FOR_DELIVERY', count: '345 (7.4%)', pct: '7.4%', widthPct: 10, colorClass: 'bg-light-secondary dark:bg-dark-secondary' },
      { label: 'CONFIRMED', count: '280 (6.0%)', pct: '6.0%', widthPct: 8, colorClass: 'bg-light-primary-container dark:bg-dark-primary-container' },
      { label: 'PENDING_WHATSAPP', count: '151 (3.2%)', pct: '3.2%', widthPct: 6, colorClass: 'bg-warning' },
      { label: 'CANCELLED', count: '75 (1.6%)', pct: '1.6%', widthPct: 4, colorClass: 'bg-light-error dark:bg-dark-error' },
    ],
    channels: [
      { label: 'WHATSAPP', pct: '73.2%', amount: '$26,652', textColorClass: 'text-light-primary dark:text-dark-primary' },
      { label: 'COD', pct: '19.4%', amount: '$7,063', textColorClass: 'text-light-secondary dark:text-dark-secondary' },
      { label: 'STRIPE', pct: '7.4%', amount: '$2,695', textColorClass: 'text-light-on-surface-variant dark:text-dark-on-surface-variant' },
    ],
    templateConversion: '89.7%',
    topStores: [
      { name: 'FreshMart Organic', plan: 'Enterprise', orders: '1,740', gmv: '$13,920', growth: '+24.0%' },
      { name: 'Al-Noor Hypermarket', plan: 'Enterprise', orders: '1,310', gmv: '$10,480', growth: '+17.2%' },
      { name: 'Daily Essentials', plan: 'Pro', orders: '1,090', gmv: '$7,630', growth: '+13.1%' },
      { name: 'Urban Pantry Co.', plan: 'Pro', orders: '521', gmv: '$4,380', growth: '+9.4%' },
    ],
  },
  '30d': {
    gmv: '$142,680',
    gmvDelta: '+18.4%',
    aov: '$38.40',
    aovDelta: '+3.1%',
    whatsappShare: '71.6%',
    whatsappOrders: '13,240 orders',
    deliveryRate: '94.2%',
    deliveryDelta: '+1.5%',
    totalOrdersLabel: '18,492 total',
    pipeline: [
      { label: 'DELIVERED', count: '14,920 (80.7%)', pct: '80.7%', widthPct: 80, colorClass: 'bg-light-primary dark:bg-dark-primary' },
      { label: 'OUT_FOR_DELIVERY', count: '1,480 (8.0%)', pct: '8.0%', widthPct: 10, colorClass: 'bg-light-secondary dark:bg-dark-secondary' },
      { label: 'CONFIRMED', count: '1,124 (6.1%)', pct: '6.1%', widthPct: 8, colorClass: 'bg-light-primary-container dark:bg-dark-primary-container' },
      { label: 'PENDING_WHATSAPP', count: '618 (3.3%)', pct: '3.3%', widthPct: 6, colorClass: 'bg-warning' },
      { label: 'CANCELLED', count: '350 (1.9%)', pct: '1.9%', widthPct: 4, colorClass: 'bg-light-error dark:bg-dark-error' },
    ],
    channels: [
      { label: 'WHATSAPP', pct: '71.6%', amount: '$102,158', textColorClass: 'text-light-primary dark:text-dark-primary' },
      { label: 'COD', pct: '21.2%', amount: '$30,248', textColorClass: 'text-light-secondary dark:text-dark-secondary' },
      { label: 'STRIPE', pct: '7.2%', amount: '$10,274', textColorClass: 'text-light-on-surface-variant dark:text-dark-on-surface-variant' },
    ],
    templateConversion: '88.4%',
    topStores: [
      { name: 'FreshMart Organic', plan: 'Enterprise', orders: '6,912', gmv: '$54,280', growth: '+22.1%' },
      { name: 'Al-Noor Hypermarket', plan: 'Enterprise', orders: '5,204', gmv: '$41,630', growth: '+16.4%' },
      { name: 'Daily Essentials', plan: 'Pro', orders: '4,180', gmv: '$28,940', growth: '+11.8%' },
      { name: 'Urban Pantry Co.', plan: 'Pro', orders: '1,884', gmv: '$14,120', growth: '+8.2%' },
    ],
  },
  '90d': {
    gmv: '$418,920',
    gmvDelta: '+26.2%',
    aov: '$37.90',
    aovDelta: '+4.8%',
    whatsappShare: '70.4%',
    whatsappOrders: '38,140 orders',
    deliveryRate: '93.6%',
    deliveryDelta: '+2.1%',
    totalOrdersLabel: '54,176 total',
    pipeline: [
      { label: 'DELIVERED', count: '43,880 (81.0%)', pct: '81.0%', widthPct: 81, colorClass: 'bg-light-primary dark:bg-dark-primary' },
      { label: 'OUT_FOR_DELIVERY', count: '4,120 (7.6%)', pct: '7.6%', widthPct: 10, colorClass: 'bg-light-secondary dark:bg-dark-secondary' },
      { label: 'CONFIRMED', count: '3,290 (6.1%)', pct: '6.1%', widthPct: 8, colorClass: 'bg-light-primary-container dark:bg-dark-primary-container' },
      { label: 'PENDING_WHATSAPP', count: '1,812 (3.3%)', pct: '3.3%', widthPct: 6, colorClass: 'bg-warning' },
      { label: 'CANCELLED', count: '1,074 (2.0%)', pct: '2.0%', widthPct: 4, colorClass: 'bg-light-error dark:bg-dark-error' },
    ],
    channels: [
      { label: 'WHATSAPP', pct: '70.4%', amount: '$294,920', textColorClass: 'text-light-primary dark:text-dark-primary' },
      { label: 'COD', pct: '22.1%', amount: '$92,581', textColorClass: 'text-light-secondary dark:text-dark-secondary' },
      { label: 'STRIPE', pct: '7.5%', amount: '$31,419', textColorClass: 'text-light-on-surface-variant dark:text-dark-on-surface-variant' },
    ],
    templateConversion: '87.9%',
    topStores: [
      { name: 'FreshMart Organic', plan: 'Enterprise', orders: '20,140', gmv: '$161,120', growth: '+28.5%' },
      { name: 'Al-Noor Hypermarket', plan: 'Enterprise', orders: '15,380', gmv: '$123,040', growth: '+19.8%' },
      { name: 'Daily Essentials', plan: 'Pro', orders: '12,110', gmv: '$84,770', growth: '+15.4%' },
      { name: 'Urban Pantry Co.', plan: 'Pro', orders: '5,490', gmv: '$41,175', growth: '+11.1%' },
    ],
  },
};
