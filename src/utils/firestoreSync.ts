import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type {
  CatalogCategory,
  CatalogDepartment,
  Coupon,
  Order,
  OrderStatus,
  PlatformUser,
  Product,
  ShippingMethod,
  SlideBanner,
  StoreBranding,
  SystemSettingsState,
  Tenant,
} from '../types';
import {
  buildBannerCreatePayload,
  buildBannerUpdateFields,
  buildCategoryCreatePayload,
  buildCategoryUpdateFields,
  buildCouponCreatePayload,
  buildCouponUpdateFields,
  buildDepartmentCreatePayload,
  buildDepartmentUpdateFields,
  buildDomainBindingPayload,
  buildOrderCreatePayload,
  buildPlatformUserPayload,
  buildProductCreatePayload,
  buildProductUpdateFields,
  buildShippingMethodCreatePayload,
  buildShippingMethodUpdateFields,
  buildStoreCreatePayload,
  buildStoreUpdateFields,
  buildSystemSettingsPayload,
  buildTenantCreatePayload,
  buildTenantUpdateFields,
  sanitizeDocId,
  toDomainBindingKey,
} from './firestorePayloads';
import { cleanDomainForEnv } from './freshStoreConfig';

const BOOTSTRAP_ADMIN_EMAIL = 'murshid.lk@gmail.com';
let cachedAdminCheck: { uid: string; isAdmin: boolean } | null = null;

export function isFirebaseVerifiedSession(): boolean {
  return Boolean(auth.currentUser && auth.currentUser.emailVerified);
}

export function isFirebaseBootstrappedAdmin(): boolean {
  return Boolean(
    isFirebaseVerifiedSession() &&
      auth.currentUser?.email?.trim().toLowerCase() === BOOTSTRAP_ADMIN_EMAIL,
  );
}

export async function isCurrentUserAdminInFirestore(): Promise<boolean> {
  if (!isFirebaseVerifiedSession() || !auth.currentUser) return false;
  if (isFirebaseBootstrappedAdmin()) return true;
  const uid = auth.currentUser.uid;
  if (cachedAdminCheck && cachedAdminCheck.uid === uid) {
    return cachedAdminCheck.isAdmin;
  }
  try {
    const adminSnap = await getDoc(doc(db, 'admins', uid));
    const isAdmin = adminSnap.exists();
    cachedAdminCheck = { uid, isAdmin };
    return isAdmin;
  } catch {
    return false;
  }
}

export async function canCurrentUserWriteStoreInFirestore(
  rawStoreId: string,
): Promise<{ canWrite: boolean; ownerUid?: string }> {
  if (!isFirebaseVerifiedSession() || !auth.currentUser) {
    return { canWrite: false };
  }
  const storeId = sanitizeDocId(rawStoreId, 'store');
  const uid = auth.currentUser.uid;
  const isAdmin = await isCurrentUserAdminInFirestore();
  if (isAdmin) {
    return { canWrite: true, ownerUid: uid };
  }
  try {
    const snap = await getDoc(doc(db, 'stores', storeId));
    if (!snap.exists()) {
      return { canWrite: true, ownerUid: uid };
    }
    const existingOwner = String((snap.data() as { ownerUid?: string }).ownerUid || '');
    return {
      canWrite: existingOwner === uid,
      ownerUid: existingOwner || undefined,
    };
  } catch {
    return { canWrite: false };
  }
}

