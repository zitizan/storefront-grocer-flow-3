import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { auth, googleProvider } from '../firebase';
import { GeminiMapsStudio } from '../components/GeminiMapsStudio';
import { Icon } from '../components/Icon';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { ResilientImage } from '../components/ResilientImage';
import { useAppState } from '../context/AppStateContext';
import { BANNER_PRODUCE_URL } from '../data/initialData';
import {
  getCategoryProducts,
  POPULAR_STOREFRONT_PRODUCTS,
  resolveStoreImage,
  STORE_BANNER_SLIDES,
  STORE_CATEGORIES,
  STORE_DEPARTMENTS,
  STORE_STORIES,
  STORY_SUB_MAP,
  type SavedPaymentCard,
  type SavedQnasAddress,
  type StorefrontItem,
} from '../data/storefrontData';
import { isValidEmailAddress, normalizeLoginEmail } from '../utils/authCredentials';
import {
  formatQatarPhoneDisplay,
  normalizePhoneKey,
} from '../utils/storeSync';
import { parseCatalogPriceNumber } from '../utils/catalogCrud';
import {
  buildShareBasketWhatsAppUrl,
  buildWhatsAppOrderUrl,
  generateOrderNumber,
  triggerShareBasketWhatsAppIntent,
  triggerWhatsAppOrderIntent,
  type WhatsAppOrderPayload,
} from '../utils/whatsappOrder';

export type StorefrontScreen =
  | 'shop'
  | 'cart'
  | 'tracking'
  | 'profile'
  | 'login'
  | 'addresses'
  | 'payments';

interface BasketEntry extends StorefrontItem {
  qty: number;
}

const CUSTOMER_ADDRESSES_BY_PHONE_KEY = 'gf_customer_addresses_by_phone_v1';

