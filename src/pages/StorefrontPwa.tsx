import React, { useEffect, useMemo, useRef, useState } from 'react';
import { GeminiMapsStudio } from '../components/GeminiMapsStudio';
import { Icon } from '../components/Icon';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { ResilientImage } from '../components/ResilientImage';
import { useAppState } from '../context/AppStateContext';
import {
  BANNER_DAIRY_URL,
  BANNER_PRODUCE_URL,
  HERO_IMAGE_URL,
} from '../data/initialData';
import {
  getCategoryProducts,
  INITIAL_QNAS_ADDRESSES,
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
import {
  buildShareBasketWhatsAppUrl,
  buildWhatsAppOrderUrl,
  triggerShareBasketWhatsAppIntent,
  triggerWhatsAppOrderIntent,
  type WhatsAppOrderPayload,
} from '../utils/whatsappOrder';

export type StorefrontScreen =
  | 'shop'
  | 'detail'
  | 'cart'
  | 'tracking'
  | 'profile'
  | 'login'
  | 'addresses'
  | 'payments';

interface BasketEntry extends StorefrontItem {
  qty: number;
}

export function StorefrontPwa() {
  const {
    isCustomStore,
    departments: merchantDepartments,
    categories: merchantCategories,
    products: merchantProducts,
    banners,
    coupons,
    orders,
    branding,
    createStoreOrder,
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

  // Product Detail state
  const [selectedProduct, setSelectedProduct] = useState<StorefrontItem>(
    POPULAR_STOREFRONT_PRODUCTS[0],
  );
  const [detailThumbIdx, setDetailThumbIdx] = useState<number>(0);
  const [detailPackMultiplier, setDetailPackMultiplier] = useState<1 | 2>(1);
  const [detailRipeness, setDetailRipeness] = useState<'today' | 'firm'>('today');
  const [detailQty, setDetailQty] = useState<number>(1);
  const [isFavorite, setIsFavorite] = useState<boolean>(false);

  // Cart view state
  const [deliveryWindowFee, setDeliveryWindowFee] = useState<5 | 10>(5);
  const [showShareBasketPreview, setShowShareBasketPreview] = useState<boolean>(false);

  // Order tracking state
  const [trackedOrderNo, setTrackedOrderNo] = useState<string>('#ORD-4932');

  // Profile & Auth state (defaults to logged out until customer signs in)
  const [isCustomerLoggedIn, setIsCustomerLoggedIn] = useState<boolean>(() => {
    try {
      return localStorage.getItem('gf_customer_session_v2') === 'true';
    } catch {
      return false;
    }
  });
  const [customerName, setCustomerName] = useState<string>(() => {
    try {
      return localStorage.getItem('gf_customer_name_v2') || 'Nadia Al-Mansoor';
    } catch {
      return 'Nadia Al-Mansoor';
    }
  });
  const [customerPhone, setCustomerPhone] = useState<string>(() => {
    try {
      return localStorage.getItem('gf_customer_phone_v2') || '+974 5512 3456';
    } catch {
      return '+974 5512 3456';
    }
  });
  const [customerAccounts, setCustomerAccounts] = useState<
    Record<string, { name: string; pin: string }>
  >(() => {
    const defaultAccounts: Record<string, { name: string; pin: string }> = {
      '55123456': { name: 'Nadia Al-Mansoor', pin: '4829' },
    };
    try {
      const raw = localStorage.getItem('gf_customer_accounts_v1');
      if (!raw) return defaultAccounts;
      return { ...defaultAccounts, ...(JSON.parse(raw) as Record<string, { name: string; pin: string }>) };
    } catch {
      return defaultAccounts;
    }
  });
  const [dietaryOrganicOnly, setDietaryOrganicOnly] = useState<boolean>(true);
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [authNameInput, setAuthNameInput] = useState<string>('');
  const [authPhoneInput, setAuthPhoneInput] = useState<string>('');
  const [pinDigits, setPinDigits] = useState<[string, string, string, string]>(['', '', '', '']);
  const [showPin, setShowPin] = useState<boolean>(false);
  const pinRefs = [
    useRef<HTMLInputElement | null>(null),
    useRef<HTMLInputElement | null>(null),
    useRef<HTMLInputElement | null>(null),
    useRef<HTMLInputElement | null>(null),
  ];

  // Horizontal scroll refs for all department category shelves
  const departmentScrollRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const scrollDepartmentShelf = (title: string, direction: 'left' | 'right') => {
    const container = departmentScrollRefs.current[title];
    if (!container) return;
    const scrollAmount = direction === 'left' ? -230 : 230;
    container.scrollBy({ left: scrollAmount, behavior: 'smooth' });
  };

  // QNAS Addresses state
  const [addresses, setAddresses] = useState<SavedQnasAddress[]>(INITIAL_QNAS_ADDRESSES);
  const [selectedAddressId, setSelectedAddressId] = useState<string>('addr_1');
  const [showAddressSheet, setShowAddressSheet] = useState<boolean>(false);
  const [newAddrStreet, setNewAddrStreet] = useState('');
  const [newAddrBuilding, setNewAddrBuilding] = useState('');
  const [newAddrUnit, setNewAddrUnit] = useState('');
  const [newAddrLabel, setNewAddrLabel] = useState<'Home' | 'Work' | 'Family'>('Home');
  const [newAddrNote, setNewAddrNote] = useState('');

  // Payment Methods state
  const [selectedPayMethod, setSelectedPayMethod] = useState<string>('cod');
  const [savedCards, setSavedCards] = useState<SavedPaymentCard[]>([
    {
      id: 'card_4242',
      brand: 'Visa',
      last4: '4242',
      holder: 'NADIA AL-MANSOOR',
      expiry: '09/28',
    },
  ]);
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

  // Auto-advance promotional carousel every 5.5s when on shop screen
  useEffect(() => {
    if (screen !== 'shop' || activeBannerSlides.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % activeBannerSlides.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [screen, activeBannerSlides.length]);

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
        const numericPrice = parseFloat(mp.basePrice.replace(/[^0-9.]/g, '')) || 18.0;
        const isUsd = mp.basePrice.includes('$');
        const qarPrice = isUsd ? Math.round(numericPrice * 3.5 * 2) / 2 : numericPrice;
        const parsedOld = mp.oldPrice ? parseFloat(mp.oldPrice.replace(/[^0-9.]/g, '')) : null;
        const normalizedCat =
          mp.category === 'Produce' ? 'Fruits & Vegetables' : mp.category;
        return {
          id: `merch_${mp.id}`,
          name: mp.name,
          sub: mp.subcategory || normalizedCat,
          unit: mp.variants.join(' • ') || mp.sku,
          price: qarPrice,
          oldPrice: parsedOld && parsedOld > qarPrice ? parsedOld : null,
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
          oldPrice: override.oldPrice ?? p.oldPrice,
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

  const openProductDetail = (item: StorefrontItem) => {
    setSelectedProduct(item);
    setDetailThumbIdx(0);
    setDetailPackMultiplier(1);
    setDetailQty(1);
    setDrawerCategory(null);
    setScreen('detail');
    window.scrollTo({ top: 0, behavior: 'smooth' });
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

  const primaryAddress =
    addresses.find((a) => a.id === selectedAddressId) || INITIAL_QNAS_ADDRESSES[0];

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
    storeDomain: branding.customDomain || 'store.dailyessentials.com',
    merchantPhone: branding.whatsappNumber || '+974 5000 1234',
    customerName: isCustomerLoggedIn ? customerName : 'Guest Customer (Sign In Required)',
    customerPhone: isCustomerLoggedIn ? customerPhone : '+974 •••• ••••',
    addressLabel: isCustomerLoggedIn ? primaryAddress.label : 'Pending Login',
    addressDetails: isCustomerLoggedIn
      ? `Zone ${primaryAddress.zone}, ${primaryAddress.street}, ${primaryAddress.building}${primaryAddress.unit ? `, ${primaryAddress.unit}` : ''}`
      : 'Sign in to select delivery address',
    addressNote: isCustomerLoggedIn ? primaryAddress.note : undefined,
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
    () => buildWhatsAppOrderUrl(buildOrderPayload(trackedOrderNo || '#ORD-4933')),
    [
      trackedOrderNo,
      branding.storeName,
      branding.customDomain,
      branding.whatsappNumber,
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
    const orderNum = `#ORD-${Math.floor(4933 + Math.random() * 900)}`;
    const payload = buildOrderPayload(orderNum);
    const { sanitizedPhone } = triggerWhatsAppOrderIntent(payload);

    createStoreOrder({
      orderNo: orderNum,
      customer: customerName,
      phone: customerPhone,
      status: 'PENDING_WHATSAPP',
      total: `QAR ${finalTotalQar.toFixed(2)}`,
      address: `${primaryAddress.label} • Zone ${primaryAddress.zone}, ${primaryAddress.street}, ${primaryAddress.building}`,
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
      storeDomain: branding.customDomain || 'store.dailyessentials.com',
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
    <div className="min-h-screen bg-light-surface-container-low dark:bg-dark-background text-light-on-surface dark:text-dark-on-surface font-body">
      <div className="hidden" aria-hidden="true" />

      {/* Responsive Auto-Layout Storefront PWA Viewport Container (Mobile, Tablet & Web) */}
      <div className="w-full max-w-[1280px] mx-auto min-h-screen bg-light-surface dark:bg-dark-surface shadow-2xl border-x border-light-outline-variant/20 dark:border-dark-outline-variant/20 relative flex flex-col justify-between">
        {/* =========================================================
            SCREEN 1: STOREFRONT 2 — DAILY ESSENTIALS (SHOP)
           ========================================================= */}
        {screen === 'shop' && (
          <div className="pb-40">
            {/* Compact Sticky Header & Search Bar */}
            <header className="sticky top-0 z-40 bg-light-surface/95 dark:bg-dark-surface/95 backdrop-blur-md border-b border-light-outline-variant/30 dark:border-dark-outline-variant/30 px-4 sm:px-6 lg:px-8 pt-3 pb-3 transition-colors">
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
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
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h1 className="font-headline font-bold text-[18px] leading-tight tracking-tight text-light-on-surface dark:text-dark-on-surface truncate">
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
                      className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center gap-1 mt-0.5 hover:text-light-primary dark:hover:text-dark-primary cursor-pointer"
                    >
                      <Icon
                        name="location_on"
                        className="text-[14px] text-light-primary dark:text-dark-primary"
                      />
                      <span className="truncate">
                        {isCustomerLoggedIn
                          ? `Zone ${primaryAddress.zone} • ${primaryAddress.label} • 30 min`
                          : isCustomStore
                            ? branding.storeAddress || 'Sign in for delivery address'
                            : 'Doha, Qatar • Sign in for address'}
                      </span>
                      <Icon name="expand_more" className="text-[14px]" />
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
              {(!isCustomStore || activeCategories.length > 0) && (
                <section aria-label="Quick Story Categories" className="-mx-4 px-4 sm:mx-0 sm:px-0">
                  <div className="gf-scroll-strip flex items-center gap-4 sm:gap-5 overflow-x-auto no-scrollbar py-1.5">
                    {(isCustomStore
                      ? [
                          { id: 'all', label: 'All Items', icon: 'grid_view', img: '' },
                          ...activeCategories.slice(0, 12).map((c) => ({
                            id: c.name,
                            label: c.name,
                            icon: 'category',
                            img: c.img,
                          })),
                        ]
                      : STORE_STORIES
                    ).map((st) => {
                      const isActive = activeStoryId === st.id;
                      return (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => {
                            setActiveStoryId((prev) => (prev === st.id ? 'all' : st.id));
                            setActiveStorySubIdx(0);
                          }}
                          className="gf-story-move-left w-[92px] sm:w-[96px] flex flex-col items-center gap-2 shrink-0 group focus:outline-none cursor-pointer"
                        >
                          <div
                            className={`w-[92px] h-[92px] sm:w-[96px] sm:h-[96px] p-[3px] rounded-full transition-all duration-200 group-active:scale-95 ${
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
                                  <Icon name={st.icon || 'grid_view'} className="text-[33px]" />
                                </div>
                              )}
                            </div>
                          </div>
                          <span
                            className={`text-[13px] sm:text-[14px] leading-tight tracking-tight w-full text-center truncate ${
                              isActive
                                ? 'font-bold text-light-primary dark:text-dark-primary'
                                : 'font-medium text-light-on-surface dark:text-dark-on-surface'
                            }`}
                          >
                            {st.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>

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
              )}

              {/* Promotional Carousel Banner */}
              {activeBannerSlides.length > 0 && (
                <section
                  aria-label="Promotional Offers"
                  className="relative rounded-2xl overflow-hidden shadow-xs border border-light-outline-variant/30 dark:border-dark-outline-variant/30 select-none"
                >
                  <div className="relative h-36 sm:h-48 lg:h-56 w-full overflow-hidden">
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
                        className={`absolute inset-0 transition-opacity duration-500 cursor-pointer ${
                          idx === activeSlide ? 'opacity-100 z-10' : 'opacity-0 z-0 pointer-events-none'
                        }`}
                      >
                        <ResilientImage
                          src={slide.img}
                          alt={slide.title}
                          className="w-full h-full object-cover"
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
                              idx === activeSlide ? 'w-4 bg-white' : 'w-1.5 bg-white/45'
                            }`}
                          />
                        ))}
                      </div>
                    </>
                  )}
                </section>
              )}

              {/* Snoonu-Style Scrollable Department Shelves (26 Aisles) */}
              <section aria-label="Browse by Department" className="space-y-4">
                {visibleDepartments.map((dept, deptIdx) => (
                  <div key={dept.title} className="space-y-2.5">
                    <div className="flex items-end justify-between px-0.5 gap-2">
                      <div className="min-w-0">
                        <h3 className="font-headline font-bold text-[16px] text-light-on-surface dark:text-dark-on-surface leading-tight">
                          {dept.title}
                        </h3>
                        <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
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

                    <div
                      ref={(el) => {
                        departmentScrollRefs.current[dept.title] = el;
                      }}
                      className="gf-scroll-strip flex items-stretch gap-2.5 sm:gap-3.5 overflow-x-auto no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0 pb-1 scroll-smooth"
                    >
                      {dept.items.map((catName) => {
                        const cat = activeCategories.find((c) => c.name === catName);
                        if (!cat) return null;
                        const isSelected = drawerCategory === cat.name;
                        const moveClass = deptIdx === 1 ? 'gf-card-move-ltr' : 'gf-card-move-rtl';
                        return (
                          <button
                            key={cat.name}
                            type="button"
                            onClick={() => openAisleDrawer(cat.name)}
                            className={`${moveClass} group w-[104px] sm:w-[128px] lg:w-[138px] shrink-0 flex flex-col justify-between rounded-2xl p-2.5 sm:p-3 text-left transition-all duration-200 bg-light-surface-container-low dark:bg-dark-surface-container border cursor-pointer ${
                              isSelected
                                ? 'border-light-primary dark:border-dark-primary ring-2 ring-light-primary/20'
                                : 'border-light-outline-variant/35 dark:border-dark-outline-variant/35 hover:border-light-primary/40'
                            } active:scale-[0.97]`}
                          >
                            <span className="font-headline font-semibold text-[12px] sm:text-[13px] leading-snug text-light-on-surface dark:text-dark-on-surface line-clamp-2">
                              {cat.name}
                            </span>
                            <div className="mt-2 w-full h-16 sm:h-20 rounded-xl overflow-hidden bg-light-surface-container-lowest dark:bg-dark-surface-container-high shadow-xs">
                              <ResilientImage
                                src={cat.img}
                                alt={cat.name}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                              />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </section>

              {/* Popular Groceries Catalog Grid (Synced with Merchant CMS) */}
              <section aria-label="Popular Products" className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-headline font-bold text-[16px] text-light-on-surface dark:text-dark-on-surface">
                      Popular Groceries
                    </h3>
                    <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Tap any item for details or + to add to WhatsApp basket
                    </p>
                  </div>
                  <span className="text-[12px] font-mono text-light-primary dark:text-dark-primary font-semibold">
                    {filteredPopularProducts.length} items
                  </span>
                </div>

                {filteredPopularProducts.length === 0 ? (
                  <div className="py-12 px-4 text-center rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/30 dark:border-dark-outline-variant/30">
                    <Icon
                      name={searchQuery.trim() ? 'search_off' : 'storefront'}
                      className="text-[37px] text-light-on-surface-variant/60 mb-1"
                    />
                    <p className="text-[15px] font-semibold text-light-on-surface dark:text-dark-on-surface">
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
                          onClick={() => openProductDetail(p)}
                          className="group bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-2xl border border-light-outline-variant/40 dark:border-dark-outline-variant/40 overflow-hidden shadow-xs hover:shadow-md transition-all flex flex-col justify-between cursor-pointer"
                        >
                          <div>
                            <div className="relative h-28 sm:h-36 w-full bg-light-surface-container-low dark:bg-dark-surface-container-high overflow-hidden">
                              <ResilientImage
                                src={p.img}
                                alt={p.name}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                              />
                              <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-xs text-[11px] font-mono font-medium bg-black/55 text-white backdrop-blur-xs">
                                {p.sub}
                              </span>
                              {p.badge && (
                                <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold bg-[#BA1A1A] text-white shadow-xs">
                                  {p.badge}
                                </span>
                              )}
                            </div>
                            <div className="p-2.5 pb-1">
                              <h4 className="font-headline font-semibold text-[14px] leading-snug text-light-on-surface dark:text-dark-on-surface line-clamp-1">
                                {p.name}
                              </h4>
                              <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                                {p.unit}
                              </p>
                            </div>
                          </div>

                          <div
                            className="p-2.5 pt-1.5 flex items-center justify-between gap-1"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <span className="font-mono font-semibold text-[14px] text-light-on-surface dark:text-dark-on-surface">
                              QAR {p.price.toFixed(2)}
                            </span>

                            {inCart === 0 ? (
                              <button
                                type="button"
                                onClick={() => adjustBasket(p, 1)}
                                aria-label={`Add ${p.name}`}
                                className="h-7 px-2.5 rounded-md bg-light-primary text-light-on-primary hover:bg-light-primary-dim text-[13px] font-medium flex items-center gap-1 shadow-xs active:scale-95 transition-transform cursor-pointer"
                              >
                                <Icon name="add" className="text-[16px]" />
                                <span>Add</span>
                              </button>
                            ) : (
                              <div className="flex items-center bg-light-primary-container dark:bg-dark-primary-container rounded-md p-0.5 gap-1.5">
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
                  <div className="min-w-0 space-y-0.5">
                    <h3 className="font-headline font-bold text-[15px] text-light-on-surface dark:text-dark-on-surface truncate">
                      {branding.storeName || 'Daily Essentials'}
                    </h3>
                    {branding.tagline && (
                      <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {branding.tagline}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {branding.storeAddress && <span>{branding.storeAddress}</span>}
                      {branding.openingHours && <span>• {branding.openingHours}</span>}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap sm:flex-col sm:items-end gap-1.5 text-[12px] font-mono shrink-0">
                  <span className="text-light-primary dark:text-dark-primary font-semibold">
                    WhatsApp: {branding.whatsappNumber || '+974 5000 1234'}
                  </span>
                  {branding.supportPhone && (
                    <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Support: {branding.supportPhone}
                    </span>
                  )}
                  {branding.storeEmail && (
                    <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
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
            SCREEN 2: PRODUCT DETAIL — DAILY ESSENTIALS
           ========================================================= */}
        {screen === 'detail' && (
          <div className="pb-32">
            <header className="sticky top-0 z-40 bg-light-surface/95 dark:bg-dark-surface/95 backdrop-blur-md border-b border-light-outline-variant/25 dark:border-dark-outline-variant/25 px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setScreen('shop')}
                className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface hover:text-light-primary dark:hover:text-dark-primary transition-colors cursor-pointer"
              >
                <Icon name="arrow_back_ios_new" className="text-[18px]" />
                <span>Storefront</span>
              </button>
              <span className="font-headline font-semibold text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate max-w-[240px]">
                {selectedProduct.category || selectedProduct.sub}
              </span>
              <button
                type="button"
                onClick={() => {
                  setIsFavorite((prev) => !prev);
                  showToast(!isFavorite ? 'Saved to Favorites' : 'Removed from Favorites');
                }}
                aria-label="Save to favorites"
                className={`w-9 h-9 rounded-full bg-light-surface-container dark:bg-dark-surface-container flex items-center justify-center transition-colors cursor-pointer ${
                  isFavorite
                    ? 'text-red-500'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                <Icon name="favorite" className="text-[18px]" filled={isFavorite} />
              </button>
            </header>

            <main className="px-4 sm:px-6 lg:px-8 pt-4 lg:grid lg:grid-cols-12 lg:gap-8 space-y-5 lg:space-y-0">
              {/* Hero Product Image Gallery */}
              <section className="space-y-2.5 lg:col-span-5">
                <div className="relative h-64 sm:h-80 lg:h-96 w-full rounded-2xl overflow-hidden bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/30 dark:border-dark-outline-variant/30 shadow-xs">
                  <ResilientImage
                    src={
                      [selectedProduct.img, BANNER_PRODUCE_URL, HERO_IMAGE_URL][detailThumbIdx] ||
                      selectedProduct.img
                    }
                    alt={selectedProduct.name}
                    className="w-full h-full object-cover transition-all duration-300"
                  />
                  <div className="absolute top-3 left-3 flex items-center gap-1.5">
                    <span className="px-2.5 py-1 rounded-full text-[10px] font-mono font-semibold bg-light-primary text-light-on-primary shadow-xs">
                      {selectedProduct.badge || '17% OFF'}
                    </span>
                    <span className="px-2.5 py-1 rounded-full text-[10px] font-mono font-medium bg-black/60 text-white backdrop-blur-xs">
                      {selectedProduct.sub}
                    </span>
                  </div>
                </div>

                {/* 3 Thumbnail Switcher */}
                <div className="flex items-center gap-2">
                  {[
                    { src: selectedProduct.img, label: 'Whole Pack' },
                    { src: BANNER_PRODUCE_URL, label: 'Fresh Harvest' },
                    { src: HERO_IMAGE_URL, label: 'Farm Origin' },
                  ].map((thumb, idx) => (
                    <button
                      key={thumb.label}
                      type="button"
                      onClick={() => setDetailThumbIdx(idx)}
                      className={`relative h-14 w-16 rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${
                        detailThumbIdx === idx
                          ? 'border-light-primary'
                          : 'border-transparent opacity-70 hover:opacity-100'
                      }`}
                    >
                      <ResilientImage
                        src={thumb.src}
                        alt={thumb.label}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                  <div className="ml-auto text-right">
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-light-primary dark:text-dark-primary">
                      <Icon name="verified" className="text-[14px]" />
                      Harvested Yesterday
                    </span>
                  </div>
                </div>
              </section>

              <div className="lg:col-span-7 space-y-5">
              {/* Title, Price & Quick Rating */}
              <section className="space-y-3 border-b border-light-outline-variant/30 dark:border-dark-outline-variant/30 pb-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-mono uppercase tracking-wider text-light-primary dark:text-dark-primary font-semibold">
                      {selectedProduct.origin || 'Daily Essentials • Certified Organic'}
                    </p>
                    <h1 className="font-headline font-bold text-[22px] leading-tight text-light-on-surface dark:text-dark-on-surface mt-0.5">
                      {selectedProduct.name}
                    </h1>
                  </div>
                  <div className="flex items-center gap-1 bg-light-surface-container dark:bg-dark-surface-container px-2.5 py-1 rounded-full shrink-0">
                    <Icon name="star" className="text-[14px] text-amber-500" filled />
                    <span className="font-mono font-semibold text-[12px]">4.9</span>
                    <span className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      (128)
                    </span>
                  </div>
                </div>

                <div className="flex items-baseline justify-between">
                  <div className="flex items-baseline gap-2">
                    <span className="font-mono font-bold text-[22px] text-light-primary dark:text-dark-primary">
                      QAR {(selectedProduct.price * (detailPackMultiplier === 2 ? 1.85 : 1)).toFixed(2)}
                    </span>
                    <span className="font-mono text-[13px] text-light-on-surface-variant line-through">
                      QAR{' '}
                      {(
                        (selectedProduct.oldPrice || selectedProduct.price * 1.18) *
                        (detailPackMultiplier === 2 ? 1.85 : 1)
                      ).toFixed(2)}
                    </span>
                    <span className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      / {detailPackMultiplier === 2 ? 'Family Pack' : selectedProduct.unit}
                    </span>
                  </div>
                  <span className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    30 min delivery
                  </span>
                </div>
              </section>

              {/* Pack Size & Ripeness Selector */}
              <section className="space-y-3 border-b border-light-outline-variant/30 dark:border-dark-outline-variant/30 pb-4">
                <div>
                  <label className="block text-[12px] font-headline font-semibold text-light-on-surface dark:text-dark-on-surface mb-2">
                    Select Pack Size
                  </label>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setDetailPackMultiplier(1)}
                      className={`p-2.5 rounded-xl border-2 text-left transition-all cursor-pointer ${
                        detailPackMultiplier === 1
                          ? 'border-light-primary bg-light-primary-container/25 dark:bg-dark-primary-container/20'
                          : 'border-light-outline-variant/50 dark:border-dark-outline-variant/50 hover:border-light-primary/60'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-headline font-semibold text-[13px]">
                          Regular (4 pcs)
                        </span>
                        <span className="font-mono text-[12px] font-semibold text-light-primary dark:text-dark-primary">
                          QAR {selectedProduct.price.toFixed(2)}
                        </span>
                      </div>
                      <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                        {selectedProduct.unit}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDetailPackMultiplier(2)}
                      className={`p-2.5 rounded-xl border-2 text-left transition-all cursor-pointer ${
                        detailPackMultiplier === 2
                          ? 'border-light-primary bg-light-primary-container/25 dark:bg-dark-primary-container/20'
                          : 'border-light-outline-variant/50 dark:border-dark-outline-variant/50 hover:border-light-primary/60'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-headline font-semibold text-[13px]">
                          Family (8 pcs)
                        </span>
                        <span className="font-mono text-[12px] font-semibold text-light-primary dark:text-dark-primary">
                          QAR {(selectedProduct.price * 1.85).toFixed(2)}
                        </span>
                      </div>
                      <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                        ~1.3kg • Save 15%
                      </p>
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[12px] font-headline font-semibold text-light-on-surface dark:text-dark-on-surface mb-2">
                    Ripeness Preference (Picked by Store Packer)
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setDetailRipeness('today')}
                      className={`py-2 px-3 rounded-lg border text-[12px] font-medium flex items-center justify-center gap-1.5 cursor-pointer ${
                        detailRipeness === 'today'
                          ? 'border-light-primary bg-light-primary text-light-on-primary font-semibold'
                          : 'border-light-outline-variant/60 dark:border-dark-outline-variant/60 text-light-on-surface-variant dark:text-dark-on-surface-variant'
                      }`}
                    >
                      <Icon name="bolt" className="text-[15px]" />
                      Ready Today
                    </button>
                    <button
                      type="button"
                      onClick={() => setDetailRipeness('firm')}
                      className={`py-2 px-3 rounded-lg border text-[12px] font-medium flex items-center justify-center gap-1.5 cursor-pointer ${
                        detailRipeness === 'firm'
                          ? 'border-light-primary bg-light-primary text-light-on-primary font-semibold'
                          : 'border-light-outline-variant/60 dark:border-dark-outline-variant/60 text-light-on-surface-variant dark:text-dark-on-surface-variant'
                      }`}
                    >
                      <Icon name="schedule" className="text-[15px]" />
                      Firm (2–3 Days)
                    </button>
                  </div>
                </div>
              </section>

              {/* Description & Freshness Highlights */}
              <section className="space-y-3 border-b border-light-outline-variant/30 dark:border-dark-outline-variant/30 pb-4">
                <h2 className="font-headline font-semibold text-[14px]">About this Item</h2>
                <p className="text-[13px] leading-relaxed text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {selectedProduct.description ||
                    'Hand-selected daily from certified farms and temperature-controlled cold rooms in Doha. Packed fresh to order with zero artificial preservatives and delivered straight to your doorstep in 30 minutes.'}
                </p>
                {selectedProduct.nutritionNote && (
                  <p className="text-[12px] font-mono font-semibold text-light-primary dark:text-dark-primary">
                    {selectedProduct.nutritionNote}
                  </p>
                )}

                <div className="grid grid-cols-3 gap-2 pt-1">
                  <div className="p-2.5 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container text-center">
                    <Icon
                      name="eco"
                      className="text-light-primary dark:text-dark-primary text-[18px]"
                    />
                    <p className="text-[11px] font-semibold mt-0.5">100% Organic</p>
                    <p className="text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Non-GMO
                    </p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container text-center">
                    <Icon
                      name="ac_unit"
                      className="text-light-primary dark:text-dark-primary text-[18px]"
                    />
                    <p className="text-[11px] font-semibold mt-0.5">Cold-Chain</p>
                    <p className="text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Chilled Van
                    </p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container text-center">
                    <Icon
                      name="workspace_premium"
                      className="text-light-primary dark:text-dark-primary text-[18px]"
                    />
                    <p className="text-[11px] font-semibold mt-0.5">Farm Fresh</p>
                    <p className="text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Grade A+
                    </p>
                  </div>
                </div>
              </section>

              {/* Pairs Well With */}
              {(!isCustomStore || combinedPopularProducts.filter((p) => p.id !== selectedProduct.id).length > 0) && (
                <section className="space-y-2.5">
                  <h2 className="font-headline font-semibold text-[14px]">Pairs Well With</h2>
                  <div className="grid grid-cols-3 gap-2.5">
                    {(isCustomStore
                      ? combinedPopularProducts.filter((p) => p.id !== selectedProduct.id).slice(0, 3)
                      : [
                          POPULAR_STOREFRONT_PRODUCTS[6],
                          POPULAR_STOREFRONT_PRODUCTS[2],
                          POPULAR_STOREFRONT_PRODUCTS[4],
                        ]
                    ).map((pair) => (
                      <div
                        key={pair.id}
                        onClick={() => openProductDetail(pair)}
                        className="p-2 rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/40 dark:border-dark-outline-variant/40 flex flex-col justify-between cursor-pointer hover:border-light-primary transition-colors"
                      >
                        <div>
                          <ResilientImage
                            src={pair.img}
                            alt={pair.name}
                            className="w-full h-16 object-cover rounded-lg mb-1.5"
                          />
                          <p className="text-[11px] font-semibold leading-tight line-clamp-1">
                            {pair.name}
                          </p>
                          <p className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                            QAR {pair.price.toFixed(2)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            adjustBasket(pair, 1);
                            showToast(`Added ${pair.name} to basket`);
                          }}
                          className="mt-2 w-full py-1 rounded-md bg-light-primary-container/70 dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container text-[11px] font-semibold hover:bg-light-primary hover:text-light-on-primary transition-colors cursor-pointer"
                        >
                          + Add
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              )}
              </div>
            </main>

            {/* Floating Liquid Glass Action Bar for Product Detail */}
            <div className="fixed bottom-4 left-0 right-0 z-40 pointer-events-none px-4">
              <div className="max-w-[540px] mx-auto pointer-events-auto rounded-2xl p-2.5 flex items-center justify-between gap-3 bg-white/80 dark:bg-[#191C1A]/85 backdrop-blur-xl border border-white/60 dark:border-white/10 shadow-2xl">
                <div className="flex items-center bg-light-surface-container dark:bg-dark-surface-container-high rounded-xl p-1 gap-2">
                  <button
                    type="button"
                    onClick={() => setDetailQty((q) => Math.max(1, q - 1))}
                    className="w-8 h-8 rounded-lg bg-light-surface dark:bg-dark-surface flex items-center justify-center font-bold text-[16px] shadow-xs cursor-pointer"
                  >
                    −
                  </button>
                  <span className="font-mono font-bold text-[14px] min-w-[20px] text-center">
                    {detailQty}
                  </span>
                  <button
                    type="button"
                    onClick={() => setDetailQty((q) => q + 1)}
                    className="w-8 h-8 rounded-lg bg-light-surface dark:bg-dark-surface flex items-center justify-center font-bold text-[16px] shadow-xs cursor-pointer"
                  >
                    +
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const effectivePrice =
                      selectedProduct.price * (detailPackMultiplier === 2 ? 1.85 : 1);
                    adjustBasket(
                      {
                        ...selectedProduct,
                        price: Math.round(effectivePrice * 100) / 100,
                      },
                      detailQty,
                    );
                    showToast(`Added ${detailQty} × ${selectedProduct.name} to basket`);
                    setScreen('cart');
                  }}
                  className="flex-1 h-11 rounded-xl bg-light-primary hover:opacity-95 text-light-on-primary font-headline font-semibold text-[13px] flex items-center justify-center gap-2 shadow-md active:scale-95 transition-all cursor-pointer"
                >
                  <Icon name="shopping_bag" className="text-[18px]" />
                  <span>
                    Add • QAR{' '}
                    {(
                      selectedProduct.price *
                      (detailPackMultiplier === 2 ? 1.85 : 1) *
                      detailQty
                    ).toFixed(2)}
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* =========================================================
            SCREEN 3: YOUR CART — DAILY ESSENTIALS
           ========================================================= */}
        {screen === 'cart' && (
          <div className="pb-40">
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
                  <div className="flex items-center gap-2">
                    <h1 className="font-headline font-bold text-[17px] leading-tight">
                      Your Cart
                    </h1>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-light-primary-container text-light-on-primary-container">
                      {totalCount} {totalCount === 1 ? 'Item' : 'Items'}
                    </span>
                  </div>
                  <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {branding.storeName || 'Daily Essentials'} •{' '}
                    {isCustomerLoggedIn
                      ? `Zone ${primaryAddress.zone} (${primaryAddress.label})`
                      : 'Guest Cart • Sign in at checkout'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleShareBasket}
                  disabled={basketItems.length === 0}
                  aria-label="Share Basket via WhatsApp"
                  className="h-8 px-2.5 rounded-lg text-[11px] font-semibold bg-[#25D366]/15 text-[#006E0E] dark:text-[#25D366] hover:bg-[#25D366]/25 disabled:opacity-50 transition-colors flex items-center gap-1 cursor-pointer"
                >
                  <Icon name="share" className="text-[15px]" />
                  <span>Share Basket</span>
                </button>
                {basketItems.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setBasket({});
                      showToast('Cart cleared');
                    }}
                    className="h-8 px-2.5 rounded-lg text-[11px] font-medium text-red-600 hover:bg-red-500/10 transition-colors flex items-center gap-1 cursor-pointer"
                  >
                    <Icon name="delete_sweep" className="text-[15px]" />
                    Clear
                  </button>
                )}
              </div>
            </header>

            <main className="px-4 sm:px-6 lg:px-8 pt-4 lg:grid lg:grid-cols-12 lg:gap-6 space-y-4 lg:space-y-0">
              <div className="lg:col-span-7 space-y-4">
              {/* Free Express Delivery Progress Banner */}
              <section className="p-3 rounded-xl bg-light-primary-container/35 dark:bg-dark-primary-container/25 border border-light-primary/20">
                <div className="flex items-center justify-between text-[12px] mb-1.5">
                  <span className="font-medium flex items-center gap-1.5 text-light-on-surface dark:text-dark-on-surface">
                    <Icon
                      name="local_shipping"
                      className="text-[16px] text-light-primary dark:text-dark-primary"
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
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-light-primary dark:text-dark-primary">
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
                <div className="py-12 text-center rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/30 dark:border-dark-outline-variant/30 space-y-3">
                  <div className="w-12 h-12 rounded-full bg-light-primary-container/40 text-light-primary mx-auto flex items-center justify-center">
                    <Icon name="shopping_basket" className="text-[24px]" />
                  </div>
                  <div>
                    <h3 className="font-headline font-bold text-[15px]">Your basket is empty</h3>
                    <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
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
                      className="p-3 rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/40 dark:border-dark-outline-variant/40 flex items-center gap-3 shadow-xs"
                    >
                      <ResilientImage
                        src={item.img}
                        alt={item.name}
                        className="w-16 h-16 rounded-lg object-cover shrink-0 bg-light-surface-container"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-1">
                          <div>
                            <span className="inline-block px-1.5 py-0.5 rounded-xs text-[9px] font-mono font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 mb-0.5">
                              {item.badge || 'ORGANIC'}
                            </span>
                            <h3 className="font-headline font-semibold text-[13px] truncate">
                              {item.name}
                            </h3>
                          </div>
                          <button
                            type="button"
                            onClick={() => adjustBasket(item, -item.qty)}
                            aria-label={`Remove ${item.name}`}
                            className="text-light-on-surface-variant hover:text-red-600 p-0.5 cursor-pointer"
                          >
                            <Icon name="close" className="text-[16px]" />
                          </button>
                        </div>
                        <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {item.unit} • QAR {item.price.toFixed(2)} each
                        </p>
                        <div className="flex items-center justify-between mt-2">
                          <span className="font-mono font-bold text-[13px] text-light-on-surface dark:text-dark-on-surface">
                            QAR {(item.price * item.qty).toFixed(2)}
                          </span>
                          <div className="flex items-center bg-light-surface-container-low dark:bg-dark-surface-container-high rounded-lg border border-light-outline-variant/50 dark:border-dark-outline-variant/50 p-0.5 gap-2">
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

              <div className="lg:col-span-5 space-y-4">
              {/* Delivery Window Selector */}
              <section className="p-3.5 rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/40 dark:border-dark-outline-variant/40 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="font-headline font-semibold text-[13px] flex items-center gap-1.5">
                    <Icon
                      name="schedule"
                      className="text-[16px] text-light-primary dark:text-dark-primary"
                    />
                    Delivery Window
                  </h2>
                  <span className="text-[11px] font-mono text-light-primary dark:text-dark-primary">
                    Today
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setDeliveryWindowFee(5)}
                    className={`p-2 rounded-lg border-2 text-left cursor-pointer ${
                      deliveryWindowFee === 5
                        ? 'border-light-primary bg-light-primary-container/20'
                        : 'border-light-outline-variant/50 dark:border-dark-outline-variant/50'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold">Standard Delivery</span>
                      <span className="font-mono text-[11px] font-semibold text-light-primary">
                        QAR 5.00
                      </span>
                    </div>
                    <p className="text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                      Today, 4:00 PM - 5:00 PM
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeliveryWindowFee(10)}
                    className={`p-2 rounded-lg border-2 text-left cursor-pointer ${
                      deliveryWindowFee === 10
                        ? 'border-light-primary bg-light-primary-container/20'
                        : 'border-light-outline-variant/50 dark:border-dark-outline-variant/50'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold">Express Rush</span>
                      <span className="font-mono text-[11px] font-semibold text-light-on-surface-variant">
                        QAR 10.00
                      </span>
                    </div>
                    <p className="text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                      Within 25 - 30 mins
                    </p>
                  </button>
                </div>
              </section>

              {/* Order Summary Card */}
              <section className="p-3.5 rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/40 dark:border-dark-outline-variant/40 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="font-headline font-semibold text-[13px]">Order Summary</h2>
                  {appliedDiscountRate > 0 && promoCodeInput && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                      <Icon name="sell" className="text-[12px]" />
                      {promoCodeInput} Applied
                    </span>
                  )}
                </div>

                <div className="space-y-1.5 text-[12px] pt-1">
                  <div className="flex justify-between text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <span>Cart Subtotal ({totalCount} items)</span>
                    <span className="font-mono">QAR {subtotalQar.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <span>Delivery Fee</span>
                    <span className="font-mono">
                      {deliveryFeeQar === 0 ? 'FREE' : `QAR ${deliveryFeeQar.toFixed(2)}`}
                    </span>
                  </div>
                  {discountQar > 0 && (
                    <div className="flex justify-between text-emerald-600 dark:text-emerald-400 font-medium">
                      <span>Promotional Savings ({Math.round(appliedDiscountRate * 100)}%)</span>
                      <span className="font-mono">-QAR {discountQar.toFixed(2)}</span>
                    </div>
                  )}
                  <div className="border-t border-light-outline-variant/40 dark:border-dark-outline-variant/40 pt-2 flex justify-between items-baseline">
                    <span className="font-headline font-bold text-[14px]">Total Amount</span>
                    <span className="font-mono font-bold text-[18px] text-light-primary dark:text-dark-primary">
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
                    className="w-full h-11 rounded-xl bg-[#25D366] hover:bg-[#1ebe5b] disabled:opacity-50 text-[#002114] font-headline font-bold text-[13px] flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-colors"
                  >
                    <Icon name="chat" className="text-[18px]" />
                    <span>Send Order via WhatsApp</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleShareBasket}
                    disabled={basketItems.length === 0}
                    aria-label="Share Basket with friends or family on WhatsApp"
                    className="w-full h-10 rounded-xl border border-[#25D366] bg-[#25D366]/10 hover:bg-[#25D366]/20 disabled:opacity-50 text-light-on-surface dark:text-dark-on-surface font-headline font-semibold text-[12px] flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <Icon name="share" className="text-[16px] text-[#006E0E] dark:text-[#25D366]" />
                    <span>Share Basket with Friends or Family</span>
                  </button>

                  {showShareBasketPreview && basketItems.length > 0 && (
                    <div
                      aria-label="Pre-filled WhatsApp Share Basket Message"
                      className="p-2.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface border border-light-outline-variant/50 space-y-1.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[10px] font-semibold text-light-primary">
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
                          className="text-[10px] font-mono font-semibold text-light-primary underline cursor-pointer"
                        >
                          Copy Message
                        </button>
                      </div>
                      <pre className="max-h-32 overflow-y-auto whitespace-pre-wrap font-mono text-[10px] text-light-on-surface-variant bg-light-surface dark:bg-dark-surface-container p-2 rounded border border-light-outline-variant/30">
                        {shareBasketPreview.message}
                      </pre>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => setShowWaCheckoutModal(true)}
                    className="w-full h-8 rounded-lg bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant text-[11px] font-medium flex items-center justify-center gap-1.5 cursor-pointer hover:text-light-on-surface dark:hover:text-dark-on-surface"
                  >
                    <Icon name="visibility" className="text-[14px]" />
                    <span>Preview Formatted WhatsApp Message ({branding.whatsappNumber || '+974 5000 1234'})</span>
                  </button>
                </div>
              </section>
              </div>
            </main>
          </div>
        )}

        {/* =========================================================
            SCREEN 4: ORDER #ORD-4932 TRACKING — DAILY ESSENTIALS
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
                    {isCustomerLoggedIn ? `Order ${trackedOrderNo}` : 'My Orders'}
                  </h1>
                  <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {branding.storeName || 'Daily Essentials'} •{' '}
                    {isCustomerLoggedIn ? 'Live Tracking' : 'Customer Login Required'}
                  </p>
                </div>
              </div>
              {isCustomerLoggedIn && (
                <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-mono text-[10px] font-bold">
                  LIVE GPS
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
                      For your privacy, active order tracking, delivery rider GPS, and receipts are only visible after signing in with your Qatar mobile number (+974).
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
            ) : (
            <main className="px-4 sm:px-6 lg:px-8 pt-4 lg:grid lg:grid-cols-12 lg:gap-6 space-y-4 lg:space-y-0">
              {/* Live ETA & Status Card */}
              <section className="lg:col-span-7 rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/40 dark:border-dark-outline-variant/40 p-4 shadow-xs">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <span className="text-[11px] font-mono uppercase tracking-wider text-light-primary dark:text-dark-primary font-semibold">
                      Estimated Arrival
                    </span>
                    <div className="font-headline font-bold text-[22px] leading-tight mt-0.5">
                      18–25 mins
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-[11px] font-mono font-semibold bg-light-primary-container text-light-on-primary-container flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-light-primary animate-pulse" />
                    OUT FOR DELIVERY
                  </span>
                </div>

                {/* 4-Step Progress Stepper */}
                <div className="space-y-3 pt-2 border-t border-light-outline-variant/30 dark:border-dark-outline-variant/30">
                  <div className="flex items-center gap-3">
                    <div className="w-6 h-6 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center shrink-0">
                      <Icon name="check" className="text-[14px]" />
                    </div>
                    <div className="flex-1 flex items-center justify-between">
                      <span className="text-[13px] font-medium">WhatsApp Order Confirmed</span>
                      <span className="text-[11px] font-mono text-light-on-surface-variant">
                        10:12 AM
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="w-6 h-6 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center shrink-0">
                      <Icon name="check" className="text-[14px]" />
                    </div>
                    <div className="flex-1 flex items-center justify-between">
                      <span className="text-[13px] font-medium">Packed Fresh in Store</span>
                      <span className="text-[11px] font-mono text-light-on-surface-variant">
                        10:19 AM
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="w-6 h-6 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center shrink-0 ring-4 ring-light-primary/20">
                      <Icon name="local_shipping" className="text-[14px]" />
                    </div>
                    <div className="flex-1 flex items-center justify-between">
                      <span className="text-[13px] font-semibold text-light-primary dark:text-dark-primary">
                        Out for Delivery
                      </span>
                      <span className="text-[11px] font-mono text-light-primary dark:text-dark-primary">
                        10:24 AM
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 opacity-50">
                    <div className="w-6 h-6 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant flex items-center justify-center shrink-0">
                      <Icon name="home_pin" className="text-[14px]" />
                    </div>
                    <div className="flex-1 flex items-center justify-between">
                      <span className="text-[13px]">
                        Delivered to {primaryAddress.label} (Zone {primaryAddress.zone})
                      </span>
                      <span className="text-[11px] font-mono">~10:45 AM</span>
                    </div>
                  </div>
                </div>
              </section>

              <div className="lg:col-span-5 space-y-4">
              {/* Courier & WhatsApp Contact Card */}
              <section className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/40 dark:border-dark-outline-variant/40 p-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-light-primary-container text-light-on-primary-container flex items-center justify-center font-headline font-bold text-[14px]">
                    KR
                  </div>
                  <div>
                    <div className="font-headline font-semibold text-[13px]">Karim Rashid</div>
                    <div className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Courier • Cash on Delivery
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => showToast('Opened WhatsApp courier chat with Karim Rashid (+974 5590 1122)')}
                  className="h-9 px-3 rounded-lg bg-[#25D366] hover:bg-[#1ebe5b] text-white font-headline font-semibold text-[12px] flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <Icon name="chat" className="text-[16px]" />
                  <span>WhatsApp</span>
                </button>
              </section>

              {/* Basket Items Summary */}
              <section className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/40 dark:border-dark-outline-variant/40 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="font-headline font-semibold text-[13px]">Order Items</h2>
                  <span className="font-mono text-[11px] text-light-on-surface-variant">
                    {isCustomStore && basketItems.length === 0 ? `${totalCount} items` : `${totalCount || 3} items`}
                  </span>
                </div>
                {isCustomStore && basketItems.length === 0 && orders.length === 0 ? (
                  <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant py-2">
                    No active orders placed in this store yet.
                  </p>
                ) : (
                  <div className="divide-y divide-light-outline-variant/25 dark:divide-dark-outline-variant/25 text-[12px]">
                    {(basketItems.length > 0
                      ? basketItems
                      : isCustomStore
                        ? []
                        : POPULAR_STOREFRONT_PRODUCTS.slice(0, 3)
                    ).map((it) => {
                      const q: number = 'qty' in it && typeof it.qty === 'number' ? it.qty : 1;
                      return (
                        <div key={it.id} className="py-2 flex items-center justify-between">
                          <span>
                            {q}x {it.name}
                          </span>
                          <span className="font-mono">QAR {(it.price * q).toFixed(2)}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
                <div className="pt-2 border-t border-light-outline-variant/40 dark:border-dark-outline-variant/40 flex items-center justify-between font-semibold text-[13px]">
                  <span>Total (COD)</span>
                  <span className="font-mono text-light-primary dark:text-dark-primary">
                    QAR {(isCustomStore ? finalTotalQar : finalTotalQar || 69.0).toFixed(2)}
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
                    {branding.storeName || 'Daily Essentials'} • Member since 2024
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
                  {customerName
                    .split(' ')
                    .map((p) => p[0])
                    .join('')
                    .slice(0, 2)
                    .toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h2 className="font-headline font-bold text-[16px] truncate">
                      {customerName}
                    </h2>
                    <Icon
                      name="verified"
                      className="text-[15px] text-light-primary dark:text-dark-primary"
                      filled
                    />
                  </div>
                  <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant font-mono">
                    {customerPhone}
                  </p>
                  <div className="flex items-center gap-1.5 mt-1.5">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-light-primary-container text-light-on-primary-container">
                      Daily Essentials Gold • 420 pts
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setScreen('login')}
                  className="w-8 h-8 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high flex items-center justify-center text-light-on-surface-variant hover:text-light-primary cursor-pointer"
                >
                  <Icon name="edit" className="text-[16px]" />
                </button>
              </section>

              {/* 3-Column KPI Strip */}
              <section className="grid grid-cols-3 gap-2.5">
                <div className="p-3 rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/40 dark:border-dark-outline-variant/40 text-center">
                  <p className="font-mono font-bold text-[16px] text-light-primary dark:text-dark-primary">
                    18
                  </p>
                  <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                    Orders
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/40 dark:border-dark-outline-variant/40 text-center">
                  <p className="font-mono font-bold text-[16px] text-light-primary dark:text-dark-primary">
                    QAR 175
                  </p>
                  <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                    Saved
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/40 dark:border-dark-outline-variant/40 text-center">
                  <p className="font-mono font-bold text-[16px] text-light-primary dark:text-dark-primary">
                    3
                  </p>
                  <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                    Eco Bags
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

                {isCustomStore && orders.length === 0 && basketItems.length === 0 ? (
                  <div className="p-4 rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-dashed border-light-outline-variant/50 text-center text-[12px] text-light-on-surface-variant">
                    No orders placed yet in {branding.storeName || 'this store'}.
                  </div>
                ) : (
                  <div
                    onClick={() => setScreen('tracking')}
                    className="block p-3.5 rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-primary/35 shadow-xs hover:border-light-primary transition-all cursor-pointer"
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                        <span className="font-mono font-bold text-[12px]">
                          ORDER {trackedOrderNo}
                        </span>
                      </div>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                        ~ 20 min
                      </span>
                    </div>
                    <p className="text-[12px] font-medium text-light-on-surface dark:text-dark-on-surface">
                      Out for Delivery • {totalCount || 4} items • QAR{' '}
                      {(finalTotalQar || 69.0).toFixed(2)}
                    </p>
                    <div className="w-full h-1.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high mt-2.5 overflow-hidden">
                      <div className="w-3/4 h-full bg-light-primary rounded-full" />
                    </div>
                    <div className="flex items-center justify-between mt-2.5 pt-2 border-t border-light-outline-variant/30 dark:border-dark-outline-variant/30">
                      <div className="flex -space-x-2">
                        <ResilientImage
                          src={BANNER_PRODUCE_URL}
                          alt="Produce"
                          className="w-6 h-6 rounded-full object-cover ring-2 ring-white dark:ring-dark-surface"
                        />
                        <ResilientImage
                          src={BANNER_DAIRY_URL}
                          alt="Dairy"
                          className="w-6 h-6 rounded-full object-cover ring-2 ring-white dark:ring-dark-surface"
                        />
                        <ResilientImage
                          src={HERO_IMAGE_URL}
                          alt="Bakery"
                          className="w-6 h-6 rounded-full object-cover ring-2 ring-white dark:ring-dark-surface"
                        />
                      </div>
                      <span className="text-[11px] font-semibold text-light-primary dark:text-dark-primary flex items-center gap-0.5">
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
                    className="w-full p-3.5 flex items-center justify-between hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high transition-colors text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-light-primary-container/50 dark:bg-dark-primary-container/40 text-light-primary dark:text-dark-primary flex items-center justify-center">
                        <Icon name="location_on" className="text-[18px]" />
                      </div>
                      <div>
                        <p className="font-headline font-semibold text-[13px]">
                          Delivery Addresses
                        </p>
                        <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {primaryAddress.label} • Zone {primaryAddress.zone}, Doha
                        </p>
                      </div>
                    </div>
                    <Icon
                      name="chevron_right"
                      className="text-[18px] text-light-on-surface-variant"
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() => setScreen('payments')}
                    className="w-full p-3.5 flex items-center justify-between hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high transition-colors text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-light-primary-container/50 dark:bg-dark-primary-container/40 text-light-primary dark:text-dark-primary flex items-center justify-center">
                        <Icon name="payments" className="text-[18px]" />
                      </div>
                      <div>
                        <p className="font-headline font-semibold text-[13px]">Payment Methods</p>
                        <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {selectedPayMethod === 'cod'
                            ? 'Cash on Delivery • Visa •••• 4242'
                            : 'Cash on Delivery POS CARD'}
                        </p>
                      </div>
                    </div>
                    <Icon
                      name="chevron_right"
                      className="text-[18px] text-light-on-surface-variant"
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setDietaryOrganicOnly((prev) => !prev);
                      showToast(
                        !dietaryOrganicOnly
                          ? 'Dietary Filter: Organic & Halal Priority ON'
                          : 'Dietary Filter: Standard Catalog',
                      );
                    }}
                    className="w-full p-3.5 flex items-center justify-between hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high transition-colors text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-light-primary-container/50 dark:bg-dark-primary-container/40 text-light-primary dark:text-dark-primary flex items-center justify-center">
                        <Icon name="eco" className="text-[18px]" />
                      </div>
                      <div>
                        <p className="font-headline font-semibold text-[13px]">
                          Dietary Preferences
                        </p>
                        <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Prefer Organic &amp; Local Farm items
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                        {dietaryOrganicOnly ? 'Organic' : 'All'}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-light-primary-container text-light-on-primary-container">
                        Halal
                      </span>
                    </div>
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
                        <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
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
                    setBasket({});
                    try {
                      localStorage.setItem('gf_customer_session_v2', 'false');
                    } catch {
                      // ignore
                    }
                    setAuthPhoneInput('');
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
                    {authMode === 'login' ? 'WhatsApp Login' : 'Create Account'}
                  </h1>
                  <p className="text-[12px] text-white/90 mt-0.5">
                    {authMode === 'login'
                      ? 'Quick Qatar +974 access with your 4-digit PIN'
                      : 'Sign up with your Qatar mobile & 4-digit PIN'}
                  </p>
                </div>
              </div>
            </div>

            {/* Overlapping Auth Card */}
            <main className="px-4 sm:px-6 -mt-8 relative z-20 space-y-4 max-w-[520px] mx-auto">
              <div className="p-5 rounded-3xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/40 dark:border-dark-outline-variant/40 shadow-xl space-y-4">
                {/* Mode Tabs */}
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
                        placeholder="e.g. Nadia Al-Mansoor"
                        className="w-full bg-transparent text-[13px] font-medium focus:outline-none"
                      />
                    </div>
                  </div>
                )}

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
                      maxLength={9}
                      value={authPhoneInput}
                      onChange={(e) => setAuthPhoneInput(e.target.value)}
                      placeholder="5512 3456"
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

                {/* Action Buttons */}
                <div className="pt-1 space-y-2">
                  <button
                    type="button"
                    onClick={() => {
                      const digits = authPhoneInput.replace(/\D/g, '').slice(0, 8);
                      if (digits.length < 8) {
                        showToast('Please enter a valid 8-digit Qatar mobile number');
                        return;
                      }
                      const enteredPin = pinDigits.join('');
                      if (enteredPin.length < 4) {
                        showToast('Please enter your 4-digit PIN');
                        return;
                      }

                      const formattedPhone = `+974 ${digits.slice(0, 4)} ${digits.slice(4, 8)}`;
                      const existingAccount = customerAccounts[digits];

                      if (authMode === 'login') {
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
                        setCustomerName(existingAccount.name);
                        setCustomerPhone(formattedPhone);
                        setIsCustomerLoggedIn(true);
                        try {
                          localStorage.setItem('gf_customer_session_v2', 'true');
                          localStorage.setItem('gf_customer_name_v2', existingAccount.name);
                          localStorage.setItem('gf_customer_phone_v2', formattedPhone);
                        } catch {
                          // ignore
                        }
                        showToast(`Signed in as ${existingAccount.name} (${formattedPhone})`);
                        setScreen('profile');
                      } else {
                        const resolvedName =
                          authNameInput.trim() || existingAccount?.name || 'Qatar Shopper';
                        const nextAccounts = {
                          ...customerAccounts,
                          [digits]: { name: resolvedName, pin: enteredPin },
                        };
                        setCustomerAccounts(nextAccounts);
                        setCustomerName(resolvedName);
                        setCustomerPhone(formattedPhone);
                        setIsCustomerLoggedIn(true);
                        try {
                          localStorage.setItem(
                            'gf_customer_accounts_v1',
                            JSON.stringify(nextAccounts),
                          );
                          localStorage.setItem('gf_customer_session_v2', 'true');
                          localStorage.setItem('gf_customer_name_v2', resolvedName);
                          localStorage.setItem('gf_customer_phone_v2', formattedPhone);
                        } catch {
                          // ignore
                        }
                        showToast(`Account created for ${resolvedName} (${formattedPhone})`);
                        setScreen('profile');
                      }
                    }}
                    className="w-full h-11 rounded-xl bg-light-primary dark:bg-dark-primary hover:opacity-95 text-light-on-primary dark:text-dark-on-primary font-headline font-bold text-[13px] shadow-md flex items-center justify-center gap-2 active:scale-[0.99] transition-all cursor-pointer"
                  >
                    <Icon name="login" className="text-[18px]" />
                    <span>{authMode === 'login' ? 'Log In to Storefront' : 'Create Account'}</span>
                  </button>
                </div>
              </div>
            </main>
          </div>
        )}

        {/* =========================================================
            SCREEN 7: DELIVERY ADDRESSES — QNAS ZONE 54 (REQUIRES LOGIN)
           ========================================================= */}
        {screen === 'addresses' && isCustomerLoggedIn && (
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
                    Delivery Addresses
                  </h1>
                  <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    فريج السودان - Fereej Al Soudan - 54, Doha
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAddressSheet(true)}
                className="h-8 px-3 rounded-full bg-light-primary text-light-on-primary font-headline font-bold text-[11px] flex items-center gap-1 shadow-xs cursor-pointer"
              >
                <Icon name="add_location_alt" className="text-[15px]" />
                <span>Add</span>
              </button>
            </header>

            <main className="px-4 sm:px-6 lg:px-8 pt-4 grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {addresses.map((a) => {
                const isPrimary = a.id === selectedAddressId;
                return (
                  <div
                    key={a.id}
                    onClick={() => {
                      setSelectedAddressId(a.id);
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
                          <p className="text-[11px] font-semibold text-light-primary dark:text-dark-primary mt-0.5">
                            {a.fullText}
                          </p>

                          {/* QNAS Blue Address Plate */}
                          <div className="mt-2 inline-flex items-center rounded-lg overflow-hidden border border-[#1E3A8A]/30 font-mono text-[10px] font-bold">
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

                          <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1.5">
                            {a.unit} • {a.note}
                          </p>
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
                        {addresses.length > 1 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setAddresses((prev) => prev.filter((x) => x.id !== a.id));
                              if (selectedAddressId === a.id) {
                                const firstRemaining = addresses.find((x) => x.id !== a.id);
                                if (firstRemaining) setSelectedAddressId(firstRemaining.id);
                              }
                              showToast('Address removed');
                            }}
                            className="text-light-on-surface-variant hover:text-red-500 p-1 cursor-pointer"
                          >
                            <Icon name="delete" className="text-[16px]" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}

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
                          New QNAS Address (Zone 54)
                        </h3>
                        <p className="text-[11px] text-light-on-surface-variant">
                          فريج السودان - Fereej Al Soudan - 54, Doha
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
                          ZONE #
                        </label>
                        <input
                          type="text"
                          value="54"
                          readOnly
                          className="mt-1 w-full h-10 px-2.5 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 font-mono font-bold text-[13px] text-center opacity-80"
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
                          placeholder="380"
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
                          placeholder="Villa 24"
                          className="mt-1 w-full h-10 px-2.5 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 font-mono font-bold text-[13px] text-center"
                        />
                      </div>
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
                          placeholder="Main Gate"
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
                        placeholder="e.g. Ring bell at wooden gate"
                        className="mt-1 w-full h-10 px-3 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 text-[12px]"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        if (!newAddrStreet.trim() || !newAddrBuilding.trim()) {
                          showToast('Please enter Street & Villa/Building number');
                          return;
                        }
                        const id = `addr_${Date.now()}`;
                        const created: SavedQnasAddress = {
                          id,
                          label: newAddrLabel,
                          icon:
                            newAddrLabel === 'Work'
                              ? 'work'
                              : newAddrLabel === 'Family'
                                ? 'diversity_3'
                                : 'home',
                          zone: '54',
                          street: `St ${newAddrStreet.trim()}`,
                          building: newAddrBuilding.trim(),
                          unit: newAddrUnit.trim() || 'Main Entrance',
                          note: newAddrNote.trim() || 'Call upon arrival',
                          fullText: 'فريج السودان - Fereej Al Soudan - 54, Doha',
                        };
                        setAddresses((prev) => [created, ...prev]);
                        setSelectedAddressId(id);
                        setShowAddressSheet(false);
                        setNewAddrStreet('');
                        setNewAddrBuilding('');
                        setNewAddrUnit('');
                        setNewAddrNote('');
                        showToast('Saved new QNAS Zone 54 address');
                      }}
                      className="w-full h-11 rounded-xl bg-light-primary text-light-on-primary font-headline font-bold text-[13px] shadow-md cursor-pointer"
                    >
                      Save QNAS Address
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
                          className={`p-3.5 rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container border-2 flex items-center justify-between cursor-pointer transition-all ${
                            active
                              ? 'border-light-primary shadow-sm'
                              : 'border-light-outline-variant/40 dark:border-dark-outline-variant/40'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-[#1A1F71] text-white flex items-center justify-center font-mono font-bold text-[11px]">
                              {c.brand.toUpperCase()}
                            </div>
                            <div>
                              <div className="flex items-center gap-1.5">
                                <p className="font-headline font-bold text-[13px]">
                                  {c.brand} •••• {c.last4}
                                </p>
                                {active && (
                                  <span className="px-1.5 py-0.5 rounded-full text-[9px] font-mono font-bold bg-light-primary-container text-light-on-primary-container">
                                    DEFAULT
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-light-on-surface-variant font-mono">
                                {c.holder} • Exp {c.expiry}
                              </p>
                            </div>
                          </div>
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
                        placeholder="NADIA AL-MANSOOR"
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
                        placeholder="4532 •••• •••• 8891"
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
                          placeholder="09/28"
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
                        const id = `card_${Date.now()}`;
                        const created: SavedPaymentCard = {
                          id,
                          brand: raw.startsWith('5') ? 'Mastercard' : 'Visa',
                          last4: raw.slice(-4),
                          holder: (newCardHolder.trim() || customerName).toUpperCase(),
                          expiry: newCardExpiry.trim() || '08/29',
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

                <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2.5 sm:gap-3.5">
                  {drawerProducts.map((p) => {
                    const qty = basket[p.id]?.qty || 0;
                    return (
                      <article
                        key={p.id}
                        onClick={() => openProductDetail(p)}
                        className="bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-2xl border border-light-outline-variant/40 dark:border-dark-outline-variant/40 overflow-hidden shadow-xs flex flex-col justify-between p-2 transition-all cursor-pointer"
                      >
                        <div>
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
                          <div className="px-0.5">
                            <div className="flex items-baseline gap-1 flex-wrap">
                              <span className="font-mono font-bold text-[11px] text-light-primary dark:text-dark-primary">
                                QAR {p.price.toFixed(2)}
                              </span>
                              {p.oldPrice && (
                                <span className="font-mono text-[9px] text-light-on-surface-variant line-through">
                                  QAR {p.oldPrice.toFixed(2)}
                                </span>
                              )}
                            </div>
                            <h5 className="font-headline font-semibold text-[11px] leading-snug text-light-on-surface dark:text-dark-on-surface line-clamp-2 mt-0.5">
                              {p.name}
                            </h5>
                          </div>
                        </div>
                        <p className="text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant px-0.5 mt-1 truncate">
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
                  <div className="rounded-xl bg-[#006E0E] text-white px-3.5 py-2.5 shadow-xl flex items-center justify-between gap-2 border border-[#1CC029]/60">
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
                      className="h-8 px-3 rounded-lg bg-[#1CC029] hover:opacity-95 text-[#004606] font-headline font-bold text-[11px] flex items-center gap-1 shadow-xs active:scale-95 transition-transform shrink-0 cursor-pointer"
                    >
                      <Icon name="chat" className="text-[15px]" />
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
        {screen !== 'detail' && (
          <div className="fixed bottom-3 left-0 right-0 z-40 pointer-events-none px-4">
            <div className="max-w-[560px] mx-auto flex flex-col gap-2 pointer-events-auto">
              {/* Sticky Green WhatsApp Checkout Bar (on Shop & Cart screens when items in basket) */}
              {totalCount > 0 && (screen === 'shop' || screen === 'cart') && (
                <div className="rounded-xl bg-[#006E0E] text-white px-3.5 py-2.5 shadow-lg flex items-center justify-between gap-2 border border-[#1CC029]/60">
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
                    className="h-9 px-3.5 rounded-lg bg-[#1CC029] hover:opacity-95 text-[#004606] font-headline font-bold text-[12px] flex items-center gap-1.5 shadow-xs active:scale-95 transition-transform shrink-0 cursor-pointer"
                  >
                    <Icon name="chat" className="text-[16px]" />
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
        )}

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
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-headline font-bold text-[17px] text-light-on-surface dark:text-dark-on-surface">
                    WhatsApp Order Summary
                  </h3>
                  <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Instant checkout via WhatsApp ({branding.whatsappNumber || '+974 5000 1234'})
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close WhatsApp Order Summary"
                  onClick={() => setShowWaCheckoutModal(false)}
                  className="w-8 h-8 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high flex items-center justify-center cursor-pointer"
                >
                  <Icon name="close" className="text-[18px]" />
                </button>
              </div>

              <div className="max-h-44 overflow-y-auto divide-y divide-light-outline-variant/30 dark:divide-dark-outline-variant/30 text-[13px]">
                {basketItems.map((i) => (
                  <div key={i.id} className="py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-medium text-light-on-surface dark:text-dark-on-surface">
                        {i.qty}x {i.name}
                      </span>
                      <span className="text-[11px] text-light-on-surface-variant block">
                        {i.unit}
                      </span>
                    </div>
                    <span className="font-mono font-medium">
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
                  className="flex-1 h-9 px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/60 text-[12px] font-mono uppercase focus:outline-none focus:border-light-primary"
                />
                <button
                  type="button"
                  onClick={handleApplyPromo}
                  className="h-9 px-3.5 rounded-lg bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container text-[12px] font-semibold cursor-pointer"
                >
                  Apply
                </button>
              </div>

              <div className="space-y-1.5 pt-2 border-t border-light-outline-variant/40 dark:border-dark-outline-variant/40 text-[12px]">
                <div className="flex justify-between text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <span>Subtotal</span>
                  <span className="font-mono">QAR {subtotalQar.toFixed(2)}</span>
                </div>
                {discountQar > 0 && (
                  <div className="flex justify-between text-light-primary dark:text-dark-primary">
                    <span>Discount ({promoCodeInput || 'PROMO'})</span>
                    <span className="font-mono">-QAR {discountQar.toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <span>Delivery (Free over QAR 75)</span>
                  <span className="font-mono">
                    {deliveryFeeQar === 0 ? 'FREE' : `QAR ${deliveryFeeQar.toFixed(2)}`}
                  </span>
                </div>
                <div className="flex justify-between font-bold text-[14px] pt-1 text-light-on-surface dark:text-dark-on-surface">
                  <span>Total</span>
                  <span className="font-mono">QAR {finalTotalQar.toFixed(2)}</span>
                </div>
              </div>

              {/* Structured WhatsApp Message Preview */}
              <div className="rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/50 dark:border-dark-outline-variant/50 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setShowWaMessagePreview((prev) => !prev)}
                    className="flex items-center gap-1.5 text-[11px] font-semibold text-light-on-surface dark:text-dark-on-surface cursor-pointer"
                  >
                    <Icon
                      name={showWaMessagePreview ? 'expand_less' : 'expand_more'}
                      className="text-[16px] text-light-primary dark:text-dark-primary"
                    />
                    <span>Formatted WhatsApp Message Preview</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (navigator.clipboard) {
                        navigator.clipboard.writeText(whatsappPreview.message);
                        showToast('Formatted WhatsApp order copied to clipboard');
                      }
                    }}
                    className="px-2 py-0.5 rounded-md bg-light-surface-container dark:bg-dark-surface-container text-[10px] font-mono font-semibold text-light-primary dark:text-dark-primary flex items-center gap-1 cursor-pointer"
                  >
                    <Icon name="content_copy" className="text-[12px]" />
                    <span>Copy Text</span>
                  </button>
                </div>
                {showWaMessagePreview && (
                  <pre className="max-h-36 overflow-y-auto whitespace-pre-wrap font-mono text-[10px] leading-relaxed text-light-on-surface-variant dark:text-dark-on-surface-variant bg-light-surface dark:bg-dark-surface p-2.5 rounded-lg border border-light-outline-variant/30 dark:border-dark-outline-variant/30">
                    {whatsappPreview.message}
                  </pre>
                )}
                <div className="flex items-center justify-between text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant font-mono">
                  <span>Target: wa.me/{whatsappPreview.sanitizedPhone}</span>
                  <span>{basketItems.length} line items</span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setShowWaCheckoutModal(false);
                    setScreen('cart');
                  }}
                  className="h-11 rounded-xl bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-headline font-semibold text-[13px] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Icon name="shopping_cart" className="text-[17px]" />
                  <span>Full Cart</span>
                </button>
                <button
                  type="button"
                  onClick={handleCompleteWhatsAppOrder}
                  className="sm:col-span-2 h-11 rounded-xl bg-[#25D366] hover:bg-[#1ebe5b] text-[#002114] font-headline font-bold text-[13px] flex items-center justify-center gap-1.5 shadow-md cursor-pointer"
                >
                  <Icon name="send" className="text-[17px]" />
                  <span>Send Order via WhatsApp</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
