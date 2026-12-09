import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useAppState } from '../context/AppStateContext';
import { BANNER_PRODUCE_URL } from '../data/initialData';
import type { CatalogCategory, CatalogDepartment, Product } from '../types';
import { formatCatalogPriceInput } from '../utils/catalogCrud';
import { ResilientImage } from './ResilientImage';

export interface CategoryManagerProps {
  onCreateProductInHierarchy: (categoryName: string, subcategoryName?: string) => void;
  onEditProduct?: (product: Product) => void;
  onSelectCategoryFilter?: (categoryName: string) => void;
}

type StatusFilter = 'ALL' | 'VISIBLE' | 'HIDDEN' | 'LOW_STOCK';
type CatalogViewMode = 'cards' | 'table';

const PAGE_SIZE = 24;

function readImageAsDataUrl(file: File, onLoaded: (dataUrl: string) => void) {
  const reader = new FileReader();
  reader.onload = () => {
    if (typeof reader.result === 'string') {
      onLoaded(reader.result);
    }
  };
  reader.readAsDataURL(file);
}

function matchesCategoryName(productCategory: string, categoryName: string): boolean {
  const pCat = productCategory.trim().toLowerCase();
  const target = categoryName.trim().toLowerCase();
  if (pCat === target) return true;
  if (target === 'fruits & vegetables' && pCat === 'produce') return true;
  return false;
}