export function StorefrontPwa() {
  const {
    activeStoreKey,
    isCustomStore,
    departments: merchantDepartments,
    categories: merchantCategories,
    products: merchantProducts,
    banners,
    coupons,
    orders,
    branding,
    createStoreOrder,
    storeCustomers,
    registerOrSyncStoreCustomer,
    syncStoreOrdersAndProfilesNow,
    isDark,
    toggleTheme,
    showToast,
  } = useAppState();

  const [screen, setScreen] = useState<StorefrontScreen>('shop');

  // Basket dictionary keyed by item ID (starts empty for unauthenticated guests)
  const [basket, setBasket] = useState<Record<string, BasketEntry>>({});

  // Shop screen state
  const [searchQuery, setSearchQuery] = useState('');
  const [activeStoryId, setActiveStoryId] = useState<string>('all');
  const [activeStorySubIdx, setActiveStorySubIdx] = useState<number>(0);
  const [activeSlide, setActiveSlide] = useState<number>(0);
  const [isBannerHovered, setIsBannerHovered] = useState<boolean>(false);

  // Subcategory Drawer state
  const [drawerCategory, setDrawerCategory] = useState<string | null>(null);
  const [drawerSubFilter, setDrawerSubFilter] = useState<string>('All');

  // WhatsApp Checkout Modal state
  const [showWaCheckoutModal, setShowWaCheckoutModal] = useState(false);
  const [showWaMessagePreview, setShowWaMessagePreview] = useState(true);
  const [promoCodeInput, setPromoCodeInput] = useState(isCustomStore ? '' : 'FRESH15');
  const [appliedDiscountRate, setAppliedDiscountRate] = useState<number>(isCustomStore ? 0 : 0.15);

  useEffect(() => {
    setActiveSlide(0);
    setDrawerCategory(null);
    setActiveStoryId('all');
    setActiveStorySubIdx(0);
    setBasket({});
    if (isCustomStore) {
      setPromoCodeInput('');
      setAppliedDiscountRate(0);
    } else {
      setPromoCodeInput('FRESH15');
      setAppliedDiscountRate(0.15);
    }
  }, [isCustomStore]);

  // Cart view state
  const [deliveryWindowFee, setDeliveryWindowFee] = useState<5 | 10>(5);
  const [showShareBasketPreview, setShowShareBasketPreview] = useState<boolean>(false);

  // Order tracking state
  const [trackedOrderNo, setTrackedOrderNo] = useState<string>('');

  // Profile & Auth state (defaults to logged out with no prefilled dummy customer data)
  const [isCustomerLoggedIn, setIsCustomerLoggedIn] = useState<boolean>(() => {
    try {
      return localStorage.getItem('gf_customer_session_v2') === 'true';
    } catch {
      return false;
    }
  });
  const [customerName, setCustomerName] = useState<string>(() => {
    try {
      return localStorage.getItem('gf_customer_name_v2') || '';
    } catch {
      return '';
    }
  });
  const [customerPhone, setCustomerPhone] = useState<string>(() => {
    try {
      return localStorage.getItem('gf_customer_phone_v2') || '';
    } catch {
      return '';
    }
  });
  const [customerEmail, setCustomerEmail] = useState<string>(() => {
    try {
      return localStorage.getItem('gf_customer_email_v2') || '';
    } catch {
      return '';
    }
  });
  const [customerAuthMethod, setCustomerAuthMethod] = useState<'mobile' | 'email' | 'google'>(() => {
    try {
      const saved = localStorage.getItem('gf_customer_auth_method_v2');
      if (saved === 'email' || saved === 'google') return saved;
    } catch {
      // ignore
    }
    return 'mobile';
  });
  const [customerAccounts, setCustomerAccounts] = useState<
    Record<string, { name: string; pin: string }>
  >(() => {
    try {
      const raw = localStorage.getItem('gf_customer_accounts_v1');
      if (!raw) return {};
      return JSON.parse(raw) as Record<string, { name: string; pin: string }>;
    } catch {
      return {};
    }
  });
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [authCredentialTab, setAuthCredentialTab] = useState<'mobile' | 'email'>('mobile');
  const [authNameInput, setAuthNameInput] = useState<string>('');
  const [authPhoneInput, setAuthPhoneInput] = useState<string>('');
  const [authEmailInput, setAuthEmailInput] = useState<string>('');
  const [authPasswordInput, setAuthPasswordInput] = useState<string>('');
  const [showAuthPassword, setShowAuthPassword] = useState<boolean>(false);
  const [isGoogleAuthSubmitting, setIsGoogleAuthSubmitting] = useState<boolean>(false);
  const [pinDigits, setPinDigits] = useState<[string, string, string, string]>(['', '', '', '']);
  const [showPin, setShowPin] = useState<boolean>(false);
  const [isAuthSubmitting, setIsAuthSubmitting] = useState<boolean>(false);
  const [showEditProfileModal, setShowEditProfileModal] = useState<boolean>(false);
  const [editProfileName, setEditProfileName] = useState<string>('');
  const [editProfilePhone, setEditProfilePhone] = useState<string>('');
  const [editProfilePin, setEditProfilePin] = useState<string>('');
  const [isSavingProfile, setIsSavingProfile] = useState<boolean>(false);
  const pinRefs = [
    useRef<HTMLInputElement | null>(null),
    useRef<HTMLInputElement | null>(null),
    useRef<HTMLInputElement | null>(null),
    useRef<HTMLInputElement | null>(null),
  ];

  // Horizontal scroll refs & marquee track refs for all department category shelves
  const departmentScrollRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const departmentTrackRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const marqueeTouchRef = useRef<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });

  const nudgeMarqueeTrack = (
    track: HTMLDivElement | null,
    shiftPx: number,
    animate = true,
  ): boolean => {
    if (!track || typeof track.getAnimations !== 'function') return false;
    const anim = track.getAnimations()[0];
    if (!anim) return false;
    const halfWidth = track.scrollWidth / 2 || 1200;
    const timing = anim.effect?.getComputedTiming?.();
    const durationMs =
      typeof timing?.duration === 'number' && timing.duration > 0 ? timing.duration : 34000;
    const isLtr = track.classList.contains('gf-marquee-ltr');
    const rawDeltaMs = (shiftPx / halfWidth) * durationMs;
    const deltaMs = isLtr ? -rawDeltaMs : rawDeltaMs;

    if (!animate) {
      const cur = Number(anim.currentTime || 0);
      anim.currentTime = (((cur + deltaMs) % durationMs) + durationMs) % durationMs;
      return true;
    }

    const start = performance.now();
    const animDuration = 240;
    let applied = 0;
    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / animDuration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const nextApplied = deltaMs * eased;
      const stepDelta = nextApplied - applied;
      applied = nextApplied;
      const cur = Number(anim.currentTime || 0);
      anim.currentTime = (((cur + stepDelta) % durationMs) + durationMs) % durationMs;
      if (progress < 1) {
        window.requestAnimationFrame(step);
      }
    };
    window.requestAnimationFrame(step);
    return true;
  };

  const handleMarqueeTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const t = e.touches[0];
    if (!t) return;
    marqueeTouchRef.current = { x: t.clientX, y: t.clientY, active: true };
  };

  const handleMarqueeTouchMove = (
    e: React.TouchEvent<HTMLDivElement>,
    track: HTMLDivElement | null,
  ) => {
    if (!marqueeTouchRef.current.active || !track) return;
    const t = e.touches[0];
    if (!t) return;
    const dx = t.clientX - marqueeTouchRef.current.x;
    const dy = t.clientY - marqueeTouchRef.current.y;
    if (Math.abs(dx) > Math.abs(dy) + 3) {
      marqueeTouchRef.current.x = t.clientX;
      marqueeTouchRef.current.y = t.clientY;
      nudgeMarqueeTrack(track, -dx, false);
    }
  };

  const scrollDepartmentShelf = (title: string, direction: 'left' | 'right') => {
    const shiftPx = direction === 'left' ? -240 : 240;
    if (nudgeMarqueeTrack(departmentTrackRefs.current[title] || null, shiftPx, true)) {
      return;
    }
    const container = departmentScrollRefs.current[title];
    if (!container) return;
    container.scrollBy({ left: shiftPx, behavior: 'smooth' });
  };

  // Customer-added delivery addresses (empty until customer adds an address)
  const [addresses, setAddresses] = useState<SavedQnasAddress[]>(() => {
    try {
      const raw = localStorage.getItem('gf_customer_addresses_v1');
      if (!raw) return [];
      const parsed = JSON.parse(raw) as SavedQnasAddress[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [selectedAddressId, setSelectedAddressId] = useState<string>(() => {
    try {
      return localStorage.getItem('gf_customer_selected_address_v1') || '';
    } catch {
      return '';
    }
  });
  const [showAddressSheet, setShowAddressSheet] = useState<boolean>(false);
  const [newAddrZone, setNewAddrZone] = useState('');
  const [newAddrStreet, setNewAddrStreet] = useState('');
  const [newAddrBuilding, setNewAddrBuilding] = useState('');
  const [newAddrArea, setNewAddrArea] = useState('');
  const [newAddrUnit, setNewAddrUnit] = useState('');
  const [newAddrLabel, setNewAddrLabel] = useState<'Home' | 'Work' | 'Family'>('Home');
  const [newAddrNote, setNewAddrNote] = useState('');

  const persistPhoneAddressCache = useCallback(
    (phoneDigits: string, nextAddresses: SavedQnasAddress[], nextSelectedId: string) => {
      if (!phoneDigits) return;
      try {
        const rawMap = localStorage.getItem(CUSTOMER_ADDRESSES_BY_PHONE_KEY);
        const map = rawMap
          ? (JSON.parse(rawMap) as Record<
              string,
              { addresses: SavedQnasAddress[]; selectedAddressId: string }
            >)
          : {};
        map[phoneDigits] = {
          addresses: nextAddresses,
          selectedAddressId: nextSelectedId,
        };
        localStorage.setItem(CUSTOMER_ADDRESSES_BY_PHONE_KEY, JSON.stringify(map));
      } catch {
        // ignore storage errors
      }
    },
    [],
  );

  const loadPhoneAddressCache = useCallback((phoneDigits: string) => {
    if (!phoneDigits) return null;
    try {
      const rawMap = localStorage.getItem(CUSTOMER_ADDRESSES_BY_PHONE_KEY);
      if (!rawMap) return null;
      const map = JSON.parse(rawMap) as Record<
        string,
        { addresses: SavedQnasAddress[]; selectedAddressId: string }
      >;
      return map[phoneDigits] || null;
    } catch {
      return null;
    }
  }, []);

  const pushCustomerProfileToServer = useCallback(
    async (overrides?: {
      phone?: string;
      email?: string;
      name?: string;
      newPin?: string;
      addresses?: SavedQnasAddress[];
      selectedAddressId?: string;
    }) => {
      const targetPhone = overrides?.phone ?? customerPhone;
      const targetEmail = normalizeLoginEmail(overrides?.email ?? customerEmail);
      const digits = normalizePhoneKey(targetPhone);
      if (
        (digits.length < 8 && !isValidEmailAddress(targetEmail)) ||
        typeof window === 'undefined' ||
        !navigator.onLine
      ) {
        return { ok: true };
      }
      try {
        const res = await fetch('/api/store-sync/customer-profile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            storeKey: activeStoreKey,
            storeName: branding.storeName || 'Daily Essentials',
            phone: digits.length >= 8 ? formatQatarPhoneDisplay(digits) : undefined,
            email: isValidEmailAddress(targetEmail) ? targetEmail : undefined,
            name: overrides?.name ?? (customerName || 'Storefront Customer'),
            newPin: overrides?.newPin,
            addresses: overrides?.addresses ?? addresses,
            selectedAddressId: overrides?.selectedAddressId ?? selectedAddressId,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          error?: string;
        };
        if (!res.ok) {
          return { ok: false, error: data.error || 'Could not sync profile.' };
        }
        return { ok: true };
      } catch {
        return { ok: true };
      }
    },
    [
      activeStoreKey,
      branding.storeName,
      customerPhone,
      customerEmail,
      customerName,
      addresses,
      selectedAddressId,
    ],
  );

  useEffect(() => {
    try {
      localStorage.setItem('gf_customer_addresses_v1', JSON.stringify(addresses));
      const digits = normalizePhoneKey(customerPhone);
      if (isCustomerLoggedIn && digits.length >= 8) {
        persistPhoneAddressCache(digits, addresses, selectedAddressId);
      }
    } catch {
      // ignore storage errors
    }
  }, [addresses, selectedAddressId, customerPhone, isCustomerLoggedIn, persistPhoneAddressCache]);

  useEffect(() => {
    try {
      localStorage.setItem('gf_customer_selected_address_v1', selectedAddressId);
    } catch {
      // ignore storage errors
    }
  }, [selectedAddressId]);

  useEffect(() => {
    if (
      isCustomerLoggedIn ||
      screen === 'tracking' ||
      screen === 'profile' ||
      screen === 'addresses'
    ) {
      void syncStoreOrdersAndProfilesNow();
    }
  }, [isCustomerLoggedIn, screen, syncStoreOrdersAndProfilesNow]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleProfileSynced = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          name?: string;
          phone?: string;
          status?: 'ACTIVE' | 'DISABLED';
          addresses?: SavedQnasAddress[];
          selectedAddressId?: string;
        } | null>
      ).detail;
      if (!detail || !isCustomerLoggedIn) return;
      const myDigits = normalizePhoneKey(customerPhone);
      const syncedDigits = normalizePhoneKey(detail.phone || '');
      if (!myDigits || (syncedDigits && syncedDigits !== myDigits)) return;

      if (detail.status === 'DISABLED') {
        setIsCustomerLoggedIn(false);
        setCustomerName('');
        setCustomerPhone('');
        setAddresses([]);
        setSelectedAddressId('');
        try {
          localStorage.setItem('gf_customer_session_v2', 'false');
          localStorage.removeItem('gf_customer_name_v2');
          localStorage.removeItem('gf_customer_phone_v2');
          localStorage.removeItem('gf_customer_addresses_v1');
          localStorage.removeItem('gf_customer_selected_address_v1');
        } catch {
          // ignore
        }
        showToast('Your customer account was disabled by the store administrator.');
        return;
      }

      if (detail.name && detail.name !== 'Storefront Customer' && detail.name !== customerName) {
        setCustomerName(detail.name);
        try {
          localStorage.setItem('gf_customer_name_v2', detail.name);
        } catch {
          // ignore
        }
      }

      if (Array.isArray(detail.addresses)) {
        const currentSerialized = JSON.stringify(addresses);
        const incomingSerialized = JSON.stringify(detail.addresses);
        if (detail.addresses.length > 0 && currentSerialized !== incomingSerialized) {
          setAddresses(detail.addresses);
        }
        if (
          typeof detail.selectedAddressId === 'string' &&
          detail.selectedAddressId &&
          detail.selectedAddressId !== selectedAddressId
        ) {
          setSelectedAddressId(detail.selectedAddressId);
        }
      }
    };

    const handleStorageSync = (e: StorageEvent) => {
      if (!e.key) return;
      if (e.key === 'gf_customer_session_v2') {
        setIsCustomerLoggedIn(e.newValue === 'true');
      } else if (e.key === 'gf_customer_name_v2') {
        setCustomerName(e.newValue || '');
      } else if (e.key === 'gf_customer_phone_v2') {
        setCustomerPhone(e.newValue || '');
      } else if (e.key === 'gf_customer_addresses_v1' && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue) as SavedQnasAddress[];
          if (Array.isArray(parsed)) setAddresses(parsed);
        } catch {
          // ignore
        }
      } else if (e.key === 'gf_customer_selected_address_v1') {
        setSelectedAddressId(e.newValue || '');
      } else if (e.key === 'gf_customer_accounts_v1' && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue) as Record<string, { name: string; pin: string }>;
          if (parsed && typeof parsed === 'object') setCustomerAccounts(parsed);
        } catch {
          // ignore
        }
      }
    };

    window.addEventListener('gf-customer-profile-synced', handleProfileSynced);
    window.addEventListener('storage', handleStorageSync);
    return () => {
      window.removeEventListener('gf-customer-profile-synced', handleProfileSynced);
      window.removeEventListener('storage', handleStorageSync);
    };
  }, [isCustomerLoggedIn, customerPhone, customerName, addresses, selectedAddressId, showToast]);

  useEffect(() => {
    if (!isCustomerLoggedIn || !customerPhone) return;
    const digits = normalizePhoneKey(customerPhone);
    if (!digits) return;
    const matched = storeCustomers.find(
      (c) => normalizePhoneKey(c.phone) === digits,
    );
    if (matched?.status === 'DISABLED') {
      setIsCustomerLoggedIn(false);
      setCustomerName('');
      setCustomerPhone('');
      setAddresses([]);
      setSelectedAddressId('');
      try {
        localStorage.setItem('gf_customer_session_v2', 'false');
        localStorage.removeItem('gf_customer_name_v2');
        localStorage.removeItem('gf_customer_phone_v2');
        localStorage.removeItem('gf_customer_addresses_v1');
        localStorage.removeItem('gf_customer_selected_address_v1');
      } catch {
        // ignore
      }
      showToast('Your customer account was disabled by the store administrator.');
      return;
    }
    if (!matched) {
      registerOrSyncStoreCustomer({
        name: customerName || 'Storefront Customer',
        phone: customerPhone,
      });
    }
  }, [
    isCustomerLoggedIn,
    customerPhone,
    customerName,
    storeCustomers,
    registerOrSyncStoreCustomer,
    showToast,
  ]);

  // Payment Methods state
  const [selectedPayMethod, setSelectedPayMethod] = useState<string>('cod');
  const [savedCards, setSavedCards] = useState<SavedPaymentCard[]>([]);
  const [showCardSheet, setShowCardSheet] = useState<boolean>(false);
  const [newCardHolder, setNewCardHolder] = useState('');
  const [newCardNumber, setNewCardNumber] = useState('');
  const [newCardExpiry, setNewCardExpiry] = useState('');
  const [newCardCvv, setNewCardCvv] = useState('');

  const activeBannerSlides = useMemo(() => {
    if (!isCustomStore) {
      return STORE_BANNER_SLIDES;
    }
    return banners
      .filter((b) => b.active)
      .map((b) => ({
        id: b.id,
        title: b.title,
        subtitle: b.cta && b.cta !== '/store' ? b.cta : branding.storeName || 'Featured Offer',
        tag: b.tag || 'PROMO',
        img: b.imageUrl || BANNER_PRODUCE_URL,
        gradientClass: 'from-black/75 via-black/45 to-transparent',
        tagClass: 'bg-light-primary-container text-light-on-primary-container',
        promoCode: undefined as string | undefined,
        categoryTarget: undefined as string | undefined,
      }));
  }, [isCustomStore, banners, branding.storeName]);

  const safeActiveSlide =
    activeBannerSlides.length > 0 ? activeSlide % activeBannerSlides.length : 0;

  // Auto-advance promotional carousel every 4s when on shop screen
  useEffect(() => {
    if (screen !== 'shop' || activeBannerSlides.length <= 1 || isBannerHovered) return;
    const timer = window.setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % activeBannerSlides.length);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [screen, activeBannerSlides.length, isBannerHovered]);

  const activeCategories = useMemo(() => {
    if (!isCustomStore && (!merchantCategories || merchantCategories.length === 0)) {
      return STORE_CATEGORIES;
    }
    return merchantCategories
      .filter((c) => c.active !== false)
      .map((c) => ({
        name: c.name,
        img: c.imageUrl || BANNER_PRODUCE_URL,
        subcategories: c.subcategories,
        department: c.department,
      }));
  }, [isCustomStore, merchantCategories]);

  // Combine Merchant Dashboard products (converted to QAR) with the Popular Storefront products (demo store only)
  const merchantStorefrontItems = useMemo<StorefrontItem[]>(() => {
    return merchantProducts
      .filter((mp) => mp.available !== false && mp.stock > 0)
      .map((mp) => {
        const parsedBase = parseCatalogPriceNumber(mp.basePrice);
        const numericPrice = parsedBase !== null ? parsedBase : 18.0;
        const isUsd = mp.basePrice.includes('$');
        const qarPrice = isUsd ? Math.round(numericPrice * 3.5 * 2) / 2 : numericPrice;
        const parsedOld = parseCatalogPriceNumber(mp.oldPrice);
        const normalizedCat =
          mp.category === 'Produce' ? 'Fruits & Vegetables' : mp.category;
        return {
          id: `merch_${mp.id}`,
          name: mp.name,
          sub: mp.subcategory || normalizedCat,
          unit: mp.variants.join(' • ') || mp.sku,
          price: qarPrice,
          oldPrice: parsedOld !== null && parsedOld > qarPrice ? parsedOld : null,
          badge: mp.badge !== undefined ? mp.badge : mp.stock < 20 ? 'LOW STOCK' : 'SYNCED',
          img: resolveStoreImage(mp.imageUrl || BANNER_PRODUCE_URL),
          category: normalizedCat,
          description: mp.description,
          origin: mp.origin,
          nutritionNote: mp.nutritionNote,
          variants: mp.variants,
        };
      });
  }, [merchantProducts]);

  const combinedPopularProducts = useMemo<StorefrontItem[]>(() => {
    if (isCustomStore) {
      return merchantStorefrontItems;
    }
    const merchantByName = new Map(
      merchantProducts.map((mp) => [mp.name.toLowerCase(), mp]),
    );
    const merchantItemsByName = new Map(
      merchantStorefrontItems.map((m) => [m.name.toLowerCase(), m]),
    );
    const resolvedPopular = POPULAR_STOREFRONT_PRODUCTS.flatMap((p) => {
      const key = p.name.toLowerCase();
      const rawMerchant = merchantByName.get(key);
      if (rawMerchant && (rawMerchant.available === false || rawMerchant.stock <= 0)) {
        return [];
      }
      const override = merchantItemsByName.get(key);
      if (!override) return [p];
      return [
        {
          ...p,
          price: override.price,
          oldPrice: override.oldPrice,
          img: override.img || p.img,
          unit: override.unit || p.unit,
          category: override.category || p.category,
          sub: override.sub || p.sub,
          badge: rawMerchant?.badge !== undefined ? rawMerchant.badge : p.badge,
        },
      ];
    });
    const seen = new Set(POPULAR_STOREFRONT_PRODUCTS.map((p) => p.name.toLowerCase()));
    const isFiltering = Boolean(searchQuery.trim()) || activeStoryId !== 'all';
    const extraMerchant = merchantStorefrontItems.filter(
      (m) => !seen.has(m.name.toLowerCase()) && (isFiltering || !m.id.startsWith('merch_prd-seed-')),
    );
    return [...resolvedPopular, ...extraMerchant];
  }, [isCustomStore, merchantProducts, merchantStorefrontItems, searchQuery, activeStoryId]);

  // Keep active Basket item prices in sync with live catalog changes
  useEffect(() => {
    if (merchantStorefrontItems.length === 0 && combinedPopularProducts.length === 0) return;
    const byId = new Map<string, StorefrontItem>();
    const byName = new Map<string, StorefrontItem>();
    merchantStorefrontItems.forEach((item) => {
      byId.set(item.id, item);
      byName.set(item.name.trim().toLowerCase(), item);
    });
    combinedPopularProducts.forEach((item) => {
      byId.set(item.id, item);
      byName.set(item.name.trim().toLowerCase(), item);
    });

    setBasket((prev) => {
      const entries = Object.entries(prev);
      if (entries.length === 0) return prev;
      let changed = false;
      const next: Record<string, BasketEntry> = {};
      entries.forEach(([key, entry]) => {
        const latest = byId.get(entry.id) || byName.get(entry.name.trim().toLowerCase());
        if (
          latest &&
          (latest.price !== entry.price ||
            latest.oldPrice !== entry.oldPrice ||
            latest.img !== entry.img ||
            latest.unit !== entry.unit)
        ) {
          changed = true;
          next[key] = {
            ...entry,
            price: latest.price,
            oldPrice: latest.oldPrice,
            img: latest.img,
            unit: latest.unit,
          };
        } else {
          next[key] = entry;
        }
      });
      return changed ? next : prev;
    });
  }, [merchantStorefrontItems, combinedPopularProducts]);

  // Filter popular products by search query and active story
  const filteredPopularProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return combinedPopularProducts.filter((p) => {
      const matchesSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.sub.toLowerCase().includes(q) ||
        p.unit.toLowerCase().includes(q);
      if (!matchesSearch) return false;
      if (activeStoryId === 'all') return true;
      if (activeStoryId === 'Fruits & Vegetables') {
        return p.sub.toLowerCase().includes('produce') || p.category === 'Fruits & Vegetables';
      }
      if (activeStoryId === 'Milk') {
        return p.sub.toLowerCase().includes('dairy') || p.sub.toLowerCase().includes('milk');
      }
      if (activeStoryId === 'Bakery') {
        return p.sub.toLowerCase().includes('bakery');
      }
      if (activeStoryId === 'Beverages' || activeStoryId === 'Coffee & Tea') {
        return p.sub.toLowerCase().includes('drink') || p.sub.toLowerCase().includes('beverage') || p.sub.toLowerCase().includes('coffee');
      }
      if (activeStoryId === 'Fresh Chicken & Meat') {
        return p.sub.toLowerCase().includes('meat') || p.sub.toLowerCase().includes('chicken') || p.category === 'Fresh Chicken & Meat';
      }
      if (activeStoryId === 'Frozen Food') {
        return p.sub.toLowerCase().includes('frozen') || p.category === 'Frozen Food';
      }
      if (activeStoryId === 'Organic & Special Diet') {
        return p.sub.toLowerCase().includes('organic') || p.sub.toLowerCase().includes('produce');
      }
      if (isCustomStore) {
        return (p.category || '').toLowerCase() === activeStoryId.toLowerCase();
      }
      return true;
    });
  }, [combinedPopularProducts, searchQuery, activeStoryId, isCustomStore]);

  // Filter departments & aisles by search query and active story
  const visibleDepartments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const baseDepartments = (() => {
      if (isCustomStore || (merchantDepartments && merchantDepartments.length > 0)) {
        const list = merchantDepartments.map((d) => ({
          title: d.title,
          subtitle: d.subtitle,
          badge: d.badge,
          items: STORE_DEPARTMENTS.find((sd) => sd.title === d.title)?.items || [],
        }));
        const seenTitles = new Set(list.map((d) => d.title.toLowerCase()));
        activeCategories.forEach((c) => {
          const deptTitle =
            'department' in c && typeof c.department === 'string' ? c.department.trim() : '';
          if (deptTitle && !seenTitles.has(deptTitle.toLowerCase())) {
            seenTitles.add(deptTitle.toLowerCase());
            list.push({
              title: deptTitle,
              subtitle: 'Fresh selection & curated store aisles',
              badge: 'Featured',
              items: [],
            });
          }
        });
        return list;
      }
      return STORE_DEPARTMENTS;
    })();

    return baseDepartments.map((dept) => {
      const dynamicDeptItems = activeCategories
        .filter((c) =>
          'department' in c && typeof c.department === 'string' && c.department.trim()
            ? c.department.toLowerCase() === dept.title.toLowerCase()
            : dept.items.includes(c.name),
        )
        .map((c) => c.name);
      const mergedDeptNames =
        isCustomStore || (merchantCategories && merchantCategories.length > 0)
          ? dynamicDeptItems
          : Array.from(new Set([...dept.items, ...dynamicDeptItems]));

      const items = mergedDeptNames.filter((catName) => {
        const meta = activeCategories.find((c) => c.name === catName);
        if (!meta) return false;
        const matchesStory =
          activeStoryId === 'all' ||
          catName === activeStoryId ||
          (activeStoryId === 'Milk' && (catName === 'Milk' || catName === 'Dairy & Eggs')) ||
          (activeStoryId === 'Fruits & Vegetables' &&
            (catName === 'Fruits & Vegetables' || catName === 'Organic & Special Diet')) ||
          (activeStoryId === 'Bakery' &&
            (catName === 'Bakery' || catName === 'Breakfast Food')) ||
          (activeStoryId === 'Snacks & Candy' &&
            (catName === 'Snacks & Candy' || catName === 'Icecream')) ||
          (activeStoryId === 'Beverages' &&
            (catName === 'Beverages' || catName === 'Coffee & Tea' || catName === 'Water & Ice')) ||
          (activeStoryId === 'Fresh Chicken & Meat' &&
            (catName === 'Fresh Chicken & Meat' || catName === 'Fish & Seafood' || catName === 'Cold Cuts')) ||
          (activeStoryId === 'Coffee & Tea' &&
            (catName === 'Coffee & Tea' || catName === 'Beverages' || catName === 'Breakfast Food')) ||
          (activeStoryId === 'Frozen Food' &&
            (catName === 'Frozen Food' || catName === 'Icecream' || catName === 'Water & Ice')) ||
          (activeStoryId === 'Organic & Special Diet' &&
            (catName === 'Organic & Special Diet' || catName === 'Fruits & Vegetables' || catName === 'Grains & Pulses')) ||
          (activeStoryId === 'Household Essentials' &&
            ['Household Essentials', 'Cleaning & Laundry', 'Personal Care', 'Baby', 'Pet Care'].includes(
              catName,
            ));
        if (!matchesStory) return false;
        if (!q) return true;
        return (
          catName.toLowerCase().includes(q) ||
          meta.subcategories.some((s) => s.toLowerCase().includes(q))
        );
      });
      return { ...dept, items };
    }).filter((d) => d.items.length > 0);
  }, [activeCategories, searchQuery, activeStoryId, isCustomStore, merchantCategories, merchantDepartments]);

  // Basket totals
  const basketItems = useMemo(() => Object.values(basket).filter((i) => i.qty > 0), [basket]);
  const totalCount = useMemo(
    () => basketItems.reduce((sum, item) => sum + item.qty, 0),
    [basketItems],
  );
  const subtotalQar = useMemo(
    () => basketItems.reduce((sum, item) => sum + item.price * item.qty, 0),
    [basketItems],
  );
  const discountQar = useMemo(
    () => subtotalQar * appliedDiscountRate,
    [subtotalQar, appliedDiscountRate],
  );
  const deliveryFeeQar = useMemo(() => {
    if (subtotalQar === 0) return 0;
    if (deliveryWindowFee === 5 && subtotalQar >= 75) return 0;
    return deliveryWindowFee;
  }, [subtotalQar, deliveryWindowFee]);
  const finalTotalQar = Math.max(0, subtotalQar - discountQar + deliveryFeeQar);

  const adjustBasket = (item: StorefrontItem, delta: number) => {
    setBasket((prev) => {
      const existing = prev[item.id];
      const currentQty = existing ? existing.qty : 0;
      const nextQty = Math.max(0, currentQty + delta);
      if (nextQty === 0) {
        const clone = { ...prev };
        delete clone[item.id];
        return clone;
      }
      return {
        ...prev,
        [item.id]: {
          ...item,
          qty: nextQty,
        },
      };
    });
  };

  const openAisleDrawer = (catName: string, initialSub = 'All') => {
    setDrawerCategory(catName);
    setDrawerSubFilter(initialSub);
  };

  const handleApplyPromo = () => {
    const code = promoCodeInput.trim().toUpperCase();
    if (!code) {
      setAppliedDiscountRate(0);
      showToast('Promo code cleared');
      return;
    }
    if (isCustomStore) {
      const matched = coupons.find((c) => c.active && c.code.trim().toUpperCase() === code);
      if (!matched) {
        setAppliedDiscountRate(0);
        showToast(`Promo code "${code}" is not active for this store`);
        return;
      }
      const pctMatch = matched.description.match(/(\d+)\s*%/);
      const rate = pctMatch ? Math.min(0.8, Number(pctMatch[1]) / 100) : 0.1;
      setAppliedDiscountRate(rate);
      showToast(`Promo code ${code} applied (${Math.round(rate * 100)}% OFF)`);
      return;
    }
    if (code === 'FRESH15' || code === 'FRESH25') {
      setAppliedDiscountRate(0.15);
      showToast(`Promo code ${code} applied (15% OFF)`);
    } else {
      setAppliedDiscountRate(0.15);
      showToast(`Code ${code} applied!`);
    }
  };

  const primaryAddress: SavedQnasAddress | null =
    addresses.find((a) => a.id === selectedAddressId) || addresses[0] || null;

  const customerOrders = useMemo(() => {
    if (!isCustomerLoggedIn) return [];
    const myDigits = normalizePhoneKey(customerPhone);
    return orders.filter((o) => {
      if (trackedOrderNo && o.orderNo === trackedOrderNo) return true;
      if (!myDigits) return false;
      return normalizePhoneKey(o.phone) === myDigits;
    });
  }, [isCustomerLoggedIn, customerPhone, orders, trackedOrderNo]);

  const activeTrackedOrder = useMemo(() => {
    if (customerOrders.length === 0) return null;
    return (
      customerOrders.find((o) => trackedOrderNo && o.orderNo === trackedOrderNo) ||
      customerOrders[0]
    );
  }, [customerOrders, trackedOrderNo]);

  const customerTotalSpent = useMemo(
    () =>
      customerOrders.reduce((sum, o) => {
        const parsed = parseFloat(String(o.total).replace(/[^0-9.]/g, '')) || 0;
        return sum + parsed;
      }, 0),
    [customerOrders],
  );

  const paymentMethodLabel = useMemo(() => {
    if (selectedPayMethod === 'cod') return 'Cash on Delivery (QAR)';
    if (selectedPayMethod === 'fawran') return 'Fawran / QPay Instant Transfer';
    if (selectedPayMethod === 'applepay') return 'Apple Pay / Contactless NFC';
    const card = savedCards.find((c) => c.id === selectedPayMethod);
    if (card) return `${card.brand} •••• ${card.last4}`;
    return 'Cash on Delivery (QAR)';
  }, [selectedPayMethod, savedCards]);

  const buildOrderPayload = (orderNumber: string): WhatsAppOrderPayload => ({
    orderNo: orderNumber,
    storeName: branding.storeName || (isCustomStore ? 'New Store' : 'Daily Essentials'),
    storeDomain:
      branding.customDomain && branding.customDomain !== '—'
        ? branding.customDomain
        : typeof window !== 'undefined'
          ? window.location.host
          : 'grocerflow.app',
    merchantPhone: branding.whatsappNumber || '+974 5000 1234',
    customerName: isCustomerLoggedIn ? customerName || customerPhone : 'Guest Customer (Sign In Required)',
    customerPhone: isCustomerLoggedIn ? customerPhone : '+974 •••• ••••',
    addressLabel: isCustomerLoggedIn
      ? primaryAddress
        ? primaryAddress.label
        : 'No Address Added'
      : 'Pending Login',
    addressDetails: isCustomerLoggedIn
      ? primaryAddress
        ? `Zone ${primaryAddress.zone}, ${primaryAddress.street}, ${primaryAddress.building}${primaryAddress.unit ? `, ${primaryAddress.unit}` : ''}`
        : 'No delivery address added yet'
      : 'Sign in to select delivery address',
    addressNote: isCustomerLoggedIn && primaryAddress?.note ? primaryAddress.note : undefined,
    deliveryWindowLabel:
      deliveryWindowFee === 10
        ? 'Express Rush (25 - 30 mins)'
        : 'Standard Slot (45 - 60 mins)',
    paymentMethodLabel,
    items: basketItems.map((b) => ({
      id: b.id,
      name: b.name,
      unit: b.unit,
      qty: b.qty,
      price: b.price,
    })),
    subtotal: subtotalQar,
    discount: discountQar,
    promoCode: promoCodeInput || (isCustomStore ? '' : 'FRESH15'),
    deliveryFee: deliveryFeeQar,
    total: finalTotalQar,
    currency: branding.currencyCode || 'QAR',
    customTemplate: branding.orderTemplate,
  });

  const whatsappPreview = useMemo(
    () => buildWhatsAppOrderUrl(buildOrderPayload(trackedOrderNo || generateOrderNumber())),
    [
      trackedOrderNo,
      branding.storeName,
      branding.customDomain,
      branding.whatsappNumber,
      isCustomerLoggedIn,
      customerName,
      customerPhone,
      primaryAddress,
      deliveryWindowFee,
      paymentMethodLabel,
      basketItems,
      subtotalQar,
      discountQar,
      promoCodeInput,
      deliveryFeeQar,
      finalTotalQar,
    ],
  );

  const handleCompleteWhatsAppOrder = () => {
    if (!isCustomerLoggedIn) {
      setShowWaCheckoutModal(false);
      setDrawerCategory(null);
      setScreen('login');
      showToast('Please sign in with your Qatar mobile number (+974) to place your order');
      return;
    }
    if (basketItems.length === 0) {
      showToast('Add at least 1 grocery item to checkout');
      return;
    }
    const orderNum = generateOrderNumber();
    const payload = buildOrderPayload(orderNum);
    const { sanitizedPhone } = triggerWhatsAppOrderIntent(payload);

    createStoreOrder({
      orderNo: orderNum,
      customer: customerName || customerPhone,
      phone: customerPhone,
      status: 'PENDING_WHATSAPP',
      total: `QAR ${finalTotalQar.toFixed(2)}`,
      address: primaryAddress
        ? `${primaryAddress.label} • Zone ${primaryAddress.zone}, ${primaryAddress.street}, ${primaryAddress.building}`
        : 'No delivery address added',
      itemsCount: totalCount,
      channel: 'WhatsApp',
      deliveryFee: deliveryFeeQar === 0 ? 'FREE' : `QAR ${deliveryFeeQar.toFixed(2)}`,
      lineItems: basketItems.map((b) => ({
        name: b.name,
        variantQty: `${b.unit} × ${b.qty}`,
        amount: `QAR ${(b.price * b.qty).toFixed(2)}`,
      })),
      timestamp: 'Just now',
    });

    setTrackedOrderNo(orderNum);
    setShowWaCheckoutModal(false);
    setDrawerCategory(null);
    setScreen('tracking');
    showToast(`Order ${orderNum} sent via WhatsApp (+${sanitizedPhone})! Tracking your live delivery.`);
  };

  const shareBasketPayload = useMemo(
    () => ({
      storeName: branding.storeName || (isCustomStore ? 'New Store' : 'Daily Essentials'),
      storeDomain:
        branding.customDomain && branding.customDomain !== '—'
          ? branding.customDomain
          : typeof window !== 'undefined'
            ? window.location.host
            : 'grocerflow.app',
      senderName: isCustomerLoggedIn ? customerName : undefined,
      items: basketItems.map((b) => ({
        id: b.id,
        name: b.name,
        unit: b.unit,
        qty: b.qty,
        price: b.price,
      })),
      currency: branding.currencyCode || 'QAR',
      subtotal: subtotalQar,
      discount: discountQar,
      promoCode: promoCodeInput || (isCustomStore ? '' : 'FRESH15'),
      total: Math.max(0, subtotalQar - discountQar),
    }),
    [
      branding.storeName,
      branding.customDomain,
      branding.currencyCode,
      isCustomStore,
      isCustomerLoggedIn,
      customerName,
      basketItems,
      subtotalQar,
      discountQar,
      promoCodeInput,
    ],
  );

  const shareBasketPreview = useMemo(
    () => buildShareBasketWhatsAppUrl(shareBasketPayload),
    [shareBasketPayload],
  );

  const handleShareBasket = () => {
    if (basketItems.length === 0) {
      showToast('Add at least 1 grocery item to share your basket');
      return;
    }
    triggerShareBasketWhatsAppIntent(shareBasketPayload);
    setShowShareBasketPreview(true);
    showToast('Opened WhatsApp with your pre-filled basket list to share with friends or family!');
  };

  const activeAisleMeta = useMemo(
    () => activeCategories.find((c) => c.name === drawerCategory) || null,
    [activeCategories, drawerCategory],
  );

  const drawerAllCategoryProducts = useMemo(() => {
    if (!drawerCategory) return [];
    if (isCustomStore || merchantProducts.length > 0) {
      return merchantStorefrontItems.filter(
        (m) => m.category?.toLowerCase() === drawerCategory.toLowerCase(),
      );
    }
    return getCategoryProducts(drawerCategory);
  }, [isCustomStore, drawerCategory, merchantProducts.length, merchantStorefrontItems]);

  const drawerProducts = useMemo(() => {
    if (!drawerCategory) return [];
    if (drawerSubFilter === 'All') return drawerAllCategoryProducts;
    return drawerAllCategoryProducts.filter(
      (p) => p.sub.toLowerCase() === drawerSubFilter.toLowerCase(),
    );
  }, [drawerCategory, drawerSubFilter, drawerAllCategoryProducts]);

  return (
    <div className="min-h-screen overflow-x-clip bg-light-surface-container-low dark:bg-dark-background text-light-on-surface dark:text-dark-on-surface font-body">
      <div className="hidden" aria-hidden="true" />

      {/* Responsive Auto-Layout Storefront PWA Viewport Container (Mobile, Tablet & Web) */}
      <div className="w-full max-w-[1280px] mx-auto min-h-screen overflow-x-clip bg-light-surface dark:bg-dark-surface shadow-2xl border-x border-light-outline-variant/20 dark:border-dark-outline-variant/20 relative flex flex-col justify-between">
        {/* =========================================================
            SCREEN 1: STOREFRONT 2 — DAILY ESSENTIALS (SHOP)
           ========================================================= */}
        {screen === 'shop' && (
          <div className="pb-52">
            {/* Compact Sticky Header & Search Bar */}
            <header className="sticky top-0 z-40 bg-light-surface/95 dark:bg-dark-surface/95 backdrop-blur-md border-b border-light-outline-variant/30 dark:border-dark-outline-variant/30 px-4 sm:px-6 lg:px-8 pt-3 pb-3 transition-colors">
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div className="w-9 h-9 rounded-lg bg-light-primary text-light-on-primary flex items-center justify-center shadow-xs shrink-0 overflow-hidden">
                    {(isDark ? branding.darkLogoUrl || branding.lightLogoUrl : branding.lightLogoUrl || branding.darkLogoUrl) ? (
                      <img
                        src={
                          isDark
                            ? branding.darkLogoUrl || branding.lightLogoUrl
                            : branding.lightLogoUrl || branding.darkLogoUrl
                        }
                        alt={`${branding.storeName || 'Store'} logo`}
                        className="w-full h-full object-cover bg-white dark:bg-dark-surface"
                      />
                    ) : (
                      <Icon name="shopping_basket" className="text-[21px]" filled />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h1 className="font-headline font-bold text-[17px] sm:text-[18px] leading-tight tracking-tight text-light-on-surface dark:text-dark-on-surface break-words">
                        {branding.storeName || (isCustomStore ? 'New Store' : 'Daily Essentials')}
                      </h1>
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded-xs text-[11px] font-mono font-medium bg-light-primary-container text-light-on-primary-container shrink-0">
                        OPEN
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (!isCustomerLoggedIn) {
                          setScreen('login');
                          showToast('Sign in to select your QNAS delivery address');
                        } else {
                          setScreen('addresses');
                        }
                      }}
                      className="max-w-full text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center gap-1 mt-0.5 text-left hover:text-light-primary dark:hover:text-dark-primary cursor-pointer"
                    >
                      <Icon
                        name="location_on"
                        className="text-[14px] text-light-primary dark:text-dark-primary shrink-0"
                      />
                      <span className="break-words line-clamp-1">
                        {isCustomerLoggedIn
                          ? primaryAddress
                            ? `Zone ${primaryAddress.zone} • ${primaryAddress.label} • 30 min`
                            : 'Add delivery address'
                          : isCustomStore
                            ? branding.storeAddress || 'Sign in for delivery address'
                            : 'Sign in to add delivery address'}
                      </span>
                      <Icon name="expand_more" className="text-[14px] shrink-0" />
                    </button>
                  </div>
                </div>

                {/* Action buttons: PWA Install + Theme Toggle */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <PWAInstallButton compact />
                  <button
                    type="button"
                    onClick={toggleTheme}
                    aria-label="Toggle Dark Mode"
                    className="w-9 h-9 rounded-full bg-light-surface-container dark:bg-dark-surface-container flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high transition-colors cursor-pointer"
                  >
                    <Icon name={isDark ? 'light_mode' : 'dark_mode'} className="text-[19px]" />
                  </button>
                </div>
              </div>

              {/* Unified Search Input */}
              <div className="relative">
                <Icon
                  name="search"
                  className="text-[19px] text-light-on-surface-variant dark:text-dark-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search organic produce, dairy, aisles..."
                  className="w-full h-10 pl-9 pr-9 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container text-[14px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant/70 dark:placeholder:text-dark-on-surface-variant/70 border border-light-outline-variant/60 dark:border-dark-outline-variant/60 focus:outline-none focus:border-light-primary dark:focus:border-dark-primary transition-all"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface cursor-pointer"
                  >
                    <Icon name="cancel" className="text-[17px]" />
                  </button>
                )}
              </div>
            </header>

            <main className="px-4 sm:px-6 lg:px-8 pt-3 space-y-6">
              {/* Story-Ring Quick Category Strip */}
              {(!isCustomStore || activeCategories.length > 0) && (() => {
                const storyItems = isCustomStore
                  ? [
                      { id: 'all', label: 'All Items', icon: 'grid_view', img: '' },
                      ...activeCategories.slice(0, 12).map((c) => ({
                        id: c.name,
                        label: c.name,
                        icon: 'category',
                        img: c.img,
                      })),
                    ]
                  : STORE_STORIES;
                const animateStories = storyItems.length >= 4;

                const renderStoryButton = (
                  st: (typeof storyItems)[number],
                  isDuplicate: boolean,
                ) => {
                  const isActive = activeStoryId === st.id;
                  return (
                    <button
                      key={isDuplicate ? `${st.id}-dup` : st.id}
                      type="button"
                      tabIndex={isDuplicate ? -1 : undefined}
                      onClick={() => {
                        setActiveStoryId((prev) => (prev === st.id ? 'all' : st.id));
                        setActiveStorySubIdx(0);
                      }}
                      className="w-[84px] sm:w-[96px] flex flex-col items-center gap-2 shrink-0 group focus:outline-none cursor-pointer"
                    >
                      <div
                        className={`w-[84px] h-[84px] sm:w-[96px] sm:h-[96px] p-[3px] rounded-full transition-all duration-200 group-active:scale-95 ${
                          isActive
                            ? 'bg-gradient-to-tr from-[#006E0E] via-[#1CC029] to-[#A5F396] shadow-md ring-2 ring-[#1CC029]/40'
                            : 'bg-gradient-to-tr from-[#006E0E] via-[#1CC029] to-[#A5F396]'
                        }`}
                      >
                        <div className="w-full h-full rounded-full bg-light-surface dark:bg-dark-surface p-[3px] flex items-center justify-center overflow-hidden">
                          {st.img ? (
                            <ResilientImage
                              src={st.img}
                              alt={st.label}
                              className="w-full h-full object-cover rounded-full group-hover:scale-110 transition-transform duration-300"
                            />
                          ) : (
                            <div className="w-full h-full rounded-full bg-light-primary-container/60 dark:bg-dark-primary-container/50 flex items-center justify-center text-light-primary dark:text-dark-primary">
                              <Icon name={st.icon || 'grid_view'} className="text-[31px]" />
                            </div>
                          )}
                        </div>
                      </div>
                      <span
                        className={`text-[12px] sm:text-[13px] leading-snug tracking-tight w-full text-center break-words whitespace-normal line-clamp-2 ${
                          isActive
                            ? 'font-bold text-light-primary dark:text-dark-primary'
                            : 'font-medium text-light-on-surface dark:text-dark-on-surface'
                        }`}
                      >
                        {st.label}
                      </span>
                    </button>
                  );
                };

                return (
                  <section aria-label="Quick Story Categories" className="-mx-4 sm:mx-0">
                    {animateStories ? (
                      <div
                        className="gf-scroll-strip overflow-hidden py-1.5"
                        onTouchStart={handleMarqueeTouchStart}
                        onTouchMove={(e) =>
                          handleMarqueeTouchMove(e, departmentTrackRefs.current.__stories__ || null)
                        }
                      >
                        <div
                          ref={(el) => {
                            departmentTrackRefs.current.__stories__ = el;
                          }}
                          className="gf-marquee-track gf-marquee-rtl"
                        >
                          <div className="flex items-start gap-3.5 sm:gap-5 pr-3.5 sm:pr-5">
                            {storyItems.map((st) => renderStoryButton(st, false))}
                          </div>
                          <div
                            aria-hidden="true"
                            className="flex items-start gap-3.5 sm:gap-5 pr-3.5 sm:pr-5"
                          >
                            {storyItems.map((st) => renderStoryButton(st, true))}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="gf-scroll-strip flex items-start gap-3.5 sm:gap-5 overflow-x-auto no-scrollbar px-4 sm:px-0 scroll-px-4 sm:scroll-px-0 py-1.5">
                        {storyItems.map((st) => renderStoryButton(st, false))}
                      </div>
                    )}

                  {/* Inline Subcategory Pill Strip */}
                  <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pt-2.5 pb-0.5">
                    {(isCustomStore
                      ? activeStoryId === 'all'
                        ? activeCategories.flatMap((c) =>
                            c.subcategories.slice(0, 2).map((sub) => ({ label: sub, cat: c.name })),
                          )
                        : (
                            activeCategories.find((c) => c.name === activeStoryId)?.subcategories || []
                          ).map((sub) => ({ label: sub, cat: activeStoryId }))
                      : STORY_SUB_MAP[activeStoryId] || STORY_SUB_MAP.all
                    ).map((sub, idx) => {
                      const active = idx === activeStorySubIdx;
                      return (
                        <button
                          key={`${sub.cat}-${sub.label}`}
                          type="button"
                          onClick={() => {
                            setActiveStorySubIdx(idx);
                            openAisleDrawer(sub.cat);
                          }}
                          className={`px-3 py-1.5 rounded-full text-[12px] font-semibold whitespace-nowrap transition-all flex items-center gap-1.5 shrink-0 cursor-pointer ${
                            active
                              ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary shadow-xs'
                              : 'bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant border border-light-outline-variant/50 dark:border-dark-outline-variant/50 hover:border-light-primary/50'
                          }`}
                        >
                          <span>{sub.label}</span>
                          <Icon name="north_east" className="text-[13px] opacity-70" />
                        </button>
                      );
                    })}
                  </div>
                </section>
                );
              })()}

              {/* Promotional Carousel Banner */}
              {activeBannerSlides.length > 0 && (
                <section
                  aria-label="Promotional Offers"
                  onMouseEnter={() => setIsBannerHovered(true)}
                  onMouseLeave={() => setIsBannerHovered(false)}
                  className="relative rounded-2xl overflow-hidden shadow-xs border border-light-outline-variant/30 dark:border-dark-outline-variant/30 select-none"
                >
                  <div className="relative h-36 sm:h-48 lg:h-56 w-full overflow-hidden">
                    <div
                      className="flex h-full w-full transition-transform duration-500 ease-out"
                      style={{ transform: `translateX(-${safeActiveSlide * 100}%)` }}
                    >
                      {activeBannerSlides.map((slide, idx) => (
                        <div
                          key={slide.id}
                          onClick={() => {
                            if (slide.promoCode) {
                              setPromoCodeInput(slide.promoCode);
                              setAppliedDiscountRate(0.15);
                              showToast(`Promo code ${slide.promoCode} applied (15% OFF)`);
                            } else if (slide.categoryTarget) {
                              openAisleDrawer(slide.categoryTarget);
                            }
                          }}
                          className="relative w-full h-full shrink-0 overflow-hidden cursor-pointer"
                        >
                          <ResilientImage
                            src={slide.img}
                            alt={slide.title}
                            className={`w-full h-full object-cover ${
                              idx === safeActiveSlide ? 'hero-ken-burns' : ''
                            }`}
                          />
                          <div
                            className={`absolute inset-0 bg-gradient-to-r ${slide.gradientClass} flex flex-col justify-center px-11 sm:px-14 py-3`}
                          >
                            <span
                              className={`inline-flex items-center gap-1 w-fit px-2 py-0.5 rounded-xs text-[11px] sm:text-[12px] font-mono font-semibold ${slide.tagClass} mb-1.5`}
                            >
                              {slide.tag}
                            </span>
                            <h2 className="font-headline font-bold text-white text-[19px] sm:text-[25px] lg:text-[29px] leading-snug max-w-[260px] sm:max-w-[420px]">
                              {slide.title}
                            </h2>
                            <p className="text-white/85 text-[13px] sm:text-[15px] mt-0.5">
                              {slide.subtitle}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {activeBannerSlides.length > 1 && (
                    <>
                      {/* Prev / Next Controls */}
                      <button
                        type="button"
                        onClick={() =>
                          setActiveSlide(
                            (prev) =>
                              (prev - 1 + activeBannerSlides.length) % activeBannerSlides.length,
                          )
                        }
                        aria-label="Previous slide"
                        className="absolute left-2 top-1/2 -translate-y-1/2 z-20 w-7 h-7 rounded-full bg-black/35 hover:bg-black/55 text-white flex items-center justify-center backdrop-blur-xs transition-colors cursor-pointer"
                      >
                        <Icon name="chevron_left" className="text-[19px]" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setActiveSlide((prev) => (prev + 1) % activeBannerSlides.length)
                        }
                        aria-label="Next slide"
                        className="absolute right-2 top-1/2 -translate-y-1/2 z-20 w-7 h-7 rounded-full bg-black/35 hover:bg-black/55 text-white flex items-center justify-center backdrop-blur-xs transition-colors cursor-pointer"
                      >
                        <Icon name="chevron_right" className="text-[19px]" />
                      </button>

                      {/* Dots Indicator */}
                      <div className="absolute bottom-2.5 right-3 z-20 flex items-center gap-1.5">
                        {activeBannerSlides.map((s, idx) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => setActiveSlide(idx)}
                            aria-label={`Slide ${idx + 1}`}
                            className={`h-1.5 rounded-full transition-all cursor-pointer ${
                              idx === safeActiveSlide ? 'w-4 bg-white' : 'w-1.5 bg-white/45'
                            }`}
                          />
                        ))}
                      </div>

                      {/* Animated Slide Progress Bar */}
                      {!isBannerHovered && (
                        <div className="absolute bottom-0 inset-x-0 h-[3px] bg-white/20 z-20 pointer-events-none">
                          <div
                            key={safeActiveSlide}
                            className="h-full w-full bg-[#4CE349] slide-progress-fill"
                          />
                        </div>
                      )}
                    </>
                  )}
                </section>
              )}

              {/* Snoonu-Style Alternating Marquee & Scrollable Department Shelves (26 Aisles) */}
              <section aria-label="Browse by Department" className="space-y-4">
                {visibleDepartments.map((dept, deptIdx) => {
                  const deptCategories = dept.items
                    .map((catName) => activeCategories.find((c) => c.name === catName))
                    .filter((c): c is NonNullable<typeof c> => Boolean(c));
                  const animateDept = deptCategories.length >= 4;
                  const marqueeDirClass =
                    deptIdx % 2 === 0 ? 'gf-marquee-ltr' : 'gf-marquee-rtl';

                  const renderCategoryCard = (
                    cat: (typeof deptCategories)[number],
                    isDuplicate: boolean,
                  ) => {
                    const isSelected = drawerCategory === cat.name;
                    return (
                      <button
                        key={isDuplicate ? `${cat.name}-dup` : cat.name}
                        type="button"
                        tabIndex={isDuplicate ? -1 : undefined}
                        onClick={() => openAisleDrawer(cat.name)}
                        className={`group w-[112px] sm:w-[132px] lg:w-[140px] shrink-0 flex flex-col justify-between rounded-2xl p-2.5 sm:p-3 text-left transition-all duration-200 bg-light-surface-container-low dark:bg-dark-surface-container border cursor-pointer overflow-hidden ${
                          isSelected
                            ? 'border-light-primary dark:border-dark-primary ring-2 ring-light-primary/20'
                            : 'border-light-outline-variant/35 dark:border-dark-outline-variant/35 hover:border-light-primary/40'
                        } active:scale-[0.97]`}
                      >
                        <span className="w-full font-headline font-semibold text-[12px] sm:text-[13px] leading-snug text-light-on-surface dark:text-dark-on-surface break-words whitespace-normal">
                          {cat.name}
                        </span>
                        <div className="mt-2 w-full h-16 sm:h-20 rounded-xl overflow-hidden bg-light-surface-container-lowest dark:bg-dark-surface-container-high shadow-xs shrink-0">
                          <ResilientImage
                            src={cat.img}
                            alt={cat.name}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        </div>
                      </button>
                    );
                  };

                  return (
                    <div key={dept.title} className="space-y-2.5">
                      <div className="flex flex-wrap items-end justify-between px-0.5 gap-2">
                        <div className="min-w-0 flex-1">
                          <h3 className="font-headline font-bold text-[16px] text-light-on-surface dark:text-dark-on-surface leading-tight break-words">
                            {dept.title}
                          </h3>
                          <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant break-words">
                            {dept.subtitle}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container">
                            {dept.badge}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => scrollDepartmentShelf(dept.title, 'left')}
                              aria-label={`Scroll ${dept.title} left`}
                              className="w-6 h-6 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant/50 dark:border-dark-outline-variant/50 text-light-on-surface dark:text-dark-on-surface hover:bg-light-primary hover:text-light-on-primary dark:hover:bg-dark-primary dark:hover:text-dark-on-primary flex items-center justify-center transition-colors shadow-2xs cursor-pointer"
                            >
                              <Icon name="chevron_left" className="text-[17px]" />
                            </button>
                            <button
                              type="button"
                              onClick={() => scrollDepartmentShelf(dept.title, 'right')}
                              aria-label={`Scroll ${dept.title} right`}
                              className="w-6 h-6 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant/50 dark:border-dark-outline-variant/50 text-light-on-surface dark:text-dark-on-surface hover:bg-light-primary hover:text-light-on-primary dark:hover:bg-dark-primary dark:hover:text-dark-on-primary flex items-center justify-center transition-colors shadow-2xs cursor-pointer"
                            >
                              <Icon name="chevron_right" className="text-[17px]" />
                            </button>
                          </div>
                        </div>
                      </div>

                      {animateDept ? (
                        <div
                          className="gf-scroll-strip overflow-hidden -mx-4 sm:mx-0 pb-1"
                          onTouchStart={handleMarqueeTouchStart}
                          onTouchMove={(e) =>
                            handleMarqueeTouchMove(
                              e,
                              departmentTrackRefs.current[dept.title] || null,
                            )
                          }
                        >
                          <div
                            ref={(el) => {
                              departmentTrackRefs.current[dept.title] = el;
                            }}
                            className={`gf-marquee-track ${marqueeDirClass}`}
                          >
                            <div className="flex items-stretch gap-2.5 sm:gap-3.5 pr-2.5 sm:pr-3.5">
                              {deptCategories.map((cat) => renderCategoryCard(cat, false))}
                            </div>
                            <div
                              aria-hidden="true"
                              className="flex items-stretch gap-2.5 sm:gap-3.5 pr-2.5 sm:pr-3.5"
                            >
                              {deptCategories.map((cat) => renderCategoryCard(cat, true))}
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div
                          ref={(el) => {
                            departmentScrollRefs.current[dept.title] = el;
                          }}
                          className="gf-scroll-strip flex items-stretch gap-2.5 sm:gap-3.5 overflow-x-auto no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0 scroll-px-4 sm:scroll-px-0 pb-1 scroll-smooth"
                        >
                          {deptCategories.map((cat) => renderCategoryCard(cat, false))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </section>

              {/* Popular Groceries Catalog Grid (Synced with Merchant CMS) */}
              <section aria-label="Popular Products" className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-headline font-bold text-[16px] text-light-on-surface dark:text-dark-on-surface">
                      Popular Groceries
                    </h3>
                    <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant break-words">
                      Tap + to add items directly to your WhatsApp basket
                    </p>
                  </div>
                  <span className="text-[12px] font-mono text-light-primary dark:text-dark-primary font-semibold shrink-0">
                    {filteredPopularProducts.length} items
                  </span>
                </div>

                {filteredPopularProducts.length === 0 ? (
                  <div className="py-12 px-4 text-center rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/30 dark:border-dark-outline-variant/30">
                    <Icon
                      name={searchQuery.trim() ? 'search_off' : 'storefront'}
                      className="text-[37px] text-light-on-surface-variant/60 mb-1"
                    />
                    <p className="text-[15px] font-semibold text-light-on-surface dark:text-dark-on-surface break-words">
                      {searchQuery.trim()
                        ? `No items match "${searchQuery}"`
                        : `${branding.storeName || 'New Store'} catalog is empty`}
                    </p>
                    {!searchQuery.trim() && isCustomStore && (
                      <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1 max-w-md mx-auto">
                        Add categories, products, and slide banners in the Merchant Portal to populate this storefront.
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4">
                    {filteredPopularProducts.map((p) => {
                      const inCart = basket[p.id]?.qty || 0;
                      return (
                        <article
                          key={p.id}
                          className="group min-w-0 bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-2xl border border-light-outline-variant/40 dark:border-dark-outline-variant/40 overflow-hidden shadow-xs hover:shadow-md transition-all flex flex-col justify-between"
                        >
                          <div className="min-w-0">
                            <div className="relative h-28 sm:h-36 w-full bg-light-surface-container-low dark:bg-dark-surface-container-high overflow-hidden">
                              <ResilientImage
                                src={p.img}
                                alt={p.name}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                              />
                              <div className="absolute top-2 left-2 right-2 flex items-start justify-between gap-1 pointer-events-none">
                                <span className="px-1.5 py-0.5 rounded-xs text-[10px] sm:text-[11px] font-mono font-medium bg-black/55 text-white backdrop-blur-xs break-words max-w-[65%] leading-tight">
                                  {p.sub}
                                </span>
                                {p.badge && (
                                  <span className="px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold bg-[#BA1A1A] text-white shadow-xs shrink-0">
                                    {p.badge}
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="p-2.5 pb-1 min-w-0">
                              <h4 className="font-headline font-semibold text-[14px] leading-snug text-light-on-surface dark:text-dark-on-surface break-words whitespace-normal">
                                {p.name}
                              </h4>
                              <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5 break-words whitespace-normal">
                                {p.unit}
                              </p>
                            </div>
                          </div>

                          <div
                            className="p-2.5 pt-1.5 flex flex-wrap items-center justify-between gap-1.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <span className="font-mono font-semibold text-[13px] sm:text-[14px] text-light-on-surface dark:text-dark-on-surface shrink-0">
                              QAR {p.price.toFixed(2)}
                            </span>

                            {inCart === 0 ? (
                              <button
                                type="button"
                                onClick={() => adjustBasket(p, 1)}
                                aria-label={`Add ${p.name}`}
                                className="h-7 px-2.5 rounded-md bg-light-primary text-light-on-primary hover:bg-light-primary-dim text-[13px] font-medium flex items-center gap-1 shadow-xs active:scale-95 transition-transform shrink-0 cursor-pointer"
                              >
                                <Icon name="add" className="text-[16px]" />
                                <span>Add</span>
                              </button>
                            ) : (
                              <div className="flex items-center bg-light-primary-container dark:bg-dark-primary-container rounded-md p-0.5 gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => adjustBasket(p, -1)}
                                  aria-label={`Decrease ${p.name}`}
                                  className="w-6 h-6 rounded-xs bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface flex items-center justify-center text-[15px] font-bold shadow-xs cursor-pointer"
                                >
                                  −
                                </button>
                                <span className="font-mono font-semibold text-[13px] text-light-on-primary-container dark:text-dark-on-primary-container min-w-[14px] text-center">
                                  {inCart}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => adjustBasket(p, 1)}
                                  aria-label={`Increase ${p.name}`}
                                  className="w-6 h-6 rounded-xs bg-light-primary text-light-on-primary flex items-center justify-center text-[15px] font-bold shadow-xs cursor-pointer"
                                >
                                  +
                                </button>
                              </div>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Store Brand Contact & Details Footer */}
              <section
                aria-label="Store Contact and Details"
                className="rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/40 dark:border-dark-outline-variant/40 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-xl bg-light-primary text-light-on-primary flex items-center justify-center shrink-0 overflow-hidden">
                    {(isDark ? branding.darkLogoUrl || branding.lightLogoUrl : branding.lightLogoUrl || branding.darkLogoUrl) ? (
                      <img
                        src={
                          isDark
                            ? branding.darkLogoUrl || branding.lightLogoUrl
                            : branding.lightLogoUrl || branding.darkLogoUrl
                        }
                        alt={`${branding.storeName || 'Store'} logo`}
                        className="w-full h-full object-cover bg-white dark:bg-dark-surface"
                      />
                    ) : (
                      <Icon name="storefront" className="text-[22px]" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <h3 className="font-headline font-bold text-[15px] text-light-on-surface dark:text-dark-on-surface break-words">
                      {branding.storeName || 'Daily Essentials'}
                    </h3>
                    {branding.tagline && (
                      <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant break-words">
                        {branding.tagline}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant break-words">
                      {branding.storeAddress && <span>{branding.storeAddress}</span>}
                      {branding.openingHours && <span>• {branding.openingHours}</span>}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap sm:flex-col sm:items-end gap-1.5 text-[12px] font-mono min-w-0 sm:shrink-0">
                  <span className="text-light-primary dark:text-dark-primary font-semibold break-words">
                    WhatsApp: {branding.whatsappNumber || '+974 5000 1234'}
                  </span>
                  {branding.supportPhone && (
                    <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant break-words">
                      Support: {branding.supportPhone}
                    </span>
                  )}
                  {branding.storeEmail && (
                    <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant break-all">
                      {branding.storeEmail}
                    </span>
                  )}
                </div>
              </section>

              {/* Google Maps Platform, Maps Grounding, Image Studio 2.1 & Multi-Turn Gemini Chatbot */}
              <GeminiMapsStudio compact className="hidden" />
            </main>
          </div>
        )}

        {/* =========================================================
            SCREEN 3: YOUR CART — DAILY ESSENTIALS
           ========================================================= */}
        {screen === 'cart' && (
          <div className="pb-52">
            <header className="sticky top-0 z-40 bg-light-surface/95 dark:bg-dark-surface/95 backdrop-blur-md px-4 sm:px-6 lg:px-8 pt-3 pb-2.5 border-b border-light-outline-variant/20 dark:border-dark-outline-variant/20 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setScreen('shop')}
                    className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container flex items-center justify-center text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container transition-colors shrink-0 cursor-pointer"
                  >
                    <Icon name="arrow_back" className="text-[18px]" />
                  </button>
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    <h1 className="font-headline font-bold text-[17px] leading-tight">
                      Your Cart
                    </h1>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-light-primary-container text-light-on-primary-container shrink-0">
                      {totalCount} {totalCount === 1 ? 'Item' : 'Items'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleShareBasket}
                    disabled={basketItems.length === 0}
                    aria-label="Share Basket via WhatsApp"
                    className="min-h-8 h-auto py-1 px-2.5 rounded-lg text-[11px] font-semibold bg-[#25D366]/15 text-[#006E0E] dark:text-[#25D366] hover:bg-[#25D366]/25 disabled:opacity-50 transition-colors flex items-center gap-1 cursor-pointer"
                  >
                    <Icon name="share" className="text-[15px] shrink-0" />
                    <span>Share Basket</span>
                  </button>
                  {basketItems.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setBasket({});
                        showToast('Cart cleared');
                      }}
                      className="min-h-8 h-auto py-1 px-2.5 rounded-lg text-[11px] font-medium text-red-600 hover:bg-red-500/10 transition-colors flex items-center gap-1 cursor-pointer"
                    >
                      <Icon name="delete_sweep" className="text-[15px] shrink-0" />
                      <span>Clear</span>
                    </button>
                  )}
                </div>
              </div>

              <p className="pl-11.5 text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant break-words whitespace-normal leading-snug">
                {branding.storeName || 'Daily Essentials'} •{' '}
                {isCustomerLoggedIn
                  ? primaryAddress
                    ? `Zone ${primaryAddress.zone} (${primaryAddress.label})`
                    : 'No delivery address added'
                  : 'Guest Cart • Sign in at checkout'}
              </p>
            </header>

            <main className="px-4 sm:px-6 lg:px-8 pt-4 lg:grid lg:grid-cols-12 lg:gap-6 space-y-4 lg:space-y-0">
              <div className="lg:col-span-7 space-y-4 min-w-0">
              {/* Free Express Delivery Progress Banner */}
              <section className="p-3 rounded-xl bg-light-primary-container/35 dark:bg-dark-primary-container/25 border border-light-primary/20">
                <div className="flex items-start justify-between gap-2 text-[12px] mb-1.5">
                  <div className="font-medium flex items-start gap-1.5 min-w-0 flex-1 text-light-on-surface dark:text-dark-on-surface break-words leading-snug">
                    <Icon
                      name="local_shipping"
                      className="text-[16px] text-light-primary dark:text-dark-primary shrink-0 mt-0.5"
                    />
                    {subtotalQar >= 79.5 ? (
                      <span>
                        Unlocked <strong className="text-light-primary dark:text-dark-primary">Free Express Delivery!</strong>
                      </span>
                    ) : (
                      <span>
                        You are{' '}
                        <strong className="font-mono text-light-primary dark:text-dark-primary">
                          QAR {(79.5 - subtotalQar).toFixed(2)}
                        </strong>{' '}
                        away from Free Express Delivery!
                      </span>
                    )}
                  </div>
                  <span className="font-mono text-[11px] font-semibold text-light-primary dark:text-dark-primary shrink-0">
                    {Math.min(100, Math.round((subtotalQar / 79.5) * 100))}%
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-light-surface-container-highest dark:bg-dark-surface-container-high overflow-hidden">
                  <div
                    className="h-full bg-light-primary rounded-full transition-all duration-300"
                    style={{ width: `${Math.min(100, (subtotalQar / 79.5) * 100)}%` }}
                  />
                </div>
              </section>

              {/* Cart Items List */}
              {basketItems.length === 0 ? (
                <div className="py-12 px-4 text-center rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/30 dark:border-dark-outline-variant/30 space-y-3">
                  <div className="w-12 h-12 rounded-full bg-light-primary-container/40 text-light-primary mx-auto flex items-center justify-center">
                    <Icon name="shopping_basket" className="text-[24px]" />
                  </div>
                  <div>
                    <h3 className="font-headline font-bold text-[15px]">Your basket is empty</h3>
                    <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5 break-words">
                      {activeCategories.length > 0
                        ? `Explore ${activeCategories.length} store aisles to start your order`
                        : 'Add products in the Merchant Portal to start accepting orders'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setScreen('shop')}
                    className="px-4 py-2 rounded-xl bg-light-primary text-light-on-primary text-[12px] font-bold cursor-pointer"
                  >
                    Browse Groceries
                  </button>
                </div>
              ) : (
                <section className="space-y-2.5">
                  {basketItems.map((item) => (
                    <article
                      key={item.id}
                      className="p-3 rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/40 dark:border-dark-outline-variant/40 flex items-start gap-3 shadow-xs overflow-hidden"
                    >
                      <ResilientImage
                        src={item.img}
                        alt={item.name}
                        className="w-16 h-16 rounded-lg object-cover shrink-0 bg-light-surface-container"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-1.5">
                          <div className="min-w-0 flex-1">
                            <span className="inline-block px-1.5 py-0.5 rounded-xs text-[9px] font-mono font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 mb-0.5 max-w-full break-words">
                              {item.badge || 'ORGANIC'}
                            </span>
                            <h3 className="font-headline font-semibold text-[13px] leading-snug break-words whitespace-normal">
                              {item.name}
                            </h3>
                          </div>
                          <button
                            type="button"
                            onClick={() => adjustBasket(item, -item.qty)}
                            aria-label={`Remove ${item.name}`}
                            className="text-light-on-surface-variant hover:text-red-600 p-0.5 shrink-0 cursor-pointer"
                          >
                            <Icon name="close" className="text-[16px]" />
                          </button>
                        </div>
                        <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant break-words whitespace-normal mt-0.5">
                          {item.unit} • QAR {item.price.toFixed(2)} each
                        </p>
                        <div className="flex flex-wrap items-center justify-between gap-2 mt-2">
                          <span className="font-mono font-bold text-[13px] text-light-on-surface dark:text-dark-on-surface shrink-0">
                            QAR {(item.price * item.qty).toFixed(2)}
                          </span>
                          <div className="flex items-center bg-light-surface-container-low dark:bg-dark-surface-container-high rounded-lg border border-light-outline-variant/50 dark:border-dark-outline-variant/50 p-0.5 gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => adjustBasket(item, -1)}
                              className="w-6 h-6 rounded-md bg-light-surface dark:bg-dark-surface flex items-center justify-center font-bold text-[13px] shadow-xs cursor-pointer"
                            >
                              −
                            </button>
                            <span className="font-mono font-semibold text-[12px] min-w-[14px] text-center">
                              {item.qty}
                            </span>
                            <button
                              type="button"
                              onClick={() => adjustBasket(item, 1)}
                              className="w-6 h-6 rounded-md bg-light-primary text-light-on-primary flex items-center justify-center font-bold text-[13px] shadow-xs cursor-pointer"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      </div>
                    </article>
                  ))}
                </section>
              )}
              </div>

              <div className="lg:col-span-5 space-y-4 min-w-0">
              {/* Delivery Window Selector */}
              <section className="p-3.5 rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/40 dark:border-dark-outline-variant/40 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-headline font-semibold text-[13px] flex items-center gap-1.5">
                    <Icon
                      name="schedule"
                      className="text-[16px] text-light-primary dark:text-dark-primary shrink-0"
                    />
                    <span>Delivery Window</span>
                  </h2>
                  <span className="text-[11px] font-mono text-light-primary dark:text-dark-primary shrink-0">
                    Today
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setDeliveryWindowFee(5)}
                    className={`p-2.5 rounded-lg border-2 text-left cursor-pointer min-w-0 ${
                      deliveryWindowFee === 5
                        ? 'border-light-primary bg-light-primary-container/20'
                        : 'border-light-outline-variant/50 dark:border-dark-outline-variant/50'
                    }`}
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                      <span className="text-[11px] font-bold leading-snug break-words">
                        Standard Delivery
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-light-primary shrink-0">
                        QAR 5.00
                      </span>
                    </div>
                    <p className="text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1 break-words leading-snug">
                      Today, 4:00 PM - 5:00 PM
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeliveryWindowFee(10)}
                    className={`p-2.5 rounded-lg border-2 text-left cursor-pointer min-w-0 ${
                      deliveryWindowFee === 10
                        ? 'border-light-primary bg-light-primary-container/20'
                        : 'border-light-outline-variant/50 dark:border-dark-outline-variant/50'
                    }`}
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                      <span className="text-[11px] font-bold leading-snug break-words">
                        Express Rush
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-light-on-surface-variant shrink-0">
                        QAR 10.00
                      </span>
                    </div>
                    <p className="text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1 break-words leading-snug">
                      Within 25 - 30 mins
                    </p>
                  </button>
                </div>
              </section>

              {/* Order Summary Card */}
              <section className="p-3.5 rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/40 dark:border-dark-outline-variant/40 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-headline font-semibold text-[13px]">Order Summary</h2>
                  {appliedDiscountRate > 0 && promoCodeInput && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 shrink-0">
                      <Icon name="sell" className="text-[12px]" />
                      {promoCodeInput} Applied
                    </span>
                  )}
                </div>

                <div className="space-y-1.5 text-[12px] pt-1">
                  <div className="flex items-baseline justify-between gap-3 text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <span className="min-w-0 break-words">Cart Subtotal ({totalCount} items)</span>
                    <span className="font-mono shrink-0 text-right">QAR {subtotalQar.toFixed(2)}</span>
                  </div>
                  <div className="flex items-baseline justify-between gap-3 text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <span className="min-w-0 break-words">Delivery Fee</span>
                    <span className="font-mono shrink-0 text-right">
                      {deliveryFeeQar === 0 ? 'FREE' : `QAR ${deliveryFeeQar.toFixed(2)}`}
                    </span>
                  </div>
                  {discountQar > 0 && (
                    <div className="flex items-baseline justify-between gap-3 text-emerald-600 dark:text-emerald-400 font-medium">
                      <span className="min-w-0 break-words">
                        Promotional Savings ({Math.round(appliedDiscountRate * 100)}%)
                      </span>
                      <span className="font-mono shrink-0 text-right">-QAR {discountQar.toFixed(2)}</span>
                    </div>
                  )}
                  <div className="border-t border-light-outline-variant/40 dark:border-dark-outline-variant/40 pt-2 flex flex-wrap justify-between items-baseline gap-2">
                    <span className="font-headline font-bold text-[14px]">Total Amount</span>
                    <span className="font-mono font-bold text-[18px] text-light-primary dark:text-dark-primary shrink-0">
                      QAR {finalTotalQar.toFixed(2)}
                    </span>
                  </div>
                </div>

                {/* Direct Send Order & Share Basket via WhatsApp CTAs in Cart Summary */}
                <div className="pt-2 space-y-2">
                  <button
                    type="button"
                    onClick={handleCompleteWhatsAppOrder}
                    disabled={basketItems.length === 0}
                    className="w-full min-h-11 h-auto py-2.5 px-3 rounded-xl bg-[#25D366] hover:bg-[#1ebe5b] disabled:opacity-50 text-[#002114] font-headline font-bold text-[13px] flex items-center justify-center gap-2 text-center shadow-sm cursor-pointer transition-colors"
                  >
                    <Icon name="chat" className="text-[18px] shrink-0" />
                    <span className="break-words whitespace-normal leading-snug">
                      Send Order via WhatsApp
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleShareBasket}
                    disabled={basketItems.length === 0}
                    aria-label="Share Basket with friends or family on WhatsApp"
                    className="w-full min-h-10 h-auto py-2 px-3 rounded-xl border border-[#25D366] bg-[#25D366]/10 hover:bg-[#25D366]/20 disabled:opacity-50 text-light-on-surface dark:text-dark-on-surface font-headline font-semibold text-[12px] flex items-center justify-center gap-2 text-center cursor-pointer transition-colors"
                  >
                    <Icon name="share" className="text-[16px] text-[#006E0E] dark:text-[#25D366] shrink-0" />
                    <span className="break-words whitespace-normal leading-snug">
                      Share Basket with Friends or Family
                    </span>
                  </button>

                  {showShareBasketPreview && basketItems.length > 0 && (
                    <div
                      aria-label="Pre-filled WhatsApp Share Basket Message"
                      className="p-2.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface border border-light-outline-variant/50 space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-[10px] font-semibold text-light-primary break-words">
                          PRE-FILLED WHATSAPP BASKET SHARE MESSAGE
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            if (navigator.clipboard) {
                              navigator.clipboard.writeText(shareBasketPreview.message);
                              showToast('Shared basket message copied to clipboard');
                            }
                          }}
                          className="text-[10px] font-mono font-semibold text-light-primary underline shrink-0 cursor-pointer"
                        >
                          Copy Message
                        </button>
                      </div>
                      <pre className="max-h-32 overflow-y-auto whitespace-pre-wrap break-words font-mono text-[10px] text-light-on-surface-variant bg-light-surface dark:bg-dark-surface-container p-2 rounded border border-light-outline-variant/30">
                        {shareBasketPreview.message}
                      </pre>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => setShowWaCheckoutModal(true)}
                    className="w-full min-h-9 h-auto py-2 px-3 rounded-lg bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant text-[11px] font-medium flex items-start justify-center gap-1.5 text-center leading-snug cursor-pointer hover:text-light-on-surface dark:hover:text-dark-on-surface"
                  >
                    <Icon name="visibility" className="text-[14px] shrink-0 mt-0.5" />
                    <span className="break-words whitespace-normal">
                      Preview Formatted WhatsApp Message ({branding.whatsappNumber || '+974 5000 1234'})
                    </span>
                  </button>
                </div>
              </section>
              </div>
            </main>
          </div>
        )}

        {/* =========================================================
            SCREEN 4: ORDER TRACKING — DAILY ESSENTIALS
           ========================================================= */}
        {screen === 'tracking' && (
          <div className="pb-32">
            <header className="sticky top-0 z-40 bg-light-surface/95 dark:bg-dark-surface/95 backdrop-blur-md border-b border-light-outline-variant/25 dark:border-dark-outline-variant/25 px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setScreen('shop')}
                  className="w-8 h-8 rounded-full bg-light-surface-container dark:bg-dark-surface-container flex items-center justify-center text-light-on-surface dark:text-dark-on-surface cursor-pointer"
                >
                  <Icon name="arrow_back" className="text-[18px]" />
                </button>
                <div>
                  <h1 className="font-headline font-bold text-[15px] leading-tight">
                    {isCustomerLoggedIn && activeTrackedOrder
                      ? `Order ${activeTrackedOrder.orderNo}`
                      : 'My Orders'}
                  </h1>
                  <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {branding.storeName || 'Daily Essentials'} •{' '}
                    {isCustomerLoggedIn
                      ? activeTrackedOrder
                        ? 'Order Tracking'
                        : 'Order History'
                      : 'Customer Login Required'}
                  </p>
                </div>
              </div>
              {isCustomerLoggedIn && activeTrackedOrder && (
                <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-mono text-[10px] font-bold">
                  {activeTrackedOrder.status.replace(/_/g, ' ')}
                </span>
              )}
            </header>

            {!isCustomerLoggedIn ? (
              <main className="px-4 sm:px-6 lg:px-8 pt-8 max-w-[480px] mx-auto">
                <div className="p-6 rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/40 dark:border-dark-outline-variant/40 text-center space-y-4 shadow-xs">
                  <div className="w-14 h-14 rounded-2xl bg-light-primary-container/30 text-light-primary dark:text-dark-primary mx-auto flex items-center justify-center">
                    <Icon name="lock" className="text-[28px]" />
                  </div>
                  <div className="space-y-1">
                    <h2 className="font-headline font-bold text-[17px] text-light-on-surface dark:text-dark-on-surface">
                      Sign In to View Your Orders
                    </h2>
                    <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
                      For your privacy, active order tracking and receipts are only visible after signing in with your Qatar mobile number (+974).
                    </p>
                  </div>
                  <div className="pt-1 flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => setScreen('login')}
                      className="w-full h-11 rounded-xl bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-headline font-bold text-[13px] flex items-center justify-center gap-2 shadow-sm cursor-pointer"
                    >
                      <Icon name="login" className="text-[18px]" />
                      <span>Sign In with WhatsApp (+974)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setScreen('shop')}
                      className="w-full h-9 rounded-xl bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface text-[12px] font-semibold cursor-pointer"
                    >
                      Continue Browsing Shop
                    </button>
                  </div>
                </div>
              </main>
            ) : !activeTrackedOrder ? (
              <main className="px-4 sm:px-6 lg:px-8 pt-8 max-w-[480px] mx-auto">
                <div className="p-6 rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/40 dark:border-dark-outline-variant/40 text-center space-y-4 shadow-xs">
                  <div className="w-14 h-14 rounded-2xl bg-light-primary-container/30 text-light-primary dark:text-dark-primary mx-auto flex items-center justify-center">
                    <Icon name="receipt_long" className="text-[28px]" />
                  </div>
                  <div className="space-y-1">
                    <h2 className="font-headline font-bold text-[17px] text-light-on-surface dark:text-dark-on-surface">
                      No Orders Placed Yet
                    </h2>
                    <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
                      Once you send an order via WhatsApp checkout, its real-time status and item summary will appear here.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setScreen('shop')}
                    className="w-full h-11 rounded-xl bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-headline font-bold text-[13px] flex items-center justify-center gap-2 shadow-sm cursor-pointer"
                  >
                    <Icon name="storefront" className="text-[18px]" />
                    <span>Browse Groceries</span>
                  </button>
                </div>
              </main>
            ) : (
            <main className="px-4 sm:px-6 lg:px-8 pt-4 lg:grid lg:grid-cols-12 lg:gap-6 space-y-4 lg:space-y-0">
              {customerOrders.length > 1 && (
                <section className="lg:col-span-12 rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/40 dark:border-dark-outline-variant/40 p-3.5 shadow-xs space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-headline font-bold text-[12px] uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Your Synced Orders ({customerOrders.length})
                    </h2>
                    <button
                      type="button"
                      onClick={() => void syncStoreOrdersAndProfilesNow()}
                      className="text-[11px] font-semibold text-light-primary dark:text-dark-primary hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Icon name="sync" className="text-[14px]" />
                      <span>Refresh</span>
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {customerOrders.map((ord) => {
                      const isSelected = activeTrackedOrder.orderNo === ord.orderNo;
                      return (
                        <button
                          key={ord.id || ord.orderNo}
                          type="button"
                          onClick={() => setTrackedOrderNo(ord.orderNo)}
                          className={`px-3 py-2 rounded-xl border text-left transition-all cursor-pointer ${
                            isSelected
                              ? 'bg-light-primary-container/60 dark:bg-dark-primary-container/40 border-light-primary text-light-on-surface dark:text-dark-on-surface shadow-xs'
                              : 'bg-light-surface-container-low dark:bg-dark-surface-container-high border-light-outline-variant/40 dark:border-dark-outline-variant/40 hover:border-light-primary/50'
                          }`}
                        >
                          <div className="font-mono font-bold text-[11px] break-words">
                            {ord.orderNo}
                          </div>
                          <div className="text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                            {ord.total} • {ord.status.replace(/_/g, ' ')}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Live ETA & Status Card */}
              <section className="lg:col-span-7 rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/40 dark:border-dark-outline-variant/40 p-4 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <span className="text-[11px] font-mono uppercase tracking-wider text-light-primary dark:text-dark-primary font-semibold">
                      Order Reference
                    </span>
                    <div className="font-headline font-bold text-[20px] leading-tight mt-0.5">
                      {activeTrackedOrder.orderNo}
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-[11px] font-mono font-semibold bg-light-primary-container text-light-on-primary-container flex items-center gap-1.5 shrink-0">
                    <span className="w-2 h-2 rounded-full bg-light-primary" />
                    {activeTrackedOrder.status.replace(/_/g, ' ')}
                  </span>
                </div>

                {/* Progress Stepper */}
                <div className="space-y-3 pt-2 border-t border-light-outline-variant/30 dark:border-dark-outline-variant/30">
                  <div className="flex items-start gap-3">
                    <div className="w-6 h-6 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center shrink-0">
                      <Icon name="check" className="text-[14px]" />
                    </div>
                    <div className="flex-1 min-w-0 flex flex-wrap items-center justify-between gap-1.5">
                      <span className="text-[13px] font-medium break-words">Order Submitted ({activeTrackedOrder.channel})</span>
                      <span className="text-[11px] font-mono text-light-on-surface-variant shrink-0">
                        {activeTrackedOrder.timestamp}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div
                      className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                        ['CONFIRMED', 'OUT_FOR_DELIVERY', 'DELIVERED'].includes(activeTrackedOrder.status)
                          ? 'bg-light-primary text-light-on-primary'
                          : 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant'
                      }`}
                    >
                      <Icon name="inventory_2" className="text-[14px]" />
                    </div>
                    <div className="flex-1 min-w-0 flex flex-wrap items-center justify-between gap-1.5">
                      <span className="text-[13px] font-medium break-words">Store Preparation</span>
                      <span className="text-[11px] font-mono text-light-on-surface-variant shrink-0">
                        {activeTrackedOrder.status === 'PENDING_WHATSAPP' ? 'Awaiting confirmation' : 'Confirmed'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div
                      className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                        ['OUT_FOR_DELIVERY', 'DELIVERED'].includes(activeTrackedOrder.status)
                          ? 'bg-light-primary text-light-on-primary'
                          : 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant opacity-60'
                      }`}
                    >
                      <Icon name="local_shipping" className="text-[14px]" />
                    </div>
                    <div className="flex-1 min-w-0 flex flex-wrap items-center justify-between gap-1.5">
                      <span className="text-[13px] font-medium break-words">Out for Delivery</span>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div
                      className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                        activeTrackedOrder.status === 'DELIVERED'
                          ? 'bg-light-primary text-light-on-primary'
                          : 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant opacity-60'
                      }`}
                    >
                      <Icon name="home_pin" className="text-[14px]" />
                    </div>
                    <div className="flex-1 min-w-0 flex flex-wrap items-center justify-between gap-1.5">
                      <span className="text-[13px] break-words">
                        Destination: {activeTrackedOrder.address || (primaryAddress ? `${primaryAddress.label} (Zone ${primaryAddress.zone})` : 'Customer Address')}
                      </span>
                    </div>
                  </div>
                </div>
              </section>

              <div className="lg:col-span-5 space-y-4">
              {/* Store WhatsApp Support Card */}
              <section className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/40 dark:border-dark-outline-variant/40 p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-full bg-light-primary-container text-light-on-primary-container flex items-center justify-center font-headline font-bold text-[14px] shrink-0">
                    <Icon name="support_agent" className="text-[20px]" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-headline font-semibold text-[13px] break-words">
                      {branding.storeName || 'Daily Essentials'}
                    </div>
                    <div className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant break-words">
                      {branding.whatsappNumber || 'Store Support'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    showToast(`WhatsApp Support: ${branding.whatsappNumber || 'Store Support'}`)
                  }
                  className="h-9 px-3 rounded-lg bg-[#25D366] hover:bg-[#1ebe5b] text-white font-headline font-semibold text-[12px] flex items-center gap-1.5 shadow-xs shrink-0 cursor-pointer"
                >
                  <Icon name="chat" className="text-[16px]" />
                  <span>WhatsApp</span>
                </button>
              </section>

              {/* Order Items Summary */}
              <section className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/40 dark:border-dark-outline-variant/40 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-headline font-semibold text-[13px]">Order Items</h2>
                  <span className="font-mono text-[11px] text-light-on-surface-variant shrink-0">
                    {activeTrackedOrder.itemsCount} items
                  </span>
                </div>
                {activeTrackedOrder.lineItems && activeTrackedOrder.lineItems.length > 0 ? (
                  <div className="divide-y divide-light-outline-variant/25 dark:divide-dark-outline-variant/25 text-[12px]">
                    {activeTrackedOrder.lineItems.map((it, idx) => (
                      <div key={`${it.name}-${idx}`} className="py-2 flex items-baseline justify-between gap-2">
                        <span className="min-w-0 break-words">
                          {it.name} ({it.variantQty})
                        </span>
                        <span className="font-mono shrink-0 text-right">{it.amount}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[12px] text-light-on-surface-variant py-1">
                    {activeTrackedOrder.itemsCount} items in order
                  </p>
                )}
                <div className="pt-2 border-t border-light-outline-variant/40 dark:border-dark-outline-variant/40 flex items-center justify-between gap-2 font-semibold text-[13px]">
                  <span>Total</span>
                  <span className="font-mono text-light-primary dark:text-dark-primary shrink-0">
                    {activeTrackedOrder.total}
                  </span>
                </div>
              </section>

              {/* Customer Action: Continue Shopping */}
              <div className="pt-1 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => setScreen('shop')}
                  className="w-full py-2.5 rounded-xl bg-light-primary-container/60 dark:bg-dark-primary-container/40 text-light-primary dark:text-dark-primary font-headline font-semibold text-[13px] flex items-center justify-center gap-1.5 hover:opacity-90 transition-opacity cursor-pointer"
                >
                  <Icon name="storefront" className="text-[17px]" />
                  <span>Continue Shopping</span>
                </button>
              </div>
              </div>
            </main>
            )}
          </div>
        )}

        {/* =========================================================
            SCREEN 5: PROFILE — DAILY ESSENTIALS (REQUIRES CUSTOMER LOGIN)
           ========================================================= */}
        {screen === 'profile' && isCustomerLoggedIn && (
          <div className="pb-32">
            <header className="sticky top-0 z-40 bg-light-surface/95 dark:bg-dark-surface/95 backdrop-blur-md px-4 sm:px-6 lg:px-8 pt-3 pb-2.5 border-b border-light-outline-variant/20 dark:border-dark-outline-variant/20 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setScreen('shop')}
                  className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container flex items-center justify-center text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container transition-colors cursor-pointer"
                >
                  <Icon name="arrow_back" className="text-[18px]" />
                </button>
                <div>
                  <h1 className="font-headline font-bold text-[17px] leading-tight">
                    My Profile
                  </h1>
                  <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {branding.storeName || 'Daily Essentials'} • Customer Account
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={toggleTheme}
                className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant cursor-pointer"
              >
                <Icon name={isDark ? 'light_mode' : 'dark_mode'} className="text-[18px]" />
              </button>
            </header>

            <main className="px-4 sm:px-6 lg:px-8 pt-4 lg:grid lg:grid-cols-12 lg:gap-6 space-y-4 lg:space-y-0">
              <div className="lg:col-span-5 space-y-4">
              {/* Profile Header Card */}
              <section className="p-4 rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/40 dark:border-dark-outline-variant/40 shadow-xs flex items-center gap-3.5">
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#006E0E] to-[#1CC029] text-white flex items-center justify-center font-headline font-bold text-[20px] shadow-md shrink-0">
                  {(customerName || customerEmail || customerPhone || 'CU')
                    .split(' ')
                    .filter(Boolean)
                    .map((p) => p[0])
                    .join('')
                    .slice(0, 2)
                    .toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h2 className="font-headline font-bold text-[16px] truncate">
                      {customerName || customerEmail || customerPhone || 'Customer'}
                    </h2>
                    <Icon
                      name="verified"
                      className="text-[15px] text-light-primary dark:text-dark-primary shrink-0"
                      filled
                    />
                  </div>
                  {customerPhone && (
                    <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant font-mono">
                      {customerPhone}
                    </p>
                  )}
                  {customerEmail && (
                    <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant font-mono truncate">
                      {customerEmail} ·{' '}
                      {customerAuthMethod === 'google' ? 'Google Sign-In' : 'Email Account'}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  aria-label="Edit Profile"
                  onClick={() => {
                    setEditProfileName(customerName || '');
                    setEditProfilePhone(customerPhone || '');
                    setEditProfilePin('');
                    setShowEditProfileModal(true);
                  }}
                  className="w-8 h-8 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high flex items-center justify-center text-light-on-surface-variant hover:text-light-primary cursor-pointer"
                >
                  <Icon name="edit" className="text-[16px]" />
                </button>
              </section>

              {/* 3-Column KPI Strip (real customer counts only) */}
              <section className="grid grid-cols-3 gap-2.5">
                <div className="p-3 rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/40 dark:border-dark-outline-variant/40 text-center">
                  <p className="font-mono font-bold text-[16px] text-light-primary dark:text-dark-primary">
                    {customerOrders.length}
                  </p>
                  <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                    Orders
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/40 dark:border-dark-outline-variant/40 text-center">
                  <p className="font-mono font-bold text-[16px] text-light-primary dark:text-dark-primary">
                    {addresses.length}
                  </p>
                  <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                    Addresses
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/40 dark:border-dark-outline-variant/40 text-center">
                  <p className="font-mono font-bold text-[16px] text-light-primary dark:text-dark-primary">
                    QAR {customerTotalSpent.toFixed(0)}
                  </p>
                  <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                    Spent
                  </p>
                </div>
              </section>

              {/* Active Order Card */}
              <section className="space-y-2">
                <div className="flex items-center justify-between px-0.5">
                  <h2 className="font-headline font-bold text-[13px] uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Active Orders
                  </h2>
                  <button
                    type="button"
                    onClick={() => setScreen('tracking')}
                    className="text-[11px] font-semibold text-light-primary dark:text-dark-primary hover:underline cursor-pointer"
                  >
                    View All
                  </button>
                </div>

                {!activeTrackedOrder ? (
                  <div className="p-4 rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-dashed border-light-outline-variant/50 text-center text-[12px] text-light-on-surface-variant">
                    No active orders yet.
                  </div>
                ) : (
                  <div
                    onClick={() => setScreen('tracking')}
                    className="block p-3.5 rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-primary/35 shadow-xs hover:border-light-primary transition-all cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                        <span className="font-mono font-bold text-[12px] break-words">
                          ORDER {activeTrackedOrder.orderNo}
                        </span>
                      </div>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 shrink-0">
                        {activeTrackedOrder.timestamp}
                      </span>
                    </div>
                    <p className="text-[12px] font-medium text-light-on-surface dark:text-dark-on-surface break-words">
                      {activeTrackedOrder.status.replace(/_/g, ' ')} • {activeTrackedOrder.itemsCount}{' '}
                      {activeTrackedOrder.itemsCount === 1 ? 'item' : 'items'} •{' '}
                      {activeTrackedOrder.total}
                    </p>
                    <div className="flex items-center justify-between mt-2.5 pt-2 border-t border-light-outline-variant/30 dark:border-dark-outline-variant/30">
                      <span className="text-[11px] text-light-on-surface-variant break-words">
                        {activeTrackedOrder.address}
                      </span>
                      <span className="text-[11px] font-semibold text-light-primary dark:text-dark-primary flex items-center gap-0.5 shrink-0">
                        Track <Icon name="chevron_right" className="text-[15px]" />
                      </span>
                    </div>
                  </div>
                )}
              </section>
              </div>

              <div className="lg:col-span-7 space-y-4">
              {/* Account & Settings List */}
              <section className="space-y-2">
                <h2 className="font-headline font-bold text-[13px] uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant px-0.5">
                  Account &amp; Settings
                </h2>
                <div className="rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/40 dark:border-dark-outline-variant/40 divide-y divide-light-outline-variant/30 dark:divide-dark-outline-variant/30 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setScreen('addresses')}
                    className="w-full p-3.5 flex items-center justify-between gap-2 hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high transition-colors text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-light-primary-container/50 dark:bg-dark-primary-container/40 text-light-primary dark:text-dark-primary flex items-center justify-center shrink-0">
                        <Icon name="location_on" className="text-[18px]" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-headline font-semibold text-[13px]">
                          Delivery Addresses
                        </p>
                        <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant break-words">
                          {primaryAddress
                            ? `${primaryAddress.label} • Zone ${primaryAddress.zone}${primaryAddress.street ? ` • ${primaryAddress.street}` : ''}`
                            : 'No address added yet • Tap to add'}
                        </p>
                      </div>
                    </div>
                    <Icon
                      name="chevron_right"
                      className="text-[18px] text-light-on-surface-variant shrink-0"
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() => setScreen('payments')}
                    className="w-full p-3.5 flex items-center justify-between gap-2 hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high transition-colors text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-light-primary-container/50 dark:bg-dark-primary-container/40 text-light-primary dark:text-dark-primary flex items-center justify-center shrink-0">
                        <Icon name="payments" className="text-[18px]" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-headline font-semibold text-[13px]">Payment Methods</p>
                        <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant break-words">
                          {selectedPayMethod === 'cod'
                            ? 'Cash on Delivery'
                            : selectedPayMethod === 'pos_card'
                              ? 'Cash on Delivery POS CARD'
                              : (() => {
                                  const activeCard = savedCards.find((c) => c.id === selectedPayMethod);
                                  return activeCard
                                    ? `${activeCard.brand} •••• ${activeCard.last4}`
                                    : 'Cash on Delivery';
                                })()}
                        </p>
                      </div>
                    </div>
                    <Icon
                      name="chevron_right"
                      className="text-[18px] text-light-on-surface-variant shrink-0"
                    />
                  </button>

                  <button
                    type="button"
                    onClick={toggleTheme}
                    className="w-full p-3.5 flex items-center justify-between hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high transition-colors text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-light-primary-container/50 dark:bg-dark-primary-container/40 text-light-primary dark:text-dark-primary flex items-center justify-center">
                        <Icon name="contrast" className="text-[18px]" />
                      </div>
                      <div>
                        <p className="font-headline font-semibold text-[13px]">Dark Mode</p>
                        <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Switch between light &amp; obsidian theme
                        </p>
                      </div>
                    </div>
                    <div
                      className={`w-10 h-5 rounded-full p-0.5 flex items-center transition-colors ${
                        isDark
                          ? 'bg-light-primary justify-end'
                          : 'bg-light-surface-container-highest justify-start'
                      }`}
                    >
                      <div className="w-4 h-4 rounded-full bg-white shadow-xs" />
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      showToast(`WhatsApp Support active on ${branding.whatsappNumber || '+974 5000 1234'}`)
                    }
                    className="w-full p-3.5 flex items-center justify-between hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high transition-colors text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-light-primary-container/50 dark:bg-dark-primary-container/40 text-light-primary dark:text-dark-primary flex items-center justify-center">
                        <Icon name="support_agent" className="text-[18px]" />
                      </div>
                      <div>
                        <p className="font-headline font-semibold text-[13px]">
                          Notifications &amp; Support
                        </p>
                        <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant break-words">
                          WhatsApp: {branding.whatsappNumber}
                          {branding.supportPhone ? ` • Call: ${branding.supportPhone}` : ''}
                        </p>
                      </div>
                    </div>
                    <Icon
                      name="chevron_right"
                      className="text-[18px] text-light-on-surface-variant"
                    />
                  </button>
                </div>
              </section>

              {/* Log Out & Version */}
              <div className="pt-1 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    setIsCustomerLoggedIn(false);
                    setCustomerName('');
                    setCustomerPhone('');
                    setCustomerEmail('');
                    setCustomerAuthMethod('mobile');
                    setTrackedOrderNo('');
                    setAddresses([]);
                    setSelectedAddressId('');
                    setBasket({});
                    try {
                      localStorage.setItem('gf_customer_session_v2', 'false');
                      localStorage.removeItem('gf_customer_name_v2');
                      localStorage.removeItem('gf_customer_phone_v2');
                      localStorage.removeItem('gf_customer_email_v2');
                      localStorage.removeItem('gf_customer_auth_method_v2');
                      localStorage.removeItem('gf_customer_addresses_v1');
                      localStorage.removeItem('gf_customer_selected_address_v1');
                    } catch {
                      // ignore
                    }
                    setAuthPhoneInput('');
                    setAuthEmailInput('');
                    setAuthPasswordInput('');
                    setPinDigits(['', '', '', '']);
                    showToast('Signed out of customer account');
                    setScreen('login');
                  }}
                  className="text-[12px] font-semibold text-red-600 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Icon name="logout" className="text-[16px]" />
                  Log Out
                </button>
                <span className="font-mono text-[10px] text-light-on-surface-variant/70">
                  {branding.storeName || 'Daily Essentials'} v2.14.0
                </span>
              </div>
              </div>
            </main>
          </div>
        )}

        {/* =========================================================
            SCREEN 6: WHATSAPP LOGIN 2 — EMERALD HERO
           ========================================================= */}
        {(screen === 'login' ||
          (!isCustomerLoggedIn && ['profile', 'addresses', 'payments'].includes(screen))) && (
          <div className="pb-28">
            {/* Curved GrocerFlow Green Hero Banner */}
            <div className="relative bg-gradient-to-br from-[#006E0E] via-[#1CC029] to-[#A5F396] text-white pt-4 pb-14 px-5 rounded-b-[32px] shadow-lg overflow-hidden">
              <div className="absolute -right-10 -top-10 w-40 h-40 rounded-full bg-white/25 blur-2xl pointer-events-none" />
              <div className="absolute -left-8 bottom-0 w-28 h-28 rounded-full bg-[#A5F396]/40 blur-xl pointer-events-none" />

              <div className="relative z-10 flex items-center justify-between mb-6">
                <button
                  type="button"
                  onClick={() => setScreen('shop')}
                  aria-label="Back to Shop"
                  className="w-9 h-9 rounded-full bg-black/15 hover:bg-black/25 backdrop-blur-md flex items-center justify-center text-white transition-colors cursor-pointer"
                >
                  <Icon name="arrow_back" className="text-[18px]" />
                </button>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#A5F396] text-[#004606] text-[10px] font-mono font-bold tracking-wide shadow-xs">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#006E0E]" />
                  30 MIN DOHA DELIVERY
                </span>
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="w-9 h-9 rounded-full bg-black/15 hover:bg-black/25 backdrop-blur-md flex items-center justify-center text-white transition-colors cursor-pointer"
                >
                  <Icon name={isDark ? 'light_mode' : 'dark_mode'} className="text-[18px]" />
                </button>
              </div>

              <div className="relative z-10 max-w-[520px] mx-auto flex items-center gap-3.5">
                <div className="w-14 h-14 rounded-2xl bg-white text-[#006E0E] flex items-center justify-center shadow-lg shrink-0 overflow-hidden">
                  {(branding.lightLogoUrl || branding.darkLogoUrl) ? (
                    <img
                      src={branding.lightLogoUrl || branding.darkLogoUrl}
                      alt={`${branding.storeName || 'Store'} logo`}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Icon name="shopping_basket" className="text-[30px]" filled />
                  )}
                </div>
                <div>
                  <p className="text-[11px] font-mono uppercase tracking-wider text-[#CAFFBB] font-bold">
                    {branding.storeName || 'Daily Essentials'}
                  </p>
                  <h1 className="font-headline font-bold text-[22px] leading-tight">
                    {authMode === 'login' ? 'Customer Sign In' : 'Create Account'}
                  </h1>
                  <p className="text-[12px] text-white/90 mt-0.5">
                    {authMode === 'login'
                      ? 'Continue with Google, Email & Password, or Mobile Number'
                      : 'Register using Google, Email & Password, or Qatar mobile'}
                  </p>
                </div>
              </div>
            </div>

            {/* Overlapping Auth Card */}
            <main className="px-4 sm:px-6 -mt-8 relative z-20 space-y-4 max-w-[520px] mx-auto">
              <div className="p-5 rounded-3xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/40 dark:border-dark-outline-variant/40 shadow-xl space-y-4">
                {/* Continue with Google Button */}
                <button
                  type="button"
                  disabled={isGoogleAuthSubmitting || isAuthSubmitting}
                  onClick={async () => {
                    setIsGoogleAuthSubmitting(true);
                    try {
                      const result = await signInWithPopup(auth, googleProvider);
                      const fbUser = result.user;
                      const gEmail = normalizeLoginEmail(fbUser.email || '');
                      if (!gEmail || !fbUser.emailVerified) {
                        showToast('Please select a verified Google account.');
                        return;
                      }
                      const gName =
                        fbUser.displayName?.trim() || gEmail.split('@')[0] || 'Google Customer';
                      let resolvedPhone = '';
                      let resolvedAddresses: SavedQnasAddress[] = [];
                      let resolvedSelectedAddrId = '';

                      try {
                        const idToken = await fbUser.getIdToken();
                        const res = await fetch('/api/store-sync/customer-google', {
                          method: 'POST',
                          headers: {
                            'Content-Type': 'application/json',
                            Authorization: `Bearer ${idToken}`,
                          },
                          body: JSON.stringify({
                            storeKey: activeStoreKey,
                            storeName: branding.storeName || 'Daily Essentials',
                            name: gName,
                          }),
                        });
                        const data = (await res.json().catch(() => ({}))) as {
                          ok?: boolean;
                          error?: string;
                          profile?: {
                            name?: string;
                            phone?: string;
                            addresses?: SavedQnasAddress[];
                            selectedAddressId?: string;
                          };
                        };
                        if (res.status === 403) {
                          showToast(data.error || 'Customer account is disabled.');
                          return;
                        }
                        if (res.ok && data.profile) {
                          resolvedPhone = data.profile.phone || '';
                          if (Array.isArray(data.profile.addresses)) {
                            resolvedAddresses = data.profile.addresses;
                            resolvedSelectedAddrId =
                              data.profile.selectedAddressId ||
                              data.profile.addresses[0]?.id ||
                              '';
                          }
                        }
                      } catch {
                        // Fall back cleanly if offline
                      }

                      const syncRes = registerOrSyncStoreCustomer({
                        name: gName,
                        phone: resolvedPhone || undefined,
                        email: gEmail,
                        authProvider: 'google',
                      });
                      if (!syncRes.ok) {
                        showToast(syncRes.error || 'Customer account is disabled.');
                        return;
                      }

                      setCustomerName(gName);
                      setCustomerPhone(resolvedPhone);
                      setCustomerEmail(gEmail);
                      setCustomerAuthMethod('google');
                      setAddresses(resolvedAddresses);
                      setSelectedAddressId(resolvedSelectedAddrId);
                      setIsCustomerLoggedIn(true);
                      try {
                        localStorage.setItem('gf_customer_session_v2', 'true');
                        localStorage.setItem('gf_customer_name_v2', gName);
                        localStorage.setItem('gf_customer_phone_v2', resolvedPhone);
                        localStorage.setItem('gf_customer_email_v2', gEmail);
                        localStorage.setItem('gf_customer_auth_method_v2', 'google');
                        localStorage.setItem(
                          'gf_customer_addresses_v1',
                          JSON.stringify(resolvedAddresses),
                        );
                        localStorage.setItem(
                          'gf_customer_selected_address_v1',
                          resolvedSelectedAddrId,
                        );
                      } catch {
                        // ignore
                      }
                      void syncStoreOrdersAndProfilesNow();
                      showToast(`Signed in with Google as ${gName}`);
                      setScreen('profile');
                    } catch (err: unknown) {
                      const msg =
                        err instanceof Error
                          ? err.message
                          : 'Google sign-in was cancelled or blocked.';
                      showToast(msg);
                    } finally {
                      setIsGoogleAuthSubmitting(false);
                    }
                  }}
                  className="w-full h-11 rounded-xl bg-white text-[#1f1f1f] border border-[#747775]/60 hover:bg-neutral-50 font-headline font-semibold text-[13px] shadow-xs flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60 transition-colors"
                >
                  <svg
                    version="1.1"
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 48 48"
                    className="w-4 h-4 block shrink-0"
                  >
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                  </svg>
                  <span>
                    {isGoogleAuthSubmitting ? 'Connecting Google...' : 'Continue with Google'}
                  </span>
                </button>

                <div className="flex items-center gap-2 text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <div className="flex-1 h-px bg-light-outline-variant/40 dark:bg-dark-outline-variant/40" />
                  <span className="text-[11px] font-medium">or use mobile or email</span>
                  <div className="flex-1 h-px bg-light-outline-variant/40 dark:bg-dark-outline-variant/40" />
                </div>

                {/* Mode Tabs: Log In vs Sign Up */}
                <div className="grid grid-cols-2 p-1 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/30 dark:border-dark-outline-variant/30">
                  <button
                    type="button"
                    onClick={() => setAuthMode('login')}
                    className={`py-2 rounded-lg font-headline font-bold text-[12px] transition-all cursor-pointer ${
                      authMode === 'login'
                        ? 'bg-light-primary text-light-on-primary shadow-xs'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  >
                    Log In
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuthMode('signup')}
                    className={`py-2 rounded-lg font-headline font-bold text-[12px] transition-all cursor-pointer ${
                      authMode === 'signup'
                        ? 'bg-light-primary text-light-on-primary shadow-xs'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  >
                    Sign Up
                  </button>
                </div>

                {/* Credential Tabs: Mobile Number vs Email & Password */}
                <div
                  role="tablist"
                  aria-label="Storefront credential method"
                  className="grid grid-cols-2 p-1 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/30 dark:border-dark-outline-variant/30 gap-1"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={authCredentialTab === 'mobile'}
                    onClick={() => setAuthCredentialTab('mobile')}
                    className={`py-1.5 rounded-lg font-headline font-semibold text-[11px] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      authCredentialTab === 'mobile'
                        ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface shadow-xs'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  >
                    <Icon name="smartphone" className="text-[15px]" />
                    <span>Mobile Number</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={authCredentialTab === 'email'}
                    onClick={() => setAuthCredentialTab('email')}
                    className={`py-1.5 rounded-lg font-headline font-semibold text-[11px] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      authCredentialTab === 'email'
                        ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface shadow-xs'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  >
                    <Icon name="mail" className="text-[15px]" />
                    <span>Email &amp; Password</span>
                  </button>
                </div>

                {/* Optional Full Name (Shown in Sign Up mode) */}
                {authMode === 'signup' && (
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Full Name <span className="font-normal opacity-75">(Optional)</span>
                    </label>
                    <div className="flex items-center h-11 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/60 px-3 gap-2 focus-within:border-light-primary transition-colors">
                      <Icon
                        name="person"
                        className="text-[18px] text-light-on-surface-variant"
                      />
                      <input
                        type="text"
                        value={authNameInput}
                        onChange={(e) => setAuthNameInput(e.target.value)}
                        placeholder="Enter your full name"
                        className="w-full bg-transparent text-[13px] font-medium focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                {authCredentialTab === 'email' ? (
                  <div className="space-y-3">
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Email Address <span className="text-red-500">*</span>
                      </label>
                      <div className="flex items-center h-11 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/60 px-3 gap-2 focus-within:border-light-primary transition-colors">
                        <Icon
                          name="mail"
                          className="text-[18px] text-light-on-surface-variant"
                        />
                        <input
                          type="email"
                          value={authEmailInput}
                          onChange={(e) => setAuthEmailInput(e.target.value)}
                          placeholder="customer@yourstore.com"
                          className="w-full bg-transparent text-[13px] font-medium focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Password <span className="text-red-500">*</span>
                        </label>
                        <button
                          type="button"
                          onClick={() => setShowAuthPassword((p) => !p)}
                          className="text-[11px] font-semibold text-light-primary dark:text-dark-primary hover:underline cursor-pointer"
                        >
                          {showAuthPassword ? 'Hide' : 'Show'}
                        </button>
                      </div>
                      <div className="flex items-center h-11 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/60 px-3 gap-2 focus-within:border-light-primary transition-colors">
                        <Icon
                          name="lock"
                          className="text-[18px] text-light-on-surface-variant"
                        />
                        <input
                          type={showAuthPassword ? 'text' : 'password'}
                          value={authPasswordInput}
                          onChange={(e) => setAuthPasswordInput(e.target.value)}
                          placeholder="Minimum 6 characters"
                          className="w-full bg-transparent text-[13px] font-medium focus:outline-none"
                        />
                      </div>
                    </div>

                    {authMode === 'signup' && (
                      <div className="space-y-1.5">
                        <label className="text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          WhatsApp Mobile Number{' '}
                          <span className="font-normal opacity-75">(Optional for updates)</span>
                        </label>
                        <div className="flex items-center h-11 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/60 px-3 gap-2 focus-within:border-light-primary transition-colors">
                          <Icon
                            name="call"
                            className="text-[18px] text-light-on-surface-variant"
                          />
                          <input
                            type="tel"
                            value={authPhoneInput}
                            onChange={(e) => setAuthPhoneInput(e.target.value)}
                            placeholder="+974 5555 0101"
                            className="w-full bg-transparent font-mono text-[13px] focus:outline-none"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                    {/* Qatar Mobile Number (+974) */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Qatar Mobile Number <span className="text-red-500">*</span>
                        </label>
                        <span className="text-[10px] font-mono text-light-primary dark:text-dark-primary font-semibold">
                          WhatsApp ID
                        </span>
                      </div>
                      <div className="flex items-center h-12 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/60 overflow-hidden focus-within:border-light-primary focus-within:ring-2 focus-within:ring-light-primary/15 transition-all">
                        <div className="h-full px-3 bg-light-surface-container dark:bg-dark-surface-container border-r border-light-outline-variant/50 dark:border-dark-outline-variant/50 flex items-center gap-1.5 shrink-0">
                          <span className="text-[14px]">🇶🇦</span>
                          <span className="font-mono font-bold text-[13px] text-light-on-surface dark:text-dark-on-surface">
                            +974
                          </span>
                        </div>
                        <input
                          type="tel"
                          maxLength={14}
                          value={authPhoneInput}
                          onChange={(e) => setAuthPhoneInput(e.target.value)}
                          placeholder="8-digit mobile number"
                          className="w-full h-full px-3 bg-transparent font-mono font-semibold text-[14px] tracking-wide focus:outline-none"
                        />
                        <Icon
                          name="verified_user"
                          className="text-[18px] text-emerald-500 mr-3 shrink-0"
                        />
                      </div>
                    </div>

                    {/* 4-Digit PIN Boxes */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          4-Digit Password <span className="text-red-500">*</span>
                        </label>
                        <button
                          type="button"
                          onClick={() => setShowPin((p) => !p)}
                          className="text-[11px] font-semibold text-light-primary dark:text-dark-primary hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          <Icon
                            name={showPin ? 'visibility_off' : 'visibility'}
                            className="text-[14px]"
                          />
                          <span>{showPin ? 'Hide' : 'Show'}</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-4 gap-2.5">
                        {([0, 1, 2, 3] as const).map((idx) => (
                          <input
                            key={idx}
                            ref={pinRefs[idx]}
                            type={showPin ? 'text' : 'password'}
                            inputMode="numeric"
                            maxLength={1}
                            value={pinDigits[idx]}
                            onChange={(e) => {
                              const val = e.target.value.replace(/[^0-9]/g, '').slice(-1);
                              const next: [string, string, string, string] = [...pinDigits] as [
                                string,
                                string,
                                string,
                                string,
                              ];
                              next[idx] = val;
                              setPinDigits(next);
                              if (val && idx < 3) {
                                pinRefs[idx + 1].current?.focus();
                              }
                            }}
                            className="w-full h-12 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-high border-2 border-light-outline-variant/60 dark:border-dark-outline-variant/60 text-center font-mono font-bold text-[18px] focus:outline-none focus:border-light-primary"
                          />
                        ))}
                      </div>
                      <p className="text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Enter your 4-digit PIN for instant WhatsApp checkout.
                      </p>
                    </div>
                  </>
                )}

                {/* Action Buttons */}
                <div className="pt-1 space-y-2">
                  <button
                    type="button"
                    disabled={isAuthSubmitting || isGoogleAuthSubmitting}
                    onClick={async () => {
                      if (authCredentialTab === 'email') {
                        const cleanEmail = normalizeLoginEmail(authEmailInput);
                        const cleanPassword = authPasswordInput.trim();
                        if (!isValidEmailAddress(cleanEmail)) {
                          showToast('Please enter a valid email address');
                          return;
                        }
                        if (cleanPassword.length < 6) {
                          showToast('Password must be at least 6 characters');
                          return;
                        }
                        const optDigits = normalizePhoneKey(authPhoneInput);
                        const optPhone =
                          optDigits.length >= 8 ? formatQatarPhoneDisplay(optDigits) : '';

                        setIsAuthSubmitting(true);
                        try {
                          if (authMode === 'login') {
                            let resolvedName = cleanEmail.split('@')[0] || 'Customer';
                            let resolvedPhone = '';
                            let resolvedAddresses: SavedQnasAddress[] = [];
                            let resolvedSelectedAddrId = '';
                            let loginSucceeded = false;

                            try {
                              const res = await fetch('/api/store-sync/customer-login', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({
                                  storeKey: activeStoreKey,
                                  storeName: branding.storeName || 'Daily Essentials',
                                  email: cleanEmail,
                                  password: cleanPassword,
                                  authMethod: 'email',
                                }),
                              });
                              const data = (await res.json().catch(() => ({}))) as {
                                ok?: boolean;
                                error?: string;
                                profile?: {
                                  name?: string;
                                  phone?: string;
                                  addresses?: SavedQnasAddress[];
                                  selectedAddressId?: string;
                                };
                              };
                              if (res.ok && data.ok && data.profile) {
                                loginSucceeded = true;
                                resolvedName = data.profile.name || resolvedName;
                                resolvedPhone = data.profile.phone || '';
                                if (Array.isArray(data.profile.addresses)) {
                                  resolvedAddresses = data.profile.addresses;
                                  resolvedSelectedAddrId =
                                    data.profile.selectedAddressId ||
                                    data.profile.addresses[0]?.id ||
                                    '';
                                }
                              } else if (res.status === 401 || res.status === 403) {
                                showToast(data.error || 'Invalid email or password.');
                                return;
                              }
                            } catch {
                              // try Firebase fallback below
                            }

                            if (!loginSucceeded) {
                              showToast(
                                'No customer account found for this email — switch to Sign Up to register.',
                              );
                              return;
                            }

                            const syncRes = registerOrSyncStoreCustomer({
                              name: resolvedName,
                              phone: resolvedPhone || undefined,
                              email: cleanEmail,
                              authProvider: 'email',
                            });
                            if (!syncRes.ok) {
                              showToast(syncRes.error || 'Customer account is disabled.');
                              return;
                            }

                            setCustomerName(resolvedName);
                            setCustomerPhone(resolvedPhone);
                            setCustomerEmail(cleanEmail);
                            setCustomerAuthMethod('email');
                            setAddresses(resolvedAddresses);
                            setSelectedAddressId(resolvedSelectedAddrId);
                            setIsCustomerLoggedIn(true);
                            try {
                              localStorage.setItem('gf_customer_session_v2', 'true');
                              localStorage.setItem('gf_customer_name_v2', resolvedName);
                              localStorage.setItem('gf_customer_phone_v2', resolvedPhone);
                              localStorage.setItem('gf_customer_email_v2', cleanEmail);
                              localStorage.setItem('gf_customer_auth_method_v2', 'email');
                              localStorage.setItem(
                                'gf_customer_addresses_v1',
                                JSON.stringify(resolvedAddresses),
                              );
                              localStorage.setItem(
                                'gf_customer_selected_address_v1',
                                resolvedSelectedAddrId,
                              );
                            } catch {
                              // ignore
                            }
                            void syncStoreOrdersAndProfilesNow();
                            showToast(`Signed in as ${resolvedName} (${cleanEmail})`);
                            setScreen('profile');
                          } else {
                            const resolvedName =
                              authNameInput.trim() || cleanEmail.split('@')[0] || 'Customer';
                            try {
                              const res = await fetch('/api/store-sync/customer-signup', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({
                                  storeKey: activeStoreKey,
                                  storeName: branding.storeName || 'Daily Essentials',
                                  name: resolvedName,
                                  email: cleanEmail,
                                  password: cleanPassword,
                                  phone: optPhone || undefined,
                                  authMethod: 'email',
                                }),
                              });
                              const data = (await res.json().catch(() => ({}))) as {
                                ok?: boolean;
                                error?: string;
                              };
                              if (!res.ok) {
                                showToast(data.error || 'Could not create email account.');
                                return;
                              }
                            } catch {
                              // ignore network failure
                            }

                            // Account persisted & hashed on server (with optional Firebase sync server-side)

                            const syncRes = registerOrSyncStoreCustomer({
                              name: resolvedName,
                              phone: optPhone || undefined,
                              email: cleanEmail,
                              authProvider: 'email',
                            });
                            if (!syncRes.ok) {
                              showToast(syncRes.error || 'Customer account is disabled.');
                              return;
                            }

                            setCustomerName(resolvedName);
                            setCustomerPhone(optPhone);
                            setCustomerEmail(cleanEmail);
                            setCustomerAuthMethod('email');
                            setAddresses([]);
                            setSelectedAddressId('');
                            setIsCustomerLoggedIn(true);
                            try {
                              localStorage.setItem('gf_customer_session_v2', 'true');
                              localStorage.setItem('gf_customer_name_v2', resolvedName);
                              localStorage.setItem('gf_customer_phone_v2', optPhone);
                              localStorage.setItem('gf_customer_email_v2', cleanEmail);
                              localStorage.setItem('gf_customer_auth_method_v2', 'email');
                              localStorage.setItem('gf_customer_addresses_v1', JSON.stringify([]));
                              localStorage.setItem('gf_customer_selected_address_v1', '');
                            } catch {
                              // ignore
                            }
                            void syncStoreOrdersAndProfilesNow();
                            showToast(`Account created for ${resolvedName} (${cleanEmail})`);
                            setScreen('profile');
                          }
                        } finally {
                          setIsAuthSubmitting(false);
                        }
                        return;
                      }

                      const digits = normalizePhoneKey(authPhoneInput);
                      if (digits.length < 8) {
                        showToast('Please enter a valid 8-digit Qatar mobile number');
                        return;
                      }
                      const enteredPin = pinDigits.join('');
                      if (enteredPin.length < 4) {
                        showToast('Please enter your 4-digit PIN');
                        return;
                      }

                      const formattedPhone = formatQatarPhoneDisplay(digits);
                      const existingAccount = customerAccounts[digits];
                      const cachedPhoneAddresses = loadPhoneAddressCache(digits);

                      setIsAuthSubmitting(true);
                      try {
                        if (authMode === 'login') {
                          let resolvedName = existingAccount?.name || 'Storefront Customer';
                          let resolvedEmail = '';
                          let resolvedAddresses: SavedQnasAddress[] =
                            cachedPhoneAddresses?.addresses || [];
                          let resolvedSelectedAddrId =
                            cachedPhoneAddresses?.selectedAddressId || '';
                          let serverSucceeded = false;

                          try {
                            const res = await fetch('/api/store-sync/customer-login', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({
                                storeKey: activeStoreKey,
                                storeName: branding.storeName || 'Daily Essentials',
                                phone: formattedPhone,
                                pin: enteredPin,
                                authMethod: 'mobile',
                              }),
                            });
                            const data = (await res.json().catch(() => ({}))) as {
                              ok?: boolean;
                              error?: string;
                              profile?: {
                                name?: string;
                                phone?: string;
                                email?: string;
                                addresses?: SavedQnasAddress[];
                                selectedAddressId?: string;
                              };
                            };

                            if (res.ok && data.ok && data.profile) {
                              serverSucceeded = true;
                              resolvedName = data.profile.name || resolvedName;
                              resolvedEmail = data.profile.email || '';
                              if (
                                Array.isArray(data.profile.addresses) &&
                                data.profile.addresses.length > 0
                              ) {
                                resolvedAddresses = data.profile.addresses;
                                resolvedSelectedAddrId =
                                  data.profile.selectedAddressId ||
                                  data.profile.addresses[0]?.id ||
                                  '';
                              } else if (resolvedAddresses.length > 0) {
                                // Push locally cached addresses up to server once
                                void pushCustomerProfileToServer({
                                  phone: formattedPhone,
                                  name: resolvedName,
                                  addresses: resolvedAddresses,
                                  selectedAddressId:
                                    resolvedSelectedAddrId || resolvedAddresses[0]?.id || '',
                                });
                              }
                            } else if (res.status === 404 && existingAccount) {
                              if (existingAccount.pin !== enteredPin) {
                                showToast('Invalid 4-digit PIN for this Qatar mobile number.');
                                return;
                              }
                              resolvedName = existingAccount.name;
                              await fetch('/api/store-sync/customer-signup', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({
                                  storeKey: activeStoreKey,
                                  storeName: branding.storeName || 'Daily Essentials',
                                  name: resolvedName,
                                  phone: formattedPhone,
                                  pin: enteredPin,
                                  addresses: resolvedAddresses,
                                  selectedAddressId: resolvedSelectedAddrId,
                                }),
                              }).catch(() => {});
                              serverSucceeded = true;
                            } else if (res.status >= 400 && res.status < 500) {
                              showToast(
                                data.error ||
                                  'No customer account found for this number — switch to Sign Up to register.',
                              );
                              return;
                            }
                          } catch {
                            // Network unavailable; fall back to local account verification below
                          }

                          if (!serverSucceeded) {
                            if (!existingAccount) {
                              showToast(
                                'No customer account found for this number — switch to Sign Up to register.',
                              );
                              return;
                            }
                            if (existingAccount.pin !== enteredPin) {
                              showToast('Invalid 4-digit PIN for this Qatar mobile number.');
                              return;
                            }
                            resolvedName = existingAccount.name;
                          }

                          const syncRes = registerOrSyncStoreCustomer({
                            name: resolvedName,
                            phone: formattedPhone,
                            email: resolvedEmail || undefined,
                            authProvider: 'mobile',
                          });
                          if (!syncRes.ok) {
                            showToast(syncRes.error || 'Customer account is disabled.');
                            return;
                          }

                          const nextAccounts = {
                            ...customerAccounts,
                            [digits]: { name: resolvedName, pin: enteredPin },
                          };
                          setCustomerAccounts(nextAccounts);
                          setCustomerName(resolvedName);
                          setCustomerPhone(formattedPhone);
                          setCustomerEmail(resolvedEmail);
                          setCustomerAuthMethod('mobile');
                          setAddresses(resolvedAddresses);
                          setSelectedAddressId(resolvedSelectedAddrId);
                          setIsCustomerLoggedIn(true);
                          try {
                            localStorage.setItem(
                              'gf_customer_accounts_v1',
                              JSON.stringify(nextAccounts),
                            );
                            localStorage.setItem('gf_customer_session_v2', 'true');
                            localStorage.setItem('gf_customer_name_v2', resolvedName);
                            localStorage.setItem('gf_customer_phone_v2', formattedPhone);
                            localStorage.setItem('gf_customer_email_v2', resolvedEmail);
                            localStorage.setItem('gf_customer_auth_method_v2', 'mobile');
                            localStorage.setItem(
                              'gf_customer_addresses_v1',
                              JSON.stringify(resolvedAddresses),
                            );
                            localStorage.setItem(
                              'gf_customer_selected_address_v1',
                              resolvedSelectedAddrId,
                            );
                            persistPhoneAddressCache(
                              digits,
                              resolvedAddresses,
                              resolvedSelectedAddrId,
                            );
                          } catch {
                            // ignore
                          }
                          void syncStoreOrdersAndProfilesNow();
                          showToast(`Signed in as ${resolvedName} (${formattedPhone})`);
                          setScreen('profile');
                        } else {
                          const resolvedName =
                            authNameInput.trim() || existingAccount?.name || 'Customer';
                          const initialAddresses = cachedPhoneAddresses?.addresses || [];
                          const initialSelectedAddrId =
                            cachedPhoneAddresses?.selectedAddressId || '';

                          try {
                            const res = await fetch('/api/store-sync/customer-signup', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({
                                storeKey: activeStoreKey,
                                storeName: branding.storeName || 'Daily Essentials',
                                name: resolvedName,
                                phone: formattedPhone,
                                pin: enteredPin,
                                authMethod: 'mobile',
                                addresses: initialAddresses,
                                selectedAddressId: initialSelectedAddrId,
                              }),
                            });
                            const data = (await res.json().catch(() => ({}))) as {
                              ok?: boolean;
                              error?: string;
                              profile?: {
                                name?: string;
                                addresses?: SavedQnasAddress[];
                                selectedAddressId?: string;
                              };
                            };
                            if (res.status === 403) {
                              showToast(data.error || 'Customer account is disabled.');
                              return;
                            }
                            if (res.ok && data.profile) {
                              if (
                                Array.isArray(data.profile.addresses) &&
                                data.profile.addresses.length > 0
                              ) {
                                initialAddresses.splice(
                                  0,
                                  initialAddresses.length,
                                  ...data.profile.addresses,
                                );
                              }
                            }
                          } catch {
                            // Keep offline signup resilient
                          }

                          const syncRes = registerOrSyncStoreCustomer({
                            name: resolvedName,
                            phone: formattedPhone,
                            authProvider: 'mobile',
                          });
                          if (!syncRes.ok) {
                            showToast(syncRes.error || 'Customer account is disabled.');
                            return;
                          }
                          const nextAccounts = {
                            ...customerAccounts,
                            [digits]: { name: resolvedName, pin: enteredPin },
                          };
                          setCustomerAccounts(nextAccounts);
                          setCustomerName(resolvedName);
                          setCustomerPhone(formattedPhone);
                          setCustomerEmail('');
                          setCustomerAuthMethod('mobile');
                          setAddresses(initialAddresses);
                          setSelectedAddressId(initialSelectedAddrId);
                          setIsCustomerLoggedIn(true);
                          try {
                            localStorage.setItem(
                              'gf_customer_accounts_v1',
                              JSON.stringify(nextAccounts),
                            );
                            localStorage.setItem('gf_customer_session_v2', 'true');
                            localStorage.setItem('gf_customer_name_v2', resolvedName);
                            localStorage.setItem('gf_customer_phone_v2', formattedPhone);
                            localStorage.setItem('gf_customer_email_v2', '');
                            localStorage.setItem('gf_customer_auth_method_v2', 'mobile');
                            localStorage.setItem(
                              'gf_customer_addresses_v1',
                              JSON.stringify(initialAddresses),
                            );
                            localStorage.setItem(
                              'gf_customer_selected_address_v1',
                              initialSelectedAddrId,
                            );
                          } catch {
                            // ignore
                          }
                          void syncStoreOrdersAndProfilesNow();
                          showToast(`Account created for ${resolvedName} (${formattedPhone})`);
                          setScreen('profile');
                        }
                      } finally {
                        setIsAuthSubmitting(false);
                      }
                    }}
                    className="w-full h-11 rounded-xl bg-light-primary dark:bg-dark-primary hover:opacity-95 disabled:opacity-60 text-light-on-primary dark:text-dark-on-primary font-headline font-bold text-[13px] shadow-md flex items-center justify-center gap-2 active:scale-[0.99] transition-all cursor-pointer"
                  >
                    <Icon name="login" className="text-[18px]" />
                    <span>
                      {isAuthSubmitting
                        ? 'Syncing Account...'
                        : authMode === 'login'
                          ? authCredentialTab === 'email'
                            ? 'Log In with Email'
                            : 'Log In with Mobile'
                          : 'Create Account'}
                    </span>
                  </button>
                </div>
              </div>
            </main>
          </div>
        )}

        {/* =========================================================
            SCREEN 7: DELIVERY ADDRESSES (REQUIRES LOGIN)
           ========================================================= */}
        {screen === 'addresses' && isCustomerLoggedIn && (
          <div className="pb-32">
            <header className="sticky top-0 z-40 bg-light-surface/95 dark:bg-dark-surface/95 backdrop-blur-md px-4 sm:px-6 lg:px-8 pt-3 pb-2.5 border-b border-light-outline-variant/25 dark:border-dark-outline-variant/25 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setScreen('profile')}
                  className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container flex items-center justify-center text-light-on-surface dark:text-dark-on-surface shrink-0 cursor-pointer"
                >
                  <Icon name="arrow_back" className="text-[18px]" />
                </button>
                <div className="min-w-0">
                  <h1 className="font-headline font-bold text-[16px] leading-tight">
                    Delivery Addresses
                  </h1>
                  <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant break-words">
                    {primaryAddress
                      ? primaryAddress.fullText
                      : 'Add your delivery address below'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAddressSheet(true)}
                className="h-8 px-3 rounded-full bg-light-primary text-light-on-primary font-headline font-bold text-[11px] flex items-center gap-1 shadow-xs shrink-0 cursor-pointer"
              >
                <Icon name="add_location_alt" className="text-[15px]" />
                <span>Add</span>
              </button>
            </header>

            <main className="px-4 sm:px-6 lg:px-8 pt-4 grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {addresses.length === 0 ? (
                <div className="md:col-span-2 p-6 rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-dashed border-light-outline-variant/50 text-center space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-light-primary-container/40 text-light-primary dark:text-dark-primary mx-auto flex items-center justify-center">
                    <Icon name="location_on" className="text-[24px]" />
                  </div>
                  <div className="space-y-1">
                    <h2 className="font-headline font-bold text-[15px] text-light-on-surface dark:text-dark-on-surface">
                      No Delivery Addresses Added
                    </h2>
                    <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Add your QNAS zone, street, and building details to use at checkout.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAddressSheet(true)}
                    className="h-10 px-4 rounded-xl bg-light-primary text-light-on-primary font-headline font-bold text-[12px] inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
                  >
                    <Icon name="add_location_alt" className="text-[16px]" />
                    <span>Add Delivery Address</span>
                  </button>
                </div>
              ) : (
                addresses.map((a) => {
                  const isPrimary = a.id === (selectedAddressId || addresses[0]?.id);
                  const extraDetails = [a.unit, a.note].filter(Boolean).join(' • ');
                  return (
                    <div
                      key={a.id}
                      onClick={() => {
                        setSelectedAddressId(a.id);
                        void pushCustomerProfileToServer({
                          addresses,
                          selectedAddressId: a.id,
                        });
                        showToast(`Delivering to ${a.label} (Zone ${a.zone})`);
                      }}
                      className={`p-3.5 rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container border-2 transition-all cursor-pointer ${
                        isPrimary
                          ? 'border-light-primary shadow-sm'
                          : 'border-light-outline-variant/40 dark:border-dark-outline-variant/40 hover:border-light-primary/50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex items-start gap-3 min-w-0">
                          <div
                            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                              isPrimary
                                ? 'bg-light-primary text-light-on-primary'
                                : 'bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary'
                            }`}
                          >
                            <Icon name={a.icon} className="text-[20px]" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <h3 className="font-headline font-bold text-[14px]">{a.label}</h3>
                              {isPrimary && (
                                <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-light-primary-container text-light-on-primary-container">
                                  PRIMARY
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] font-semibold text-light-primary dark:text-dark-primary mt-0.5 break-words">
                              {a.fullText}
                            </p>

                            {/* QNAS Blue Address Plate */}
                            <div className="mt-2 inline-flex flex-wrap items-center rounded-lg overflow-hidden border border-[#1E3A8A]/30 font-mono text-[10px] font-bold">
                              <span className="px-2 py-0.5 bg-[#1E3A8A] text-white">
                                Zone {a.zone}
                              </span>
                              <span className="px-2 py-0.5 bg-[#1E3A8A]/10 dark:bg-[#1E3A8A]/30 text-[#1E3A8A] dark:text-blue-200 border-x border-[#1E3A8A]/20">
                                {a.street}
                              </span>
                              <span className="px-2 py-0.5 bg-[#1E3A8A]/10 dark:bg-[#1E3A8A]/30 text-[#1E3A8A] dark:text-blue-200">
                                {a.building}
                              </span>
                            </div>

                            {extraDetails && (
                              <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1.5 break-words">
                                {extraDetails}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-col items-end gap-2 shrink-0">
                          <div
                            className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                              isPrimary
                                ? 'border-light-primary bg-light-primary text-light-on-primary'
                                : 'border-light-outline-variant'
                            }`}
                          >
                            {isPrimary && <Icon name="check" className="text-[12px]" />}
                          </div>
                          <button
                            type="button"
                            aria-label={`Delete ${a.label} address`}
                            onClick={(e) => {
                              e.stopPropagation();
                              const remaining = addresses.filter((x) => x.id !== a.id);
                              const nextSelected =
                                selectedAddressId === a.id || remaining.length === 0
                                  ? remaining[0]?.id || ''
                                  : selectedAddressId;
                              setAddresses(remaining);
                              setSelectedAddressId(nextSelected);
                              void pushCustomerProfileToServer({
                                addresses: remaining,
                                selectedAddressId: nextSelected,
                              });
                              showToast('Address removed');
                            }}
                            className="text-light-on-surface-variant hover:text-red-500 p-1 cursor-pointer"
                          >
                            <Icon name="delete" className="text-[16px]" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}

              {/* Add Address Sheet Modal */}
              {showAddressSheet && (
                <div
                  className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end justify-center"
                  onClick={() => setShowAddressSheet(false)}
                >
                  <div
                    className="w-full max-w-[430px] bg-light-surface dark:bg-dark-surface-container rounded-t-3xl p-5 space-y-3.5 border-t border-light-outline-variant/30 shadow-2xl"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="font-headline font-bold text-[16px]">
                          Add Delivery Address
                        </h3>
                        <p className="text-[11px] text-light-on-surface-variant">
                          Enter your Qatar QNAS delivery details
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowAddressSheet(false)}
                        className="w-8 h-8 rounded-full bg-light-surface-container flex items-center justify-center cursor-pointer"
                      >
                        <Icon name="close" className="text-[18px]" />
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="text-[10px] font-mono font-bold text-light-on-surface-variant">
                          ZONE # *
                        </label>
                        <input
                          type="text"
                          value={newAddrZone}
                          onChange={(e) => setNewAddrZone(e.target.value)}
                          placeholder="Zone"
                          className="mt-1 w-full h-10 px-2.5 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 font-mono font-bold text-[13px] text-center"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-mono font-bold text-light-on-surface-variant">
                          STREET # *
                        </label>
                        <input
                          type="text"
                          value={newAddrStreet}
                          onChange={(e) => setNewAddrStreet(e.target.value)}
                          placeholder="Street"
                          className="mt-1 w-full h-10 px-2.5 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 font-mono font-bold text-[13px] text-center"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-mono font-bold text-light-on-surface-variant">
                          BLDG / VILLA *
                        </label>
                        <input
                          type="text"
                          value={newAddrBuilding}
                          onChange={(e) => setNewAddrBuilding(e.target.value)}
                          placeholder="Bldg / Villa"
                          className="mt-1 w-full h-10 px-2.5 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 font-mono font-bold text-[13px] text-center"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="text-[11px] font-semibold text-light-on-surface-variant">
                        Area / District <span className="font-normal opacity-75">(Optional)</span>
                      </label>
                      <input
                        type="text"
                        value={newAddrArea}
                        onChange={(e) => setNewAddrArea(e.target.value)}
                        placeholder="Area or neighborhood name"
                        className="mt-1 w-full h-10 px-3 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 text-[12px]"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[11px] font-semibold text-light-on-surface-variant">
                          Label
                        </label>
                        <select
                          value={newAddrLabel}
                          onChange={(e) =>
                            setNewAddrLabel(e.target.value as 'Home' | 'Work' | 'Family')
                          }
                          className="mt-1 w-full h-10 px-2.5 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 text-[12px] font-semibold"
                        >
                          <option value="Home">Home</option>
                          <option value="Work">Work</option>
                          <option value="Family">Family</option>
                        </select>
                      </div>
                      <div>
                        <label className="text-[11px] font-semibold text-light-on-surface-variant">
                          Floor / Gate
                        </label>
                        <input
                          type="text"
                          value={newAddrUnit}
                          onChange={(e) => setNewAddrUnit(e.target.value)}
                          placeholder="Optional"
                          className="mt-1 w-full h-10 px-3 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 text-[12px]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="text-[11px] font-semibold text-light-on-surface-variant">
                        Courier Note
                      </label>
                      <input
                        type="text"
                        value={newAddrNote}
                        onChange={(e) => setNewAddrNote(e.target.value)}
                        placeholder="Delivery instructions (optional)"
                        className="mt-1 w-full h-10 px-3 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 text-[12px]"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        const zone = newAddrZone.trim();
                        const street = newAddrStreet.trim();
                        const building = newAddrBuilding.trim();
                        if (!zone || !street || !building) {
                          showToast('Please enter Zone, Street, and Building/Villa');
                          return;
                        }
                        const id = `addr_${Date.now()}`;
                        const streetFormatted = street.toLowerCase().startsWith('st')
                          ? street
                          : `St ${street}`;
                        const areaText = newAddrArea.trim();
                        const created: SavedQnasAddress = {
                          id,
                          label: newAddrLabel,
                          icon:
                            newAddrLabel === 'Work'
                              ? 'work'
                              : newAddrLabel === 'Family'
                                ? 'diversity_3'
                                : 'home',
                          zone,
                          street: streetFormatted,
                          building,
                          unit: newAddrUnit.trim(),
                          note: newAddrNote.trim(),
                          fullText: areaText
                            ? `${areaText} • Zone ${zone}`
                            : `Zone ${zone}, ${streetFormatted}, ${building}`,
                        };
                        const nextAddresses = [created, ...addresses];
                        setAddresses(nextAddresses);
                        setSelectedAddressId(id);
                        setShowAddressSheet(false);
                        setNewAddrZone('');
                        setNewAddrStreet('');
                        setNewAddrBuilding('');
                        setNewAddrArea('');
                        setNewAddrUnit('');
                        setNewAddrNote('');
                        void pushCustomerProfileToServer({
                          addresses: nextAddresses,
                          selectedAddressId: id,
                        });
                        showToast(`Saved ${created.label} address`);
                      }}
                      className="w-full h-11 rounded-xl bg-light-primary text-light-on-primary font-headline font-bold text-[13px] shadow-md cursor-pointer"
                    >
                      Save Address
                    </button>
                  </div>
                </div>
              )}
            </main>
          </div>
        )}

        {/* =========================================================
            SCREEN 8: PAYMENT METHODS — DAILY ESSENTIALS (REQUIRES LOGIN)
           ========================================================= */}
        {screen === 'payments' && isCustomerLoggedIn && (
          <div className="pb-32">
            <header className="sticky top-0 z-40 bg-light-surface/95 dark:bg-dark-surface/95 backdrop-blur-md px-4 sm:px-6 lg:px-8 pt-3 pb-2.5 border-b border-light-outline-variant/25 dark:border-dark-outline-variant/25 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setScreen('profile')}
                  className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container flex items-center justify-center text-light-on-surface dark:text-dark-on-surface cursor-pointer"
                >
                  <Icon name="arrow_back" className="text-[18px]" />
                </button>
                <div>
                  <h1 className="font-headline font-bold text-[16px] leading-tight">
                    Payment Methods
                  </h1>
                  <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Default checkout option for WhatsApp orders
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCardSheet(true)}
                className="h-8 px-3 rounded-full bg-light-primary text-light-on-primary font-headline font-bold text-[11px] flex items-center gap-1 shadow-xs cursor-pointer"
              >
                <Icon name="add_card" className="text-[15px]" />
                <span>Add Card</span>
              </button>
            </header>

            <main className="px-4 sm:px-6 lg:px-8 pt-4 grid grid-cols-1 lg:grid-cols-2 gap-6">
              <section className="space-y-2">
                <h2 className="font-headline font-bold text-[12px] uppercase tracking-wider text-light-on-surface-variant px-0.5">
                  Express &amp; Cash
                </h2>
                <div className="space-y-2.5">
                  <div
                    onClick={() => {
                      setSelectedPayMethod('cod');
                      showToast('Default payment set to Cash on Delivery');
                    }}
                    className={`w-full p-3.5 rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container border-2 flex items-center justify-between cursor-pointer transition-all ${
                      selectedPayMethod === 'cod'
                        ? 'border-light-primary shadow-sm'
                        : 'border-light-outline-variant/40 dark:border-dark-outline-variant/40'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 flex items-center justify-center font-bold">
                        <Icon name="payments" className="text-[20px]" />
                      </div>
                      <div>
                        <p className="font-headline font-bold text-[13px]">Cash on Delivery</p>
                        <p className="text-[11px] text-light-on-surface-variant">
                          Pay QAR cash or card machine at doorstep
                        </p>
                      </div>
                    </div>
                    <div
                      className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                        selectedPayMethod === 'cod'
                          ? 'border-light-primary bg-light-primary text-light-on-primary'
                          : 'border-light-outline-variant'
                      }`}
                    >
                      {selectedPayMethod === 'cod' && <Icon name="check" className="text-[12px]" />}
                    </div>
                  </div>

                  <div
                    onClick={() => {
                      setSelectedPayMethod('pos_card');
                      showToast('Default payment set to Cash on Delivery POS CARD');
                    }}
                    className={`w-full p-3.5 rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container border-2 flex items-center justify-between cursor-pointer transition-all ${
                      selectedPayMethod === 'pos_card'
                        ? 'border-light-primary shadow-sm'
                        : 'border-light-outline-variant/40 dark:border-dark-outline-variant/40'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-black dark:bg-white text-white dark:text-black flex items-center justify-center">
                        <Icon name="contactless" className="text-[20px]" />
                      </div>
                      <div>
                        <p className="font-headline font-bold text-[13px]">
                          Cash on Delivery POS CARD
                        </p>
                        <p className="text-[11px] text-light-on-surface-variant">
                          Tap or insert bank card on courier POS terminal
                        </p>
                      </div>
                    </div>
                    <div
                      className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                        selectedPayMethod === 'pos_card'
                          ? 'border-light-primary bg-light-primary text-light-on-primary'
                          : 'border-light-outline-variant'
                      }`}
                    >
                      {selectedPayMethod === 'pos_card' && (
                        <Icon name="check" className="text-[12px]" />
                      )}
                    </div>
                  </div>
                </div>
              </section>

              {/* Saved Cards */}
              {savedCards.length > 0 && (
                <section className="space-y-2">
                  <h2 className="font-headline font-bold text-[12px] uppercase tracking-wider text-light-on-surface-variant px-0.5">
                    Saved Bank Cards
                  </h2>
                  <div className="space-y-2.5">
                    {savedCards.map((c) => {
                      const active = selectedPayMethod === c.id;
                      return (
                        <div
                          key={c.id}
                          onClick={() => {
                            setSelectedPayMethod(c.id);
                            showToast(`Default payment set to ${c.brand} •••• ${c.last4}`);
                          }}
                          className={`p-3.5 rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container border-2 flex items-center justify-between gap-2 cursor-pointer transition-all ${
                            active
                              ? 'border-light-primary shadow-sm'
                              : 'border-light-outline-variant/40 dark:border-dark-outline-variant/40'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-10 h-10 rounded-xl bg-[#1A1F71] text-white flex items-center justify-center font-mono font-bold text-[11px] shrink-0">
                              {c.brand.toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="font-headline font-bold text-[13px] break-words">
                                  {c.brand} •••• {c.last4}
                                </p>
                                {active && (
                                  <span className="px-1.5 py-0.5 rounded-full text-[9px] font-mono font-bold bg-light-primary-container text-light-on-primary-container">
                                    DEFAULT
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-light-on-surface-variant font-mono break-words">
                                {c.holder} • Exp {c.expiry}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              aria-label={`Remove ${c.brand} •••• ${c.last4}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setSavedCards((prev) => prev.filter((item) => item.id !== c.id));
                                if (selectedPayMethod === c.id) {
                                  setSelectedPayMethod('cod');
                                }
                                showToast(`Removed ${c.brand} •••• ${c.last4}`);
                              }}
                              className="p-1 text-light-on-surface-variant hover:text-red-500 cursor-pointer"
                            >
                              <Icon name="delete" className="text-[17px]" />
                            </button>
                            <div
                              className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                                active
                                  ? 'border-light-primary bg-light-primary text-light-on-primary'
                                  : 'border-light-outline-variant'
                              }`}
                            >
                              {active && <Icon name="check" className="text-[12px]" />}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Add Card Sheet */}
              {showCardSheet && (
                <div
                  className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end justify-center"
                  onClick={() => setShowCardSheet(false)}
                >
                  <div
                    className="w-full max-w-[430px] bg-light-surface dark:bg-dark-surface-container rounded-t-3xl p-5 space-y-3.5 border-t border-light-outline-variant/30 shadow-2xl"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="font-headline font-bold text-[16px]">
                        Add Qatar Debit / Credit Card
                      </h3>
                      <button
                        type="button"
                        onClick={() => setShowCardSheet(false)}
                        className="w-8 h-8 rounded-full bg-light-surface-container flex items-center justify-center cursor-pointer"
                      >
                        <Icon name="close" className="text-[18px]" />
                      </button>
                    </div>

                    <div>
                      <label className="text-[11px] font-semibold text-light-on-surface-variant">
                        Cardholder Name
                      </label>
                      <input
                        type="text"
                        value={newCardHolder}
                        onChange={(e) => setNewCardHolder(e.target.value)}
                        placeholder="Name on card"
                        className="mt-1 w-full h-11 px-3 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 text-[13px] font-medium"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-light-on-surface-variant">
                        Card Number
                      </label>
                      <input
                        type="text"
                        maxLength={19}
                        value={newCardNumber}
                        onChange={(e) => setNewCardNumber(e.target.value)}
                        placeholder="Card number"
                        className="mt-1 w-full h-11 px-3 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 font-mono text-[13px]"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="text-[11px] font-semibold text-light-on-surface-variant">
                          Expiry (MM/YY)
                        </label>
                        <input
                          type="text"
                          maxLength={5}
                          value={newCardExpiry}
                          onChange={(e) => setNewCardExpiry(e.target.value)}
                          placeholder="MM/YY"
                          className="mt-1 w-full h-11 px-3 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 font-mono text-[13px]"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-semibold text-light-on-surface-variant">
                          CVV
                        </label>
                        <input
                          type="password"
                          maxLength={4}
                          value={newCardCvv}
                          onChange={(e) => setNewCardCvv(e.target.value)}
                          placeholder="•••"
                          className="mt-1 w-full h-11 px-3 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 font-mono text-[13px]"
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        const raw = newCardNumber.replace(/\D/g, '');
                        if (raw.length < 4) {
                          showToast('Please enter at least the last 4 card digits');
                          return;
                        }
                        if (!newCardExpiry.trim()) {
                          showToast('Please enter card expiry (MM/YY)');
                          return;
                        }
                        const id = `card_${Date.now()}`;
                        const created: SavedPaymentCard = {
                          id,
                          brand: raw.startsWith('5') ? 'Mastercard' : 'Visa',
                          last4: raw.slice(-4),
                          holder: (newCardHolder.trim() || customerName || 'CARDHOLDER').toUpperCase(),
                          expiry: newCardExpiry.trim(),
                        };
                        setSavedCards((prev) => [...prev, created]);
                        setSelectedPayMethod(id);
                        setShowCardSheet(false);
                        setNewCardHolder('');
                        setNewCardNumber('');
                        setNewCardExpiry('');
                        setNewCardCvv('');
                        showToast(`Added ${created.brand} •••• ${created.last4}`);
                      }}
                      className="w-full h-11 rounded-xl bg-light-primary text-light-on-primary font-headline font-bold text-[13px] shadow-md cursor-pointer"
                    >
                      Save Card
                    </button>
                  </div>
                </div>
              )}
            </main>
          </div>
        )}

        {/* =========================================================
            INTERACTIVE 3-GRID SUBCATEGORY DRAWER (26 AISLES)
           ========================================================= */}
        {drawerCategory && activeAisleMeta && (
          <div className="fixed inset-0 z-50 flex flex-col justify-end">
            <div
              onClick={() => setDrawerCategory(null)}
              className="absolute inset-0 bg-black/55 backdrop-blur-xs"
            />

            <div className="relative z-10 max-w-[430px] sm:max-w-[760px] lg:max-w-[1040px] w-full mx-auto max-h-[86vh] flex flex-col bg-light-surface dark:bg-dark-surface-container-low rounded-t-3xl shadow-2xl border-t border-light-outline-variant/40 dark:border-dark-outline-variant/40 overflow-hidden">
              {/* Drag Handle & Sticky Header */}
              <div className="pt-2.5 pb-2 px-4 sm:px-6 border-b border-light-outline-variant/30 dark:border-dark-outline-variant/30 bg-light-surface/95 dark:bg-dark-surface-container-low/95 backdrop-blur-md shrink-0">
                <div className="w-10 h-1 rounded-full bg-light-outline-variant dark:bg-dark-outline-variant mx-auto mb-2.5" />
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ResilientImage
                      src={activeAisleMeta.img}
                      alt={activeAisleMeta.name}
                      className="w-10 h-10 rounded-xl object-cover border border-light-outline-variant/40 shrink-0"
                    />
                    <div className="min-w-0">
                      <span className="text-[10px] font-mono uppercase tracking-wider text-light-primary dark:text-dark-primary font-semibold block">
                        Aisle &amp; Subcategories
                      </span>
                      <h4 className="font-headline font-bold text-[16px] text-light-on-surface dark:text-dark-on-surface leading-tight truncate">
                        {activeAisleMeta.name}
                      </h4>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDrawerCategory(null)}
                    aria-label="Close drawer"
                    className="w-8 h-8 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant cursor-pointer"
                  >
                    <Icon name="close" className="text-[18px]" />
                  </button>
                </div>

                {/* Horizontally Scrollable Subcategory Filter Pills */}
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-3 pb-1 -mx-4 px-4 sm:mx-0 sm:px-0">
                  {['All', ...activeAisleMeta.subcategories].map((sub) => {
                    const active = drawerSubFilter === sub;
                    return (
                      <button
                        key={sub}
                        type="button"
                        onClick={() => setDrawerSubFilter(sub)}
                        className={`px-3 py-1.5 rounded-full text-[11px] font-headline font-semibold whitespace-nowrap transition-all shrink-0 cursor-pointer ${
                          active
                            ? 'bg-light-primary text-light-on-primary shadow-xs'
                            : 'bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        }`}
                      >
                        {sub === 'All'
                          ? `All (${drawerAllCategoryProducts.length})`
                          : sub}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Scrollable Responsive Product Grid Body */}
              <div className="flex-1 overflow-y-auto px-3.5 sm:px-6 pt-3 pb-24 space-y-3">
                <div className="flex items-center justify-between px-0.5">
                  <span className="text-[11px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {drawerSubFilter === 'All'
                      ? `Showing all ${drawerProducts.length} items in ${activeAisleMeta.name}`
                      : `${drawerSubFilter} • ${drawerProducts.length} items`}
                  </span>
                  <span className="text-[10px] font-mono text-light-primary dark:text-dark-primary font-semibold">
                    30-Min Delivery
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5 sm:gap-3.5">
                  {drawerProducts.map((p) => {
                    const qty = basket[p.id]?.qty || 0;
                    return (
                      <article
                        key={p.id}
                        className="min-w-0 bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-2xl border border-light-outline-variant/40 dark:border-dark-outline-variant/40 overflow-hidden shadow-xs flex flex-col justify-between p-2 transition-all"
                      >
                        <div className="min-w-0">
                          <div className="relative w-full aspect-square rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-high overflow-hidden mb-1.5">
                            <ResilientImage
                              src={p.img}
                              alt={p.name}
                              className="w-full h-full object-cover"
                            />
                            {p.badge && (
                              <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md text-[9px] font-mono font-bold bg-[#BA1A1A] text-white shadow-xs">
                                {p.badge}
                              </span>
                            )}
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="absolute bottom-1.5 right-1.5"
                            >
                              {qty === 0 ? (
                                <button
                                  type="button"
                                  onClick={() => adjustBasket(p, 1)}
                                  aria-label={`Add ${p.name}`}
                                  className="w-7 h-7 rounded-full bg-light-primary text-light-on-primary shadow-md flex items-center justify-center active:scale-90 transition-transform cursor-pointer"
                                >
                                  <Icon name="add" className="text-[16px]" />
                                </button>
                              ) : (
                                <div className="flex items-center bg-light-primary text-light-on-primary rounded-full px-1 py-0.5 gap-1 shadow-md">
                                  <button
                                    type="button"
                                    onClick={() => adjustBasket(p, -1)}
                                    className="w-5 h-5 rounded-full bg-black/15 flex items-center justify-center text-[12px] font-bold leading-none cursor-pointer"
                                  >
                                    −
                                  </button>
                                  <span className="font-mono font-bold text-[10px] min-w-[12px] text-center">
                                    {qty}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => adjustBasket(p, 1)}
                                    className="w-5 h-5 rounded-full bg-black/15 flex items-center justify-center text-[12px] font-bold leading-none cursor-pointer"
                                  >
                                    +
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                          <div className="px-0.5 min-w-0">
                            <div className="flex items-baseline gap-1 flex-wrap">
                              <span className="font-mono font-bold text-[12px] text-light-primary dark:text-dark-primary">
                                QAR {p.price.toFixed(2)}
                              </span>
                              {p.oldPrice && (
                                <span className="font-mono text-[10px] text-light-on-surface-variant line-through">
                                  QAR {p.oldPrice.toFixed(2)}
                                </span>
                              )}
                            </div>
                            <h5 className="font-headline font-semibold text-[12px] leading-snug text-light-on-surface dark:text-dark-on-surface break-words whitespace-normal mt-0.5">
                              {p.name}
                            </h5>
                          </div>
                        </div>
                        <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant px-0.5 mt-1 break-words whitespace-normal">
                          {p.unit}
                        </p>
                      </article>
                    );
                  })}
                </div>
              </div>

              {/* Drawer Floating WhatsApp Checkout Bar */}
              {totalCount > 0 && (
                <div className="absolute bottom-3 left-3.5 right-3.5 z-20">
                  <div className="rounded-xl bg-[#006E0E] text-white px-3.5 py-2.5 shadow-xl flex flex-wrap items-center justify-between gap-2 border border-[#1CC029]/60">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-[#1CC029] text-[#004606] flex items-center justify-center shrink-0">
                        <Icon name="shopping_bag" className="text-[18px]" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[10px] text-[#CAFFBB] font-semibold">
                          {totalCount} {totalCount === 1 ? 'item' : 'items'} in basket
                        </div>
                        <div className="font-mono font-bold text-[13px]">
                          QAR {subtotalQar.toFixed(2)}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setDrawerCategory(null);
                        if (!isCustomerLoggedIn) {
                          setScreen('login');
                          showToast('Please sign in with your Qatar mobile (+974) to checkout');
                          return;
                        }
                        setShowWaCheckoutModal(true);
                      }}
                      className="min-h-8 h-auto py-1.5 px-3 rounded-lg bg-[#1CC029] hover:opacity-95 text-[#004606] font-headline font-bold text-[11px] flex items-center gap-1 shadow-xs active:scale-95 transition-transform shrink-0 cursor-pointer"
                    >
                      <Icon name="chat" className="text-[15px] shrink-0" />
                      <span>WhatsApp Checkout</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* =========================================================
            FLOATING BOTTOM DOCK: WHATSAPP BAR + 4-TAB PILL NAV
           ========================================================= */}
          <div className="fixed bottom-3 left-0 right-0 z-40 pointer-events-none px-4">
            <div className="max-w-[560px] mx-auto flex flex-col gap-2 pointer-events-auto">
              {/* Sticky Green WhatsApp Checkout Bar (on Shop & Cart screens when items in basket) */}
              {totalCount > 0 && (screen === 'shop' || screen === 'cart') && (
                <div className="rounded-xl bg-[#006E0E] text-white px-3.5 py-2.5 shadow-lg flex flex-wrap items-center justify-between gap-2 border border-[#1CC029]/60">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-[#1CC029] text-[#004606] flex items-center justify-center shrink-0">
                      <Icon name="shopping_bag" className="text-[18px]" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[11px] text-[#CAFFBB] font-semibold leading-tight">
                        {totalCount} {totalCount === 1 ? 'item' : 'items'} in basket
                      </div>
                      <div className="font-mono font-bold text-[14px] leading-tight">
                        QAR {subtotalQar.toFixed(2)}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (!isCustomerLoggedIn) {
                        setScreen('login');
                        showToast('Please sign in with your Qatar mobile (+974) to checkout');
                        return;
                      }
                      setShowWaCheckoutModal(true);
                    }}
                    className="min-h-9 h-auto py-1.5 px-3.5 rounded-lg bg-[#1CC029] hover:opacity-95 text-[#004606] font-headline font-bold text-[12px] flex items-center gap-1.5 shadow-xs active:scale-95 transition-transform shrink-0 cursor-pointer"
                  >
                    <Icon name="chat" className="text-[16px] shrink-0" />
                    <span>WhatsApp Checkout</span>
                  </button>
                </div>
              )}

              {/* Liquid Glass 4-Tab Floating Bottom Pill Navigation */}
              <nav
                aria-label="Bottom Navigation"
                className="rounded-full px-3 py-1.5 flex items-center justify-around bg-white/75 dark:bg-[#191C1A]/80 backdrop-blur-xl border border-white/65 dark:border-white/10 shadow-2xl"
              >
                <button
                  type="button"
                  onClick={() => setScreen('shop')}
                  className={`flex flex-col items-center justify-center py-1 px-3 rounded-full cursor-pointer ${
                    screen === 'shop'
                      ? 'text-light-primary dark:text-dark-primary font-semibold'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  <Icon
                    name="storefront"
                    className="text-[21px]"
                    filled={screen === 'shop'}
                  />
                  <span className="text-[11px] mt-0.5">Shop</span>
                </button>

                <button
                  type="button"
                  onClick={() => setScreen('tracking')}
                  className={`flex flex-col items-center justify-center py-1 px-3 rounded-full cursor-pointer ${
                    screen === 'tracking'
                      ? 'text-light-primary dark:text-dark-primary font-semibold'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  <Icon
                    name="receipt_long"
                    className="text-[21px]"
                    filled={screen === 'tracking'}
                  />
                  <span className="text-[11px] mt-0.5">Orders</span>
                </button>

                <button
                  type="button"
                  onClick={() => setScreen('cart')}
                  className={`relative flex flex-col items-center justify-center py-1 px-3 rounded-full cursor-pointer ${
                    screen === 'cart'
                      ? 'text-light-primary dark:text-dark-primary font-semibold'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  <Icon
                    name="shopping_cart"
                    className="text-[21px]"
                    filled={screen === 'cart'}
                  />
                  <span className="text-[11px] mt-0.5">Cart</span>
                  {totalCount > 0 && (
                    <span className="absolute top-0.5 right-2 w-4 h-4 rounded-full bg-light-primary text-light-on-primary font-mono text-[10px] font-bold flex items-center justify-center">
                      {totalCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setScreen(isCustomerLoggedIn ? 'profile' : 'login')}
                  className={`flex flex-col items-center justify-center py-1 px-3 rounded-full cursor-pointer ${
                    ['profile', 'login', 'addresses', 'payments'].includes(screen)
                      ? 'text-light-primary dark:text-dark-primary font-semibold'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  <Icon
                    name={isCustomerLoggedIn ? 'person' : 'lock'}
                    className="text-[21px]"
                    filled={['profile', 'login', 'addresses', 'payments'].includes(screen)}
                  />
                  <span className="text-[11px] mt-0.5">
                    {isCustomerLoggedIn ? 'Profile' : 'Sign In'}
                  </span>
                </button>
              </nav>
            </div>
          </div>

        {/* =========================================================
            WHATSAPP ORDER SUMMARY CHECKOUT MODAL
           ========================================================= */}
        {showWaCheckoutModal && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
            <div
              onClick={() => setShowWaCheckoutModal(false)}
              className="absolute inset-0 bg-black/50 backdrop-blur-xs"
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label="WhatsApp Order Summary"
              className="relative z-10 max-w-[520px] w-full bg-light-surface dark:bg-dark-surface-container rounded-t-2xl sm:rounded-2xl p-5 shadow-2xl border border-light-outline-variant/40 dark:border-dark-outline-variant/40 space-y-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="font-headline font-bold text-[17px] text-light-on-surface dark:text-dark-on-surface">
                    WhatsApp Order Summary
                  </h3>
                  <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant break-words">
                    Instant checkout via WhatsApp ({branding.whatsappNumber || '+974 5000 1234'})
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close WhatsApp Order Summary"
                  onClick={() => setShowWaCheckoutModal(false)}
                  className="w-8 h-8 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <Icon name="close" className="text-[18px]" />
                </button>
              </div>

              <div className="max-h-44 overflow-y-auto divide-y divide-light-outline-variant/30 dark:divide-dark-outline-variant/30 text-[13px]">
                {basketItems.map((i) => (
                  <div key={i.id} className="py-2 flex items-baseline justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-medium text-light-on-surface dark:text-dark-on-surface break-words">
                        {i.qty}x {i.name}
                      </span>
                      <span className="text-[11px] text-light-on-surface-variant block break-words">
                        {i.unit}
                      </span>
                    </div>
                    <span className="font-mono font-medium shrink-0 text-right">
                      QAR {(i.price * i.qty).toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>

              {/* Promo Code Input */}
              <div className="flex gap-2">
                <input
                  type="text"
                  value={promoCodeInput}
                  onChange={(e) => setPromoCodeInput(e.target.value)}
                  placeholder={isCustomStore ? 'Enter promo code' : 'Promo code (try FRESH15)'}
                  className="flex-1 min-w-0 h-9 px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/60 text-[12px] font-mono uppercase focus:outline-none focus:border-light-primary"
                />
                <button
                  type="button"
                  onClick={handleApplyPromo}
                  className="h-9 px-3.5 rounded-lg bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container text-[12px] font-semibold shrink-0 cursor-pointer"
                >
                  Apply
                </button>
              </div>

              <div className="space-y-1.5 pt-2 border-t border-light-outline-variant/40 dark:border-dark-outline-variant/40 text-[12px]">
                <div className="flex justify-between gap-2 text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <span className="min-w-0 break-words">Subtotal</span>
                  <span className="font-mono shrink-0">QAR {subtotalQar.toFixed(2)}</span>
                </div>
                {discountQar > 0 && (
                  <div className="flex justify-between gap-2 text-light-primary dark:text-dark-primary">
                    <span className="min-w-0 break-words">Discount ({promoCodeInput || 'PROMO'})</span>
                    <span className="font-mono shrink-0">-QAR {discountQar.toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between gap-2 text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <span className="min-w-0 break-words">Delivery (Free over QAR 75)</span>
                  <span className="font-mono shrink-0">
                    {deliveryFeeQar === 0 ? 'FREE' : `QAR ${deliveryFeeQar.toFixed(2)}`}
                  </span>
                </div>
                <div className="flex justify-between gap-2 font-bold text-[14px] pt-1 text-light-on-surface dark:text-dark-on-surface">
                  <span>Total</span>
                  <span className="font-mono shrink-0">QAR {finalTotalQar.toFixed(2)}</span>
                </div>
              </div>

              {/* Structured WhatsApp Message Preview */}
              <div className="rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/50 dark:border-dark-outline-variant/50 p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setShowWaMessagePreview((prev) => !prev)}
                    className="flex items-center gap-1.5 text-[11px] font-semibold text-light-on-surface dark:text-dark-on-surface text-left cursor-pointer"
                  >
                    <Icon
                      name={showWaMessagePreview ? 'expand_less' : 'expand_more'}
                      className="text-[16px] text-light-primary dark:text-dark-primary shrink-0"
                    />
                    <span className="break-words">Formatted WhatsApp Message Preview</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (navigator.clipboard) {
                        navigator.clipboard.writeText(whatsappPreview.message);
                        showToast('Formatted WhatsApp order copied to clipboard');
                      }
                    }}
                    className="px-2 py-0.5 rounded-md bg-light-surface-container dark:bg-dark-surface-container text-[10px] font-mono font-semibold text-light-primary dark:text-dark-primary flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <Icon name="content_copy" className="text-[12px]" />
                    <span>Copy Text</span>
                  </button>
                </div>
                {showWaMessagePreview && (
                  <pre className="max-h-36 overflow-y-auto whitespace-pre-wrap break-words font-mono text-[10px] leading-relaxed text-light-on-surface-variant dark:text-dark-on-surface-variant bg-light-surface dark:bg-dark-surface p-2.5 rounded-lg border border-light-outline-variant/30 dark:border-dark-outline-variant/30">
                    {whatsappPreview.message}
                  </pre>
                )}
                <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant font-mono">
                  <span className="break-all">Target: wa.me/{whatsappPreview.sanitizedPhone}</span>
                  <span className="shrink-0">{basketItems.length} line items</span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setShowWaCheckoutModal(false);
                    setScreen('cart');
                  }}
                  className="min-h-11 h-auto py-2 px-3 rounded-xl bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-headline font-semibold text-[13px] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Icon name="shopping_cart" className="text-[17px] shrink-0" />
                  <span>Full Cart</span>
                </button>
                <button
                  type="button"
                  onClick={handleCompleteWhatsAppOrder}
                  className="sm:col-span-2 min-h-11 h-auto py-2 px-3 rounded-xl bg-[#25D366] hover:bg-[#1ebe5b] text-[#002114] font-headline font-bold text-[13px] flex items-center justify-center gap-1.5 shadow-md cursor-pointer"
                >
                  <Icon name="send" className="text-[17px] shrink-0" />
                  <span>Send Order via WhatsApp</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* =========================================================
            EDIT CUSTOMER PROFILE MODAL
           ========================================================= */}
        {showEditProfileModal && isCustomerLoggedIn && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
            <div
              onClick={() => setShowEditProfileModal(false)}
              className="absolute inset-0 bg-black/55 backdrop-blur-xs"
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Edit Customer Profile"
              className="relative z-10 w-full max-w-[430px] bg-light-surface dark:bg-dark-surface-container rounded-t-2xl sm:rounded-2xl p-5 shadow-2xl border border-light-outline-variant/40 dark:border-dark-outline-variant/40 space-y-4"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-headline font-bold text-[16px] text-light-on-surface dark:text-dark-on-surface">
                    Edit Profile
                  </h3>
                  <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Changes sync automatically across your devices and store portal
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close Edit Profile"
                  onClick={() => setShowEditProfileModal(false)}
                  className="w-8 h-8 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high flex items-center justify-center cursor-pointer"
                >
                  <Icon name="close" className="text-[18px]" />
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Full Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={editProfileName}
                    onChange={(e) => setEditProfileName(e.target.value)}
                    placeholder="Enter your full name"
                    className="mt-1 w-full h-11 px-3 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/60 text-[13px] font-medium focus:outline-none focus:border-light-primary"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Qatar Mobile (+974)
                  </label>
                  <input
                    type="tel"
                    value={editProfilePhone}
                    onChange={(e) => setEditProfilePhone(e.target.value)}
                    placeholder="+974 5555 0101"
                    className="mt-1 w-full h-10 px-3 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/60 text-[12px] font-mono focus:outline-none focus:border-light-primary"
                  />
                </div>

                {customerEmail && (
                  <div>
                    <label className="text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Email Address
                    </label>
                    <input
                      type="email"
                      value={customerEmail}
                      disabled
                      className="mt-1 w-full h-10 px-3 rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/40 dark:border-dark-outline-variant/40 text-[12px] font-mono text-light-on-surface-variant opacity-80"
                    />
                  </div>
                )}

                <div>
                  <label className="text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    New 4-Digit PIN <span className="font-normal opacity-75">(Optional)</span>
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={editProfilePin}
                    onChange={(e) => setEditProfilePin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="Leave blank to keep current PIN"
                    className="mt-1 w-full h-11 px-3 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/60 text-[13px] font-mono tracking-widest focus:outline-none focus:border-light-primary"
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowEditProfileModal(false)}
                  className="flex-1 h-11 rounded-xl bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-headline font-semibold text-[13px] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isSavingProfile}
                  onClick={async () => {
                    const cleanName = editProfileName.trim();
                    if (!cleanName) {
                      showToast('Please enter your name');
                      return;
                    }
                    if (editProfilePin && editProfilePin.length !== 4) {
                      showToast('PIN must be exactly 4 digits');
                      return;
                    }
                    const nextPhoneDigits = normalizePhoneKey(editProfilePhone);
                    const nextFormattedPhone =
                      nextPhoneDigits.length >= 8
                        ? formatQatarPhoneDisplay(nextPhoneDigits)
                        : customerPhone;
                    setIsSavingProfile(true);
                    try {
                      const res = await pushCustomerProfileToServer({
                        name: cleanName,
                        phone: nextFormattedPhone || undefined,
                        email: customerEmail || undefined,
                        newPin: editProfilePin || undefined,
                      });
                      if (!res.ok) {
                        showToast(res.error || 'Could not update profile');
                        return;
                      }
                      const digits = normalizePhoneKey(nextFormattedPhone);
                      if (digits) {
                        const prevAcc = customerAccounts[digits];
                        const nextAccounts = {
                          ...customerAccounts,
                          [digits]: {
                            name: cleanName,
                            pin: editProfilePin || prevAcc?.pin || '',
                          },
                        };
                        setCustomerAccounts(nextAccounts);
                        try {
                          localStorage.setItem(
                            'gf_customer_accounts_v1',
                            JSON.stringify(nextAccounts),
                          );
                        } catch {
                          // ignore
                        }
                      }
                      setCustomerName(cleanName);
                      if (nextFormattedPhone) {
                        setCustomerPhone(nextFormattedPhone);
                      }
                      try {
                        localStorage.setItem('gf_customer_name_v2', cleanName);
                        if (nextFormattedPhone) {
                          localStorage.setItem('gf_customer_phone_v2', nextFormattedPhone);
                        }
                      } catch {
                        // ignore
                      }
                      registerOrSyncStoreCustomer({
                        name: cleanName,
                        phone: nextFormattedPhone || undefined,
                        email: customerEmail || undefined,
                        authProvider: customerAuthMethod,
                      });
                      void syncStoreOrdersAndProfilesNow();
                      setShowEditProfileModal(false);
                      showToast('Profile saved & synced');
                    } finally {
                      setIsSavingProfile(false);
                    }
                  }}
                  className="flex-1 h-11 rounded-xl bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-headline font-bold text-[13px] shadow-md disabled:opacity-60 cursor-pointer"
                >
                  {isSavingProfile ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
