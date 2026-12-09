import type {
  CatalogCategory,
  CatalogDepartment,
  Order,
  Product,
  StoreBranding,
} from '../types';

export const SHEET_BACKEND_TABS = [
  'Products_Catalog',
  'Departments_List',
  'Categories_Hierarchy',
  'Subcategories_List',
  'Orders_Ledger',
  'Store_Settings',
] as const;

export type SheetBackendTab = (typeof SHEET_BACKEND_TABS)[number];

export interface SheetSubcategoryRow {
  department: string;
  category: string;
  subcategory: string;
  productsCount: number;
  active: boolean;
}

export interface SheetProductInput extends Omit<Product, 'id'> {
  department?: string;
}

export interface SheetDepartmentInput {
  id?: string;
  title: string;
  subtitle: string;
  badge: string;
}

export interface SheetCategoryInput {
  id?: string;
  name: string;
  department: string;
  subcategories: string[];
  active: boolean;
  imageUrl?: string;
}

export function normalizeSheetImageLink(rawUrl: string): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('javascript:') || lower.startsWith('vbscript:') || lower.startsWith('data:text/html')) {
    return '';
  }
  const driveFileMatch = trimmed.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (driveFileMatch?.[1]) {
    return `https://drive.google.com/uc?export=view&id=${driveFileMatch[1]}`;
  }
  const driveOpenMatch = trimmed.match(/drive\.google\.com\/open\?id=([a-zA-Z0-9_-]+)/);
  if (driveOpenMatch?.[1]) {
    return `https://drive.google.com/uc?export=view&id=${driveOpenMatch[1]}`;
  }
  return trimmed;
}

export function normalizeSheetPriceValue(rawValue: string | undefined, currencyCode = 'QAR'): string {
  const trimmed = String(rawValue ?? '').trim();
  if (!trimmed) return '';
  if (/^[+-]?\d+(?:\.\d+)?$/.test(trimmed)) {
    const parsed = Number.parseFloat(trimmed);
    if (Number.isFinite(parsed) && parsed >= 0) {
      return `${currencyCode.trim() || 'QAR'} ${parsed.toFixed(2)}`;
    }
  }
  return trimmed;
}