export async function resolveStoreIdByDomainFromFirestore(
  domain: string,
): Promise<{ storeId: string; storeName: string; customDomain: string } | null> {
  const cleaned = cleanDomainForEnv(domain);
  if (!cleaned || cleaned === '—') return null;
  const domainKey = toDomainBindingKey(cleaned);
  const path = `domainBindings/${domainKey}`;
  try {
    const snap = await getDoc(doc(db, 'domainBindings', domainKey));
    if (!snap.exists()) return null;
    const data = snap.data() as {
      storeId?: string;
      storeName?: string;
      customDomain?: string;
      isPublic?: boolean;
    };
    if (!data.storeId || data.isPublic === false) return null;
    return {
      storeId: data.storeId,
      storeName: data.storeName || data.storeId,
      customDomain: data.customDomain || cleaned,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export interface StorePublicSubscriptions {
  onStoreBranding: (data: {
    branding: Partial<StoreBranding>;
    ownerUid?: string;
    isCustomStore?: boolean;
  }) => void;
  onDepartments: (items: CatalogDepartment[]) => void;
  onCategories: (items: CatalogCategory[]) => void;
  onProducts: (items: Product[]) => void;
  onBanners: (items: SlideBanner[]) => void;
  onCoupons: (items: Coupon[]) => void;
  onShippingMethods: (items: ShippingMethod[]) => void;
}

function mapStoreDocToBranding(d: Record<string, unknown>): {
  ownerUid?: string;
  isCustomStore?: boolean;
  branding: Partial<StoreBranding>;
} {
  return {
    ownerUid: typeof d.ownerUid === 'string' ? d.ownerUid : undefined,
    isCustomStore: typeof d.isCustomStore === 'boolean' ? d.isCustomStore : undefined,
    branding: {
      storeName: String(d.storeName || ''),
      tagline: typeof d.tagline === 'string' ? d.tagline : '',
      customDomain: typeof d.customDomain === 'string' ? d.customDomain : '',
      customDomainStatus:
        d.customDomainStatus === 'CONNECTED' ||
        d.customDomainStatus === 'PENDING_DNS' ||
        d.customDomainStatus === 'NOT_CONFIGURED'
          ? d.customDomainStatus
          : undefined,
      primaryColorLight: typeof d.primaryColorLight === 'string' ? d.primaryColorLight : undefined,
      primaryColorDark: typeof d.primaryColorDark === 'string' ? d.primaryColorDark : undefined,
      accentColor: typeof d.accentColor === 'string' ? d.accentColor : undefined,
      lightLogoUrl: typeof d.lightLogoUrl === 'string' ? d.lightLogoUrl : '',
      darkLogoUrl: typeof d.darkLogoUrl === 'string' ? d.darkLogoUrl : '',
      faviconUrl: typeof d.faviconUrl === 'string' ? d.faviconUrl : '/icon.svg',
      appIconUrl: typeof d.appIconUrl === 'string' ? d.appIconUrl : '/pwa-512x512.png',
      whatsappNumber: typeof d.whatsappNumber === 'string' ? d.whatsappNumber : '',
      supportPhone: typeof d.supportPhone === 'string' ? d.supportPhone : '',
      secondaryPhone: typeof d.secondaryPhone === 'string' ? d.secondaryPhone : '',
      storeEmail: typeof d.storeEmail === 'string' ? d.storeEmail : '',
      storeAddress: typeof d.storeAddress === 'string' ? d.storeAddress : '',
      openingHours: typeof d.openingHours === 'string' ? d.openingHours : '',
      currencyCode: typeof d.currencyCode === 'string' ? d.currencyCode : 'QAR',
      instagramUrl: typeof d.instagramUrl === 'string' ? d.instagramUrl : '',
      freeDeliveryThreshold:
        typeof d.freeDeliveryThreshold === 'string' ? d.freeDeliveryThreshold : '',
      orderTemplate: typeof d.orderTemplate === 'string' ? d.orderTemplate : undefined,
    },
  };
}

function mapDepartmentDoc(d: Record<string, unknown>, id: string): CatalogDepartment {
  return {
    id,
    title: String(d.title || 'General'),
    subtitle: String(d.subtitle || ''),
    badge: String(d.badge || ''),
  };
}

function mapCategoryDoc(d: Record<string, unknown>, id: string): CatalogCategory {
  return {
    id,
    name: String(d.name || ''),
    department: String(d.department || 'General'),
    imageUrl: String(d.imageUrl || ''),
    subcategories: Array.isArray(d.subcategories) ? d.subcategories.map(String) : [],
    active: d.active !== false,
  };
}

function mapProductDoc(d: Record<string, unknown>, id: string): Product {
  return {
    id,
    name: String(d.name || ''),
    sku: String(d.sku || ''),
    category: String(d.category || ''),
    subcategory: typeof d.subcategory === 'string' ? d.subcategory : undefined,
    variants: Array.isArray(d.variants) ? d.variants.map(String) : [],
    basePrice: String(d.basePrice || ''),
    oldPrice: typeof d.oldPrice === 'string' && d.oldPrice ? d.oldPrice : undefined,
    badge: typeof d.badge === 'string' && d.badge ? d.badge : undefined,
    stock: typeof d.stock === 'number' ? d.stock : 0,
    available: typeof d.available === 'boolean' ? d.available : true,
    description: String(d.description || ''),
    origin: typeof d.origin === 'string' && d.origin ? d.origin : undefined,
    nutritionNote:
      typeof d.nutritionNote === 'string' && d.nutritionNote ? d.nutritionNote : undefined,
    imageUrl: typeof d.imageUrl === 'string' && d.imageUrl ? d.imageUrl : undefined,
  };
}

function mapBannerDoc(d: Record<string, unknown>, id: string): SlideBanner {
  return {
    id,
    title: String(d.title || ''),
    tag: String(d.tag || ''),
    cta: String(d.cta || ''),
    imageUrl: String(d.imageUrl || ''),
    active: d.active !== false,
  };
}

function mapCouponDoc(d: Record<string, unknown>, id: string): Coupon {
  return {
    id,
    code: String(d.code || ''),
    description: String(d.description || ''),
    active: d.active !== false,
  };
}

function mapShippingMethodDoc(d: Record<string, unknown>, id: string): ShippingMethod {
  return {
    id,
    name: String(d.name || ''),
    regionNote: String(d.regionNote || ''),
    rate: String(d.rate || ''),
    isFree: Boolean(d.isFree),
  };
}

function mapOrderDoc(d: Record<string, unknown>, id: string): Order {
  let lineItems: Order['lineItems'] = [];
  if (typeof d.itemsSummary === 'string' && d.itemsSummary) {
    try {
      const parsed = JSON.parse(d.itemsSummary);
      if (Array.isArray(parsed)) lineItems = parsed;
    } catch {
      lineItems = [];
    }
  }
  return {
    id,
    orderNo: String(d.orderNo || ''),
    customer: String(d.customer || ''),
    phone: String(d.phone || ''),
    status: (d.status as OrderStatus) || 'PENDING_WHATSAPP',
    total: String(d.total || ''),
    address: String(d.address || ''),
    itemsCount: typeof d.itemsCount === 'number' ? d.itemsCount : 1,
    channel: (d.channel as Order['channel']) || 'WhatsApp',
    deliveryFee: String(d.deliveryFee || 'FREE'),
    lineItems,
    timestamp: String(d.timestamp || ''),
  };
}

export interface PulledPublicStorefrontSnapshot {
  storeInfo: ReturnType<typeof mapStoreDocToBranding>;
  departments: CatalogDepartment[];
  categories: CatalogCategory[];
  products: Product[];
  banners: SlideBanner[];
  coupons: Coupon[];
  shippingMethods: ShippingMethod[];
}

export async function pullPublicStorefrontFromFirestore(
  rawStoreId: string,
): Promise<PulledPublicStorefrontSnapshot | null> {
  const storeId = sanitizeDocId(rawStoreId, 'store');
  const storeQuery = query(
    collection(db, 'stores'),
    where('storeId', '==', storeId),
    where('isPublic', '==', true),
    limit(1),
  );
  const storeSnap = await getDocs(storeQuery);
  if (storeSnap.empty) return null;

  const storeInfo = mapStoreDocToBranding(storeSnap.docs[0].data() as Record<string, unknown>);

  const fetchSub = async <T>(
    subName: string,
    mapper: (d: Record<string, unknown>, id: string) => T,
  ): Promise<T[]> => {
    const q = query(
      collection(db, 'stores', storeId, subName),
      where('isPublic', '==', true),
      limit(500),
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => mapper(docSnap.data() as Record<string, unknown>, docSnap.id));
  };

  const [departments, categories, products, banners, coupons, shippingMethods] = await Promise.all([
    fetchSub('departments', mapDepartmentDoc),
    fetchSub('categories', mapCategoryDoc),
    fetchSub('products', mapProductDoc),
    fetchSub('banners', mapBannerDoc),
    fetchSub('coupons', mapCouponDoc),
    fetchSub('shippingMethods', mapShippingMethodDoc),
  ]);

  return {
    storeInfo,
    departments,
    categories,
    products,
    banners,
    coupons,
    shippingMethods,
  };
}

function buildScopedOrdersQuery(storeId: string, storeOwnerUid: string) {
  const baseCol = collection(db, 'stores', storeId, 'orders');
  if (isFirebaseBootstrappedAdmin()) {
    return query(baseCol, limit(200));
  }
  const currentUid = auth.currentUser?.uid || '';
  if (!storeOwnerUid || storeOwnerUid === currentUid) {
    return query(baseCol, where('storeOwnerUid', '==', currentUid), limit(200));
  }
  return query(baseCol, where('customerUid', '==', currentUid), limit(100));
}

export async function pullStoreOrdersFromFirestore(
  rawStoreId: string,
  ownerUid: string,
): Promise<Order[] | null> {
  if (!isFirebaseVerifiedSession() || !auth.currentUser) return null;
  const storeId = sanitizeDocId(rawStoreId, 'store');
  const path = `stores/${storeId}/orders`;
  try {
    const q = buildScopedOrdersQuery(storeId, ownerUid);
    const snap = await getDocs(q);
    if (snap.empty) return null;
    return snap.docs.map((docSnap) => mapOrderDoc(docSnap.data() as Record<string, unknown>, docSnap.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeToPublicStorefront(
  rawStoreId: string,
  callbacks: StorePublicSubscriptions,
): Unsubscribe {
  const storeId = sanitizeDocId(rawStoreId, 'store');
  const unsubs: Unsubscribe[] = [];
  let hasStoreDocInCloud = false;

  const storeQuery = query(
    collection(db, 'stores'),
    where('storeId', '==', storeId),
    where('isPublic', '==', true),
    limit(1),
  );
  unsubs.push(
    onSnapshot(
      storeQuery,
      (snapshot) => {
        if (snapshot.empty) return;
        hasStoreDocInCloud = true;
        callbacks.onStoreBranding(
          mapStoreDocToBranding(snapshot.docs[0].data() as Record<string, unknown>),
        );
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, `stores/${storeId}`);
      },
    ),
  );

  const attachPublicSub = <T>(
    subName: string,
    mapper: (data: Record<string, unknown>, id: string) => T,
    apply: (items: T[]) => void,
  ) => {
    const path = `stores/${storeId}/${subName}`;
    const q = query(
      collection(db, 'stores', storeId, subName),
      where('isPublic', '==', true),
      limit(500),
    );
    unsubs.push(
      onSnapshot(
        q,
        (snapshot) => {
          if (snapshot.empty && !hasStoreDocInCloud) return;
          apply(
            snapshot.docs.map((docSnap) =>
              mapper(docSnap.data() as Record<string, unknown>, docSnap.id),
            ),
          );
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, path);
        },
      ),
    );
  };

  attachPublicSub<CatalogDepartment>('departments', mapDepartmentDoc, callbacks.onDepartments);
  attachPublicSub<CatalogCategory>('categories', mapCategoryDoc, callbacks.onCategories);
  attachPublicSub<Product>('products', mapProductDoc, callbacks.onProducts);
  attachPublicSub<SlideBanner>('banners', mapBannerDoc, callbacks.onBanners);
  attachPublicSub<Coupon>('coupons', mapCouponDoc, callbacks.onCoupons);
  attachPublicSub<ShippingMethod>(
    'shippingMethods',
    mapShippingMethodDoc,
    callbacks.onShippingMethods,
  );

  return () => {
    unsubs.forEach((u) => u());
  };
}

export function subscribeToStoreOrders(
  rawStoreId: string,
  ownerUid: string,
  onOrders: (orders: Order[]) => void,
): Unsubscribe {
  if (!isFirebaseVerifiedSession() || !auth.currentUser) {
    return () => {};
  }
  const storeId = sanitizeDocId(rawStoreId, 'store');
  const path = `stores/${storeId}/orders`;
  const q = buildScopedOrdersQuery(storeId, ownerUid);

  return onSnapshot(
    q,
    (snapshot) => {
      if (snapshot.empty) return;
      onOrders(
        snapshot.docs.map((docSnap) =>
          mapOrderDoc(docSnap.data() as Record<string, unknown>, docSnap.id),
        ),
      );
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export async function ensureStoreExistsInFirestore(
  rawStoreId: string,
  branding: StoreBranding,
  isCustomStore: boolean,
): Promise<string | null> {
  if (!isFirebaseVerifiedSession() || !auth.currentUser) return null;
  const storeId = sanitizeDocId(rawStoreId, 'store');
  const uid = auth.currentUser.uid;
  const storeRef = doc(db, 'stores', storeId);
  const path = `stores/${storeId}`;

  try {
    const snap = await getDoc(storeRef);
    if (!snap.exists()) {
      const payload = buildStoreCreatePayload(
        storeId,
        uid,
        branding,
        isCustomStore,
        serverTimestamp(),
        serverTimestamp(),
      );
      await setDoc(storeRef, payload);
      return uid;
    }
    const existingData = snap.data() as { ownerUid?: string };
    const existingOwner = existingData.ownerUid || '';
    if (existingOwner && existingOwner !== uid && !(await isCurrentUserAdminInFirestore())) {
      return null;
    }
    return existingOwner || uid;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncStoreBrandingToFirestore(
  rawStoreId: string,
  branding: StoreBranding,
  isCustomStore: boolean,
): Promise<boolean> {
  if (!isFirebaseVerifiedSession() || !auth.currentUser) return false;
  const storeId = sanitizeDocId(rawStoreId, 'store');
  const uid = auth.currentUser.uid;
  const storeRef = doc(db, 'stores', storeId);
  const path = `stores/${storeId}`;

  try {
    const isAdmin = await isCurrentUserAdminInFirestore();
    const snap = await getDoc(storeRef);
    if (!snap.exists()) {
      await setDoc(
        storeRef,
        buildStoreCreatePayload(
          storeId,
          uid,
          branding,
          isCustomStore,
          serverTimestamp(),
          serverTimestamp(),
        ),
      );
    } else {
      const existingOwner = String((snap.data() as { ownerUid?: string }).ownerUid || '');
      if (existingOwner && existingOwner !== uid && !isAdmin) {
        return false;
      }
      await updateDoc(storeRef, buildStoreUpdateFields(branding, isCustomStore, serverTimestamp()));
    }

    const cleanDomain = cleanDomainForEnv(branding.customDomain);
    if (cleanDomain && cleanDomain !== '—' && cleanDomain.includes('.')) {
      const resolvedOwner = snap.exists() ? String(snap.data().ownerUid || uid) : uid;
      const binding = buildDomainBindingPayload(
        cleanDomain,
        storeId,
        branding.storeName,
        resolvedOwner,
        serverTimestamp(),
      );
      const bindingRef = doc(db, 'domainBindings', binding.domainKey);
      const bindingSnap = await getDoc(bindingRef);
      const bindingOwner = bindingSnap.exists()
        ? String((bindingSnap.data() as { ownerUid?: string }).ownerUid || '')
        : '';
      if (!bindingSnap.exists() || bindingOwner === uid || isAdmin) {
        await setDoc(bindingRef, binding);
      }
    }
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncDepartmentToFirestore(
  rawStoreId: string,
  dept: CatalogDepartment,
  branding: StoreBranding,
  isCustomStore: boolean,
): Promise<void> {
  if (!isFirebaseVerifiedSession() || !auth.currentUser) return;
  const storeId = sanitizeDocId(rawStoreId, 'store');
  const deptId = sanitizeDocId(dept.id, 'dept');
  const ownerUid = await ensureStoreExistsInFirestore(storeId, branding, isCustomStore);
  if (!ownerUid) return;
  const ref = doc(db, 'stores', storeId, 'departments', deptId);
  const path = `stores/${storeId}/departments/${deptId}`;
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(
        ref,
        buildDepartmentCreatePayload(dept, storeId, ownerUid, serverTimestamp(), serverTimestamp()),
      );
    } else {
      await updateDoc(ref, buildDepartmentUpdateFields(dept, serverTimestamp()));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteDepartmentFromFirestore(rawStoreId: string, rawDeptId: string): Promise<void> {
  if (!isFirebaseVerifiedSession()) return;
  const storeId = sanitizeDocId(rawStoreId, 'store');
  const access = await canCurrentUserWriteStoreInFirestore(storeId);
  if (!access.canWrite) return;
  const deptId = sanitizeDocId(rawDeptId, 'dept');
  const path = `stores/${storeId}/departments/${deptId}`;
  try {
    await deleteDoc(doc(db, 'stores', storeId, 'departments', deptId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncCategoryToFirestore(
  rawStoreId: string,
  category: CatalogCategory,
  branding: StoreBranding,
  isCustomStore: boolean,
): Promise<void> {
  if (!isFirebaseVerifiedSession() || !auth.currentUser) return;
  const storeId = sanitizeDocId(rawStoreId, 'store');
  const catId = sanitizeDocId(category.id, 'cat');
  const ownerUid = await ensureStoreExistsInFirestore(storeId, branding, isCustomStore);
  if (!ownerUid) return;
  const ref = doc(db, 'stores', storeId, 'categories', catId);
  const path = `stores/${storeId}/categories/${catId}`;
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(
        ref,
        buildCategoryCreatePayload(category, storeId, ownerUid, serverTimestamp(), serverTimestamp()),
      );
    } else {
      await updateDoc(ref, buildCategoryUpdateFields(category, serverTimestamp()));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCategoryFromFirestore(rawStoreId: string, rawCatId: string): Promise<void> {
  if (!isFirebaseVerifiedSession()) return;
  const storeId = sanitizeDocId(rawStoreId, 'store');
  const access = await canCurrentUserWriteStoreInFirestore(storeId);
  if (!access.canWrite) return;
  const catId = sanitizeDocId(rawCatId, 'cat');
  const path = `stores/${storeId}/categories/${catId}`;
  try {
    await deleteDoc(doc(db, 'stores', storeId, 'categories', catId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncProductToFirestore(
  rawStoreId: string,
  product: Product,
  branding: StoreBranding,
  isCustomStore: boolean,
): Promise<void> {
  if (!isFirebaseVerifiedSession() || !auth.currentUser) return;
  const storeId = sanitizeDocId(rawStoreId, 'store');
  const prodId = sanitizeDocId(product.id, 'prd');
  const ownerUid = await ensureStoreExistsInFirestore(storeId, branding, isCustomStore);
  if (!ownerUid) return;
  const ref = doc(db, 'stores', storeId, 'products', prodId);
  const path = `stores/${storeId}/products/${prodId}`;
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(
        ref,
        buildProductCreatePayload(product, storeId, ownerUid, serverTimestamp(), serverTimestamp()),
      );
    } else {
      await updateDoc(ref, buildProductUpdateFields(product, serverTimestamp()));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteProductFromFirestore(rawStoreId: string, rawProductId: string): Promise<void> {
  if (!isFirebaseVerifiedSession()) return;
  const storeId = sanitizeDocId(rawStoreId, 'store');
  const access = await canCurrentUserWriteStoreInFirestore(storeId);
  if (!access.canWrite) return;
  const prodId = sanitizeDocId(rawProductId, 'prd');
  const path = `stores/${storeId}/products/${prodId}`;
  try {
    await deleteDoc(doc(db, 'stores', storeId, 'products', prodId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncBannerToFirestore(
  rawStoreId: string,
  banner: SlideBanner,
  branding: StoreBranding,
  isCustomStore: boolean,
): Promise<void> {
  if (!isFirebaseVerifiedSession() || !auth.currentUser) return;
  const storeId = sanitizeDocId(rawStoreId, 'store');
  const bannerId = sanitizeDocId(banner.id, 'slide');
  const ownerUid = await ensureStoreExistsInFirestore(storeId, branding, isCustomStore);
  if (!ownerUid) return;
  const ref = doc(db, 'stores', storeId, 'banners', bannerId);
  const path = `stores/${storeId}/banners/${bannerId}`;
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(
        ref,
        buildBannerCreatePayload(banner, storeId, ownerUid, serverTimestamp(), serverTimestamp()),
      );
    } else {
      await updateDoc(ref, buildBannerUpdateFields(banner, serverTimestamp()));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteBannerFromFirestore(rawStoreId: string, rawBannerId: string): Promise<void> {
  if (!isFirebaseVerifiedSession()) return;
  const storeId = sanitizeDocId(rawStoreId, 'store');
  const access = await canCurrentUserWriteStoreInFirestore(storeId);
  if (!access.canWrite) return;
  const bannerId = sanitizeDocId(rawBannerId, 'slide');
  const path = `stores/${storeId}/banners/${bannerId}`;
  try {
    await deleteDoc(doc(db, 'stores', storeId, 'banners', bannerId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncCouponToFirestore(
  rawStoreId: string,
  coupon: Coupon,
  branding: StoreBranding,
  isCustomStore: boolean,
): Promise<void> {
  if (!isFirebaseVerifiedSession() || !auth.currentUser) return;
  const storeId = sanitizeDocId(rawStoreId, 'store');
  const couponId = sanitizeDocId(coupon.id, 'cup');
  const ownerUid = await ensureStoreExistsInFirestore(storeId, branding, isCustomStore);
  if (!ownerUid) return;
  const ref = doc(db, 'stores', storeId, 'coupons', couponId);
  const path = `stores/${storeId}/coupons/${couponId}`;
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(
        ref,
        buildCouponCreatePayload(coupon, storeId, ownerUid, serverTimestamp(), serverTimestamp()),
      );
    } else {
      await updateDoc(ref, buildCouponUpdateFields(coupon, serverTimestamp()));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncShippingMethodToFirestore(
  rawStoreId: string,
  method: ShippingMethod,
  branding: StoreBranding,
  isCustomStore: boolean,
): Promise<void> {
  if (!isFirebaseVerifiedSession() || !auth.currentUser) return;
  const storeId = sanitizeDocId(rawStoreId, 'store');
  const methodId = sanitizeDocId(method.id, 'ship');
  const ownerUid = await ensureStoreExistsInFirestore(storeId, branding, isCustomStore);
  if (!ownerUid) return;
  const ref = doc(db, 'stores', storeId, 'shippingMethods', methodId);
  const path = `stores/${storeId}/shippingMethods/${methodId}`;
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(
        ref,
        buildShippingMethodCreatePayload(
          method,
          storeId,
          ownerUid,
          serverTimestamp(),
          serverTimestamp(),
        ),
      );
    } else {
      await updateDoc(ref, buildShippingMethodUpdateFields(method, serverTimestamp()));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteShippingMethodFromFirestore(rawStoreId: string, rawMethodId: string): Promise<void> {
  if (!isFirebaseVerifiedSession()) return;
  const storeId = sanitizeDocId(rawStoreId, 'store');
  const access = await canCurrentUserWriteStoreInFirestore(storeId);
  if (!access.canWrite) return;
  const methodId = sanitizeDocId(rawMethodId, 'ship');
  const path = `stores/${storeId}/shippingMethods/${methodId}`;
  try {
    await deleteDoc(doc(db, 'stores', storeId, 'shippingMethods', methodId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncNewOrderToFirestore(
  rawStoreId: string,
  order: Order,
  branding: StoreBranding,
  isCustomStore: boolean,
): Promise<void> {
  if (!isFirebaseVerifiedSession() || !auth.currentUser) return;
  const storeId = sanitizeDocId(rawStoreId, 'store');
  const orderId = sanitizeDocId(order.id, 'ord');
  const storeOwnerUid =
    (await ensureStoreExistsInFirestore(storeId, branding, isCustomStore)) || auth.currentUser.uid;
  const path = `stores/${storeId}/orders/${orderId}`;
  try {
    await setDoc(
      doc(db, 'stores', storeId, 'orders', orderId),
      buildOrderCreatePayload(
        order,
        storeId,
        storeOwnerUid,
        auth.currentUser.uid,
        serverTimestamp(),
        serverTimestamp(),
      ),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function syncOrderStatusToFirestore(
  rawStoreId: string,
  rawOrderId: string,
  status: OrderStatus,
): Promise<void> {
  if (!isFirebaseVerifiedSession()) return;
  const storeId = sanitizeDocId(rawStoreId, 'store');
  const orderId = sanitizeDocId(rawOrderId, 'ord');
  const path = `stores/${storeId}/orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'stores', storeId, 'orders', orderId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncTenantToFirestore(tenant: Tenant, storeId: string): Promise<void> {
  if (!isFirebaseVerifiedSession() || !auth.currentUser) return;
  const tenantId = sanitizeDocId(tenant.id, 'ten');
  const uid = auth.currentUser.uid;
  const ref = doc(db, 'tenants', tenantId);
  const path = `tenants/${tenantId}`;
  try {
    const isAdmin = await isCurrentUserAdminInFirestore();
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(
        ref,
        buildTenantCreatePayload(tenant, uid, serverTimestamp(), serverTimestamp()),
      );
    } else {
      const existingOwner = String((snap.data() as { ownerUid?: string }).ownerUid || '');
      if (existingOwner && existingOwner !== uid && !isAdmin) {
        return;
      }
      if (isAdmin) {
        await updateDoc(ref, buildTenantUpdateFields(tenant, serverTimestamp()));
      } else {
        const fields = buildTenantUpdateFields(tenant, serverTimestamp());
        await updateDoc(ref, {
          customDomain: fields.customDomain,
          customDomainStatus: fields.customDomainStatus,
          updatedAt: fields.updatedAt,
        });
      }
    }

    const cleanDomain = cleanDomainForEnv(tenant.customDomain);
    if (cleanDomain && cleanDomain !== '—' && cleanDomain.includes('.')) {
      const resolvedOwner = snap.exists() ? String(snap.data().ownerUid || uid) : uid;
      const binding = buildDomainBindingPayload(
        cleanDomain,
        storeId,
        tenant.name,
        resolvedOwner,
        serverTimestamp(),
      );
      const bindingRef = doc(db, 'domainBindings', binding.domainKey);
      const bindingSnap = await getDoc(bindingRef);
      const bindingOwner = bindingSnap.exists()
        ? String((bindingSnap.data() as { ownerUid?: string }).ownerUid || '')
        : '';
      if (!bindingSnap.exists() || bindingOwner === uid || isAdmin) {
        await setDoc(bindingRef, binding);
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteTenantFromFirestore(
  rawTenantId: string,
  customDomain?: string,
): Promise<void> {
  if (!(await isCurrentUserAdminInFirestore())) return;
  const tenantId = sanitizeDocId(rawTenantId, 'ten');
  const path = `tenants/${tenantId}`;
  try {
    await deleteDoc(doc(db, 'tenants', tenantId));
    const cleanDomain = cleanDomainForEnv(customDomain);
    if (cleanDomain && cleanDomain !== '—' && cleanDomain.includes('.')) {
      const domainKey = toDomainBindingKey(cleanDomain);
      await deleteDoc(doc(db, 'domainBindings', domainKey)).catch(() => {
        // ignore if domain binding does not exist or belongs to another store
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function cleanupStoreByKeywordInFirestore(keyword: string): Promise<number> {
  if (!isFirebaseBootstrappedAdmin()) return 0;
  const needle = keyword.trim().toLowerCase();
  if (!needle) return 0;
  let removedCount = 0;

  try {
    const [tenantsSnap, storesSnap, bindingsSnap] = await Promise.all([
      getDocs(query(collection(db, 'tenants'), limit(200))),
      getDocs(query(collection(db, 'stores'), limit(200))),
      getDocs(query(collection(db, 'domainBindings'), limit(200))),
    ]);

    const deletions: Promise<void>[] = [];

    tenantsSnap.docs.forEach((d) => {
      const data = d.data() as { name?: string; subdomain?: string; customDomain?: string };
      const haystack = `${d.id} ${data.name || ''} ${data.subdomain || ''} ${data.customDomain || ''}`.toLowerCase();
      if (haystack.includes(needle)) {
        removedCount += 1;
        deletions.push(deleteDoc(doc(db, 'tenants', d.id)));
      }
    });

    storesSnap.docs.forEach((d) => {
      const data = d.data() as { storeId?: string; storeName?: string };
      const haystack = `${d.id} ${data.storeId || ''} ${data.storeName || ''}`.toLowerCase();
      if (haystack.includes(needle)) {
        removedCount += 1;
        deletions.push(deleteDoc(doc(db, 'stores', d.id)));
      }
    });

    bindingsSnap.docs.forEach((d) => {
      const data = d.data() as { storeId?: string; storeName?: string; customDomain?: string };
      const haystack = `${d.id} ${data.storeId || ''} ${data.storeName || ''} ${data.customDomain || ''}`.toLowerCase();
      if (haystack.includes(needle)) {
        removedCount += 1;
        deletions.push(deleteDoc(doc(db, 'domainBindings', d.id)));
      }
    });

    if (deletions.length > 0) {
      await Promise.all(deletions);
    }
  } catch {
    // ignore cleanup failures so startup stays non-blocking
  }
  return removedCount;
}

export async function syncSignedInUserProfile(user: PlatformUser): Promise<void> {
  if (!isFirebaseVerifiedSession() || !auth.currentUser) return;
  const uid = auth.currentUser.uid;
  const userRef = doc(db, 'platformUsers', uid);
  const path = `platformUsers/${uid}`;
  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(
        userRef,
        buildPlatformUserPayload(user, uid, serverTimestamp(), serverTimestamp()),
      );
    } else {
      await updateDoc(userRef, {
        name: user.name.trim().slice(0, 120) || 'Workspace User',
        tenantStore: user.tenantStore.trim().slice(0, 120) || 'Global Platform',
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncSystemSettingsToFirestore(
  settings: SystemSettingsState,
): Promise<void> {
  if (!isFirebaseBootstrappedAdmin()) return;
  const path = 'systemSettings/global';
  const ref = doc(db, 'systemSettings', 'global');
  try {
    const snap = await getDoc(ref);
    const payload = buildSystemSettingsPayload(settings, serverTimestamp());
    if (!snap.exists()) {
      await setDoc(ref, payload);
    } else {
      await updateDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchAllTenantsForAdminFromFirestore(): Promise<Tenant[] | null> {
  if (!isFirebaseBootstrappedAdmin()) return null;
  const path = 'tenants';
  try {
    const snap = await getDocs(query(collection(db, 'tenants'), limit(200)));
    if (snap.empty) return null;
    return snap.docs.map((docSnap) => {
      const d = docSnap.data() as Record<string, unknown>;
      return {
        id: docSnap.id,
        name: String(d.name || ''),
        subdomain: String(d.subdomain || ''),
        customDomain: String(d.customDomain || '—'),
        customDomainStatus:
          d.customDomainStatus === 'CONNECTED' ||
          d.customDomainStatus === 'PENDING_DNS' ||
          d.customDomainStatus === 'NOT_CONFIGURED'
            ? d.customDomainStatus
            : undefined,
        plan: String(d.plan || 'Pro'),
        ordersLabel: '0 / 0',
        status: d.status === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
