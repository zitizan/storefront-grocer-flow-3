import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCategoriesSheetRows,
  buildDepartmentsSheetRows,
  buildProductsSheetRows,
  buildSpreadsheetMlWorkbook,
  buildSubcategoriesSheetRows,
  normalizeSheetImageLink,
  parseCategoriesSheetRows,
  parseCsvTable,
  parseDepartmentsSheetRows,
  parseProductsSheetRows,
  parseSubcategoriesSheetRows,
  rowsToCsvText,
} from './sheetWorkbook';
import type { CatalogCategory, CatalogDepartment, Product } from '../types';

test('buildProductsSheetRows and parseProductsSheetRows preserve price, oldPrice, stock=0, pic links, department & subcategory', () => {
  const categories: CatalogCategory[] = [
    {
      id: 'cat-1',
      name: 'Fruits & Vegetables',
      department: 'Fresh & Daily Staples',
      imageUrl: 'https://example.com/fruits.jpg',
      subcategories: ['Fresh Fruits', 'Organic Veggies'],
      active: true,
    },
  ];
  const products: Product[] = [
    {
      id: 'p-1',
      sku: 'GF-PRD-104',
      name: 'Organic Hass Avocados',
      category: 'Fruits & Vegetables',
      subcategory: 'Fresh Fruits',
      variants: ['500g', '1 kg'],
      basePrice: 'QAR 22.00',
      oldPrice: 'QAR 26.00',
      badge: '-15%',
      stock: 0,
      available: false,
      origin: 'Al Khor Farm',
      nutritionNote: 'Rich in healthy fats',
      imageUrl: 'https://drive.google.com/file/d/ABC123xyz/view?usp=sharing',
      description: 'Creamy avocados',
    },
  ];

  const rows = buildProductsSheetRows(products, categories);
  const csv = rowsToCsvText(rows);
  const parsedTable = parseCsvTable(csv);
  const parsed = parseProductsSheetRows(parsedTable, 'QAR');

  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].department, 'Fresh & Daily Staples');
  assert.equal(parsed[0].category, 'Fruits & Vegetables');
  assert.equal(parsed[0].subcategory, 'Fresh Fruits');
  assert.equal(parsed[0].basePrice, 'QAR 22.00');
  assert.equal(parsed[0].oldPrice, 'QAR 26.00');
  assert.equal(parsed[0].stock, 0);
  assert.equal(parsed[0].available, false);
  assert.equal(parsed[0].badge, '-15%');
  assert.equal(parsed[0].imageUrl, 'https://drive.google.com/uc?export=view&id=ABC123xyz');
});

test('parseProductsSheetRows handles friendly column names (pic link, old price, bare numbers)', () => {
  const table = [
    ['SKU', 'Product Name', 'Category', 'Subcategory', 'Price', 'Old Price', 'Stock', 'Pic Link'],
    ['GF-MIL-1', 'Whole Organic Pasture Milk', 'Milk', 'Full Cream', '24', '29.5', '18', 'https://cdn.example.com/milk.jpg'],
    ['GF-MIL-2', 'Skim Milk', 'Milk', 'Low Fat', '15', '', '0', 'javascript:alert(1)'],
  ];

  const parsed = parseProductsSheetRows(table, 'QAR');
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].basePrice, 'QAR 24.00');
  assert.equal(parsed[0].oldPrice, 'QAR 29.50');
  assert.equal(parsed[0].stock, 18);
  assert.equal(parsed[0].imageUrl, 'https://cdn.example.com/milk.jpg');
  assert.equal(parsed[1].basePrice, 'QAR 15.00');
  assert.equal(parsed[1].oldPrice, undefined);
  assert.equal(parsed[1].stock, 0);
  assert.equal(parsed[1].imageUrl, undefined);
  assert.equal(normalizeSheetImageLink('javascript:alert(1)'), '');
});

test('departments, categories, and subcategories round-trip accurately', () => {
  const departments: CatalogDepartment[] = [
    { id: 'd-1', title: 'Fresh & Daily Staples', subtitle: 'Express produce & dairy', badge: '30 Min' },
  ];
  const categories: CatalogCategory[] = [
    {
      id: 'c-1',
      name: 'Milk',
      department: 'Fresh & Daily Staples',
      imageUrl: 'https://example.com/milk-cat.jpg',
      subcategories: ['Full Cream', 'Low Fat', 'Almond & Oat'],
      active: true,
    },
  ];
  const products = [{ category: 'Milk', subcategory: 'Full Cream' }];

  const parsedDepts = parseDepartmentsSheetRows(buildDepartmentsSheetRows(departments, categories));
  const parsedCats = parseCategoriesSheetRows(buildCategoriesSheetRows(categories));
  const parsedSubs = parseSubcategoriesSheetRows(buildSubcategoriesSheetRows(categories, products));

  assert.equal(parsedDepts[0].title, 'Fresh & Daily Staples');
  assert.equal(parsedDepts[0].badge, '30 Min');
  assert.equal(parsedCats[0].name, 'Milk');
  assert.deepEqual(parsedCats[0].subcategories, ['Full Cream', 'Low Fat', 'Almond & Oat']);
  assert.equal(parsedSubs.length, 3);
  assert.equal(parsedSubs[0].productsCount, 1);
  assert.equal(parsedSubs[1].productsCount, 0);
});

test('buildSpreadsheetMlWorkbook outputs all 6 tabs and safely escapes XML entities', () => {
  const xml = buildSpreadsheetMlWorkbook([
    { name: 'Products_Catalog', rows: [['sku', 'name'], ['GF-1', 'Milk & Honey <Fresh>']] },
    { name: 'Departments_List', rows: [['id', 'title'], ['d-1', 'Fresh & Daily']] },
    { name: 'Categories_Hierarchy', rows: [['id', 'name'], ['c-1', 'Milk']] },
    { name: 'Subcategories_List', rows: [['department', 'category', 'subcategory'], ['Fresh & Daily', 'Milk', 'Full Cream']] },
    { name: 'Orders_Ledger', rows: [['orderNo', 'customer']] },
    { name: 'Store_Settings', rows: [['settingKey', 'settingValue'], ['storeName', 'Daily Essentials']] },
  ]);

  assert.match(xml, /ss:Name="Products_Catalog"/);
  assert.match(xml, /ss:Name="Store_Settings"/);
  assert.ok(xml.includes('Milk &amp; Honey &lt;Fresh&gt;'));
  assert.ok(!xml.includes('<Fresh>'));
});
