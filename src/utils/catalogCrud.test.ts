import assert from 'node:assert/strict';
import test from 'node:test';
import type { CatalogCategory, Product } from '../types';
import {
  addSubcategoryToCategory,
  createCatalogCategory,
  deleteCatalogCategory,
  deleteCatalogCategoryWithProducts,
  ensureCategoryAndSubcategoryHierarchy,
  formatCatalogPriceInput,
  getSubcategoriesForCategory,
  mergeCloudCatalogWithLocalEdits,
  mergeSyncedCatalogProducts,
  parseCatalogPriceNumber,
  removeSubcategoryFromCategory,
  renameSubcategoryInCategory,
  updateCatalogCategory,
  updateProductPricingAndAvailability,
  validateAndUpdateCatalogCategory,
} from './catalogCrud';

const INITIAL_CATS: CatalogCategory[] = [
  {
    id: 'cat-1',
    name: 'Fruits & Vegetables',
    department: 'Fresh & Daily Staples',
    imageUrl: '/img/produce.jpg',
    subcategories: ['Fresh Fruits', 'Organic Veggies'],
    active: true,
  },
];

const INITIAL_PRODUCTS: Product[] = [
  {
    id: 'prd-1',
    name: 'Organic Hass Avocados',
    sku: 'GF-PRD-104',
    category: 'Fruits & Vegetables',
    subcategory: 'Fresh Fruits',
    variants: ['500g', '1 kg'],
    basePrice: 'QAR 22.00',
    stock: 40,
    available: true,
    description: 'Fresh organic avocados',
  },
];

test('createCatalogCategory adds a new category and rejects duplicates', () => {
  const res = createCatalogCategory(INITIAL_CATS, {
    id: 'cat-2',
    name: 'Specialty Cheese',
    department: 'Fresh & Daily Staples',
    imageUrl: '/img/cheese.jpg',
    subcategories: ['Aged Cheddar', 'Gouda'],
  });
  assert.equal(res.categories.length, 2);
  assert.equal(res.created?.name, 'Specialty Cheese');
  assert.deepEqual(res.created?.subcategories, ['Aged Cheddar', 'Gouda']);

  const dup = createCatalogCategory(res.categories, {
    name: 'specialty cheese',
    department: 'Fresh & Daily Staples',
    imageUrl: '/img/cheese.jpg',
  });
  assert.equal(dup.created, null);
  assert.ok(dup.error?.includes('already exists'));
});

test('updateCatalogCategory and deleteCatalogCategory modify category list accurately', () => {
  const updated = updateCatalogCategory(INITIAL_CATS, {
    ...INITIAL_CATS[0],
    name: 'Farm Produce',
    active: false,
  });
  assert.equal(updated[0].name, 'Farm Produce');
  assert.equal(updated[0].active, false);

  const afterDelete = deleteCatalogCategory(updated, 'cat-1');
  assert.equal(afterDelete.length, 0);
});

test('validateAndUpdateCatalogCategory validates edits and deleteCatalogCategoryWithProducts reassigns products', () => {
  const twoCats: CatalogCategory[] = [
    ...INITIAL_CATS,
    {
      id: 'cat-2',
      name: 'Dairy & Eggs',
      department: 'Fresh & Daily Staples',
      imageUrl: '/img/dairy.jpg',
      subcategories: ['Milk', 'Butter'],
      active: true,
    },
  ];

  // Rejects duplicate name on edit
  const conflict = validateAndUpdateCatalogCategory(twoCats, 'cat-1', {
    name: 'dairy & eggs',
  });
  assert.equal(conflict.updated, null);
  assert.ok(conflict.error?.includes('already exists'));

  // Updates name, department, image, and subcategories
  const validEdit = validateAndUpdateCatalogCategory(twoCats, 'cat-1', {
    name: 'Organic Farm Produce',
    department: 'Fresh & Daily Staples',
    imageUrl: '/img/organic.jpg',
    subcategories: ['Fresh Fruits', 'Organic Veggies', 'Herbs'],
  });
  assert.equal(validEdit.updated?.name, 'Organic Farm Produce');
  assert.equal(validEdit.previousName, 'Fruits & Vegetables');
  assert.deepEqual(validEdit.updated?.subcategories, ['Fresh Fruits', 'Organic Veggies', 'Herbs']);

  // Deleting a category reassigns linked products to the fallback category
  const delRes = deleteCatalogCategoryWithProducts(
    twoCats,
    INITIAL_PRODUCTS,
    'cat-1',
    'Dairy & Eggs',
  );
  assert.equal(delRes.categories.length, 1);
  assert.equal(delRes.deleted?.id, 'cat-1');
  assert.equal(delRes.reassignedCount, 1);
  assert.equal(delRes.products[0].category, 'Dairy & Eggs');
});

test('subcategory CRUD operations add, rename, and remove subcategories cleanly', () => {
  const added = addSubcategoryToCategory(INITIAL_CATS, 'cat-1', 'Leafy Greens');
  assert.equal(added.added, true);
  assert.deepEqual(added.categories[0].subcategories, [
    'Fresh Fruits',
    'Organic Veggies',
    'Leafy Greens',
  ]);

  const renamed = renameSubcategoryInCategory(
    added.categories,
    'cat-1',
    'Leafy Greens',
    'Hydroponic Greens',
  );
  assert.ok(renamed[0].subcategories.includes('Hydroponic Greens'));

  const removed = removeSubcategoryFromCategory(renamed, 'cat-1', 'Fresh Fruits');
  assert.equal(removed[0].subcategories.includes('Fresh Fruits'), false);
});

