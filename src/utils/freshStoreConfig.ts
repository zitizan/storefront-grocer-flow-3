export interface FreshStoreEnvInput {
  VITE_FRESH_STORE?: string;
  VITE_STORE_NAME?: string;
  VITE_STORE_DOMAIN?: string;
  VITE_STORE_WHATSAPP?: string;
  VITE_STORE_CURRENCY?: string;
  VITE_ADMIN_NAME?: string;
  VITE_ADMIN_EMAIL?: string;
  VITE_ADMIN_PASSWORD?: string;
}

export interface FreshStoreBootConfig {
  enabled: boolean;
  storeSlugKey: string;
  storeName: string;
  customDomain: string;
  subdomain: string;
  whatsappNumber: string;
  currencyCode: string;
  adminName: string;
  adminEmail: string;
  adminPassword: string;
}

export function normalizeStoreSlug(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 28);
  return cleaned || 'newstore';
}

export function cleanDomainForEnv(raw?: string): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split('/')[0]
    .split('?')[0]
    .split('#')[0]
    .split(':')[0]
    .replace(/\.+$/, '');
}

export function deriveFreshStoreBootConfig(env: FreshStoreEnvInput): FreshStoreBootConfig {
  const flag = String(env.VITE_FRESH_STORE || '').trim().toLowerCase();
  const enabled = flag === 'true' || flag === '1' || flag === 'yes';

  const cleanedDomain = cleanDomainForEnv(env.VITE_STORE_DOMAIN);
  const inferredNameFromDomain = cleanedDomain
    ? cleanedDomain
        .replace(/^www\./, '')
        .split('.')[0]
        .replace(/[-_]+/g, ' ')
        .replace(/\b\w/g, (ch) => ch.toUpperCase())
    : '';

  const storeName =
    String(env.VITE_STORE_NAME || '').trim() ||
    inferredNameFromDomain ||
    'Fresh Grocery Store';

  const storeSlugKey = normalizeStoreSlug(storeName);
  const customDomain = cleanedDomain || '—';
  const subdomain = `${storeSlugKey}.grocerflow.app`;
  const whatsappNumber = String(env.VITE_STORE_WHATSAPP || '').trim();
  const currencyCode = String(env.VITE_STORE_CURRENCY || 'QAR').trim().toUpperCase() || 'QAR';
  const adminName = String(env.VITE_ADMIN_NAME || '').trim() || `${storeName} Admin`;
  const adminEmail =
    String(env.VITE_ADMIN_EMAIL || '').trim().toLowerCase() ||
    (cleanedDomain ? `admin@${cleanedDomain.replace(/^www\./, '')}` : `admin@${storeSlugKey}.com`);
  const adminPassword = String(env.VITE_ADMIN_PASSWORD || '').trim() || 'grocerflow123';

  return {
    enabled,
    storeSlugKey,
    storeName,
    customDomain,
    subdomain,
    whatsappNumber,
    currencyCode,
    adminName,
    adminEmail,
    adminPassword,
  };
}

export function buildFreshHandoverEnvText(input: {
  storeName: string;
  customDomain: string;
  whatsappNumber?: string;
  currencyCode?: string;
  adminName?: string;
  adminEmail?: string;
  adminPassword?: string;
}): string {
  const domain = cleanDomainForEnv(input.customDomain);
  const slug = normalizeStoreSlug(input.storeName);
  const fallbackHost = domain && domain !== '—' ? domain.replace(/^www\./, '') : `${slug}.com`;
  const adminEmail = (input.adminEmail || `admin@${fallbackHost}`).trim().toLowerCase();
  const lines = [
    'NODE_ENV=production',
    'PORT=3000',
    'VITE_FRESH_STORE=true',
    `VITE_STORE_NAME=${input.storeName.trim() || 'Fresh Grocery Store'}`,
    `VITE_STORE_DOMAIN=${domain && domain !== '—' ? domain : fallbackHost}`,
    `VITE_STORE_WHATSAPP=${(input.whatsappNumber || '+974 5000 1234').trim()}`,
    `VITE_STORE_CURRENCY=${(input.currencyCode || 'QAR').trim().toUpperCase()}`,
    `VITE_ADMIN_NAME=${(input.adminName || `${input.storeName.trim() || 'Store'} Owner`).trim()}`,
    `VITE_ADMIN_EMAIL=${adminEmail}`,
    `VITE_ADMIN_PASSWORD=${(input.adminPassword || 'ChangeMe123!').trim()}`,
    'GEMINI_API_KEY=',
    'VITE_GOOGLE_MAPS_API_KEY=',
  ];
  return lines.join('\n');
}