export function CategoryManager({
  onCreateProductInHierarchy,
  onEditProduct,
  onSelectCategoryFilter,
}: CategoryManagerProps) {
  const {
    departments,
    addDepartment,
    updateDepartment,
    deleteDepartment,
    categories,
    addCategory,
    updateCategory,
    deleteCategory,
    addSubcategory,
    renameSubcategory,
    deleteSubcategory,
    products,
    addProduct,
    updateProduct,
    updateProductPricingAvailability,
    deleteProduct,
    branding,
    showToast,
  } = useAppState();

  const departmentOptions = useMemo(() => {
    const titles = departments.map((d) => d.title);
    const seen = new Set(titles.map((t) => t.toLowerCase()));
    categories.forEach((c) => {
      const dept = c.department.trim();
      if (dept && !seen.has(dept.toLowerCase())) {
        seen.add(dept.toLowerCase());
        titles.push(dept);
      }
    });
    return titles;
  }, [departments, categories]);

  const [departmentFilter, setDepartmentFilter] = useState<string>('ALL');
  const [hierarchySearch, setHierarchySearch] = useState<string>('');
  const [activeCategoryId, setActiveCategoryId] = useState<string>(
    () => categories[0]?.id || 'ALL',
  );
  const [activeSubcategory, setActiveSubcategory] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [viewMode, setViewMode] = useState<CatalogViewMode>('cards');
  const [currentPage, setCurrentPage] = useState<number>(1);

  // Create & Manage Departments State
  const [showDeptManager, setShowDeptManager] = useState<boolean>(false);
  const [deptTitleInput, setDeptTitleInput] = useState<string>('');
  const [deptSubtitleInput, setDeptSubtitleInput] = useState<string>('');
  const [deptBadgeInput, setDeptBadgeInput] = useState<string>('');
  const [deptFormError, setDeptFormError] = useState<string | null>(null);
  const [editingDeptId, setEditingDeptId] = useState<string | null>(null);
  const [editDeptTitle, setEditDeptTitle] = useState<string>('');
  const [editDeptSubtitle, setEditDeptSubtitle] = useState<string>('');
  const [editDeptBadge, setEditDeptBadge] = useState<string>('');

  // Create Parent Category Form State
  const [showCreateForm, setShowCreateForm] = useState<boolean>(false);
  const [catNameInput, setCatNameInput] = useState<string>('');
  const [catDeptInput, setCatDeptInput] = useState<string>(
    () => departments[0]?.title || '',
  );
  const [catNewDeptMode, setCatNewDeptMode] = useState<boolean>(false);
  const [catImgInput, setCatImgInput] = useState<string>('');
  const [catSubsInput, setCatSubsInput] = useState<string>('Fresh Picks, Organic, Family Pack');

  // Edit Parent Category State
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editCatName, setEditCatName] = useState<string>('');
  const [editCatDept, setEditCatDept] = useState<string>(
    () => departments[0]?.title || '',
  );
  const [editCatNewDeptMode, setEditCatNewDeptMode] = useState<boolean>(false);
  const [editCatImg, setEditCatImg] = useState<string>('');
  const [editCatSubs, setEditCatSubs] = useState<string>('');
  const [editCatActive, setEditCatActive] = useState<boolean>(true);
  const [editCatError, setEditCatError] = useState<string | null>(null);

  // Delete Parent Category Confirmation Prompt State
  const [pendingDeleteCategory, setPendingDeleteCategory] = useState<CatalogCategory | null>(null);
  const [reassignTargetCategory, setReassignTargetCategory] = useState<string>('');

  // Subcategory Add / Rename / Delete Confirm State
  const [newSubInput, setNewSubInput] = useState<string>('');
  const [renamingSubKey, setRenamingSubKey] = useState<string | null>(null);
  const [renameSubInput, setRenameSubInput] = useState<string>('');
  const [pendingDeleteSubKey, setPendingDeleteSubKey] = useState<string | null>(null);

  // Quick-Add Product inside Selected Category/Subcategory or Catalog
  const [showQuickAddProduct, setShowQuickAddProduct] = useState<boolean>(false);
  const [quickProdCategory, setQuickProdCategory] = useState<string>(
    () => categories[0]?.name || '',
  );
  const [quickProdSubcategory, setQuickProdSubcategory] = useState<string>('');
  const [quickProdName, setQuickProdName] = useState<string>('');
  const [quickProdSku, setQuickProdSku] = useState<string>('');
  const [quickProdPrice, setQuickProdPrice] = useState<string>('QAR 19.00');
  const [quickProdOldPrice, setQuickProdOldPrice] = useState<string>('');
  const [quickProdStock, setQuickProdStock] = useState<number>(35);
  const [quickProdVariants, setQuickProdVariants] = useState<string>('500g, 1 kg');
  const [quickProdImg, setQuickProdImg] = useState<string>('');

  // Inline Product Price, Stock & Image Drafts keyed by product ID
  const [productDrafts, setProductDrafts] = useState<
    Record<string, { basePrice: string; oldPrice: string; stock: number; imageUrl: string }>
  >({});
  const productDraftsRef = useRef(productDrafts);
  productDraftsRef.current = productDrafts;
  const lastAutoSavedAtRef = useRef<Record<string, number>>({});
  const [pendingDeleteProdId, setPendingDeleteProdId] = useState<string | null>(null);

  useEffect(() => {
    if (departmentFilter !== 'ALL' && !departmentOptions.includes(departmentFilter)) {
      setDepartmentFilter('ALL');
    }
    if (!catNewDeptMode && !catDeptInput && departmentOptions[0]) {
      setCatDeptInput(departmentOptions[0]);
    }
  }, [departmentFilter, departmentOptions, catNewDeptMode, catDeptInput]);

  // Sync activeCategoryId & quick-add defaults whenever store workspace/categories change
  useEffect(() => {
    if (categories.length === 0) {
      if (activeCategoryId !== 'ALL') {
        setActiveCategoryId('ALL');
      }
      setActiveSubcategory('ALL');
      return;
    }
    if (activeCategoryId !== 'ALL' && !categories.some((c) => c.id === activeCategoryId)) {
      setActiveCategoryId(categories[0].id);
      setActiveSubcategory('ALL');
    }
  }, [categories, activeCategoryId]);

  const filteredCategories = useMemo(() => {
    const q = hierarchySearch.trim().toLowerCase();
    return categories.filter((cat) => {
      const matchesDept = departmentFilter === 'ALL' || cat.department === departmentFilter;
      if (!matchesDept) return false;
      if (!q) return true;
      const matchesCatOrSub =
        cat.name.toLowerCase().includes(q) ||
        cat.department.toLowerCase().includes(q) ||
        cat.subcategories.some((sub) => sub.toLowerCase().includes(q));
      if (matchesCatOrSub) return true;
      return products.some(
        (p) =>
          matchesCategoryName(p.category, cat.name) &&
          (p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q)),
      );
    });
  }, [categories, departmentFilter, hierarchySearch, products]);

  const isAllProductsMode = activeCategoryId === 'ALL';

  const activeCategory: CatalogCategory | undefined = useMemo(() => {
    if (isAllProductsMode) return undefined;
    return (
      filteredCategories.find((c) => c.id === activeCategoryId) ||
      categories.find((c) => c.id === activeCategoryId) ||
      filteredCategories[0] ||
      categories[0]
    );
  }, [isAllProductsMode, categories, activeCategoryId, filteredCategories]);

  // Reset pagination whenever filters or selected category change
  useEffect(() => {
    setCurrentPage(1);
  }, [activeCategoryId, activeSubcategory, departmentFilter, hierarchySearch, statusFilter]);

  const totalSubcategoriesCount = useMemo(
    () => categories.reduce((sum, c) => sum + c.subcategories.length, 0),
    [categories],
  );

  const countProductsInCategory = (catName: string) =>
    products.filter((p) => matchesCategoryName(p.category, catName)).length;

  const countProductsInSubcategory = (catName: string, subName: string) =>
    products.filter(
      (p) =>
        matchesCategoryName(p.category, catName) &&
        (p.subcategory || '').toLowerCase() === subName.toLowerCase(),
    ).length;

  const departmentAllowedCategories = useMemo(() => {
    if (departmentFilter === 'ALL') return null;
    return new Set(
      categories
        .filter((c) => c.department === departmentFilter)
        .map((c) => c.name.toLowerCase()),
    );
  }, [categories, departmentFilter]);

  const catalogProducts = useMemo(() => {
    const q = hierarchySearch.trim().toLowerCase();

    return products.filter((p) => {
      // Category / Department scope
      if (activeCategory) {
        if (!matchesCategoryName(p.category, activeCategory.name)) return false;
        if (
          activeSubcategory !== 'ALL' &&
          (p.subcategory || '').toLowerCase() !== activeSubcategory.toLowerCase()
        ) {
          return false;
        }
      } else if (departmentAllowedCategories) {
        const normalizedP =
          p.category.toLowerCase() === 'produce'
            ? 'fruits & vegetables'
            : p.category.toLowerCase();
        if (!departmentAllowedCategories.has(normalizedP)) return false;
      }

      // Status filter
      const isVisible = p.available !== false && p.stock > 0;
      if (statusFilter === 'VISIBLE' && !isVisible) return false;
      if (statusFilter === 'HIDDEN' && isVisible) return false;
      if (statusFilter === 'LOW_STOCK' && p.stock > 15) return false;

      // Search filter
      if (!q) return true;
      if (activeCategory) {
        const catOrSubMatched =
          activeCategory.name.toLowerCase().includes(q) ||
          (p.subcategory || '').toLowerCase().includes(q);
        if (catOrSubMatched) return true;
      }
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.subcategory || '').toLowerCase().includes(q)
      );
    });
  }, [
    products,
    activeCategory,
    activeSubcategory,
    departmentAllowedCategories,
    statusFilter,
    hierarchySearch,
  ]);

  const globalSearchMatchesCount = useMemo(() => {
    const q = hierarchySearch.trim().toLowerCase();
    if (!q) return products.length;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.subcategory || '').toLowerCase().includes(q),
    ).length;
  }, [products, hierarchySearch]);

  const totalPages = Math.max(1, Math.ceil(catalogProducts.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedProducts = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return catalogProducts.slice(start, start + PAGE_SIZE);
  }, [catalogProducts, safePage]);

  const visibleCount = useMemo(
    () => products.filter((p) => p.available !== false && p.stock > 0).length,
    [products],
  );
  const hiddenCount = useMemo(
    () => products.filter((p) => p.available === false || p.stock === 0).length,
    [products],
  );
  const lowStockCount = useMemo(
    () => products.filter((p) => p.stock <= 15).length,
    [products],
  );

  const handleCreateDepartment = (e: React.FormEvent) => {
    e.preventDefault();
    setDeptFormError(null);
    const res = addDepartment({
      title: deptTitleInput,
      subtitle: deptSubtitleInput,
      badge: deptBadgeInput,
    });
    if (!res.ok || !res.created) {
      setDeptFormError(res.error || 'Unable to create department.');
      return;
    }
    setCatDeptInput(res.created.title);
    setCatNewDeptMode(false);
    setDeptTitleInput('');
    setDeptSubtitleInput('');
    setDeptBadgeInput('');
    showToast(`Created department "${res.created.title}"`);
  };

  const handleBeginEditDepartment = (dept: CatalogDepartment) => {
    setEditingDeptId(dept.id);
    setEditDeptTitle(dept.title);
    setEditDeptSubtitle(dept.subtitle);
    setEditDeptBadge(dept.badge);
    setDeptFormError(null);
  };

  const handleSaveEditDepartment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDeptId) return;
    setDeptFormError(null);
    const res = updateDepartment(editingDeptId, {
      title: editDeptTitle,
      subtitle: editDeptSubtitle,
      badge: editDeptBadge,
    });
    if (!res.ok) {
      setDeptFormError(res.error || 'Unable to update department.');
      return;
    }
    showToast(`Updated department "${editDeptTitle.trim()}"`);
    setEditingDeptId(null);
  };

  const handleDeleteDepartment = (dept: CatalogDepartment) => {
    deleteDepartment(dept.id);
    if (departmentFilter === dept.title) {
      setDepartmentFilter('ALL');
    }
    showToast(`Removed department "${dept.title}"`);
  };

  const handleCreateParentCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = catNameInput.trim();
    if (!cleanName) return;
    const subList = catSubsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const resolvedDept = catDeptInput.trim() || departmentOptions[0] || 'General';
    const res = addCategory({
      name: cleanName,
      department: resolvedDept,
      imageUrl: catImgInput.trim() || BANNER_PRODUCE_URL,
      subcategories: subList.length > 0 ? subList : ['General'],
    });
    if (!res.ok) {
      showToast(res.error || 'Unable to create category');
      return;
    }
    if (res.created) {
      setActiveCategoryId(res.created.id);
      setActiveSubcategory('ALL');
    }
    showToast(`Added category "${cleanName}" under "${resolvedDept}"`);
    setCatNameInput('');
    setCatImgInput('');
    setCatNewDeptMode(false);
    setShowCreateForm(false);
  };

  const handleBeginEditCategory = (cat: CatalogCategory) => {
    setEditingCatId(cat.id);
    setEditCatName(cat.name);
    setEditCatDept(cat.department);
    setEditCatNewDeptMode(false);
    setEditCatImg(cat.imageUrl);
    setEditCatSubs(cat.subcategories.join(', '));
    setEditCatActive(cat.active);
    setEditCatError(null);
  };

  const handleSaveEditCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCatId) return;
    const parsedSubs = editCatSubs
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const res = updateCategory(editingCatId, {
      name: editCatName,
      department: editCatDept,
      imageUrl: editCatImg.trim() || BANNER_PRODUCE_URL,
      subcategories: parsedSubs.length > 0 ? parsedSubs : ['General'],
      active: editCatActive,
    });
    if (!res.ok) {
      setEditCatError(res.error || 'Unable to update category');
      showToast(res.error || 'Unable to update category');
      return;
    }
    showToast(`Updated category "${editCatName.trim()}"`);
    setEditingCatId(null);
    setEditCatError(null);
  };

  const handleRequestDeleteCategory = (cat: CatalogCategory) => {
    setPendingDeleteCategory(cat);
    const fallback = categories.find((c) => c.id !== cat.id)?.name || '';
    setReassignTargetCategory(fallback);
  };

  const handleConfirmDeleteCategory = () => {
    if (!pendingDeleteCategory) return;
    const target = pendingDeleteCategory;
    const affectedCount = countProductsInCategory(target.name);
    const remainingCategories = categories.filter((c) => c.id !== target.id);
    const chosenReassign =
      affectedCount > 0 && reassignTargetCategory ? reassignTargetCategory : undefined;

    deleteCategory(target.id, chosenReassign);

    if (activeCategory?.id === target.id) {
      setActiveCategoryId(remainingCategories[0]?.id || 'ALL');
      setActiveSubcategory('ALL');
    }
    if (editingCatId === target.id) {
      setEditingCatId(null);
    }

    setPendingDeleteCategory(null);
    showToast(
      chosenReassign && affectedCount > 0
        ? `Deleted category "${target.name}" and reassigned ${affectedCount} product(s) to "${chosenReassign}"`
        : `Deleted category "${target.name}"`,
    );
  };

  const handleAddChildSubcategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCategory || !newSubInput.trim()) return;
    const res = addSubcategory(activeCategory.id, newSubInput);
    if (!res.ok) {
      showToast(res.error || 'Unable to add subcategory');
      return;
    }
    showToast(`Added subcategory "${newSubInput.trim()}" under ${activeCategory.name}`);
    setNewSubInput('');
  };

  const handleConfirmRenameSubcategory = (oldSub: string) => {
    if (!activeCategory || !renameSubInput.trim()) return;
    const res = renameSubcategory(activeCategory.id, oldSub, renameSubInput);
    if (!res.ok) {
      showToast(res.error || 'Unable to rename subcategory');
      return;
    }
    if (activeSubcategory === oldSub) {
      setActiveSubcategory(renameSubInput.trim());
    }
    showToast(`Renamed "${oldSub}" to "${renameSubInput.trim()}"`);
    setRenamingSubKey(null);
  };

  const handleConfirmDeleteSubcategory = (subName: string) => {
    if (!activeCategory) return;
    deleteSubcategory(activeCategory.id, subName);
    if (activeSubcategory === subName) {
      setActiveSubcategory('ALL');
    }
    setPendingDeleteSubKey(null);
    showToast(`Removed subcategory "${subName}" from ${activeCategory.name}`);
  };

  const openQuickAddForm = () => {
    const defaultCat = activeCategory?.name || categories[0]?.name || '';
    const catMeta = categories.find((c) => c.name === defaultCat);
    const defaultSub =
      activeCategory && activeSubcategory !== 'ALL'
        ? activeSubcategory
        : catMeta?.subcategories[0] || 'General';
    setQuickProdCategory(defaultCat);
    setQuickProdSubcategory(defaultSub);
    setShowQuickAddProduct((prev) => !prev);
  };

  const quickProdCategoryMeta = useMemo(
    () => categories.find((c) => c.name === quickProdCategory),
    [categories, quickProdCategory],
  );

  const handleQuickAddProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickProdName.trim()) return;
    const targetCategory =
      activeCategory?.name || quickProdCategory.trim() || categories[0]?.name || 'General';
    const targetMeta = categories.find((c) => c.name === targetCategory);
    const targetSub =
      activeCategory && activeSubcategory !== 'ALL'
        ? activeSubcategory
        : quickProdSubcategory.trim() || targetMeta?.subcategories[0] || 'General';
    const sku = quickProdSku.trim() || `GF-PRD-${Math.floor(400 + Math.random() * 599)}`;
    const variants = quickProdVariants
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean);

    const currencyCode = branding.currencyCode || 'QAR';
    const cleanQuickPrice =
      formatCatalogPriceInput(quickProdPrice, currencyCode) || `${currencyCode} 19.00`;
    const cleanQuickOldPrice =
      formatCatalogPriceInput(quickProdOldPrice, currencyCode) || undefined;

    addProduct({
      name: quickProdName.trim(),
      sku,
      category: targetCategory,
      subcategory: targetSub,
      variants: variants.length > 0 ? variants : ['Standard'],
      basePrice: cleanQuickPrice,
      oldPrice: cleanQuickOldPrice,
      stock: Number(quickProdStock) >= 0 ? Number(quickProdStock) : 25,
      available: (Number(quickProdStock) >= 0 ? Number(quickProdStock) : 25) > 0,
      description: `Fresh ${quickProdName.trim()} listed under ${targetCategory} › ${targetSub}.`,
      imageUrl: quickProdImg.trim() || targetMeta?.imageUrl || BANNER_PRODUCE_URL,
    });
    showToast(`Added "${quickProdName.trim()}" to ${targetCategory} › ${targetSub}`);
    setQuickProdName('');
    setQuickProdSku('');
    setQuickProdOldPrice('');
    setQuickProdImg('');
    setShowQuickAddProduct(false);
  };

  const getProductDraft = (product: Product) =>
    productDrafts[product.id] ?? {
      basePrice: product.basePrice,
      oldPrice: product.oldPrice || '',
      stock: product.stock,
      imageUrl: product.imageUrl || BANNER_PRODUCE_URL,
    };

  const isProductDraftDirty = (product: Product) => {
    const d = productDrafts[product.id];
    if (!d) return false;
    return (
      d.basePrice !== product.basePrice ||
      d.oldPrice !== (product.oldPrice || '') ||
      Number(d.stock) !== product.stock ||
      d.imageUrl !== (product.imageUrl || BANNER_PRODUCE_URL)
    );
  };

  const handleProductDraftChange = (
    product: Product,
    field: 'basePrice' | 'oldPrice' | 'stock' | 'imageUrl',
    value: string | number,
  ) => {
    const current = productDraftsRef.current[product.id] ?? getProductDraft(product);
    const nextDraft = {
      ...current,
      [field]: value,
    };
    productDraftsRef.current = {
      ...productDraftsRef.current,
      [product.id]: nextDraft,
    };
    setProductDrafts((prev) => ({
      ...prev,
      [product.id]: nextDraft,
    }));
  };

  const commitProductDraft = (
    product: Product,
    options: { showSavedToast?: boolean; isAutoBlur?: boolean } = {},
  ): Product => {
    const draft = productDraftsRef.current[product.id];
    if (!draft) {
      return product;
    }

    const currencyCode = branding.currencyCode || 'QAR';
    const cleanPrice = formatCatalogPriceInput(draft.basePrice, currencyCode) || product.basePrice;
    const cleanOldPrice = formatCatalogPriceInput(draft.oldPrice, currencyCode) || undefined;
    const nextStock = Number.isFinite(Number(draft.stock)) ? Math.max(0, Number(draft.stock)) : 0;
    const cleanImage = draft.imageUrl.trim() || product.imageUrl || BANNER_PRODUCE_URL;

    const updatedProduct: Product = {
      ...product,
      basePrice: cleanPrice,
      oldPrice: cleanOldPrice,
      stock: nextStock,
      available: nextStock > 0 ? product.available !== false : false,
      imageUrl: cleanImage,
    };

    const hasChanged =
      updatedProduct.basePrice !== product.basePrice ||
      (updatedProduct.oldPrice || '') !== (product.oldPrice || '') ||
      updatedProduct.stock !== product.stock ||
      (updatedProduct.imageUrl || '') !== (product.imageUrl || '');

    const nextDrafts = { ...productDraftsRef.current };
    delete nextDrafts[product.id];
    productDraftsRef.current = nextDrafts;
    setProductDrafts((prev) => {
      if (!prev[product.id]) return prev;
      const copy = { ...prev };
      delete copy[product.id];
      return copy;
    });

    if (hasChanged) {
      updateProduct(updatedProduct);
      if (options.isAutoBlur) {
        lastAutoSavedAtRef.current[product.id] = Date.now();
      }
      if (options.showSavedToast !== false) {
        showToast(`Saved price, stock & image for "${product.name}"`);
      }
    } else if (!options.isAutoBlur && options.showSavedToast !== false) {
      showToast(`Saved price, stock & image for "${product.name}"`);
    }

    return updatedProduct;
  };

  const handleAutoCommitOnBlur = (product: Product) => {
    if (!productDraftsRef.current[product.id]) return;
    commitProductDraft(product, { showSavedToast: true, isAutoBlur: true });
  };

  const handleSaveProductChanges = (product: Product) => {
    if (productDraftsRef.current[product.id]) {
      commitProductDraft(product, { showSavedToast: true });
      return;
    }
    const lastBlurAt = lastAutoSavedAtRef.current[product.id] || 0;
    if (Date.now() - lastBlurAt < 450) {
      return;
    }
    showToast(`Saved price, stock & image for "${product.name}"`);
  };

  const dirtyProductsList = useMemo(
    () => products.filter((p) => isProductDraftDirty(p)),
    [products, productDrafts],
  );

  const handleSaveAllDirtyDrafts = () => {
    let savedCount = 0;
    dirtyProductsList.forEach((prod) => {
      commitProductDraft(prod, { showSavedToast: false });
      savedCount += 1;
    });
    if (savedCount > 0) {
      showToast(
        `Saved price & catalog updates for ${savedCount} product${savedCount === 1 ? '' : 's'}`,
      );
    }
  };

  const handleEditProductWithDraft = (product: Product) => {
    if (!onEditProduct) return;
    const latest = productDraftsRef.current[product.id]
      ? commitProductDraft(product, { showSavedToast: false })
      : product;
    onEditProduct(latest);
  };

  const handleUploadProductImage = (product: Product, file: File) => {
    readImageAsDataUrl(file, (dataUrl) => {
      const currentDraft = productDraftsRef.current[product.id] ?? getProductDraft(product);
      const nextDraft = {
        ...currentDraft,
        imageUrl: dataUrl,
      };
      productDraftsRef.current = {
        ...productDraftsRef.current,
        [product.id]: nextDraft,
      };
      setProductDrafts((prev) => ({
        ...prev,
        [product.id]: nextDraft,
      }));
      updateProduct({ ...product, imageUrl: dataUrl });
      showToast(`Updated image for "${product.name}"`);
    });
  };

  const handleToggleProductVisibility = (product: Product) => {
    const currentlyVisible = product.available !== false && product.stock > 0;
    const nextVisible = !currentlyVisible;
    const nextStock = nextVisible && product.stock === 0 ? 10 : product.stock;

    updateProductPricingAvailability(product.id, {
      available: nextVisible,
      stock: nextStock,
    });
    setProductDrafts((prev) => {
      if (!prev[product.id]) return prev;
      return {
        ...prev,
        [product.id]: {
          ...prev[product.id],
          stock: nextStock,
        },
      };
    });
    showToast(
      nextVisible
        ? `"${product.name}" is now visible on Storefront`
        : `Hidden "${product.name}" from Storefront`,
    );
  };

  const pendingDeleteProductCount = pendingDeleteCategory
    ? countProductsInCategory(pendingDeleteCategory.name)
    : 0;
  const remainingCategoriesForReassign = pendingDeleteCategory
    ? categories.filter((c) => c.id !== pendingDeleteCategory.id)
    : [];

  return (
    <section
      aria-label="CategoryManager & Product Catalog — Categories, Subcategories, Price, Image & Visibility"
      className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md"
    >
      {/* Unified Header & Top Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-md border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60 pb-gutter-md">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-gutter-sm flex-wrap">
            <span
              className="material-symbols-outlined text-light-primary dark:text-dark-primary text-title-lg"
              aria-hidden="true"
            >
              inventory_2
            </span>
            <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
              CategoryManager &amp; Product Catalog
            </h3>
            <span className="font-mono text-mono-sm px-gutter-sm py-0.5 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container tabular-nums">
              {departmentOptions.length} Departments · {categories.length} Categories · {totalSubcategoriesCount} Subcategories · {products.length} Products
            </span>
          </div>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Manage Departments, Categories &amp; Subcategories alongside the full Product Catalog — edit prices, images, stock, details, delete, or hide items in one workspace.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm shrink-0">
          <button
            type="button"
            onClick={() => setShowDeptManager((prev) => !prev)}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container font-label text-label-md transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              storefront
            </span>
            <span>{showDeptManager ? 'Close Departments' : '+ Add Department'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowCreateForm((prev) => !prev)}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container font-label text-label-md transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              create_new_folder
            </span>
            <span>{showCreateForm ? 'Close Category Form' : '+ Add Category'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const catName = activeCategory?.name || categories[0]?.name || 'Fruits & Vegetables';
              const subName =
                activeCategory && activeSubcategory !== 'ALL'
                  ? activeSubcategory
                  : activeCategory?.subcategories[0] || categories[0]?.subcategories[0] || 'General';
              onCreateProductInHierarchy(catName, subName);
            }}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md hover:opacity-90 transition-opacity cursor-pointer"
          >
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              add_circle
            </span>
            <span>
              {activeCategory ? `+ Add Product in ${activeCategory.name}` : '+ Add New Product'}
            </span>
          </button>
        </div>
      </div>

      {/* Collapsible Department Creation & Management Panel */}
      {showDeptManager && (
        <div
          aria-label="Departments Manager"
          className="p-gutter-md rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-primary/50 dark:border-dark-primary/50 flex flex-col gap-gutter-md"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-xs border-b border-light-outline-variant/50 pb-gutter-xs">
            <div>
              <h4 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                Storefront Departments ({departments.length})
              </h4>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Departments group your Categories into scrollable aisles on the Storefront.
              </p>
            </div>
          </div>

          {deptFormError && (
            <div
              role="alert"
              className="p-gutter-sm rounded bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-label text-label-md"
            >
              {deptFormError}
            </div>
          )}

          <form
            onSubmit={handleCreateDepartment}
            aria-label="Create Department Form"
            className="grid grid-cols-1 md:grid-cols-12 gap-gutter-sm items-end"
          >
            <label className="md:col-span-4 flex flex-col gap-1">
              <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                Department Name *
              </span>
              <input
                type="text"
                required
                value={deptTitleInput}
                onChange={(e) => setDeptTitleInput(e.target.value)}
                placeholder="e.g., Fresh & Daily Staples"
                aria-label="New Department Name"
                className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-body text-body-md"
              />
            </label>

            <label className="md:col-span-4 flex flex-col gap-1">
              <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                Subtitle (Optional)
              </span>
              <input
                type="text"
                value={deptSubtitleInput}
                onChange={(e) => setDeptSubtitleInput(e.target.value)}
                placeholder="e.g., Farm-fresh produce, dairy & bakery"
                aria-label="New Department Subtitle"
                className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-body text-body-md"
              />
            </label>

            <label className="md:col-span-2 flex flex-col gap-1">
              <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                Badge (Optional)
              </span>
              <input
                type="text"
                value={deptBadgeInput}
                onChange={(e) => setDeptBadgeInput(e.target.value)}
                placeholder="30 Min Express"
                aria-label="New Department Badge"
                className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-body text-body-md"
              />
            </label>

            <div className="md:col-span-2 flex items-center">
              <button
                type="submit"
                className="w-full px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg cursor-pointer"
              >
                Save Department
              </button>
            </div>
          </form>

          {departments.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-sm">
              {departments.map((dept) => {
                const catCount = categories.filter(
                  (c) => c.department.toLowerCase() === dept.title.toLowerCase(),
                ).length;
                const isEditingDept = editingDeptId === dept.id;
                if (isEditingDept) {
                  return (
                    <form
                      key={dept.id}
                      onSubmit={handleSaveEditDepartment}
                      className="p-gutter-sm rounded border-2 border-light-primary bg-light-surface dark:bg-dark-surface-container-low flex flex-col gap-1.5"
                    >
                      <input
                        type="text"
                        required
                        value={editDeptTitle}
                        onChange={(e) => setEditDeptTitle(e.target.value)}
                        aria-label="Edit Department Name"
                        className="px-2 py-1 rounded border border-light-outline-variant bg-light-surface dark:bg-dark-surface font-body text-body-md"
                      />
                      <input
                        type="text"
                        value={editDeptSubtitle}
                        onChange={(e) => setEditDeptSubtitle(e.target.value)}
                        placeholder="Subtitle"
                        aria-label="Edit Department Subtitle"
                        className="px-2 py-1 rounded border border-light-outline-variant bg-light-surface dark:bg-dark-surface font-body text-body-sm"
                      />
                      <input
                        type="text"
                        value={editDeptBadge}
                        onChange={(e) => setEditDeptBadge(e.target.value)}
                        placeholder="Badge"
                        aria-label="Edit Department Badge"
                        className="px-2 py-1 rounded border border-light-outline-variant bg-light-surface dark:bg-dark-surface font-mono text-mono-sm"
                      />
                      <div className="flex justify-end gap-1 pt-1">
                        <button
                          type="button"
                          onClick={() => setEditingDeptId(null)}
                          className="px-2 py-0.5 rounded border border-light-outline-variant font-label text-label-sm cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="px-2 py-0.5 rounded bg-light-primary text-light-on-primary font-label text-label-sm cursor-pointer"
                        >
                          Save
                        </button>
                      </div>
                    </form>
                  );
                }

                return (
                  <div
                    key={dept.id}
                    className="p-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface-container-low flex items-start justify-between gap-gutter-xs"
                  >
                    <div className="min-w-0 flex flex-col gap-0.5">
                      <span className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface truncate">
                        {dept.title}
                      </span>
                      <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant line-clamp-1">
                        {dept.subtitle}
                      </span>
                      <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary">
                        {dept.badge} · {catCount} categories
                      </span>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        title={`Edit ${dept.title}`}
                        onClick={() => handleBeginEditDepartment(dept)}
                        className="p-1 rounded hover:bg-light-surface-container-high text-light-on-surface dark:text-dark-on-surface cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          edit
                        </span>
                      </button>
                      <button
                        type="button"
                        title={`Remove ${dept.title}`}
                        onClick={() => handleDeleteDepartment(dept)}
                        className="p-1 rounded hover:bg-light-error-container text-light-error cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          delete
                        </span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Collapsible Parent Category Creation Form (with Image URL + Upload) */}
      {showCreateForm && (
        <form
          onSubmit={handleCreateParentCategory}
          aria-label="Create Parent Category Form"
          className="p-gutter-md rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-primary/50 dark:border-dark-primary/50 grid grid-cols-1 md:grid-cols-12 gap-gutter-sm items-end"
        >
          <label className="md:col-span-3 flex flex-col gap-1">
            <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
              Category Name *
            </span>
            <input
              type="text"
              required
              value={catNameInput}
              onChange={(e) => setCatNameInput(e.target.value)}
              placeholder="e.g., Gourmet Deli & Cheese"
              aria-label="Parent Category Name"
              className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-body text-body-md"
            />
          </label>

          <div className="md:col-span-2 flex flex-col gap-1">
            <div className="flex items-center justify-between gap-1">
              <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                Department
              </span>
              {departmentOptions.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setCatNewDeptMode((prev) => !prev);
                    setCatDeptInput(catNewDeptMode ? departmentOptions[0] || '' : '');
                  }}
                  className="font-label text-label-sm text-light-primary dark:text-dark-primary cursor-pointer"
                >
                  {catNewDeptMode ? 'Choose' : '+ New'}
                </button>
              )}
            </div>
            {catNewDeptMode || departmentOptions.length === 0 ? (
              <input
                type="text"
                required
                value={catDeptInput}
                onChange={(e) => setCatDeptInput(e.target.value)}
                placeholder="Type new department..."
                aria-label="Parent Category Department"
                className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-body text-body-md"
              />
            ) : (
              <select
                value={catDeptInput}
                onChange={(e) => setCatDeptInput(e.target.value)}
                aria-label="Parent Category Department"
                className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-body text-body-md"
              >
                {departmentOptions.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>
            )}
          </div>

          <label className="md:col-span-3 flex flex-col gap-1">
            <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
              Subcategories (comma-separated)
            </span>
            <input
              type="text"
              value={catSubsInput}
              onChange={(e) => setCatSubsInput(e.target.value)}
              placeholder="Imported Cheeses, Artisan Olives"
              aria-label="Child Subcategories"
              className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-body text-body-md"
            />
          </label>

          <div className="md:col-span-2 flex flex-col gap-1">
            <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
              Category Image
            </span>
            <div className="flex items-center gap-1">
              <input
                type="text"
                value={catImgInput}
                onChange={(e) => setCatImgInput(e.target.value)}
                placeholder="Image URL..."
                aria-label="Parent Category Image URL"
                className="flex-1 min-w-0 px-gutter-sm py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-mono text-mono-sm"
              />
              <label
                title="Upload category image"
                className="px-2 py-1.5 rounded border border-light-outline-variant bg-light-surface dark:bg-dark-surface cursor-pointer hover:bg-light-surface-container shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  upload
                </span>
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      readImageAsDataUrl(file, (url) => setCatImgInput(url));
                    }
                  }}
                />
              </label>
            </div>
          </div>

          <div className="md:col-span-2 flex items-center">
            <button
              type="submit"
              className="w-full px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg cursor-pointer"
            >
              Save Category
            </button>
          </div>
        </form>
      )}

      {/* Department Filter & Global Catalog Search Bar */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-gutter-sm">
        <div className="flex flex-wrap items-center gap-gutter-xs">
          {(['ALL', ...departmentOptions] as const).map((dept) => {
            const isSelected = departmentFilter === dept;
            return (
              <button
                key={dept}
                type="button"
                onClick={() => {
                  setDepartmentFilter(dept);
                  if (dept !== 'ALL' && !isAllProductsMode) {
                    const firstInDept = categories.find((c) => c.department === dept);
                    if (firstInDept) {
                      setActiveCategoryId(firstInDept.id);
                      setActiveSubcategory('ALL');
                    }
                  }
                }}
                className={`px-gutter-sm py-1 rounded-full font-label text-label-md transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-light-primary text-light-on-primary'
                    : 'bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container'
                }`}
              >
                {dept === 'ALL' ? `All Departments (${categories.length})` : dept}
              </button>
            );
          })}
        </div>

        <div className="relative w-full xl:w-80 shrink-0">
          <span
            className="material-symbols-outlined text-body-md text-light-on-surface-variant absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          >
            search
          </span>
          <input
            type="search"
            value={hierarchySearch}
            onChange={(e) => setHierarchySearch(e.target.value)}
            placeholder="Search products, SKUs, categories..."
            aria-label="Search products, SKUs, categories, or subcategories"
            className="w-full pl-8 pr-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-body text-body-md"
          />
        </div>
      </div>

      {/* Unified 2-Pane Workspace: Left (Categories & All Catalog Tree) | Right (Subcategories Strip + Full Product Catalog) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-md items-start">
        {/* LEFT PANE (4 cols): All Products Catalog + Parent Categories Tree */}
        <div className="lg:col-span-4 bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-xs">
          <div className="flex items-center justify-between gap-2 pb-1">
            <h4 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
              Categories ({filteredCategories.length})
            </h4>
            <span className="font-mono text-mono-sm text-light-on-surface-variant">
              Image · Hide · Edit · Delete
            </span>
          </div>

          {/* All Products Catalog Selector */}
          <button
            type="button"
            onClick={() => {
              setActiveCategoryId('ALL');
              setActiveSubcategory('ALL');
              onSelectCategoryFilter?.('ALL');
            }}
            className={`w-full px-gutter-sm py-2.5 rounded border transition-colors flex items-center justify-between gap-2 cursor-pointer ${
              isAllProductsMode
                ? 'bg-light-primary text-light-on-primary border-light-primary'
                : 'bg-light-surface dark:bg-dark-surface-container-low border-light-outline-variant/80 dark:border-dark-outline-variant/80 text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container'
            }`}
          >
            <div className="flex items-center gap-gutter-sm min-w-0">
              <span className="material-symbols-outlined text-[20px] shrink-0" aria-hidden="true">
                grid_view
              </span>
              <div className="flex flex-col text-left min-w-0">
                <span className="font-title text-title-md truncate">All Products Catalog</span>
                <span
                  className={`font-mono text-[11px] truncate ${
                    isAllProductsMode
                      ? 'text-light-on-primary/85'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  Browse &amp; bulk-edit all store items
                </span>
              </div>
            </div>
            <span
              className={`px-2 py-0.5 rounded-full font-mono text-mono-sm tabular-nums shrink-0 ${
                isAllProductsMode
                  ? 'bg-white/20 text-white'
                  : 'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container'
              }`}
            >
              {products.length}
            </span>
          </button>

          <div className="max-h-[680px] overflow-y-auto flex flex-col gap-gutter-xs pr-1 pt-1">
            {filteredCategories.length === 0 && (
              <div className="p-gutter-md rounded border border-dashed border-light-outline-variant dark:border-dark-outline-variant text-center flex flex-col items-center gap-gutter-xs bg-light-surface dark:bg-dark-surface-container-low">
                <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {categories.length === 0
                    ? 'No categories yet. Create your first category to build your storefront.'
                    : 'No categories match the current filter.'}
                </p>
                {categories.length === 0 && (
                  <button
                    type="button"
                    onClick={() => setShowCreateForm(true)}
                    className="px-gutter-sm py-1 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md cursor-pointer"
                  >
                    + New Category
                  </button>
                )}
              </div>
            )}
            {filteredCategories.map((cat) => {
              const isSelected = !isAllProductsMode && activeCategory?.id === cat.id;
              const isEditing = editingCatId === cat.id;
              const productCount = countProductsInCategory(cat.name);

              if (isEditing) {
                return (
                  <form
                    key={cat.id}
                    onSubmit={handleSaveEditCategory}
                    aria-label={`Edit category form for ${cat.name}`}
                    className="p-gutter-md rounded border-2 border-light-primary bg-light-surface dark:bg-dark-surface-container-low flex flex-col gap-gutter-sm"
                  >
                    <div className="flex items-center justify-between border-b border-light-outline-variant/50 pb-1">
                      <span className="font-title text-title-sm text-light-primary dark:text-dark-primary truncate">
                        Edit: {cat.name}
                      </span>
                      <label className="inline-flex items-center gap-1.5 font-label text-label-md text-light-on-surface dark:text-dark-on-surface cursor-pointer shrink-0">
                        <input
                          type="checkbox"
                          checked={editCatActive}
                          onChange={(e) => setEditCatActive(e.target.checked)}
                          aria-label={`Storefront visibility for ${cat.name}`}
                          className="rounded border-light-outline-variant"
                        />
                        <span>Visible</span>
                      </label>
                    </div>

                    <div className="flex flex-col gap-gutter-xs">
                      <label className="flex flex-col gap-1">
                        <span className="font-label text-label-sm text-light-on-surface-variant">
                          Category Name *
                        </span>
                        <input
                          type="text"
                          required
                          value={editCatName}
                          onChange={(e) => {
                            setEditCatName(e.target.value);
                            if (editCatError) setEditCatError(null);
                          }}
                          aria-label={`Edit category name for ${cat.name}`}
                          className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-body text-body-md"
                        />
                      </label>

                      <div className="flex flex-col gap-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-label text-label-sm text-light-on-surface-variant">
                            Department
                          </span>
                          {departmentOptions.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditCatNewDeptMode((prev) => !prev);
                                setEditCatDept(editCatNewDeptMode ? departmentOptions[0] || '' : '');
                              }}
                              className="font-label text-label-sm text-light-primary dark:text-dark-primary cursor-pointer"
                            >
                              {editCatNewDeptMode ? 'Choose' : '+ New'}
                            </button>
                          )}
                        </div>
                        {editCatNewDeptMode || departmentOptions.length === 0 ? (
                          <input
                            type="text"
                            required
                            value={editCatDept}
                            onChange={(e) => setEditCatDept(e.target.value)}
                            placeholder="Type department name..."
                            aria-label={`Edit department for ${cat.name}`}
                            className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-label text-label-md"
                          />
                        ) : (
                          <select
                            value={editCatDept}
                            onChange={(e) => setEditCatDept(e.target.value)}
                            aria-label={`Edit department for ${cat.name}`}
                            className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-label text-label-md"
                          >
                            {departmentOptions.map((d) => (
                              <option key={d} value={d}>
                                {d}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>

                      <label className="flex flex-col gap-1">
                        <span className="font-label text-label-sm text-light-on-surface-variant">
                          Subcategories (comma-separated)
                        </span>
                        <input
                          type="text"
                          value={editCatSubs}
                          onChange={(e) => setEditCatSubs(e.target.value)}
                          aria-label={`Edit subcategories for ${cat.name}`}
                          className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-body text-body-md"
                        />
                      </label>

                      <div className="flex flex-col gap-1">
                        <span className="font-label text-label-sm text-light-on-surface-variant">
                          Category Image (URL or Upload)
                        </span>
                        <div className="flex items-center gap-1.5">
                          <div className="w-9 h-9 rounded overflow-hidden border border-light-outline-variant/50 shrink-0 bg-light-surface-container">
                            <ResilientImage
                              src={editCatImg || BANNER_PRODUCE_URL}
                              alt={editCatName || cat.name}
                              className="w-9 h-9 object-cover"
                              fallbackLabel={editCatName || cat.name}
                            />
                          </div>
                          <input
                            type="text"
                            value={editCatImg}
                            onChange={(e) => setEditCatImg(e.target.value)}
                            aria-label={`Edit image URL for ${cat.name}`}
                            className="flex-1 min-w-0 px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-mono text-mono-sm"
                          />
                          <label
                            title="Upload new category image"
                            className="px-2 py-1 rounded border border-light-outline-variant bg-light-surface dark:bg-dark-surface hover:bg-light-surface-container cursor-pointer shrink-0 inline-flex items-center gap-1 font-label text-label-sm"
                          >
                            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                              upload
                            </span>
                            <input
                              type="file"
                              accept="image/*"
                              className="sr-only"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) {
                                  readImageAsDataUrl(file, (url) => {
                                    setEditCatImg(url);
                                    showToast(`Loaded new image for ${cat.name}`);
                                  });
                                }
                              }}
                            />
                          </label>
                        </div>
                      </div>
                    </div>

                    {editCatError && (
                      <p
                        role="alert"
                        className="font-label text-label-md text-light-error bg-light-error-container/40 px-gutter-sm py-1 rounded"
                      >
                        {editCatError}
                      </p>
                    )}

                    <div className="flex items-center justify-end gap-gutter-xs pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCatId(null);
                          setEditCatError(null);
                        }}
                        className="px-gutter-sm py-1 rounded border border-light-outline-variant font-label text-label-md text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="px-gutter-md py-1 rounded bg-light-primary text-light-on-primary font-label text-label-md hover:opacity-90 cursor-pointer"
                      >
                        Save Changes
                      </button>
                    </div>
                  </form>
                );
              }

              return (
                <div
                  key={cat.id}
                  className={`p-gutter-sm rounded border transition-colors flex items-center justify-between gap-gutter-xs ${
                    isSelected
                      ? 'bg-light-secondary-container/70 dark:bg-dark-secondary-container/70 border-light-primary dark:border-dark-primary'
                      : 'bg-light-surface dark:bg-dark-surface-container-low border-light-outline-variant/60 hover:bg-light-surface-container'
                  }`}
                >
                  <div className="flex items-center gap-gutter-sm flex-1 min-w-0">
                    {/* Quick Image Upload directly on Category Thumbnail */}
                    <label
                      title={`Change image for ${cat.name}`}
                      className="relative group w-10 h-10 rounded overflow-hidden shrink-0 border border-light-outline-variant/40 bg-light-surface-container cursor-pointer"
                    >
                      <ResilientImage
                        src={cat.imageUrl || BANNER_PRODUCE_URL}
                        alt={cat.name}
                        className="w-10 h-10 object-cover"
                        fallbackLabel={cat.name}
                      />
                      <span className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                        <span className="material-symbols-outlined text-white text-[16px]" aria-hidden="true">
                          add_a_photo
                        </span>
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          readImageAsDataUrl(file, (dataUrl) => {
                            updateCategory(cat.id, { imageUrl: dataUrl });
                            showToast(`Updated image for "${cat.name}"`);
                          });
                        }}
                      />
                    </label>

                    <button
                      type="button"
                      onClick={() => {
                        setActiveCategoryId(cat.id);
                        setActiveSubcategory('ALL');
                        onSelectCategoryFilter?.(cat.name);
                      }}
                      className="flex flex-col min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface truncate">
                          {cat.name}
                        </span>
                        {!cat.active && (
                          <span className="px-1.5 py-0.5 rounded bg-warning-container text-on-warning-container font-mono text-[10px]">
                            Hidden
                          </span>
                        )}
                      </div>
                      <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums truncate">
                        {cat.subcategories.length} subcats · {productCount} items
                      </span>
                    </button>
                  </div>

                  {/* Hide, Change, Delete buttons */}
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      title={cat.active ? 'Hide category' : 'Show category'}
                      aria-label={`Toggle visibility for ${cat.name}`}
                      onClick={() => {
                        updateCategory(cat.id, { active: !cat.active });
                        showToast(
                          !cat.active
                            ? `Visible: ${cat.name} shown on storefront`
                            : `Hidden: ${cat.name} hidden from storefront`,
                        );
                      }}
                      className="p-1.5 rounded hover:bg-light-surface-container-high text-light-on-surface-variant cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        {cat.active ? 'visibility' : 'visibility_off'}
                      </span>
                    </button>
                    <button
                      type="button"
                      title={`Change ${cat.name}`}
                      aria-label={`Edit parent category ${cat.name}`}
                      onClick={() => handleBeginEditCategory(cat)}
                      className="p-1.5 rounded hover:bg-light-surface-container-high text-light-on-surface dark:text-dark-on-surface cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        edit
                      </span>
                    </button>
                    <button
                      type="button"
                      title={`Delete ${cat.name}`}
                      aria-label={`Delete parent category ${cat.name}`}
                      onClick={() => handleRequestDeleteCategory(cat)}
                      className="p-1.5 rounded hover:bg-light-error-container text-light-error cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        delete
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* RIGHT PANE (8 cols): Subcategories Strip + Full Product Catalog (Cards & Table Views) */}
        <div className="lg:col-span-8 flex flex-col gap-gutter-md min-w-0">
          {/* Subcategories Strip (when a specific category is selected) */}
          {activeCategory ? (
            <div className="bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-xs border-b border-light-outline-variant/50 pb-gutter-xs">
                <div className="flex items-center gap-2 min-w-0 flex-wrap">
                  <h4 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                    Subcategories — {activeCategory.name}
                  </h4>
                  <span className="font-mono text-mono-sm text-light-on-surface-variant">
                    ({activeCategory.department})
                  </span>
                </div>

                {/* Add Child Subcategory Form */}
                <form onSubmit={handleAddChildSubcategory} className="flex items-center gap-gutter-xs">
                  <input
                    type="text"
                    value={newSubInput}
                    onChange={(e) => setNewSubInput(e.target.value)}
                    placeholder="New subcategory..."
                    aria-label="Child Subcategory Name"
                    className="w-44 sm:w-52 px-gutter-sm py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-body text-body-md"
                  />
                  <button
                    type="submit"
                    className="px-gutter-sm py-1 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md shrink-0 cursor-pointer"
                  >
                    + Add Subcategory
                  </button>
                </form>
              </div>

              {/* Subcategory Pills with Rename & Delete */}
              <div className="flex flex-wrap items-center gap-gutter-xs">
                <button
                  type="button"
                  onClick={() => setActiveSubcategory('ALL')}
                  className={`px-gutter-sm py-1.5 rounded border flex items-center gap-1.5 font-label text-label-md transition-colors cursor-pointer ${
                    activeSubcategory === 'ALL'
                      ? 'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container border-light-primary dark:border-dark-primary'
                      : 'bg-light-surface dark:bg-dark-surface-container-low border-light-outline-variant/60 text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container'
                  }`}
                >
                  <span>All</span>
                  <span className="px-1.5 py-0.5 rounded bg-light-surface/80 dark:bg-dark-surface/80 font-mono text-mono-sm tabular-nums">
                    {countProductsInCategory(activeCategory.name)}
                  </span>
                </button>

                {activeCategory.subcategories.map((sub) => {
                  const isSubSelected = activeSubcategory === sub;
                  const isRenaming = renamingSubKey === sub;
                  const isConfirmingSubDelete = pendingDeleteSubKey === sub;
                  const subProdCount = countProductsInSubcategory(activeCategory.name, sub);

                  if (isRenaming) {
                    return (
                      <div
                        key={sub}
                        className="px-2 py-1 rounded border border-light-primary bg-light-surface dark:bg-dark-surface flex items-center gap-1"
                      >
                        <input
                          type="text"
                          value={renameSubInput}
                          onChange={(e) => setRenameSubInput(e.target.value)}
                          aria-label={`New name for subcategory ${sub}`}
                          className="w-32 px-2 py-0.5 rounded border border-light-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-body text-body-md"
                        />
                        <button
                          type="button"
                          onClick={() => handleConfirmRenameSubcategory(sub)}
                          className="px-2 py-0.5 rounded bg-light-primary text-light-on-primary font-label text-label-sm cursor-pointer"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setRenamingSubKey(null)}
                          className="px-1.5 py-0.5 rounded border border-light-outline-variant font-label text-label-sm cursor-pointer"
                        >
                          ✕
                        </button>
                      </div>
                    );
                  }

                  if (isConfirmingSubDelete) {
                    return (
                      <div
                        key={sub}
                        role="alertdialog"
                        aria-label={`Confirm delete subcategory ${sub}`}
                        className="px-2 py-1 rounded border border-light-error bg-light-error-container/30 flex items-center gap-1.5"
                      >
                        <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                          Delete &ldquo;{sub}&rdquo;?
                        </span>
                        <button
                          type="button"
                          onClick={() => setPendingDeleteSubKey(null)}
                          className="px-1.5 py-0.5 rounded border border-light-outline-variant bg-light-surface font-label text-label-sm cursor-pointer"
                        >
                          No
                        </button>
                        <button
                          type="button"
                          onClick={() => handleConfirmDeleteSubcategory(sub)}
                          className="px-1.5 py-0.5 rounded bg-light-error text-light-on-error font-label text-label-sm cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={sub}
                      className={`pl-gutter-sm pr-1 py-1 rounded border flex items-center gap-1 ${
                        isSubSelected
                          ? 'bg-light-secondary-container/70 dark:bg-dark-secondary-container/70 border-light-primary dark:border-dark-primary'
                          : 'bg-light-surface dark:bg-dark-surface-container-low border-light-outline-variant/60 dark:border-dark-outline-variant/60'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setActiveSubcategory(sub)}
                        className="flex items-center gap-1.5 text-left cursor-pointer"
                      >
                        <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                          {sub}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-light-surface-container dark:bg-dark-surface-container font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                          {subProdCount}
                        </span>
                      </button>

                      <button
                        type="button"
                        title={`Rename ${sub}`}
                        aria-label={`Edit subcategory ${sub}`}
                        onClick={() => {
                          setRenamingSubKey(sub);
                          setRenameSubInput(sub);
                        }}
                        className="p-0.5 rounded hover:bg-light-surface-container-high text-light-on-surface-variant cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                          edit
                        </span>
                      </button>
                      <button
                        type="button"
                        title={`Delete ${sub}`}
                        aria-label={`Remove subcategory ${sub}`}
                        onClick={() => setPendingDeleteSubKey(sub)}
                        className="p-0.5 rounded hover:bg-light-error-container text-light-error cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                          delete
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-md px-gutter-md py-gutter-sm flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className="material-symbols-outlined text-light-primary dark:text-dark-primary text-title-md"
                  aria-hidden="true"
                >
                  storefront
                </span>
                <span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                  Viewing <strong>All Products Catalog</strong>
                  {departmentFilter !== 'ALL' ? ` in ${departmentFilter}` : ''} — select any category on the left to manage its subcategories.
                </span>
              </div>
            </div>
          )}

          {/* Product Catalog Workspace */}
          <div className="bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm">
            {/* Product Catalog Header & Toolbar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm border-b border-light-outline-variant/50 pb-gutter-sm">
              <div className="min-w-0">
                <h4 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                  Product Catalog ({catalogProducts.length})
                </h4>
                <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary truncate block">
                  {activeCategory
                    ? `${activeCategory.name}${
                        activeSubcategory !== 'ALL'
                          ? ` › ${activeSubcategory}`
                          : ' › All Subcategories'
                      }`
                    : departmentFilter === 'ALL'
                      ? categories.length === 0
                        ? 'No Categories Created Yet'
                        : `All ${categories.length} Storefront ${categories.length === 1 ? 'Category' : 'Categories'}`
                      : `${departmentFilter} Categories`}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-gutter-xs shrink-0">
                {/* Cards / Table View Toggle */}
                <div
                  role="group"
                  aria-label="Product catalog layout view"
                  className="inline-flex rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface p-0.5"
                >
                  <button
                    type="button"
                    onClick={() => setViewMode('cards')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded font-label text-label-sm transition-colors cursor-pointer ${
                      viewMode === 'cards'
                        ? 'bg-light-primary text-light-on-primary'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                      view_agenda
                    </span>
                    <span>Cards</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('table')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded font-label text-label-sm transition-colors cursor-pointer ${
                      viewMode === 'table'
                        ? 'bg-light-primary text-light-on-primary'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                      table_rows
                    </span>
                    <span>Table</span>
                  </button>
                </div>

                {dirtyProductsList.length > 0 && (
                  <button
                    type="button"
                    onClick={handleSaveAllDirtyDrafts}
                    className="inline-flex items-center gap-1 px-gutter-sm py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md hover:opacity-90 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      save
                    </span>
                    <span>Save All Changes ({dirtyProductsList.length})</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={openQuickAddForm}
                  className="inline-flex items-center gap-1 px-gutter-sm py-1.5 rounded bg-light-primary-container text-light-on-primary-container font-label text-label-md hover:opacity-90 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    {showQuickAddProduct ? 'close' : 'add'}
                  </span>
                  <span>{showQuickAddProduct ? 'Close' : '+ Quick Product'}</span>
                </button>
              </div>
            </div>

            {/* Catalog Status Filter Pills */}
            <div className="flex flex-wrap items-center justify-between gap-gutter-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'ALL', label: `All Items (${products.length})` },
                    { id: 'VISIBLE', label: `Visible (${visibleCount})` },
                    { id: 'HIDDEN', label: `Hidden (${hiddenCount})` },
                    { id: 'LOW_STOCK', label: `Low Stock (${lowStockCount})` },
                  ] as const
                ).map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setStatusFilter(pill.id)}
                    className={`px-2.5 py-1 rounded-full font-label text-label-sm transition-colors cursor-pointer ${
                      statusFilter === pill.id
                        ? 'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container border border-light-primary/40'
                        : 'bg-light-surface dark:bg-dark-surface-container-low text-light-on-surface-variant dark:text-dark-on-surface-variant border border-light-outline-variant/50 hover:bg-light-surface-container'
                    }`}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>

              {catalogProducts.length > PAGE_SIZE && (
                <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                  Showing {(safePage - 1) * PAGE_SIZE + 1}–
                  {Math.min(safePage * PAGE_SIZE, catalogProducts.length)} of {catalogProducts.length}
                </span>
              )}
            </div>

            {/* Collapsible Quick-Add Product Form */}
            {showQuickAddProduct && (
              <form
                onSubmit={handleQuickAddProduct}
                className="p-gutter-sm rounded border border-light-primary dark:border-dark-primary bg-light-surface dark:bg-dark-surface-container-low flex flex-col gap-gutter-xs"
              >
                <div className="font-label text-label-md text-light-primary dark:text-dark-primary">
                  Quick Add Product{' '}
                  {activeCategory
                    ? `in ${activeCategory.name} › ${
                        activeSubcategory !== 'ALL'
                          ? activeSubcategory
                          : activeCategory.subcategories[0] || 'General'
                      }`
                    : 'to Catalog'}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-gutter-xs">
                  {!activeCategory && (
                    <>
                      {categories.length > 0 ? (
                        <>
                          <select
                            value={quickProdCategory}
                            onChange={(e) => {
                              const nextCat = e.target.value;
                              setQuickProdCategory(nextCat);
                              const matched = categories.find((c) => c.name === nextCat);
                              setQuickProdSubcategory(matched?.subcategories[0] || 'General');
                            }}
                            aria-label="Quick Product Category"
                            className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-body text-body-md"
                          >
                            {categories.map((c) => (
                              <option key={c.id} value={c.name}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                          <select
                            value={quickProdSubcategory}
                            onChange={(e) => setQuickProdSubcategory(e.target.value)}
                            aria-label="Quick Product Subcategory"
                            className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-body text-body-md"
                          >
                            {(quickProdCategoryMeta?.subcategories || ['General']).map((sub) => (
                              <option key={sub} value={sub}>
                                {sub}
                              </option>
                            ))}
                          </select>
                        </>
                      ) : (
                        <>
                          <input
                            type="text"
                            required
                            value={quickProdCategory}
                            onChange={(e) => setQuickProdCategory(e.target.value)}
                            placeholder="Category Name (auto-created) *"
                            aria-label="Quick Product Category"
                            className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-body text-body-md"
                          />
                          <input
                            type="text"
                            value={quickProdSubcategory}
                            onChange={(e) => setQuickProdSubcategory(e.target.value)}
                            placeholder="Subcategory (e.g. Fresh)"
                            aria-label="Quick Product Subcategory"
                            className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-body text-body-md"
                          />
                        </>
                      )}
                    </>
                  )}
                  <input
                    type="text"
                    required
                    value={quickProdName}
                    onChange={(e) => setQuickProdName(e.target.value)}
                    placeholder="Product Name *"
                    aria-label="Quick Product Name"
                    className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-body text-body-md"
                  />
                  <input
                    type="text"
                    value={quickProdSku}
                    onChange={(e) => setQuickProdSku(e.target.value)}
                    placeholder="SKU (auto if blank)"
                    aria-label="Quick Product SKU"
                    className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-mono text-mono-sm"
                  />
                  <input
                    type="text"
                    required
                    value={quickProdPrice}
                    onChange={(e) => setQuickProdPrice(e.target.value)}
                    placeholder="Price (e.g., QAR 19.00)"
                    aria-label="Quick Product Base Price"
                    className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-mono text-mono-sm"
                  />
                  <input
                    type="text"
                    value={quickProdOldPrice}
                    onChange={(e) => setQuickProdOldPrice(e.target.value)}
                    placeholder="Old Price (optional)"
                    aria-label="Quick Product Old Price"
                    className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-mono text-mono-sm"
                  />
                  <input
                    type="number"
                    min={0}
                    value={quickProdStock}
                    onChange={(e) => setQuickProdStock(Number(e.target.value))}
                    placeholder="Stock"
                    aria-label="Quick Product Stock"
                    className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-mono text-mono-sm"
                  />
                  <input
                    type="text"
                    value={quickProdVariants}
                    onChange={(e) => setQuickProdVariants(e.target.value)}
                    placeholder="Variants (500g, 1 kg)"
                    aria-label="Quick Product Variants"
                    className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-mono text-mono-sm"
                  />
                  <div className="sm:col-span-2 md:col-span-3 flex items-center gap-1">
                    <input
                      type="text"
                      value={quickProdImg}
                      onChange={(e) => setQuickProdImg(e.target.value)}
                      placeholder="Product Image URL (or upload)..."
                      aria-label="Quick Product Image URL"
                      className="flex-1 min-w-0 px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-mono text-mono-sm"
                    />
                    <label
                      title="Upload product image"
                      className="px-2 py-1 rounded border border-light-outline-variant bg-light-surface dark:bg-dark-surface cursor-pointer hover:bg-light-surface-container shrink-0"
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        upload
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            readImageAsDataUrl(file, (url) => setQuickProdImg(url));
                          }
                        }}
                      />
                    </label>
                  </div>
                </div>
                <div className="flex justify-end gap-gutter-xs pt-1">
                  <button
                    type="submit"
                    className="px-gutter-md py-1 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md cursor-pointer"
                  >
                    Save Product
                  </button>
                </div>
              </form>
            )}

            {/* Empty State */}
            {catalogProducts.length === 0 ? (
              <div className="p-gutter-lg rounded border border-dashed border-light-outline-variant dark:border-dark-outline-variant text-center flex flex-col items-center gap-gutter-sm">
                <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {hierarchySearch.trim()
                    ? `No products matching "${hierarchySearch.trim()}" in this view.`
                    : products.length === 0
                      ? 'Your product catalog is empty. Add your first product or create categories on the left.'
                      : 'No products match the current category or status filter.'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-gutter-xs">
                  {hierarchySearch.trim() && !isAllProductsMode && globalSearchMatchesCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveCategoryId('ALL');
                        setActiveSubcategory('ALL');
                        setStatusFilter('ALL');
                      }}
                      className="px-gutter-md py-1.5 rounded bg-light-secondary-container text-light-on-secondary-container font-label text-label-md cursor-pointer"
                    >
                      Search All Categories ({globalSearchMatchesCount} match
                      {globalSearchMatchesCount === 1 ? '' : 'es'})
                    </button>
                  )}
                  {(statusFilter !== 'ALL' || hierarchySearch.trim()) && (
                    <button
                      type="button"
                      onClick={() => {
                        setStatusFilter('ALL');
                        setHierarchySearch('');
                        setActiveSubcategory('ALL');
                      }}
                      className="px-gutter-md py-1.5 rounded border border-light-outline-variant bg-light-surface font-label text-label-md cursor-pointer"
                    >
                      Reset Filters
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowQuickAddProduct(true)}
                    className="px-gutter-md py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md cursor-pointer"
                  >
                    + Add Product Here
                  </button>
                </div>
              </div>
            ) : viewMode === 'cards' ? (
              /* CATALOG CARDS VIEW (2-Column Responsive Grid) */
              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm">
                {paginatedProducts.map((product) => {
                  const draft = getProductDraft(product);
                  const isVisible = product.available !== false && product.stock > 0;
                  const isConfirmingDelete = pendingDeleteProdId === product.id;
                  const isDirty = isProductDraftDirty(product);

                  return (
                    <div
                      key={product.id}
                      className={`p-gutter-sm rounded border bg-light-surface dark:bg-dark-surface-container-low flex flex-col justify-between gap-gutter-xs ${
                        isVisible
                          ? 'border-light-outline-variant/80 dark:border-dark-outline-variant/80'
                          : 'border-warning/60 opacity-85'
                      }`}
                    >
                      {/* Top Row: Thumbnail (click to upload) + Name/Category/Variants + Hide Toggle */}
                      <div className="flex items-start justify-between gap-gutter-sm">
                        <div className="flex items-center gap-gutter-sm min-w-0">
                          <label
                            title={`Change image for ${product.name}`}
                            className="relative group w-14 h-14 rounded overflow-hidden shrink-0 border border-light-outline-variant/40 bg-light-surface-container cursor-pointer"
                          >
                            <ResilientImage
                              src={draft.imageUrl || product.imageUrl || BANNER_PRODUCE_URL}
                              alt={product.name}
                              className="w-14 h-14 object-cover"
                              fallbackLabel={product.name}
                            />
                            <span className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                              <span className="material-symbols-outlined text-white text-[16px]" aria-hidden="true">
                                add_a_photo
                              </span>
                            </span>
                            <input
                              type="file"
                              accept="image/*"
                              className="sr-only"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) handleUploadProductImage(product, file);
                              }}
                            />
                          </label>
                          <div className="flex flex-col min-w-0">
                            <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface truncate">
                              {product.name}
                            </span>
                            <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                              {product.sku} · {product.category} › {product.subcategory || 'General'}
                            </span>
                            <div className="flex flex-wrap items-center gap-1 mt-0.5">
                              {product.variants.slice(0, 3).map((v) => (
                                <span
                                  key={v}
                                  className="px-1.5 py-0.5 rounded bg-light-surface-container dark:bg-dark-surface-container font-mono text-[10px] text-light-on-surface-variant"
                                >
                                  {v}
                                </span>
                              ))}
                              {product.badge && (
                                <span className="px-1.5 py-0.5 rounded bg-light-primary-container text-light-on-primary-container font-mono text-[10px] font-semibold">
                                  {product.badge}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleToggleProductVisibility(product)}
                          aria-label={`Toggle visibility for ${product.name}`}
                          className={`px-2 py-1 rounded-full font-label text-label-sm inline-flex items-center gap-1 shrink-0 transition-colors cursor-pointer ${
                            isVisible
                              ? 'bg-success-container text-on-success-container'
                              : 'bg-warning-container text-on-warning-container'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                            {isVisible ? 'visibility' : 'visibility_off'}
                          </span>
                          <span>{isVisible ? 'Visible' : 'Hidden'}</span>
                        </button>
                      </div>

                      {/* Inline Price, Old Price & Stock Inputs */}
                      <div className="grid grid-cols-3 gap-gutter-xs pt-1 items-end">
                        <label className="flex flex-col gap-0.5">
                          <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                            Price
                          </span>
                          <input
                            type="text"
                            value={draft.basePrice}
                            aria-label={`Price for ${product.name}`}
                            onChange={(e) =>
                              handleProductDraftChange(product, 'basePrice', e.target.value)
                            }
                            onBlur={() => handleAutoCommitOnBlur(product)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleSaveProductChanges(product);
                              }
                            }}
                            className="px-2 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-mono text-mono-sm tabular-nums"
                          />
                        </label>

                        <label className="flex flex-col gap-0.5">
                          <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                            Old Price
                          </span>
                          <input
                            type="text"
                            value={draft.oldPrice}
                            placeholder="Optional"
                            aria-label={`Old price for ${product.name}`}
                            onChange={(e) =>
                              handleProductDraftChange(product, 'oldPrice', e.target.value)
                            }
                            onBlur={() => handleAutoCommitOnBlur(product)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleSaveProductChanges(product);
                              }
                            }}
                            className="px-2 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-mono text-mono-sm tabular-nums"
                          />
                        </label>

                        <label className="flex flex-col gap-0.5">
                          <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                            Stock
                          </span>
                          <input
                            type="number"
                            min={0}
                            value={draft.stock}
                            aria-label={`Stock count for ${product.name}`}
                            onChange={(e) =>
                              handleProductDraftChange(product, 'stock', Number(e.target.value))
                            }
                            onBlur={() => handleAutoCommitOnBlur(product)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleSaveProductChanges(product);
                              }
                            }}
                            className="px-2 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-mono text-mono-sm tabular-nums"
                          />
                        </label>
                      </div>

                      {/* Inline Image URL + Upload Input */}
                      <div className="flex items-center gap-1">
                        <input
                          type="text"
                          value={draft.imageUrl}
                          placeholder="Product image URL..."
                          aria-label={`Image URL for ${product.name}`}
                          onChange={(e) =>
                            handleProductDraftChange(product, 'imageUrl', e.target.value)
                          }
                          onBlur={() => handleAutoCommitOnBlur(product)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleSaveProductChanges(product);
                            }
                          }}
                          className="flex-1 min-w-0 px-2 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-mono text-[11px]"
                        />
                        <label
                          title={`Upload photo for ${product.name}`}
                          className="px-2 py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface hover:bg-light-surface-container cursor-pointer shrink-0 inline-flex items-center gap-1 font-label text-label-sm"
                        >
                          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                            upload
                          </span>
                          <span>Image</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="sr-only"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) handleUploadProductImage(product, file);
                            }}
                          />
                        </label>
                      </div>

                      {/* Product Action Footer: Change / Delete / Save Price & Image */}
                      <div className="flex flex-wrap items-center justify-between gap-gutter-xs pt-1 border-t border-light-outline-variant/40 dark:border-dark-outline-variant/40">
                        <div className="flex items-center gap-gutter-xs">
                          {onEditProduct && (
                            <button
                              type="button"
                              onClick={() => handleEditProductWithDraft(product)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                edit
                              </span>
                              <span>Change</span>
                            </button>
                          )}

                          {isConfirmingDelete ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  deleteProduct(product.id);
                                  setPendingDeleteProdId(null);
                                  showToast(`Deleted "${product.name}"`);
                                }}
                                className="px-2 py-1 rounded bg-light-error text-light-on-error font-label text-label-sm cursor-pointer"
                              >
                                Confirm Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setPendingDeleteProdId(null)}
                                className="px-2 py-1 rounded border border-light-outline-variant font-label text-label-sm cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setPendingDeleteProdId(product.id)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-light-error/40 text-light-error dark:text-dark-error font-label text-label-sm hover:bg-light-error-container/40 cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                delete
                              </span>
                              <span>Delete</span>
                            </button>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => handleSaveProductChanges(product)}
                          className={`px-gutter-sm py-1 rounded font-label text-label-sm cursor-pointer transition-all ${
                            isDirty
                              ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary ring-2 ring-light-primary/30'
                              : 'bg-light-primary/90 dark:bg-dark-primary/90 text-light-on-primary dark:text-dark-on-primary hover:opacity-100'
                          }`}
                        >
                          {isDirty ? 'Save Changes *' : 'Save Price & Image'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              /* CATALOG TABLE VIEW (Bulk-Editing Spreadsheet Table) */
              <div className="overflow-x-auto rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface-container-low">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-light-surface-container dark:bg-dark-surface-container border-b border-light-outline-variant dark:border-dark-outline-variant">
                    <tr>
                      <th scope="col" className="px-3 py-2 font-label text-label-sm text-light-on-surface-variant">
                        Product &amp; Image
                      </th>
                      <th scope="col" className="px-3 py-2 font-label text-label-sm text-light-on-surface-variant">
                        Category / Subcat
                      </th>
                      <th scope="col" className="px-3 py-2 font-label text-label-sm text-light-on-surface-variant">
                        Price
                      </th>
                      <th scope="col" className="px-3 py-2 font-label text-label-sm text-light-on-surface-variant">
                        Old Price
                      </th>
                      <th scope="col" className="px-3 py-2 font-label text-label-sm text-light-on-surface-variant">
                        Stock
                      </th>
                      <th scope="col" className="px-3 py-2 font-label text-label-sm text-light-on-surface-variant">
                        Storefront
                      </th>
                      <th scope="col" className="px-3 py-2 text-right font-label text-label-sm text-light-on-surface-variant">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant/60 dark:divide-dark-outline-variant/60">
                    {paginatedProducts.map((product) => {
                      const draft = getProductDraft(product);
                      const isVisible = product.available !== false && product.stock > 0;
                      const isConfirmingDelete = pendingDeleteProdId === product.id;
                      const isDirty = isProductDraftDirty(product);

                      return (
                        <tr
                          key={product.id}
                          className={`hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container ${
                            !isVisible ? 'opacity-80' : ''
                          }`}
                        >
                          <td className="px-3 py-2">
                            <div className="flex items-center gap-2 min-w-[180px]">
                              <label
                                title={`Change image for ${product.name}`}
                                className="relative group w-10 h-10 rounded overflow-hidden shrink-0 border border-light-outline-variant/40 bg-light-surface-container cursor-pointer"
                              >
                                <ResilientImage
                                  src={draft.imageUrl || product.imageUrl || BANNER_PRODUCE_URL}
                                  alt={product.name}
                                  className="w-10 h-10 object-cover"
                                  fallbackLabel={product.name}
                                />
                                <span className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                                  <span className="material-symbols-outlined text-white text-[14px]" aria-hidden="true">
                                    add_a_photo
                                  </span>
                                </span>
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="sr-only"
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    if (file) handleUploadProductImage(product, file);
                                  }}
                                />
                              </label>
                              <div className="flex flex-col min-w-0">
                                <span className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface truncate max-w-[180px]">
                                  {product.name}
                                </span>
                                <span className="font-mono text-[11px] text-light-on-surface-variant truncate">
                                  {product.sku} · {product.variants[0] || 'Standard'}
                                </span>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-2">
                            <div className="flex flex-col min-w-[130px]">
                              <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface truncate max-w-[150px]">
                                {product.category}
                              </span>
                              <span className="font-mono text-[11px] text-light-primary dark:text-dark-primary truncate max-w-[150px]">
                                › {product.subcategory || 'General'}
                              </span>
                            </div>
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={draft.basePrice}
                              aria-label={`Table price for ${product.name}`}
                              onChange={(e) =>
                                handleProductDraftChange(product, 'basePrice', e.target.value)
                              }
                              onBlur={() => handleAutoCommitOnBlur(product)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleSaveProductChanges(product);
                                }
                              }}
                              className="w-24 px-2 py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface font-mono text-mono-sm tabular-nums"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={draft.oldPrice}
                              placeholder="—"
                              aria-label={`Table old price for ${product.name}`}
                              onChange={(e) =>
                                handleProductDraftChange(product, 'oldPrice', e.target.value)
                              }
                              onBlur={() => handleAutoCommitOnBlur(product)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleSaveProductChanges(product);
                                }
                              }}
                              className="w-24 px-2 py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface font-mono text-mono-sm tabular-nums"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="number"
                              min={0}
                              value={draft.stock}
                              aria-label={`Table stock for ${product.name}`}
                              onChange={(e) =>
                                handleProductDraftChange(product, 'stock', Number(e.target.value))
                              }
                              onBlur={() => handleAutoCommitOnBlur(product)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleSaveProductChanges(product);
                                }
                              }}
                              className="w-16 px-2 py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface font-mono text-mono-sm tabular-nums"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <button
                              type="button"
                              onClick={() => handleToggleProductVisibility(product)}
                              aria-label={`Toggle table visibility for ${product.name}`}
                              className={`px-2 py-0.5 rounded-full font-label text-label-sm inline-flex items-center gap-1 cursor-pointer ${
                                isVisible
                                  ? 'bg-success-container text-on-success-container'
                                  : 'bg-warning-container text-on-warning-container'
                              }`}
                            >
                              <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                                {isVisible ? 'visibility' : 'visibility_off'}
                              </span>
                              <span>{isVisible ? 'Visible' : 'Hidden'}</span>
                            </button>
                          </td>
                          <td className="px-3 py-2 text-right">
                            <div className="inline-flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => handleSaveProductChanges(product)}
                                className={`px-2 py-1 rounded font-label text-label-sm cursor-pointer ${
                                  isDirty
                                    ? 'bg-light-primary text-light-on-primary'
                                    : 'border border-light-primary/40 text-light-primary hover:bg-light-primary/10'
                                }`}
                              >
                                Save
                              </button>
                              {onEditProduct && (
                                <button
                                  type="button"
                                  title={`Change ${product.name}`}
                                  onClick={() => handleEditProductWithDraft(product)}
                                  className="p-1 rounded border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container cursor-pointer"
                                >
                                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                    edit
                                  </span>
                                </button>
                              )}
                              {isConfirmingDelete ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      deleteProduct(product.id);
                                      setPendingDeleteProdId(null);
                                      showToast(`Deleted "${product.name}"`);
                                    }}
                                    className="px-1.5 py-1 rounded bg-light-error text-light-on-error font-label text-[11px] cursor-pointer"
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setPendingDeleteProdId(null)}
                                    className="px-1.5 py-1 rounded border border-light-outline-variant font-label text-[11px] cursor-pointer"
                                  >
                                    ✕
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  title={`Delete ${product.name}`}
                                  onClick={() => setPendingDeleteProdId(product.id)}
                                  className="p-1 rounded border border-light-error/40 text-light-error hover:bg-light-error-container/40 cursor-pointer"
                                >
                                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                    delete
                                  </span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination Footer when items exceed PAGE_SIZE */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between gap-2 pt-gutter-xs border-t border-light-outline-variant/50">
                <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                  Page {safePage} of {totalPages}
                </span>
                <div className="flex items-center gap-gutter-xs">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface dark:bg-dark-surface font-label text-label-sm disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface dark:bg-dark-surface font-label text-label-sm disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Category Deletion Confirmation Prompt Dialog */}
      {pendingDeleteCategory && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-delete-category-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-gutter-md"
        >
          <div className="w-full max-w-md rounded-md bg-light-surface dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg shadow-xl flex flex-col gap-gutter-md">
            <div className="flex items-start gap-gutter-sm">
              <div className="w-10 h-10 rounded-full bg-light-error-container text-light-on-error-container flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  warning
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <h4
                  id="confirm-delete-category-title"
                  className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface"
                >
                  Confirm Delete Category
                </h4>
                <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Are you sure you want to delete{' '}
                  <strong className="text-light-on-surface dark:text-dark-on-surface">
                    &ldquo;{pendingDeleteCategory.name}&rdquo;
                  </strong>{' '}
                  ({pendingDeleteCategory.subcategories.length} subcategories)? This action will remove the category from your catalog hierarchy.
                </p>
              </div>
            </div>

            {pendingDeleteProductCount > 0 && remainingCategoriesForReassign.length > 0 && (
              <div className="p-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface border border-light-outline-variant/60 flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  {pendingDeleteProductCount} product(s) are currently assigned to &ldquo;
                  {pendingDeleteCategory.name}&rdquo;
                </span>
                <label className="flex flex-col gap-1">
                  <span className="font-mono text-mono-sm text-light-on-surface-variant">
                    Reassign linked products to:
                  </span>
                  <select
                    value={reassignTargetCategory}
                    onChange={(e) => setReassignTargetCategory(e.target.value)}
                    aria-label="Reassign linked products to category"
                    className="px-gutter-sm py-1.5 rounded border border-light-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-body text-body-md"
                  >
                    {remainingCategoriesForReassign.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name} ({c.department})
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}

            <div className="flex items-center justify-end gap-gutter-sm pt-1">
              <button
                type="button"
                onClick={() => setPendingDeleteCategory(null)}
                aria-label="Cancel category deletion"
                className="px-gutter-md py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface font-label text-label-lg text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteCategory}
                aria-label={`Confirm delete category ${pendingDeleteCategory.name}`}
                className="px-gutter-md py-2 rounded bg-light-error text-light-on-error font-label text-label-lg hover:opacity-90 cursor-pointer"
              >
                Confirm Delete Category
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