test('updateProductPricingAndAvailability updates price, stock, and availability status', () => {
  const updated = updateProductPricingAndAvailability(INITIAL_PRODUCTS, 'prd-1', {
    basePrice: 'QAR 19.50',
    oldPrice: 'QAR 24.00',
    stock: 0,
    available: false,
  });
  assert.equal(updated[0].basePrice, 'QAR 19.50');
  assert.equal(updated[0].oldPrice, 'QAR 24.00');
  assert.equal(updated[0].stock, 0);
  assert.equal(updated[0].available, false);
});

test('getSubcategoriesForCategory and ensureCategoryAndSubcategoryHierarchy link product creation to hierarchy', () => {
  assert.deepEqual(getSubcategoriesForCategory(INITIAL_CATS, 'Fruits & Vegetables'), [
    'Fresh Fruits',
    'Organic Veggies',
  ]);
  assert.deepEqual(getSubcategoriesForCategory(INITIAL_CATS, 'Unknown Category'), ['General']);

  // Adding a new subcategory to an existing category
  const withNewSub = ensureCategoryAndSubcategoryHierarchy(INITIAL_CATS, {
    categoryName: 'Fruits & Vegetables',
    subcategoryName: 'Exotic Tropicals',
  });
  assert.ok(withNewSub[0].subcategories.includes('Exotic Tropicals'));

  // Creating a brand-new category and subcategory from the product form
  const withNewCat = ensureCategoryAndSubcategoryHierarchy(withNewSub, {
    categoryName: 'Gourmet Deli & Cheese',
    subcategoryName: 'Imported Cheeses',
    department: 'Fresh & Daily Staples',
    imageUrl: '/img/deli.jpg',
  });
  assert.equal(withNewCat.length, 2);
  assert.equal(withNewCat[0].name, 'Gourmet Deli & Cheese');
  assert.deepEqual(withNewCat[0].subcategories, ['Imported Cheeses']);
});

test('formatCatalogPriceInput normalizes numeric inputs with store currency while preserving formatted prices', () => {
  assert.equal(formatCatalogPriceInput('25', 'QAR'), 'QAR 25.00');
  assert.equal(formatCatalogPriceInput('19.5', 'QAR'), 'QAR 19.50');
  assert.equal(formatCatalogPriceInput('0', 'QAR'), 'QAR 0.00');
  assert.equal(formatCatalogPriceInput('USD 12.50', 'QAR'), 'USD 12.50');
  assert.equal(formatCatalogPriceInput('$4.50 / kg', 'QAR'), '$4.50 / kg');
  assert.equal(formatCatalogPriceInput('   ', 'QAR'), '');

  assert.equal(parseCatalogPriceNumber('QAR 25.00'), 25);
  assert.equal(parseCatalogPriceNumber('QAR 0.00'), 0);
  assert.equal(parseCatalogPriceNumber(''), null);
});

test('mergeSyncedCatalogProducts merges newer remote prices without clobbering newer local edits', () => {
  const base: Product[] = [
    {
      id: 'prd-1',
      name: 'Organic Hass Avocados',
      sku: 'GF-PRD-104',
      category: 'Fruits & Vegetables',
      variants: ['500g'],
      basePrice: 'QAR 22.00',
      stock: 40,
      available: true,
      description: 'Fresh organic avocados',
    },
    {
      id: 'prd-2',
      name: 'Sweet Red Strawberries',
      sku: 'GF-PRD-105',
      category: 'Fruits & Vegetables',
      variants: ['400g'],
      basePrice: 'QAR 25.00',
      stock: 30,
      available: true,
      description: 'Fresh strawberries',
    },
  ];

  const synced = [
    { ...base[0], basePrice: 'QAR 31.00', updatedAt: 2000 },
    { ...base[1], basePrice: 'QAR 19.00', updatedAt: 1000 },
  ];

  const res = mergeSyncedCatalogProducts(base, synced, new Set(), { 'prd-2': 5000 });
  assert.equal(res.products[0].basePrice, 'QAR 31.00');
  assert.equal(res.products[1].basePrice, 'QAR 25.00');
  assert.equal(res.nextTimestamps['prd-1'], 2000);
  assert.equal(res.nextTimestamps['prd-2'], 5000);
});

test('mergeCloudCatalogWithLocalEdits prevents stale Firestore snapshot from reverting unverified local price edits', () => {
  const local: Product[] = [
    {
      id: 'prd-1',
      name: 'Organic Hass Avocados',
      sku: 'GF-PRD-104',
      category: 'Fruits & Vegetables',
      variants: ['500g'],
      basePrice: 'QAR 35.00',
      stock: 40,
      available: true,
      description: 'Edited locally',
    },
  ];
  const staleCloud: Product[] = [
    {
      ...local[0],
      basePrice: 'QAR 22.00',
      description: 'Old cloud value',
    },
  ];

  const merged = mergeCloudCatalogWithLocalEdits(
    local,
    staleCloud,
    { 'prd-1': 123456 },
    new Set(),
    false,
  );
  assert.equal(merged.length, 1);
  assert.equal(merged[0].basePrice, 'QAR 35.00');
});