function normalizeHeaderKey(header: string): string {
  return String(header || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function findHeaderIndex(headers: string[], candidates: string[], fallback = -1): number {
  const idx = headers.findIndex((h) => candidates.includes(h));
  return idx >= 0 ? idx : fallback;
}

function parseBooleanCell(raw: string | undefined, defaultValue = true): boolean {
  const val = String(raw ?? '').trim().toLowerCase();
  if (!val) return defaultValue;
  if (['false', '0', 'no', 'n', 'hidden', 'inactive', 'off'].includes(val)) return false;
  if (['true', '1', 'yes', 'y', 'active', 'visible', 'on'].includes(val)) return true;
  return defaultValue;
}

function parseStockCell(raw: string | undefined, fallback = 25): number {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return fallback;
  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(0, parsed);
}

export function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

export function parseCsvTable(csvText: string): string[][] {
  const lines = String(csvText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  return lines.map(parseCsvLine);
}

export function escapeCsvCell(val: string): string {
  const str = String(val ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function rowsToCsvText(rows: string[][]): string {
  return rows.map((row) => row.map(escapeCsvCell).join(',')).join('\n');
}

export function buildProductsSheetRows(
  products: SheetProductInput[],
  categories: CatalogCategory[],
): string[][] {
  const deptByCategory = new Map<string, string>();
  categories.forEach((cat) => {
    deptByCategory.set(cat.name.trim().toLowerCase(), cat.department);
  });
  deptByCategory.set('produce', deptByCategory.get('fruits & vegetables') || 'Fresh & Daily Staples');

  return [
    [
      'sku',
      'name',
      'department',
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
    ],
    ...products.map((p) => {
      const catKey = (p.category || '').trim().toLowerCase();
      const dept = p.department || deptByCategory.get(catKey) || 'Fresh & Daily Staples';
      return [
        p.sku || '',
        p.name || '',
        dept,
        p.category || 'Fruits & Vegetables',
        p.subcategory || '',
        Array.isArray(p.variants) ? p.variants.join(' | ') : 'Standard',
        p.basePrice || 'QAR 18.00',
        p.oldPrice || '',
        p.badge || '',
        String(p.stock ?? 0),
        p.available === false ? 'FALSE' : 'TRUE',
        p.origin || '',
        p.nutritionNote || '',
        p.imageUrl || '',
        p.description || '',
      ];
    }),
  ];
}

export function buildDepartmentsSheetRows(
  departments: CatalogDepartment[],
  categories: CatalogCategory[],
): string[][] {
  return [
    ['id', 'title', 'subtitle', 'badge', 'categoriesCount', 'categories'],
    ...departments.map((d) => {
      const deptCats = categories.filter(
        (c) => c.department.trim().toLowerCase() === d.title.trim().toLowerCase(),
      );
      return [
        d.id || '',
        d.title || '',
        d.subtitle || '',
        d.badge || '',
        String(deptCats.length),
        deptCats.map((c) => c.name).join(' | '),
      ];
    }),
  ];
}

export function buildCategoriesSheetRows(categories: CatalogCategory[]): string[][] {
  return [
    ['id', 'name', 'department', 'subcategories', 'active', 'imageUrl'],
    ...categories.map((c) => [
      c.id || '',
      c.name || '',
      c.department || 'Fresh & Daily Staples',
      Array.isArray(c.subcategories) ? c.subcategories.join(' | ') : '',
      c.active === false ? 'FALSE' : 'TRUE',
      c.imageUrl || '',
    ]),
  ];
}

export function buildSubcategoriesSheetRows(
  categories: CatalogCategory[],
  products: Pick<Product, 'category' | 'subcategory'>[],
): string[][] {
  const rows: string[][] = [
    ['department', 'category', 'subcategory', 'productsCount', 'active'],
  ];

  categories.forEach((cat) => {
    cat.subcategories.forEach((sub) => {
      const count = products.filter(
        (p) =>
          (p.category.trim().toLowerCase() === cat.name.trim().toLowerCase() ||
            (cat.name === 'Fruits & Vegetables' && p.category.trim().toLowerCase() === 'produce')) &&
          (p.subcategory || '').trim().toLowerCase() === sub.trim().toLowerCase(),
      ).length;
      rows.push([
        cat.department || 'Fresh & Daily Staples',
        cat.name,
        sub,
        String(count),
        cat.active === false ? 'FALSE' : 'TRUE',
      ]);
    });
  });

  return rows;
}

export function buildOrdersSheetRows(orders: Order[]): string[][] {
  return [
    [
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
    ],
    ...orders.map((o) => [
      o.orderNo || '',
      o.customer || '',
      o.phone || '',
      o.status || 'PENDING_WHATSAPP',
      o.total || '',
      o.address || '',
      String(o.itemsCount ?? 0),
      o.channel || 'WhatsApp',
      o.deliveryFee || 'FREE',
      o.timestamp || '',
    ]),
  ];
}

export function buildStoreSettingsSheetRows(branding: Partial<StoreBranding>): string[][] {
  return [
    ['settingKey', 'settingValue'],
    ['storeName', branding.storeName || 'Daily Essentials'],
    ['currencyCode', branding.currencyCode || 'QAR'],
    ['customDomain', branding.customDomain || 'storefront.technzones.com'],
    ['whatsappNumber', branding.whatsappNumber || '+974 5000 1234'],
    ['supportPhone', branding.supportPhone || '+974 4400 8899'],
    ['storeAddress', branding.storeAddress || ''],
    ['openingHours', branding.openingHours || ''],
    ['freeDeliveryThreshold', branding.freeDeliveryThreshold || 'QAR 100.00'],
    ['orderTemplate', (branding.orderTemplate || '').replace(/\n/g, ' \\n ')],
  ];
}

export function parseProductsSheetRows(
  rows: string[][],
  currencyCode = 'QAR',
  sheetLabel = 'Google Sheets',
): SheetProductInput[] {
  if (!Array.isArray(rows) || rows.length < 2) return [];
  const headers = rows[0].map(normalizeHeaderKey);

  const skuIdx = findHeaderIndex(headers, ['sku', 'productsku', 'code', 'id'], 0);
  const nameIdx = findHeaderIndex(headers, ['name', 'productname', 'title', 'product'], 1);
  const deptIdx = findHeaderIndex(headers, ['department', 'dept', 'section']);
  const catIdx = findHeaderIndex(headers, ['category', 'cat', 'group'], 2);
  const subIdx = findHeaderIndex(headers, ['subcategory', 'sub', 'aisle', 'subcat']);
  const varIdx = findHeaderIndex(headers, ['variants', 'weightvariants', 'sizes', 'weights', 'unit'], 3);
  const priceIdx = findHeaderIndex(headers, ['baseprice', 'price', 'unitprice', 'sellingprice'], 4);
  const oldPriceIdx = findHeaderIndex(headers, ['oldprice', 'compareprice', 'originalprice', 'mrp', 'wasprice']);
  const badgeIdx = findHeaderIndex(headers, ['badge', 'tag', 'promo', 'discounttag']);
  const stockIdx = findHeaderIndex(headers, ['stock', 'qty', 'quantity', 'inventory'], 5);
  const availIdx = findHeaderIndex(headers, ['available', 'instock', 'visible', 'active', 'enabled']);
  const originIdx = findHeaderIndex(headers, ['origin', 'source', 'brand', 'farm']);
  const nutritionIdx = findHeaderIndex(headers, ['nutritionnote', 'nutrition', 'highlight', 'note']);
  const imgIdx = findHeaderIndex(
    headers,
    ['imageurl', 'image', 'img', 'photourl', 'photo', 'picture', 'piclink', 'pic', 'imagelink'],
    6,
  );
  const descIdx = findHeaderIndex(headers, ['description', 'desc', 'details'], 7);

  const parsed: SheetProductInput[] = [];

  rows.slice(1).forEach((cols, index) => {
    const name = String(cols[nameIdx] ?? '').trim();
    if (!name) return;

    const sku = String(cols[skuIdx] ?? '').trim() || `GF-IMP-${100 + index}`;
    const rawVariants = String(cols[varIdx] ?? '').trim() || '500g | 1 kg';
    const variants = rawVariants
      .split(/[|;,]/)
      .map((v) => v.trim())
      .filter(Boolean);

    const basePrice =
      normalizeSheetPriceValue(cols[priceIdx], currencyCode) || `${currencyCode} 18.00`;
    const oldPrice =
      oldPriceIdx >= 0 ? normalizeSheetPriceValue(cols[oldPriceIdx], currencyCode) : '';
    const stock = parseStockCell(cols[stockIdx], 25);
    const available = availIdx >= 0 ? parseBooleanCell(cols[availIdx], stock > 0) : stock > 0;
    const imageUrl = normalizeSheetImageLink(String(cols[imgIdx] ?? ''));
    const subcategory = subIdx >= 0 ? String(cols[subIdx] ?? '').trim() : '';
    const department = deptIdx >= 0 ? String(cols[deptIdx] ?? '').trim() : '';
    const badge = badgeIdx >= 0 ? String(cols[badgeIdx] ?? '').trim() : '';
    const origin = originIdx >= 0 ? String(cols[originIdx] ?? '').trim() : '';
    const nutritionNote = nutritionIdx >= 0 ? String(cols[nutritionIdx] ?? '').trim() : '';
    const desc = String(cols[descIdx] ?? '').trim();

    parsed.push({
      sku,
      name,
      ...(department ? { department } : {}),
      category: String(cols[catIdx] ?? '').trim() || 'Fruits & Vegetables',
      ...(subcategory ? { subcategory } : {}),
      variants: variants.length > 0 ? variants : ['Standard'],
      basePrice,
      oldPrice: oldPrice || undefined,
      ...(badge ? { badge } : {}),
      stock,
      available,
      ...(origin ? { origin } : {}),
      ...(nutritionNote ? { nutritionNote } : {}),
      imageUrl: imageUrl || undefined,
      description: desc || `Fresh ${name} synced from ${sheetLabel}.`,
    });
  });

  return parsed;
}

export function parseDepartmentsSheetRows(rows: string[][]): SheetDepartmentInput[] {
  if (!Array.isArray(rows) || rows.length < 2) return [];
  const headers = rows[0].map(normalizeHeaderKey);
  const idIdx = findHeaderIndex(headers, ['id', 'deptid'], 0);
  const titleIdx = findHeaderIndex(headers, ['title', 'name', 'department'], 1);
  const subIdx = findHeaderIndex(headers, ['subtitle', 'description', 'summary'], 2);
  const badgeIdx = findHeaderIndex(headers, ['badge', 'tag', 'label'], 3);

  const parsed: SheetDepartmentInput[] = [];
  rows.slice(1).forEach((cols) => {
    const title = String(cols[titleIdx] ?? '').trim();
    if (!title) return;
    const id = idIdx >= 0 ? String(cols[idIdx] ?? '').trim() : '';
    parsed.push({
      ...(id ? { id } : {}),
      title,
      subtitle: subIdx >= 0 ? String(cols[subIdx] ?? '').trim() : '',
      badge: badgeIdx >= 0 ? String(cols[badgeIdx] ?? '').trim() : '',
    });
  });
  return parsed;
}

export function parseCategoriesSheetRows(rows: string[][]): SheetCategoryInput[] {
  if (!Array.isArray(rows) || rows.length < 2) return [];
  const headers = rows[0].map(normalizeHeaderKey);
  const idIdx = findHeaderIndex(headers, ['id', 'categoryid'], 0);
  const nameIdx = findHeaderIndex(headers, ['name', 'category', 'title'], 1);
  const deptIdx = findHeaderIndex(headers, ['department', 'dept', 'group'], 2);
  const subsIdx = findHeaderIndex(headers, ['subcategories', 'subs', 'sublist'], 3);
  const activeIdx = findHeaderIndex(headers, ['active', 'visible', 'enabled'], 4);
  const imgIdx = findHeaderIndex(headers, ['imageurl', 'image', 'piclink', 'photo', 'img'], 5);

  const parsed: SheetCategoryInput[] = [];
  rows.slice(1).forEach((cols) => {
    const name = String(cols[nameIdx] ?? '').trim();
    if (!name) return;
    const id = idIdx >= 0 ? String(cols[idIdx] ?? '').trim() : '';
    const department = String(cols[deptIdx] ?? '').trim() || 'Fresh & Daily Staples';
    const rawSubs = subsIdx >= 0 ? String(cols[subsIdx] ?? '').trim() : '';
    const subcategories = rawSubs
      .split(/[|;,]/)
      .map((s) => s.trim())
      .filter(Boolean);
    const active = activeIdx >= 0 ? parseBooleanCell(cols[activeIdx], true) : true;
    const imageUrl = imgIdx >= 0 ? normalizeSheetImageLink(String(cols[imgIdx] ?? '')) : '';

    parsed.push({
      ...(id ? { id } : {}),
      name,
      department,
      subcategories,
      active,
      ...(imageUrl ? { imageUrl } : {}),
    });
  });
  return parsed;
}

export function parseSubcategoriesSheetRows(rows: string[][]): SheetSubcategoryRow[] {
  if (!Array.isArray(rows) || rows.length < 2) return [];
  const headers = rows[0].map(normalizeHeaderKey);
  const deptIdx = findHeaderIndex(headers, ['department', 'dept'], 0);
  const catIdx = findHeaderIndex(headers, ['category', 'parentcategory'], 1);
  const subIdx = findHeaderIndex(headers, ['subcategory', 'name', 'sub'], 2);
  const countIdx = findHeaderIndex(headers, ['productscount', 'count'], 3);
  const activeIdx = findHeaderIndex(headers, ['active', 'visible', 'enabled'], 4);

  const parsed: SheetSubcategoryRow[] = [];
  rows.slice(1).forEach((cols) => {
    const category = String(cols[catIdx] ?? '').trim();
    const subcategory = String(cols[subIdx] ?? '').trim();
    if (!category || !subcategory) return;
    parsed.push({
      department: String(cols[deptIdx] ?? '').trim() || 'Fresh & Daily Staples',
      category,
      subcategory,
      productsCount: countIdx >= 0 ? parseStockCell(cols[countIdx], 0) : 0,
      active: activeIdx >= 0 ? parseBooleanCell(cols[activeIdx], true) : true,
    });
  });
  return parsed;
}

function escapeXml(value: unknown): string {
  return String(value ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildSpreadsheetMlWorkbook(
  tabs: ReadonlyArray<{ name: string; rows: string[][] }>,
): string {
  const worksheets = tabs
    .map((tab) => {
      const safeName = tab.name.replace(/[\\/?*[\]:]/g, '_').slice(0, 31) || 'Sheet';
      const rowsXml = tab.rows
        .map((row, rowIndex) => {
          const styleAttr = rowIndex === 0 ? ' ss:StyleID="Header"' : '';
          const cellsXml = row
            .map((cell) => {
              const raw = String(cell ?? '');
              const isNumeric = rowIndex > 0 && /^-?\d+(\.\d+)?$/.test(raw.trim());
              const type = isNumeric ? 'Number' : 'String';
              const value = isNumeric ? raw.trim() : escapeXml(raw);
              return `<Cell${styleAttr}><Data ss:Type="${type}">${value}</Data></Cell>`;
            })
            .join('');
          return `<Row>${cellsXml}</Row>`;
        })
        .join('');
      return `<Worksheet ss:Name="${escapeXml(safeName)}"><Table>${rowsXml}</Table></Worksheet>`;
    })
    .join('');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<?mso-application progid="Excel.Sheet"?>',
    '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"',
    ' xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">',
    '<Styles><Style ss:ID="Header"><Font ss:Bold="1"/></Style></Styles>',
    worksheets,
    '</Workbook>',
  ].join('\n');
}
