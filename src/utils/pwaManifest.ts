export interface PwaManifestIcon {
  src: string;
  sizes: string;
  type: string;
  purpose: 'any' | 'maskable' | 'monochrome';
}

export interface PwaManifestShortcut {
  name: string;
  short_name: string;
  description: string;
  url: string;
  icons: Array<{
    src: string;
    sizes: string;
    type: string;
  }>;
}

export interface PwaManifestScreenshot {
  src: string;
  sizes: string;
  type: string;
  form_factor: 'wide' | 'narrow';
  label: string;
}

export interface WebAppManifestSpec {
  id: string;
  name: string;
  short_name: string;
  description: string;
  lang: string;
  dir: 'ltr' | 'rtl';
  theme_color: string;
  background_color: string;
  display: 'standalone' | 'fullscreen' | 'minimal-ui' | 'browser';
  display_override: Array<'standalone' | 'minimal-ui' | 'window-controls-overlay'>;
  orientation: 'any' | 'portrait' | 'landscape';
  scope: string;
  start_url: string;
  categories: string[];
  prefer_related_applications: boolean;
  icons: PwaManifestIcon[];
  shortcuts: PwaManifestShortcut[];
  screenshots: PwaManifestScreenshot[];
}

export interface BuildPwaManifestOptions {
  storeName?: string;
  description?: string;
  themeColor?: string;
  backgroundColor?: string;
  startUrl?: string;
  scope?: string;
  id?: string;
  lang?: string;
  dir?: 'ltr' | 'rtl';
  customAppIconUrl?: string;
}

const EXAMPLE_HOST_RE = /^https?:\/\/(?:[^/]+\.)?(?:example\.com|example\.org|example\.net)(?:\/|$)/i;

export function sanitizeManifestUrl(rawUrl: string | undefined, fallback: string): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return fallback;
  if (EXAMPLE_HOST_RE.test(trimmed)) return fallback;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // fallback below
  }
  return fallback;
}

export function normalizeManifestHexColor(raw: string | undefined, fallback: string): string {
  const trimmed = String(raw || '').trim();
  return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed.toUpperCase() : fallback;
}

export function formatShortName(rawName: string | undefined, fallback = 'DailyStore'): string {
  const cleaned = String(rawName || '').trim();
  if (!cleaned) return fallback.slice(0, 12);
  return cleaned.slice(0, 12).trim() || fallback.slice(0, 12);
}

export function buildPwaManifest(options: BuildPwaManifestOptions = {}): WebAppManifestSpec {
  const rawName = String(options.storeName || '').trim();
  const name = rawName || 'Daily Essentials — GrocerFlow Storefront';
  const shortName = formatShortName(rawName, 'DailyStore');
  const description =
    String(options.description || '').trim() ||
    'Hyper-local 30-minute grocery storefront with instant WhatsApp ordering.';
  const startUrl = sanitizeManifestUrl(options.startUrl, '/');
  const scope = sanitizeManifestUrl(options.scope, '/');
  const id = sanitizeManifestUrl(options.id, '/');
  const themeColor = normalizeManifestHexColor(options.themeColor, '#006948');
  const backgroundColor = normalizeManifestHexColor(options.backgroundColor, '#F5FBF5');
  const customIcon = sanitizeManifestUrl(options.customAppIconUrl, '');

  const icons: PwaManifestIcon[] = [
    {
      src: '/pwa-192x192.png',
      sizes: '192x192',
      type: 'image/png',
      purpose: 'any',
    },
    {
      src: customIcon && !customIcon.endsWith('.svg') ? customIcon : '/pwa-512x512.png',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'any',
    },
    {
      src: '/pwa-maskable-512x512.png',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'maskable',
    },
  ];

  return {
    id,
    name,
    short_name: shortName,
    description,
    lang: String(options.lang || '').trim() || 'en',
    dir: options.dir || 'ltr',
    theme_color: themeColor,
    background_color: backgroundColor,
    display: 'standalone',
    display_override: ['standalone', 'minimal-ui'],
    orientation: 'any',
    scope,
    start_url: startUrl,
    categories: ['shopping', 'food'],
    prefer_related_applications: false,
    icons,
    shortcuts: [
      {
        name: 'Shop Groceries',
        short_name: 'Shop',
        description: 'Browse fresh produce and daily aisles',
        url: '/store',
        icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
      },
      {
        name: 'Order Manager',
        short_name: 'Orders',
        description: 'View and manage live WhatsApp orders',
        url: '/orders',
        icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
      },
      {
        name: 'Merchant Portal',
        short_name: 'Merchant',
        description: 'Manage product catalog, banners, and branding',
        url: '/merchant',
        icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
      },
    ],
    screenshots: [
      {
        src: '/screenshot-wide.png',
        sizes: '1280x720',
        type: 'image/png',
        form_factor: 'wide',
        label: 'Storefront catalog and instant WhatsApp cart on desktop',
      },
      {
        src: '/screenshot-narrow.png',
        sizes: '540x960',
        type: 'image/png',
        form_factor: 'narrow',
        label: 'Mobile grocery storefront and quick aisle browsing',
      },
    ],
  };
}
