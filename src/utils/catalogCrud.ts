import type { CatalogCategory, Product } from '../types';

export interface CreateCategoryInput {
  id?: string;
  name: string;
  department: string;
  imageUrl: string;
  subcategories?: string[];
  active?: boolean;
}

export interface ProductPricingAvailabilityPatch {
  basePrice?: string;
  oldPrice?: string;
  stock?: number;
  available?: boolean;
  badge?: string;
}

export function createCatalogCategory(
  categories: CatalogCategory[],
  input: CreateCategoryInput,
): { categories: CatalogCategory[]; created: CatalogCategory | null; error?: string } {
  const cleanName = input.name.trim();
  if (!cleanName) {
    return { categories, created: null, error: 'Category name is required.' };
  }
  const exists = categories.some((c) => c.name.toLowerCase() === cleanName.toLowerCase());
  if (exists) {
    return { categories, created: null, error: `Category "${cleanName}" already exists.` };
  }

  const cleanSubcategories = Array.from(
    new Set((input.subcategories || []).map((s) => s.trim()).filter(Boolean)),
  );

  const created: CatalogCategory = {
    id: input.id || `cat-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    name: cleanName,
    department: input.department.trim() || 'Fresh & Daily Staples',
    imageUrl: input.imageUrl.trim(),
    subcategories: cleanSubcategories.length > 0 ? cleanSubcategories : ['General'],
    active: input.active !== undefined ? input.active : true,
  };

  return {
    categories: [created, ...categories],
    created,
  };
}

export function updateCatalogCategory(
  categories: CatalogCategory[],
  updated: CatalogCategory,
): CatalogCategory[] {
  const cleanName = updated.name.trim();
  if (!cleanName) return categories;
  const cleanSubs = Array.from(
    new Set(updated.subcategories.map((s) => s.trim()).filter(Boolean)),
  );
  return categories.map((c) =>
    c.id === updated.id
      ? {
          ...updated,
          name: cleanName,
          department: updated.department.trim() || c.department,
          subcategories: cleanSubs.length > 0 ? cleanSubs : ['General'],
        }
      : c,
  );
}

export function validateAndUpdateCatalogCategory(
  categories: CatalogCategory[],
  categoryId: string,
  updates: Partial<Pick<CatalogCategory, 'name' | 'department' | 'imageUrl' | 'subcategories' | 'active'>>,
): { categories: CatalogCategory[]; updated: CatalogCategory | null; previousName?: string; error?: string } {
  const existing = categories.find((c) => c.id === categoryId);
  if (!existing) {
    return { categories, updated: null, error: 'Category not found.' };
  }

  const nextName = updates.name !== undefined ? updates.name.trim() : existing.name;
  if (!nextName) {
    return { categories, updated: null, error: 'Category name is required.' };
  }

  const conflict = categories.some(
    (c) => c.id !== categoryId && c.name.toLowerCase() === nextName.toLowerCase(),
  );
  if (conflict) {
    return {
      categories,
      updated: null,
      error: `Another category named "${nextName}" already exists.`,
    };
  }

  const merged: CatalogCategory = {
    ...existing,
    ...updates,
    name: nextName,
    department:
      updates.department !== undefined
        ? updates.department.trim() || existing.department
        : existing.department,
    imageUrl:
      updates.imageUrl !== undefined
        ? updates.imageUrl.trim() || existing.imageUrl
        : existing.imageUrl,
    subcategories:
      updates.subcategories !== undefined
        ? Array.from(new Set(updates.subcategories.map((s) => s.trim()).filter(Boolean)))
        : existing.subcategories,
  };

  if (merged.subcategories.length === 0) {
    merged.subcategories = ['General'];
  }

  const nextCategories = updateCatalogCategory(categories, merged);
  return {
    categories: nextCategories,
    updated: merged,
    previousName: existing.name,
  };
}

export function deleteCatalogCategory(
  categories: CatalogCategory[],
  categoryId: string,
): CatalogCategory[] {
  return categories.filter((c) => c.id !== categoryId);
}

export function deleteCatalogCategoryWithProducts(
  categories: CatalogCategory[],
  products: Product[],
  categoryId: string,
  reassignToCategory?: string,
): {
  categories: CatalogCategory[];
  products: Product[];
  deleted: CatalogCategory | null;
  reassignedCount: number;
} {
  const target = categories.find((c) => c.id === categoryId) || null;
  if (!target) {
    return { categories, products, deleted: null, reassignedCount: 0 };
  }
  const nextCategories = deleteCatalogCategory(categories, categoryId);
  const fallbackCategory = (reassignToCategory || '').trim();
  let reassignedCount = 0;

  const nextProducts = products.map((p) => {
    const matchesTarget =
      p.category.toLowerCase() === target.name.toLowerCase() ||
      (target.name === 'Fruits & Vegetables' && p.category === 'Produce');
    if (!matchesTarget) return p;
    reassignedCount += 1;
    if (!fallbackCategory) return p;
    return {
      ...p,
      category: fallbackCategory,
    };
  });

  return {
    categories: nextCategories,
    products: nextProducts,
    deleted: target,
    reassignedCount,
  };
}

export function addSubcategoryToCategory(
  categories: CatalogCategory[],
  categoryId: string,
  subcategoryName: string,
): { categories: CatalogCategory[]; added: boolean; error?: string } {
  const cleanSub = subcategoryName.trim();
  if (!cleanSub) {
    return { categories, added: false, error: 'Subcategory name is required.' };
  }
  let added = false;
  let duplicate = false;
  const next = categories.map((cat) => {
    if (cat.id !== categoryId) return cat;
    if (cat.subcategories.some((s) => s.toLowerCase() === cleanSub.toLowerCase())) {
      duplicate = true;
      return cat;
    }
    added = true;
    return {
      ...cat,
      subcategories: [...cat.subcategories, cleanSub],
    };
  });

  if (duplicate) {
    return { categories, added: false, error: `Subcategory "${cleanSub}" already exists.` };
  }
  return { categories: next, added };
}

export function renameSubcategoryInCategory(
  categories: CatalogCategory[],
  categoryId: string,
  oldName: string,
  newName: string,
): CatalogCategory[] {
  const cleanNew = newName.trim();
  if (!cleanNew) return categories;
  return categories.map((cat) => {
    if (cat.id !== categoryId) return cat;
    return {
      ...cat,
      subcategories: cat.subcategories.map((s) => (s === oldName ? cleanNew : s)),
    };
  });
}

export function removeSubcategoryFromCategory(
  categories: CatalogCategory[],
  categoryId: string,
  subcategoryName: string,
): CatalogCategory[] {
  return categories.map((cat) => {
    if (cat.id !== categoryId) return cat;
    const filtered = cat.subcategories.filter((s) => s !== subcategoryName);
    return {
      ...cat,
      subcategories: filtered.length > 0 ? filtered : ['General'],
    };
  });
}

export function updateProductPricingAndAvailability(
  products: Product[],
  productId: string,
  patch: ProductPricingAvailabilityPatch,
): Product[] {
  return products.map((product) => {
    if (product.id !== productId) return product;
    const nextStock =
      patch.stock !== undefined ? Math.max(0, Number(patch.stock) || 0) : product.stock;
    const nextAvailable =
      patch.available !== undefined
        ? patch.available
        : patch.stock !== undefined
          ? nextStock > 0
          : product.available ?? true;
    return {
      ...product,
      basePrice:
        patch.basePrice !== undefined ? patch.basePrice.trim() || product.basePrice : product.basePrice,
      oldPrice:
        patch.oldPrice !== undefined ? patch.oldPrice.trim() || undefined : product.oldPrice,
      badge: patch.badge !== undefined ? patch.badge.trim() || undefined : product.badge,
      stock: nextStock,
      available: nextAvailable,
    };
  });
}

export function getSubcategoriesForCategory(
  categories: CatalogCategory[],
  categoryName: string,
): string[] {
  const cleanCat = categoryName.trim().toLowerCase();
  const found = categories.find(
    (c) =>
      c.name.toLowerCase() === cleanCat ||
      (cleanCat === 'produce' && c.name.toLowerCase() === 'fruits & vegetables'),
  );
  if (found && found.subcategories.length > 0) {
    return found.subcategories;
  }
  return ['General'];
}

export function ensureCategoryAndSubcategoryHierarchy(
  categories: CatalogCategory[],
  input: {
    categoryName: string;
    subcategoryName?: string;
    department?: string;
    imageUrl?: string;
  },
): CatalogCategory[] {
  const cleanCat = input.categoryName.trim();
  const cleanSub = (input.subcategoryName || '').trim();
  if (!cleanCat) return categories;

  const existing = categories.find(
    (c) =>
      c.name.toLowerCase() === cleanCat.toLowerCase() ||
      (cleanCat.toLowerCase() === 'produce' && c.name.toLowerCase() === 'fruits & vegetables'),
  );

  if (!existing) {
    const createdResult = createCatalogCategory(categories, {
      name: cleanCat,
      department: input.department || 'Fresh & Daily Staples',
      imageUrl: input.imageUrl || '',
      subcategories: cleanSub ? [cleanSub] : ['General'],
    });
    return createdResult.categories;
  }

  if (
    cleanSub &&
    !existing.subcategories.some((s) => s.toLowerCase() === cleanSub.toLowerCase())
  ) {
    const subResult = addSubcategoryToCategory(categories, existing.id, cleanSub);
    return subResult.categories;
  }

  return categories;
}

export function formatCatalogPriceInput(raw: string, currencyCode = 'QAR'): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  if (/^\d+(?:\.\d{1,2})?$/.test(trimmed)) {
    const parsed = Number.parseFloat(trimmed);
    if (Number.isFinite(parsed)) {
      const code = (currencyCode || 'QAR').trim() || 'QAR';
      return `${code} ${parsed.toFixed(2)}`;
    }
  }
  return trimmed;
}

export function parseCatalogPriceNumber(raw?: string): number | null {
  if (!raw) return null;
  const cleaned = String(raw).replace(/[^0-9.]/g, '');
  if (!cleaned) return null;
  const parsed = Number.parseFloat(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

export interface SyncedProductEntry extends Product {
  updatedAt?: number;
}

export function mergeSyncedCatalogProducts(
  currentProducts: Product[],
  syncedProducts: SyncedProductEntry[],
  deletedIds: ReadonlySet<string> = new Set(),
  localTimestamps: Record<string, number> = {},
): { products: Product[]; nextTimestamps: Record<string, number> } {
  const nextTimestamps: Record<string, number> = { ...localTimestamps };
  const merged = currentProducts.filter((p) => {
    if (!deletedIds.has(p.id)) return true;
    // Keep if created/edited locally after deletion, otherwise drop
    return Boolean(localTimestamps[p.id]);
  });

  if (syncedProducts.length === 0) {
    return { products: merged, nextTimestamps };
  }

  const indexById = new Map<string, number>();
  const indexByName = new Map<string, number>();
  merged.forEach((p, idx) => {
    indexById.set(p.id, idx);
    indexByName.set(p.name.trim().toLowerCase(), idx);
  });

  syncedProducts.forEach((incoming) => {
    const remoteTs = Number(incoming.updatedAt) || 0;
    if (deletedIds.has(incoming.id) && (localTimestamps[incoming.id] || 0) >= remoteTs) {
      return;
    }

    const { updatedAt: _omitUpdatedAt, ...cleanIncoming } = incoming;
    const idMatchIdx = indexById.get(incoming.id);
    const nameKey = incoming.name.trim().toLowerCase();
    const nameMatchIdx = idMatchIdx === undefined ? indexByName.get(nameKey) : undefined;
    const matchIdx = idMatchIdx !== undefined ? idMatchIdx : nameMatchIdx;

    if (matchIdx !== undefined) {
      const existing = merged[matchIdx];
      const localTs = nextTimestamps[existing.id] || nextTimestamps[incoming.id] || 0;
      if (localTs > remoteTs && remoteTs > 0) {
        return;
      }
      if (localTs > 0 && remoteTs === 0) {
        return;
      }
      merged[matchIdx] = {
        ...existing,
        ...cleanIncoming,
        id: existing.id,
      };
      if (remoteTs > localTs) {
        nextTimestamps[existing.id] = remoteTs;
        if (incoming.id !== existing.id) {
          nextTimestamps[incoming.id] = remoteTs;
        }
      }
    } else {
      merged.unshift(cleanIncoming);
      if (remoteTs > 0) {
        nextTimestamps[cleanIncoming.id] = remoteTs;
      }
      // Rebuild lookup indices for newly inserted item
      merged.forEach((p, idx) => {
        indexById.set(p.id, idx);
        indexByName.set(p.name.trim().toLowerCase(), idx);
      });
    }
  });

  return { products: merged, nextTimestamps };
}

export function mergeCloudCatalogWithLocalEdits(
  localProducts: Product[],
  cloudProducts: Product[],
  localTimestamps: Record<string, number>,
  deletedIds: ReadonlySet<string> = new Set(),
  isFirebaseVerified = false,
): Product[] {
  const localById = new Map(localProducts.map((p) => [p.id, p]));
  const localByName = new Map(localProducts.map((p) => [p.name.trim().toLowerCase(), p]));
  const seenIds = new Set<string>();
  const result: Product[] = [];

  cloudProducts.forEach((cloud) => {
    if (deletedIds.has(cloud.id)) return;
    const localMatch =
      localById.get(cloud.id) || localByName.get(cloud.name.trim().toLowerCase());
    if (localMatch && (localTimestamps[localMatch.id] || (!isFirebaseVerified && localMatch.basePrice !== cloud.basePrice))) {
      // Preserve locally / backend-synced edits unless cloud was written by a verified Firebase session
      if (!isFirebaseVerified || localTimestamps[localMatch.id]) {
        result.push(localMatch);
        seenIds.add(localMatch.id);
        return;
      }
    }
    const resolved = localMatch && !isFirebaseVerified && Object.keys(localTimestamps).length > 0
      ? localMatch
      : cloud;
    result.push(resolved);
    seenIds.add(resolved.id);
  });

  // Keep any locally created / edited products that aren't in the Firestore snapshot
  localProducts.forEach((lp) => {
    if (deletedIds.has(lp.id) || seenIds.has(lp.id)) return;
    if (!isFirebaseVerified || localTimestamps[lp.id]) {
      result.unshift(lp);
      seenIds.add(lp.id);
    }
  });

  return result;
}
