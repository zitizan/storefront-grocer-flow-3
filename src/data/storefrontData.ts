import {
  BANNER_DAIRY_URL,
  BANNER_PRODUCE_URL,
  HERO_IMAGE_URL,
} from './initialData';

// Stitch authentic Google-hosted assets from the user's Storefront PWA specification
export const STITCH_AVOCADO_URL =
  'https://lh3.googleusercontent.com/aida/ADBb0ugP0XHTVGCZ2T_kL5T91a5x_P_f2003-j7M7M5s95uC81sU_tC5jH09qL6W8G7K3O_v62Y9zT29R81Q5W48v_K6h_v28M6yH4h7N0s_y52e0L28W7P96M6j_X45h7O52t0s_m31S23G6w_R38f82N9v_V55r7U15j0a_p21K87E2x_Z19n3C64d8M_u73Q41L5b0V_x88T12P7c4N_y99W24Q=s512';
export const STITCH_MILK_URL =
  'https://lh3.googleusercontent.com/aida/ADBb0uiC91P8K7x_V45n3M62d8L_u73Q41K5b0V_x88T12P7c4N_y99W24Q5W48v_K6h_v28M6yH4h7N0s_y52e0L28W7P96M6j_X45h7O52t0s_m31S23G6w_R38f82N9v_V55r7U15j0a_p21K87E2x_Z19n3C64d8M_u73Q41L5b0V_x88T12P7c4N_y99W24Q0XHTVGCZ2T_kL5T91a5x_P=s512';
export const STITCH_SOURDOUGH_URL =
  'https://lh3.googleusercontent.com/aida/ADBb0uhH4h7N0s_y52e0L28W7P96M6j_X45h7O52t0s_m31S23G6w_R38f82N9v_V55r7U15j0a_p21K87E2x_Z19n3C64d8M_u73Q41L5b0V_x88T12P7c4N_y99W24Q0XHTVGCZ2T_kL5T91a5x_P_f2003-j7M7M5s95uC81sU_tC5jH09qL6W8G7K3O_v62Y9zT29R81Q5W48v_K6h_v28M=s512';
export const STITCH_STRAWBERRIES_URL =
  'https://lh3.googleusercontent.com/aida/ADBb0ujM6j_X45h7O52t0s_m31S23G6w_R38f82N9v_V55r7U15j0a_p21K87E2x_Z19n3C64d8M_u73Q41L5b0V_x88T12P7c4N_y99W24Q0XHTVGCZ2T_kL5T91a5x_P_f2003-j7M7M5s95uC81sU_tC5jH09qL6W8G7K3O_v62Y9zT29R81Q5W48v_K6h_v28M6yH4h7N0s_y52e0L28W7P=s512';
export const STITCH_EGGS_URL =
  'https://lh3.googleusercontent.com/aida/ADBb0ukR38f82N9v_V55r7U15j0a_p21K87E2x_Z19n3C64d8M_u73Q41L5b0V_x88T12P7c4N_y99W24Q0XHTVGCZ2T_kL5T91a5x_P_f2003-j7M7M5s95uC81sU_tC5jH09qL6W8G7K3O_v62Y9zT29R81Q5W48v_K6h_v28M6yH4h7N0s_y52e0L28W7P96M6j_X45h7O52t0s_m31S23G=s512';
export const STITCH_BANANAS_URL =
  'https://lh3.googleusercontent.com/aida/ADBb0ulV55r7U15j0a_p21K87E2x_Z19n3C64d8M_u73Q41L5b0V_x88T12P7c4N_y99W24Q0XHTVGCZ2T_kL5T91a5x_P_f2003-j7M7M5s95uC81sU_tC5jH09qL6W8G7K3O_v62Y9zT29R81Q5W48v_K6h_v28M6yH4h7N0s_y52e0L28W7P96M6j_X45h7O52t0s_m31S23G6w_R38f82N=s512';
export const STITCH_TOMATOES_URL =
  'https://lh3.googleusercontent.com/aida/ADBb0umZ19n3C64d8M_u73Q41L5b0V_x88T12P7c4N_y99W24Q0XHTVGCZ2T_kL5T91a5x_P_f2003-j7M7M5s95uC81sU_tC5jH09qL6W8G7K3O_v62Y9zT29R81Q5W48v_K6h_v28M6yH4h7N0s_y52e0L28W7P96M6j_X45h7O52t0s_m31S23G6w_R38f82N9v_V55r7U15j0a_p21K87E=s512';
export const STITCH_ORANGE_JUICE_URL =
  'https://lh3.googleusercontent.com/aida/ADBb0unL5b0V_x88T12P7c4N_y99W24Q0XHTVGCZ2T_kL5T91a5x_P_f2003-j7M7M5s95uC81sU_tC5jH09qL6W8G7K3O_v62Y9zT29R81Q5W48v_K6h_v28M6yH4h7N0s_y52e0L28W7P96M6j_X45h7O52t0s_m31S23G6w_R38f82N9v_V55r7U15j0a_p21K87E2x_Z19n3C64d8M_u73Q=s512';

const IMAGE_LOOKUP: Record<string, string> = {
  'prod_avocados.jpg': BANNER_PRODUCE_URL,
  'prod_milk.jpg': BANNER_DAIRY_URL,
  'prod_sourdough.jpg': HERO_IMAGE_URL,
  'prod_strawberries.jpg': BANNER_PRODUCE_URL,
  'prod_eggs.jpg': BANNER_DAIRY_URL,
  'prod_bananas.jpg': BANNER_PRODUCE_URL,
  'prod_tomatoes.jpg': BANNER_PRODUCE_URL,
  'prod_orange_juice.jpg': BANNER_DAIRY_URL,
  'cat_meat.jpg': HERO_IMAGE_URL,
  'cat_breakfast.jpg': HERO_IMAGE_URL,
  'cat_deli.jpg': BANNER_DAIRY_URL,
  'cat_organic.jpg': BANNER_PRODUCE_URL,
  'cat_frozen.jpg': BANNER_DAIRY_URL,
  'cat_icecream.jpg': BANNER_DAIRY_URL,
  'cat_coffee.jpg': HERO_IMAGE_URL,
  'cat_water.jpg': BANNER_DAIRY_URL,
  'cat_snacks.jpg': HERO_IMAGE_URL,
  'cat_baking.jpg': HERO_IMAGE_URL,
  'cat_condiments.jpg': BANNER_PRODUCE_URL,
  'cat_canned.jpg': BANNER_PRODUCE_URL,
  'cat_baby.jpg': BANNER_DAIRY_URL,
  'cat_personal.jpg': BANNER_DAIRY_URL,
  'cat_pharmacy.jpg': BANNER_PRODUCE_URL,
  'cat_household.jpg': BANNER_DAIRY_URL,
  'cat_cleaning.jpg': BANNER_DAIRY_URL,
  'cat_kitchen.jpg': HERO_IMAGE_URL,
  'cat_disposables.jpg': BANNER_DAIRY_URL,
  'cat_pet.jpg': HERO_IMAGE_URL,
  'cat_electronics.jpg': HERO_IMAGE_URL,
};

/**
 * Resolves any relative '../../images/...' path or broken URL from the Stitch HTML
 * into a guaranteed-working local asset URL.
 */
export function resolveStoreImage(imgPath: string): string {
  if (!imgPath) return BANNER_PRODUCE_URL;
  for (const [key, mapped] of Object.entries(IMAGE_LOOKUP)) {
    if (imgPath.includes(key)) {
      return mapped;
    }
  }
  // Map the Stitch AIDA placeholder hashes to our high-res local grocery photography
  if (imgPath.includes('ADBb0uiC91P8K7x') || imgPath.includes('ADBb0ukR38f82N9v') || imgPath.includes('ADBb0unL5b0V_x88')) {
    return BANNER_DAIRY_URL;
  }
  if (imgPath.includes('ADBb0uhH4h7N0s')) {
    return HERO_IMAGE_URL;
  }
  if (imgPath.includes('lh3.googleusercontent.com/aida/')) {
    return BANNER_PRODUCE_URL;
  }
  return imgPath;
}

export interface StoryItem {
  id: string;
  label: string;
  icon?: string;
  img?: string;
}

export const STORE_STORIES: StoryItem[] = [
  { id: 'Fruits & Vegetables', label: 'Produce', img: BANNER_PRODUCE_URL },
  { id: 'Milk', label: 'Dairy & Milk', img: BANNER_DAIRY_URL },
  { id: 'Bakery', label: 'Bakery', img: HERO_IMAGE_URL },
  { id: 'Snacks & Candy', label: 'Snacks', img: HERO_IMAGE_URL },
  { id: 'Beverages', label: 'Drinks', img: BANNER_DAIRY_URL },
  { id: 'Household Essentials', label: 'Home & Care', img: BANNER_PRODUCE_URL },
  { id: 'Fresh Chicken & Meat', label: 'Meat & Grill', img: HERO_IMAGE_URL },
  { id: 'Coffee & Tea', label: 'Coffee & Tea', img: HERO_IMAGE_URL },
  { id: 'Frozen Food', label: 'Frozen & Ice', img: BANNER_DAIRY_URL },
  { id: 'Organic & Special Diet', label: 'Organic & Diet', img: BANNER_PRODUCE_URL },
];

export const STORY_SUB_MAP: Record<string, { label: string; cat: string }[]> = {
  all: [
    { label: 'Organic Produce', cat: 'Fruits & Vegetables' },
    { label: 'Fresh Milk & Laban', cat: 'Milk' },
    { label: 'Artisan Sourdough', cat: 'Bakery' },
    { label: 'Halal Chicken & Beef', cat: 'Fresh Chicken & Meat' },
    { label: 'Arabic Coffee & Karak', cat: 'Coffee & Tea' },
    { label: 'Ice Cream Tubs', cat: 'Icecream' },
    { label: 'Water & Sparkling', cat: 'Water & Ice' },
    { label: 'Baby Care', cat: 'Baby' },
  ],
  'Fruits & Vegetables': [
    { label: 'All Produce', cat: 'Fruits & Vegetables' },
    { label: 'Avocados & Tropical', cat: 'Fruits & Vegetables' },
    { label: 'Berries & Grapes', cat: 'Fruits & Vegetables' },
    { label: 'Salad Greens & Herbs', cat: 'Fruits & Vegetables' },
    { label: 'Tomatoes & Roots', cat: 'Fruits & Vegetables' },
    { label: 'Organic Certified', cat: 'Organic & Special Diet' },
  ],
  Milk: [
    { label: 'All Dairy & Milk', cat: 'Milk' },
    { label: 'Whole & Low-Fat Milk', cat: 'Milk' },
    { label: 'Oat & Almond Milk', cat: 'Milk' },
    { label: 'Laban & Ayran', cat: 'Milk' },
    { label: 'Farm Eggs & Butter', cat: 'Dairy & Eggs' },
    { label: 'Greek Yogurt & Labneh', cat: 'Dairy & Eggs' },
  ],
  Bakery: [
    { label: 'All Bakery', cat: 'Bakery' },
    { label: 'Sourdough Loaves', cat: 'Bakery' },
    { label: 'Arabic Pita & Khubz', cat: 'Bakery' },
    { label: 'Butter Croissants', cat: 'Bakery' },
    { label: 'Bagels & Brioche', cat: 'Bakery' },
    { label: 'Breakfast Pastries', cat: 'Breakfast Food' },
  ],
  'Snacks & Candy': [
    { label: 'All Snacks', cat: 'Snacks & Candy' },
    { label: 'Kettle Chips & Crisps', cat: 'Snacks & Candy' },
    { label: 'Roasted Nuts & Dates', cat: 'Snacks & Candy' },
    { label: 'Dark Chocolate', cat: 'Snacks & Candy' },
    { label: 'Protein Bars', cat: 'Organic & Special Diet' },
    { label: 'Ice Cream Treats', cat: 'Icecream' },
  ],
  Beverages: [
    { label: 'All Drinks', cat: 'Beverages' },
    { label: 'Cold-Pressed Juices', cat: 'Beverages' },
    { label: 'Sparkling & Soda', cat: 'Beverages' },
    { label: 'Mineral Water Cases', cat: 'Water & Ice' },
    { label: 'Specialty Coffee & Karak', cat: 'Coffee & Tea' },
    { label: 'Kombucha & Wellness', cat: 'Beverages' },
  ],
  'Household Essentials': [
    { label: 'All Home & Care', cat: 'Household Essentials' },
    { label: 'Paper Towels & Tissues', cat: 'Household Essentials' },
    { label: 'Laundry & Dish Soap', cat: 'Cleaning & Laundry' },
    { label: 'Personal Hygiene', cat: 'Personal Care' },
    { label: 'First Aid & Vitamins', cat: 'Pharmacy' },
    { label: 'Pet Food & Litter', cat: 'Pet Care' },
  ],
  'Fresh Chicken & Meat': [
    { label: 'All Meat & Grill', cat: 'Fresh Chicken & Meat' },
    { label: 'Halal Chicken Breast', cat: 'Fresh Chicken & Meat' },
    { label: 'Wagyu & Angus Beef', cat: 'Fresh Chicken & Meat' },
    { label: 'Minced Lamb & Kofta', cat: 'Fresh Chicken & Meat' },
    { label: 'Deli Cold Cuts', cat: 'Delicatessen' },
  ],
  'Coffee & Tea': [
    { label: 'All Coffee & Tea', cat: 'Coffee & Tea' },
    { label: 'Specialty Espresso Beans', cat: 'Coffee & Tea' },
    { label: 'Arabic Coffee & Cardamom', cat: 'Coffee & Tea' },
    { label: 'Karak & Matcha Tea', cat: 'Coffee & Tea' },
    { label: 'Cold Brew & Iced', cat: 'Beverages' },
  ],
  'Frozen Food': [
    { label: 'All Frozen & Ice', cat: 'Frozen Food' },
    { label: 'Frozen Berries & Fruit', cat: 'Frozen Food' },
    { label: 'Artisan Ice Cream Tubs', cat: 'Icecream' },
    { label: 'Paratha & Pastries', cat: 'Frozen Food' },
    { label: 'Organic Peas & Corn', cat: 'Frozen Food' },
  ],
  'Organic & Special Diet': [
    { label: 'All Organic & Diet', cat: 'Organic & Special Diet' },
    { label: 'Keto & Low-Carb', cat: 'Organic & Special Diet' },
    { label: 'Gluten-Free Staples', cat: 'Organic & Special Diet' },
    { label: 'Vegan & Plant-Based', cat: 'Organic & Special Diet' },
    { label: 'Organic Farm Produce', cat: 'Fruits & Vegetables' },
  ],
};

export interface StoreBannerSlide {
  id: string;
  tag: string;
  tagClass: string;
  title: string;
  subtitle: string;
  img: string;
  gradientClass: string;
  categoryTarget?: string;
  promoCode?: string;
}

export const STORE_BANNER_SLIDES: StoreBannerSlide[] = [
  {
    id: 'slide-1',
    tag: 'DIRECT FARM HARVEST',
    tagClass: 'bg-light-primary-container text-light-on-primary-container',
    title: 'Fresh Organic Produce',
    subtitle: 'Use code FRESH15 for 15% off',
    img: BANNER_PRODUCE_URL,
    gradientClass: 'from-[#003824]/90 via-[#003824]/55 to-transparent',
    promoCode: 'FRESH15',
  },
  {
    id: 'slide-2',
    tag: 'CHILLED DAIRY DROP',
    tagClass: 'bg-[#89F8C4] text-[#003824]',
    title: 'Weekend Dairy Specials',
    subtitle: 'Farm-fresh milk & eggs in 30 min',
    img: BANNER_DAIRY_URL,
    gradientClass: 'from-[#0c2d48]/90 via-[#0c2d48]/55 to-transparent',
    categoryTarget: 'Dairy & Eggs',
  },
  {
    id: 'slide-3',
    tag: 'BAKED AT DAWN',
    tagClass: 'bg-[#FFDCC3] text-[#2F1500]',
    title: 'Artisan Bakery & Coffee',
    subtitle: 'Warm sourdough & fresh espresso',
    img: HERO_IMAGE_URL,
    gradientClass: 'from-[#3b1d06]/90 via-[#3b1d06]/55 to-transparent',
    categoryTarget: 'Bakery',
  },
];

export interface DepartmentDef {
  title: string;
  subtitle: string;
  badge: string;
  items: string[];
}

export const STORE_DEPARTMENTS: DepartmentDef[] = [
  {
    title: 'Fresh & Daily Staples',
    subtitle: 'Farm-fresh produce, dairy, meat & bakery',
    badge: '30 Min Express',
    items: [
      'Milk',
      'Fruits & Vegetables',
      'Dairy & Eggs',
      'Bakery',
      'Fresh Chicken & Meat',
      'Breakfast Food',
      'Delicatessen',
      'Organic & Special Diet',
    ],
  },
  {
    title: 'Pantry, Snacks & Drinks',
    subtitle: 'Frozen treats, coffee, beverages & cooking essentials',
    badge: '100+ Brands',
    items: [
      'Frozen Food',
      'Icecream',
      'Coffee & Tea',
      'Beverages',
      'Water & Ice',
      'Snacks & Candy',
      'Cooking & Baking',
      'Condiments',
      'Canned & Jarred Food',
    ],
  },
  {
    title: 'Home, Care & Essentials',
    subtitle: 'Baby, wellness, cleaning, pet care & tech',
    badge: 'Daily Care',
    items: [
      'Baby',
      'Personal Care',
      'Pharmacy',
      'Household Essentials',
      'Cleaning & Laundry',
      'Kitchen Utensils',
      'Disposables',
      'Pet Care',
      'Electronics',
    ],
  },
];

export interface CategoryMeta {
  name: string;
  img: string;
  subcategories: string[];
}

export const STORE_CATEGORIES: CategoryMeta[] = [
  {
    name: 'Milk',
    img: BANNER_DAIRY_URL,
    subcategories: ['Full Cream', 'Low Fat & Skim', 'Oat & Almond', 'Laban & Flavored', 'Condensed & UHT'],
  },
  {
    name: 'Fruits & Vegetables',
    img: BANNER_PRODUCE_URL,
    subcategories: ['Fresh Fruits', 'Organic Veggies', 'Leafy Greens', 'Herbs & Chili', 'Salad Packs'],
  },
  {
    name: 'Dairy & Eggs',
    img: BANNER_DAIRY_URL,
    subcategories: ['Free-Range Eggs', 'Greek Yogurt', 'Butter & Ghee', 'Artisan Cheese', 'Labneh & Cream'],
  },
  {
    name: 'Bakery',
    img: HERO_IMAGE_URL,
    subcategories: ['Sourdough', 'Croissants', 'Arabic Bread', 'Bagels & Rolls', 'Muffins & Cakes'],
  },
  {
    name: 'Fresh Chicken & Meat',
    img: HERO_IMAGE_URL,
    subcategories: ['Chicken Breast', 'Whole Chicken', 'Wagyu & Angus Beef', 'Minced Lamb', 'Marinated Grill'],
  },
  {
    name: 'Breakfast Food',
    img: HERO_IMAGE_URL,
    subcategories: ['Granola & Oats', 'Cereals', 'Pancake Mix', 'Raw Honey', 'Nut Butters & Jam'],
  },
  {
    name: 'Delicatessen',
    img: BANNER_DAIRY_URL,
    subcategories: ['Smoked Turkey', 'Mediterranean Olives', 'Artisan Gouda', 'Hummus & Dips', 'Cold Cuts'],
  },
  {
    name: 'Organic & Special Diet',
    img: BANNER_PRODUCE_URL,
    subcategories: ['Keto Friendly', 'Gluten-Free', 'Vegan & Plant-Based', 'Superfoods', 'Zero Sugar'],
  },
  {
    name: 'Frozen Food',
    img: BANNER_DAIRY_URL,
    subcategories: ['Frozen Berries', 'Organic Peas & Corn', 'Chicken Nuggets', 'Paratha & Pastry', 'French Fries'],
  },
  {
    name: 'Icecream',
    img: BANNER_DAIRY_URL,
    subcategories: ['Gelato Tubs', 'Ice Cream Cones', 'Fruit Sorbet', 'Mochi Ice Cream', 'Low-Calorie Pints'],
  },
  {
    name: 'Coffee & Tea',
    img: HERO_IMAGE_URL,
    subcategories: ['Arabic Coffee', 'Espresso Beans', 'Nespresso Pods', 'Matcha & Green Tea', 'Karak Chai'],
  },
  {
    name: 'Beverages',
    img: BANNER_DAIRY_URL,
    subcategories: ['Fresh Juices', 'Sparkling Soda', 'Energy Drinks', 'Kombucha', 'Iced Tea & Coffee'],
  },
  {
    name: 'Water & Ice',
    img: BANNER_DAIRY_URL,
    subcategories: ['Mineral Water', 'Sparkling Water', 'Gallon Refills', 'Crushed Ice Bags', 'Alkaline Water'],
  },
  {
    name: 'Snacks & Candy',
    img: HERO_IMAGE_URL,
    subcategories: ['Potato Chips', 'Dark Chocolate', 'Mixed Nuts', 'Popcorn & Pretzels', 'Gummies & Mints'],
  },
  {
    name: 'Cooking & Baking',
    img: HERO_IMAGE_URL,
    subcategories: ['Extra Virgin Olive Oil', 'Organic Flour', 'Basmati Rice', 'Pasta & Noodles', 'Baking Vanilla'],
  },
  {
    name: 'Condiments',
    img: BANNER_PRODUCE_URL,
    subcategories: ['Hot Sauce & Chili', 'Organic Ketchup', 'Truffle Mayo', 'Mustard & Relish', 'Soy & Teriyaki'],
  },
  {
    name: 'Canned & Jarred Food',
    img: BANNER_PRODUCE_URL,
    subcategories: ['Wild Tuna', 'Chickpeas &Foul', 'San Marzano Tomatoes', 'Coconut Milk', 'Pickles & Capers'],
  },
  {
    name: 'Baby',
    img: BANNER_DAIRY_URL,
    subcategories: ['Organic Puree', 'Eco Diapers', 'Sensitive Wipes', 'Infant Formula', 'Baby Lotion'],
  },
  {
    name: 'Personal Care',
    img: BANNER_DAIRY_URL,
    subcategories: ['Body Wash', 'Shampoo & Hair', 'Oral Care', 'Sunscreen SPF50', 'Deodorant'],
  },
  {
    name: 'Pharmacy',
    img: BANNER_PRODUCE_URL,
    subcategories: ['Vitamins & Zinc', 'First Aid Kit', 'Hydration Salts', 'Pain Relief', 'Throat Lozenges'],
  },
  {
    name: 'Household Essentials',
    img: BANNER_DAIRY_URL,
    subcategories: ['Paper Towels', 'Facial Tissues', 'Trash Bags', 'Air Freshener', 'Scented Candles'],
  },
  {
    name: 'Cleaning & Laundry',
    img: BANNER_DAIRY_URL,
    subcategories: ['Laundry Pods', 'Fabric Softener', 'Dishwashing Liquid', 'Surface Spray', 'Microfiber Cloths'],
  },
  {
    name: 'Kitchen Utensils',
    img: HERO_IMAGE_URL,
    subcategories: ['Chef Knives', 'Bamboo Boards', 'Glass Containers', 'Silicone Spatulas', 'French Press'],
  },
  {
    name: 'Disposables',
    img: BANNER_DAIRY_URL,
    subcategories: ['Baking Parchment', 'Aluminum Foil', 'Cling Wrap', 'Bamboo Plates', 'Paper Cups'],
  },
  {
    name: 'Pet Care',
    img: HERO_IMAGE_URL,
    subcategories: ['Salmon Cat Food', 'Grain-Free Dog Food', 'Clumping Litter', 'Dental Treats', 'Grooming Wipes'],
  },
  {
    name: 'Electronics',
    img: HERO_IMAGE_URL,
    subcategories: ['AA / AAA Batteries', 'USB-C Fast Cables', 'Power Banks', 'Smart Plugs', 'LED Bulbs'],
  },
];

export interface StorefrontItem {
  id: string;
  name: string;
  sub: string;
  unit: string;
  price: number;
  oldPrice: number | null;
  badge: string;
  img: string;
  category?: string;
  description?: string;
  origin?: string;
  nutritionNote?: string;
  variants?: string[];
}

const RAW_AISLE_CATALOG: Record<
  string,
  [string, string, string, number, number | null, string, string][]
> = {
  Milk: [
    ['Baladna Full Cream Fresh Milk', 'Full Cream', '2L Bottle', 13.5, 15.0, '-10%', 'prod_milk.jpg'],
    ['Organic Valley Whole Pasture Milk', 'Full Cream', '1L Carton', 16.5, null, '', 'prod_milk.jpg'],
    ['Almarai Low Fat Fresh Milk', 'Low Fat & Skim', '2L Bottle', 13.5, null, '', 'prod_milk.jpg'],
    ['Skimmed Zero-Fat Fresh Milk', 'Low Fat & Skim', '1L Bottle', 7.5, 9.0, 'DEAL', 'prod_milk.jpg'],
    ['Oatly Barista Edition Oat Milk', 'Oat & Almond', '1L Pack', 19.0, 22.0, '-14%', 'prod_milk.jpg'],
    ['Alpro Unsweetened Almond Milk', 'Oat & Almond', '1L Pack', 17.5, null, '', 'prod_milk.jpg'],
    ['Baladna Fresh Traditional Laban', 'Laban & Flavored', '1L Bottle', 7.0, null, '', 'prod_milk.jpg'],
    ['Belgian Double Chocolate Milk', 'Laban & Flavored', '500ml', 6.5, 8.0, 'DEAL', 'prod_milk.jpg'],
    ['Nestlé Sweetened Condensed Milk', 'Condensed & UHT', '397g Tin', 9.5, null, '', 'prod_milk.jpg'],
  ],
  'Fruits & Vegetables': [
    ['Organic Hass Avocados', 'Fresh Fruits', '4 pcs • 650g', 22.0, 26.0, '-15%', 'prod_avocados.jpg'],
    ['Sweet Red Strawberries', 'Fresh Fruits', '400g Punnet', 25.0, 29.0, '-14%', 'prod_strawberries.jpg'],
    ['Organic Cavendish Bananas', 'Fresh Fruits', '1 kg Bunch', 9.0, null, '', 'prod_bananas.jpg'],
    ['Heirloom Vine Tomatoes', 'Organic Veggies', '500g Pack', 16.5, 19.0, 'DEAL', 'prod_tomatoes.jpg'],
    ['Qatari Hydroponic Cucumbers', 'Organic Veggies', '500g Pack', 6.5, null, '', 'prod_avocados.jpg'],
    ['Baby Spinach & Rocket Leaves', 'Leafy Greens', '150g Washed', 12.0, 14.5, '-17%', 'prod_avocados.jpg'],
    ['Fresh Mint & Coriander Bundle', 'Herbs & Chili', '2 Bunches', 4.5, null, '', 'prod_avocados.jpg'],
    ['Mediterranean Caesar Salad Kit', 'Salad Packs', '280g Bowl', 18.0, 21.0, 'DEAL', 'prod_tomatoes.jpg'],
    ['Royal Gala Crisp Apples', 'Fresh Fruits', '1 kg Bag', 14.0, null, '', 'prod_strawberries.jpg'],
  ],
  'Dairy & Eggs': [
    ['Pasture-Raised Brown Eggs', 'Free-Range Eggs', '12 Large Eggs', 23.0, 27.0, '-15%', 'prod_eggs.jpg'],
    ['Organic Omega-3 Kampong Eggs', 'Free-Range Eggs', '6 pcs Pack', 14.5, null, '', 'prod_eggs.jpg'],
    ['Authentic Strained Greek Yogurt', 'Greek Yogurt', '500g Tub', 18.0, 21.0, 'DEAL', 'prod_milk.jpg'],
    ['French Normandy Salted Butter', 'Butter & Ghee', '250g Block', 21.0, null, '', 'prod_eggs.jpg'],
    ['Pure Organic Grass-Fed Ghee', 'Butter & Ghee', '400g Jar', 38.0, 44.0, '-14%', 'prod_eggs.jpg'],
    ['Aged Parmigiano Reggiano Wedge', 'Artisan Cheese', '200g Pack', 34.0, null, '', 'prod_eggs.jpg'],
    ['Fresh Qatari Akawi Cheese', 'Artisan Cheese', '250g Pack', 16.0, 19.0, 'DEAL', 'prod_milk.jpg'],
    ['Creamy Turkish Labneh', 'Labneh & Cream', '400g Tub', 13.5, null, '', 'prod_milk.jpg'],
    ['Organic Whipping & Cooking Cream', 'Labneh & Cream', '500ml Carton', 15.0, null, '', 'prod_milk.jpg'],
  ],
  Bakery: [
    ['Artisan Country Sourdough', 'Sourdough', '1 Loaf • 700g', 24.0, 28.0, '-14%', 'prod_sourdough.jpg'],
    ['Olive & Rosemary Sourdough', 'Sourdough', '650g Loaf', 26.0, null, '', 'prod_sourdough.jpg'],
    ['French All-Butter Croissants', 'Croissants', '4 pcs Box', 22.0, 26.0, '-15%', 'prod_sourdough.jpg'],
    ['Almond Frangipane Croissant', 'Croissants', '2 pcs Pack', 18.0, null, '', 'prod_sourdough.jpg'],
    ['Fresh Wholemeal Arabic Khubz', 'Arabic Bread', '6 Loaves', 5.0, null, '', 'prod_sourdough.jpg'],
    ['Sesame Seed New York Bagels', 'Bagels & Rolls', '4 pcs Bag', 16.0, 19.0, 'DEAL', 'prod_sourdough.jpg'],
    ['Brioche Burger Buns', 'Bagels & Rolls', '4 pcs Pack', 14.5, null, '', 'prod_sourdough.jpg'],
    ['Belgian Dark Choc Chip Muffins', 'Muffins & Cakes', '4 pcs Box', 19.0, 22.0, 'DEAL', 'prod_sourdough.jpg'],
    ['Cinnamon Brioche Swirl Roll', 'Muffins & Cakes', '2 pcs Box', 17.0, null, '', 'prod_sourdough.jpg'],
  ],
  'Fresh Chicken & Meat': [
    ['Halal Tender Chicken Breast Fillet', 'Chicken Breast', '500g Tray', 24.0, 28.0, '-14%', 'cat_meat.jpg'],
    ['Organic Free-Range Chicken Breast', 'Chicken Breast', '450g Pack', 29.0, null, '', 'cat_meat.jpg'],
    ['Fresh Whole Farm Chicken', 'Whole Chicken', '1.1 kg Bird', 21.0, 24.0, 'DEAL', 'cat_meat.jpg'],
    ['Australian Grass-Fed Ribeye Steak', 'Wagyu & Angus Beef', '300g Cut', 58.0, 68.0, '-15%', 'cat_meat.jpg'],
    ['Black Angus Beef Tenderloin', 'Wagyu & Angus Beef', '250g Cut', 64.0, null, '', 'cat_meat.jpg'],
    ['Lean Halal Minced Lamb', 'Minced Lamb', '500g Tray', 32.0, 36.0, 'DEAL', 'cat_meat.jpg'],
    ['Prime Australian Lamb Chops', 'Minced Lamb', '450g Tray', 48.0, null, '', 'cat_meat.jpg'],
    ['Shish Tawook Marinated Skewers', 'Marinated Grill', '500g Ready', 27.0, 31.0, '-13%', 'cat_meat.jpg'],
    ['Kofta Kebabs with Parsley & Spice', 'Marinated Grill', '500g Tray', 31.0, null, '', 'cat_meat.jpg'],
  ],
  'Breakfast Food': [
    ['Honey & Pecan Baked Granola', 'Granola & Oats', '450g Pouch', 24.0, 28.0, '-14%', 'cat_breakfast.jpg'],
    ['Organic Steel-Cut Rolled Oats', 'Granola & Oats', '500g Tin', 16.0, null, '', 'cat_breakfast.jpg'],
    ['Multigrain Honey Clusters Cereal', 'Cereals', '375g Box', 18.5, 22.0, 'DEAL', 'cat_breakfast.jpg'],
    ['Buttermilk Fluffy Pancake Mix', 'Pancake Mix', '400g Box', 15.0, null, '', 'cat_breakfast.jpg'],
    ['Yemeni Sidr Raw Mountain Honey', 'Raw Honey', '250g Glass Jar', 65.0, 75.0, '-13%', 'cat_breakfast.jpg'],
    ['Organic Wildflower Blossom Honey', 'Raw Honey', '350g Squeeze', 28.0, null, '', 'cat_breakfast.jpg'],
    ['Crunchy Roasted Peanut Butter', 'Nut Butters & Jam', '340g Jar', 19.0, 23.0, '-17%', 'cat_breakfast.jpg'],
    ['Creamy Roasted Almond Butter', 'Nut Butters & Jam', '250g Jar', 32.0, null, '', 'cat_breakfast.jpg'],
    ['French Strawberry Fruit Preserve', 'Nut Butters & Jam', '370g Jar', 17.5, null, '', 'cat_breakfast.jpg'],
  ],
  Delicatessen: [
    ['Honey-Roasted Smoked Turkey Breast', 'Smoked Turkey', '200g Sliced', 24.0, 28.0, '-14%', 'cat_deli.jpg'],
    ['Oak-Smoked Beef Pastrami Slices', 'Cold Cuts', '150g Pack', 26.0, null, '', 'cat_deli.jpg'],
    ['Kalamata & Green Stuffed Olives', 'Mediterranean Olives', '300g Deli Tub', 18.0, 21.0, 'DEAL', 'cat_deli.jpg'],
    ['Dutch Aged Gouda Cheese Slices', 'Artisan Gouda', '200g Pack', 22.0, null, '', 'cat_deli.jpg'],
    ['Truffle & Pine Nut Classic Hummus', 'Hummus & Dips', '250g Tub', 15.0, 18.0, '-17%', 'cat_deli.jpg'],
    ['Smoky Charred Baba Ganoush', 'Hummus & Dips', '250g Tub', 14.5, null, '', 'cat_deli.jpg'],
    ['Stuffed Vine Leaves (Warak Enab)', 'Mediterranean Olives', '8 pcs Tray', 16.0, null, '', 'cat_deli.jpg'],
    ['Italian Burrata in Fresh Whey', 'Artisan Gouda', '125g Ball', 29.0, 34.0, '-15%', 'cat_deli.jpg'],
    ['Halal Chicken Mortadella with Pistachio', 'Cold Cuts', '200g Sliced', 17.0, null, '', 'cat_deli.jpg'],
  ],
  'Organic & Special Diet': [
    ['Keto Almond Flour Tortilla Wraps', 'Keto Friendly', '6 Wraps Pack', 26.0, 30.0, '-13%', 'cat_organic.jpg'],
    ['MCT Coconut Oil Keto Creamer', 'Keto Friendly', '250ml Bottle', 38.0, null, '', 'cat_organic.jpg'],
    ['Gluten-Free Brown Rice Penne', 'Gluten-Free', '400g Box', 17.0, 20.0, 'DEAL', 'cat_organic.jpg'],
    ['Gluten-Free Oat & Chia Crackers', 'Gluten-Free', '150g Box', 15.5, null, '', 'cat_organic.jpg'],
    ['Beyond Plant-Based Burger Patties', 'Vegan & Plant-Based', '226g • 2 pcs', 34.0, 39.0, '-13%', 'cat_organic.jpg'],
    ['Organic Peruvian Chia & Flax Seeds', 'Superfoods', '300g Pouch', 21.0, null, '', 'cat_organic.jpg'],
    ['Organic Raw Cacao Nibs & Maca', 'Superfoods', '200g Pouch', 28.0, 33.0, 'DEAL', 'cat_organic.jpg'],
    ['Monk Fruit Zero-Calorie Sweetener', 'Zero Sugar', '200g Bag', 29.0, null, '', 'cat_organic.jpg'],
    ['Zero-Sugar Dark Chocolate Almond Bar', 'Zero Sugar', '85g Bar', 16.0, null, '', 'cat_organic.jpg'],
  ],
  'Frozen Food': [
    ['Wild Blueberries & Raspberries Mix', 'Frozen Berries', '400g Bag', 24.0, 28.0, '-14%', 'cat_frozen.jpg'],
    ['Frozen Organic Strawberries', 'Frozen Berries', '500g Bag', 21.0, null, '', 'cat_frozen.jpg'],
    ['Organic Sweet Garden Peas', 'Organic Peas & Corn', '450g Bag', 12.0, 14.5, 'DEAL', 'cat_frozen.jpg'],
    ['Organic Super-Sweet Corn Kernels', 'Organic Peas & Corn', '450g Bag', 12.5, null, '', 'cat_frozen.jpg'],
    ['Crispy Tempura Chicken Breast Nuggets', 'Chicken Nuggets', '500g Box', 23.0, 27.0, '-15%', 'cat_frozen.jpg'],
    ['Flaky Wholewheat Malabar Paratha', 'Paratha & Pastry', '5 pcs Pack', 9.5, null, '', 'cat_frozen.jpg'],
    ['All-Butter Puff Pastry Sheets', 'Paratha & Pastry', '400g Pack', 16.0, null, '', 'cat_frozen.jpg'],
    ['Skin-On Rosemary Steakhouse Fries', 'French Fries', '750g Bag', 17.0, 20.0, 'DEAL', 'cat_frozen.jpg'],
    ['Sweet Potato Crispy Waffle Fries', 'French Fries', '500g Bag', 19.5, null, '', 'cat_frozen.jpg'],
  ],
  Icecream: [
    ['Madagascan Vanilla Bean Gelato', 'Gelato Tubs', '473ml Pint', 28.0, 33.0, '-15%', 'cat_icecream.jpg'],
    ['Roasted Sicilian Pistachio Gelato', 'Gelato Tubs', '473ml Pint', 32.0, null, '', 'cat_icecream.jpg'],
    ['Belgian Chocolate Hazelnut Cones', 'Ice Cream Cones', '4 Cones Box', 24.0, 28.0, 'DEAL', 'cat_icecream.jpg'],
    ['Alphonso Mango Passionfruit Sorbet', 'Fruit Sorbet', '450ml Tub', 26.0, null, '', 'cat_icecream.jpg'],
    ['Raspberry & Rosewater Sorbet', 'Fruit Sorbet', '450ml Tub', 26.0, 30.0, '-13%', 'cat_icecream.jpg'],
    ['Japanese Matcha & Mango Mochi', 'Mochi Ice Cream', '6 Balls Box', 29.0, null, '', 'cat_icecream.jpg'],
    ['Salted Caramel Mochi Ice Cream', 'Mochi Ice Cream', '6 Balls Box', 29.0, 34.0, 'DEAL', 'cat_icecream.jpg'],
    ['Halo Top Salted Caramel Low-Cal Pint', 'Low-Calorie Pints', '473ml Pint', 27.0, null, '', 'cat_icecream.jpg'],
    ['Keto Peanut Butter Fudge Swirl Pint', 'Low-Calorie Pints', '473ml Pint', 31.0, null, '', 'cat_icecream.jpg'],
  ],
  'Coffee & Tea': [
    ['Qatari Blonde Roast Arabic Coffee with Cardamom', 'Arabic Coffee', '250g Tin', 34.0, 39.0, '-13%', 'cat_coffee.jpg'],
    ['Single-Origin Ethiopian Arabica Beans', 'Espresso Beans', '250g Whole Bean', 42.0, null, '', 'cat_coffee.jpg'],
    ['Colombian Medium Roast Ground Coffee', 'Espresso Beans', '250g Bag', 32.0, 37.0, 'DEAL', 'cat_coffee.jpg'],
    ['Specialty Aluminum Espresso Capsules', 'Nespresso Pods', '10 Pods Box', 24.0, null, '', 'cat_coffee.jpg'],
    ['Caramel & Vanilla Lungo Pods', 'Nespresso Pods', '10 Pods Box', 25.0, 29.0, '-14%', 'cat_coffee.jpg'],
    ['Ceremonial Grade Uji Matcha Powder', 'Matcha & Green Tea', '50g Tin', 48.0, null, '', 'cat_coffee.jpg'],
    ['Organic Jasmine Green Tea Pyramids', 'Matcha & Green Tea', '20 Bags', 19.0, null, '', 'cat_coffee.jpg'],
    ['Authentic Cardamom & Saffron Karak Chai', 'Karak Chai', '10 Sachets', 18.0, 21.0, 'DEAL', 'cat_coffee.jpg'],
    ['English Breakfast Loose Leaf Black Tea', 'Karak Chai', '125g Caddy', 22.0, null, '', 'cat_coffee.jpg'],
  ],
  Beverages: [
    ['Cold-Pressed Valencia Orange Juice', 'Fresh Juices', '1L Glass Bottle', 18.0, 21.0, '-14%', 'prod_orange_juice.jpg'],
    ['Green Detox Kale, Apple & Ginger Juice', 'Fresh Juices', '500ml Bottle', 16.5, null, '', 'prod_orange_juice.jpg'],
    ['Italian Blood Orange Sparkling Soda', 'Sparkling Soda', '4 x 330ml Cans', 22.0, 26.0, '-15%', 'prod_orange_juice.jpg'],
    ['Zero-Sugar Botanical Ginger Ale', 'Sparkling Soda', '6 x 250ml', 24.0, null, '', 'prod_orange_juice.jpg'],
    ['Natural Guarana & Matcha Energy Drink', 'Energy Drinks', '250ml Can', 11.0, 13.0, 'DEAL', 'prod_orange_juice.jpg'],
    ['Organic Ginger & Lemon Live Kombucha', 'Kombucha', '330ml Bottle', 17.0, null, '', 'prod_orange_juice.jpg'],
    ['Pomegranate & Hibiscus Kombucha', 'Kombucha', '330ml Bottle', 17.0, 20.0, 'DEAL', 'prod_orange_juice.jpg'],
    ['Cold Brew Oat Milk Latte Can', 'Iced Tea & Coffee', '250ml Can', 13.5, null, '', 'prod_orange_juice.jpg'],
    ['White Peach & Jasmine Brewed Iced Tea', 'Iced Tea & Coffee', '500ml Bottle', 9.5, null, '', 'prod_orange_juice.jpg'],
  ],
  'Water & Ice': [
    ['Evian Natural Alpine Mineral Water', 'Mineral Water', '6 x 1.5L Pack', 36.0, 42.0, '-14%', 'cat_water.jpg'],
    ['Rayyan Qatari Natural Spring Water', 'Mineral Water', '12 x 500ml Case', 11.0, null, '', 'cat_water.jpg'],
    ['San Pellegrino Sparkling Natural Water', 'Sparkling Water', '6 x 500ml Glass', 34.0, 39.0, '-13%', 'cat_water.jpg'],
    ['Perrier Lime Infused Sparkling Water', 'Sparkling Water', '4 x 330ml Cans', 22.0, null, '', 'cat_water.jpg'],
    ['5-Gallon Pure Water Jug Refill', 'Gallon Refills', '18.9L Jug', 12.0, 15.0, 'DEAL', 'cat_water.jpg'],
    ['Crystal Cocktail & Party Ice Cubes', 'Crushed Ice Bags', '2.5 kg Bag', 8.0, null, '', 'cat_water.jpg'],
    ['Crushed Mojito & Smoothie Ice', 'Crushed Ice Bags', '2 kg Bag', 8.5, null, '', 'cat_water.jpg'],
    ['pH 9.5 Ionized Alkaline Hydration Water', 'Alkaline Water', '1L Sport Bottle', 9.0, 11.0, 'DEAL', 'cat_water.jpg'],
    ['Electrolyte Boost Alkaline Water Pack', 'Alkaline Water', '6 x 500ml', 26.0, null, '', 'cat_water.jpg'],
  ],
  'Snacks & Candy': [
    ['Sea Salt & Black Truffle Kettle Chips', 'Potato Chips', '150g Bag', 14.5, 17.0, '-15%', 'cat_snacks.jpg'],
    ['Rosemary & Olive Oil Hand-Cooked Crisps', 'Potato Chips', '150g Bag', 13.5, null, '', 'cat_snacks.jpg'],
    ['70% Single-Origin Ecuador Dark Chocolate', 'Dark Chocolate', '100g Bar', 18.0, 21.0, 'DEAL', 'cat_snacks.jpg'],
    ['Sea Salt Caramel Dark Chocolate Squares', 'Dark Chocolate', '120g Pouch', 21.0, null, '', 'cat_snacks.jpg'],
    ['Roasted & Salted Deluxe Mixed Nuts', 'Mixed Nuts', '300g Reseal Tin', 29.0, 34.0, '-15%', 'cat_snacks.jpg'],
    ['Qatari Majdool Dates Stuffed with Almonds', 'Mixed Nuts', '250g Gift Box', 26.0, null, '', 'cat_snacks.jpg'],
    ['Sweet & Salty Kettle Corn Popcorn', 'Popcorn & Pretzels', '110g Bag', 11.0, 13.0, 'DEAL', 'cat_snacks.jpg'],
    ['Dark Chocolate Covered Pretzel Thins', 'Popcorn & Pretzels', '140g Pouch', 16.5, null, '', 'cat_snacks.jpg'],
    ['Organic Fruit Juice Berry Gummies', 'Gummies & Mints', '100g Bag', 12.0, null, '', 'cat_snacks.jpg'],
  ],
  'Cooking & Baking': [
    ['Cold-Pressed Greek Extra Virgin Olive Oil', 'Extra Virgin Olive Oil', '500ml Dark Tin', 42.0, 49.0, '-14%', 'cat_baking.jpg'],
    ['Organic Tuscan Infused Garlic Olive Oil', 'Extra Virgin Olive Oil', '250ml Bottle', 28.0, null, '', 'cat_baking.jpg'],
    ['Italian Type 00 Pizza & Pasta Flour', 'Organic Flour', '1 kg Bag', 14.0, 16.5, 'DEAL', 'cat_baking.jpg'],
    ['Organic Unbleached All-Purpose Flour', 'Organic Flour', '1 kg Bag', 13.5, null, '', 'cat_baking.jpg'],
    ['Aged Himalayan Royal Basmati Rice', 'Basmati Rice', '2 kg Canvas Bag', 29.0, 34.0, '-15%', 'cat_baking.jpg'],
    ['Organic Jasmine Fragrant White Rice', 'Basmati Rice', '1 kg Pack', 18.0, null, '', 'cat_baking.jpg'],
    ['Bronze-Die Artisanal Spaghetti Pasta', 'Pasta & Noodles', '500g Pack', 12.5, 15.0, 'DEAL', 'cat_baking.jpg'],
    ['Madagascan Pure Bourbon Vanilla Extract', 'Baking Vanilla', '60ml Bottle', 34.0, null, '', 'cat_baking.jpg'],
    ['Belgian 54% Dark Chocolate Baking Drops', 'Baking Vanilla', '250g Pouch', 24.0, null, '', 'cat_baking.jpg'],
  ],
  Condiments: [
    ['Habanero & Mango Craft Hot Sauce', 'Hot Sauce & Chili', '150ml Bottle', 19.0, 22.0, '-14%', 'cat_condiments.jpg'],
    ['Crispy Chili Oil with Roasted Garlic', 'Hot Sauce & Chili', '210g Jar', 22.0, null, '', 'cat_condiments.jpg'],
    ['Organic Vine-Ripened Tomato Ketchup', 'Organic Ketchup', '400g Squeeze', 14.5, 17.0, 'DEAL', 'cat_condiments.jpg'],
    ['Black Summer Truffle Gourmet Mayonnaise', 'Truffle Mayo', '220g Glass Jar', 24.0, 28.0, '-14%', 'cat_condiments.jpg'],
    ['Organic Free-Range Egg Classic Mayo', 'Truffle Mayo', '300g Jar', 17.0, null, '', 'cat_condiments.jpg'],
    ['French Wholegrain Dijon Mustard', 'Mustard & Relish', '210g Jar', 15.0, null, '', 'cat_condiments.jpg'],
    ['Sweet Dill Pickle Burger Relish', 'Mustard & Relish', '250g Jar', 14.0, 16.5, 'DEAL', 'cat_condiments.jpg'],
    ['Naturally Brewed Low-Sodium Soy Sauce', 'Soy & Teriyaki', '250ml Dispenser', 16.5, null, '', 'cat_condiments.jpg'],
    ['Japanese Sesame & Ginger Teriyaki Glaze', 'Soy & Teriyaki', '250ml Bottle', 18.5, null, '', 'cat_condiments.jpg'],
  ],
  'Canned & Jarred Food': [
    ['Wild Albacore Solid Tuna in Olive Oil', 'Wild Tuna', '3 x 120g Tins', 26.0, 30.0, '-13%', 'cat_canned.jpg'],
    ['Mediterranean Spicy Tuna Fillets', 'Wild Tuna', '120g Glass Jar', 18.0, null, '', 'cat_canned.jpg'],
    ['Organic Cooked Chickpeas (Garbanzo)', 'Chickpeas &Foul', '400g BPA-Free', 7.5, 9.0, 'DEAL', 'cat_canned.jpg'],
    ['Egyptian Fava Beans (Foul Medames)', 'Chickpeas &Foul', '400g Tin', 6.0, null, '', 'cat_canned.jpg'],
    ['Italian San Marzano Whole Peeled Tomatoes', 'San Marzano Tomatoes', '400g Tin', 13.5, 16.0, '-16%', 'cat_canned.jpg'],
    ['Sun-Dried Tomatoes in Herb Olive Oil', 'San Marzano Tomatoes', '280g Jar', 19.0, null, '', 'cat_canned.jpg'],
    ['Organic First-Press Thai Coconut Milk', 'Coconut Milk', '400ml Tin', 11.5, 13.5, 'DEAL', 'cat_canned.jpg'],
    ['Crunchy Baby Dill Gherkin Pickles', 'Pickles & Capers', '350g Jar', 14.0, null, '', 'cat_canned.jpg'],
    ['Mediterranean Non-Pareil Capers', 'Pickles & Capers', '100g Jar', 12.5, null, '', 'cat_canned.jpg'],
  ],
  Baby: [
    ['Organic Apple, Mango & Broccoli Puree', 'Organic Puree', '120g Squeeze', 9.5, 11.0, '-14%', 'cat_baby.jpg'],
    ['Organic Banana & Oat Breakfast Pouch', 'Organic Puree', '120g Squeeze', 9.5, null, '', 'cat_baby.jpg'],
    ['Hypoallergenic Bamboo Eco Diapers Size 4', 'Eco Diapers', '36 Count Pack', 64.0, 74.0, '-14%', 'cat_baby.jpg'],
    ['Overnight Ultra-Soft Pull-Up Pants Size 5', 'Eco Diapers', '30 Count Pack', 68.0, null, '', 'cat_baby.jpg'],
    ['99.9% Pure Water Sensitive Baby Wipes', 'Sensitive Wipes', '3 x 60 Wipes', 38.0, 44.0, 'DEAL', 'cat_baby.jpg'],
    ['Organic Goat Milk Stage 2 Infant Formula', 'Infant Formula', '800g Tin', 145.0, null, '', 'cat_baby.jpg'],
    ['Stage 3 Growing Up Organic Milk Formula', 'Infant Formula', '800g Tin', 138.0, 155.0, '-11%', 'cat_baby.jpg'],
    ['Calendula Soothing Baby Body Lotion', 'Baby Lotion', '200ml Tube', 36.0, null, '', 'cat_baby.jpg'],
    ['Tear-Free Chamomile Baby Wash & Shampoo', 'Baby Lotion', '250ml Pump', 34.0, null, '', 'cat_baby.jpg'],
  ],
  'Personal Care': [
    ['Eucalyptus & Sea Salt Botanical Body Wash', 'Body Wash', '500ml Pump', 32.0, 38.0, '-16%', 'cat_personal.jpg'],
    ['Shea Butter & Oat Moisturizing Shower Gel', 'Body Wash', '400ml Bottle', 24.0, null, '', 'cat_personal.jpg'],
    ['Argan Oil Repairing Sulfate-Free Shampoo', 'Shampoo & Hair', '400ml Bottle', 36.0, 42.0, '-14%', 'cat_personal.jpg'],
    ['Keratin Smooth Hydrating Hair Conditioner', 'Shampoo & Hair', '400ml Bottle', 36.0, null, '', 'cat_personal.jpg'],
    ['Whitening Mint & Charcoal Toothpaste', 'Oral Care', '100ml Tube', 18.0, 21.0, 'DEAL', 'cat_personal.jpg'],
    ['Soft Bamboo Bristle Toothbrush Duo', 'Oral Care', '2 Brushes Pack', 22.0, null, '', 'cat_personal.jpg'],
    ['Invisible Reef-Safe Mineral Sunscreen SPF50', 'Sunscreen SPF50', '50ml Face Fluid', 68.0, 78.0, '-13%', 'cat_personal.jpg'],
    ['Aloe Vera Cooling After-Sun Gel', 'Sunscreen SPF50', '200ml Bottle', 28.0, null, '', 'cat_personal.jpg'],
    ['Aluminum-Free Cedar & Bergamot Deodorant', 'Deodorant', '75g Stick', 34.0, null, '', 'cat_personal.jpg'],
  ],
  Pharmacy: [
    ['Vitamin C 1000mg + Zinc Effervescent Tabs', 'Vitamins & Zinc', '20 Tubes', 28.0, 33.0, '-15%', 'cat_pharmacy.jpg'],
    ['Vitamin D3 4000 IU Daily Softgels', 'Vitamins & Zinc', '60 Capsules', 45.0, null, '', 'cat_pharmacy.jpg'],
    ['Waterproof Family First Aid Plasters', 'First Aid Kit', '40 Assorted', 16.0, 19.0, 'DEAL', 'cat_pharmacy.jpg'],
    ['Antiseptic Wound Cleansing Spray', 'First Aid Kit', '100ml Spray', 24.0, null, '', 'cat_pharmacy.jpg'],
    ['Lemon & Berry Electrolyte Hydration Sachets', 'Hydration Salts', '12 Sachets Box', 32.0, 37.0, '-14%', 'cat_pharmacy.jpg'],
    ['Fast-Acting Cooling Migraine Gel Patches', 'Pain Relief', '6 Patches Box', 22.0, null, '', 'cat_pharmacy.jpg'],
    ['Arnica Muscle Rub Soothing Recovery Gel', 'Pain Relief', '100g Tube', 38.0, null, '', 'cat_pharmacy.jpg'],
    ['Manuka Honey & Propolis Throat Lozenges', 'Throat Lozenges', '16 Lozenges', 26.0, 30.0, 'DEAL', 'cat_pharmacy.jpg'],
    ['Menthol & Eucalyptus Nasal Vapour Stick', 'Throat Lozenges', '1 Inhaler', 14.0, null, '', 'cat_pharmacy.jpg'],
  ],
  'Household Essentials': [
    ['Ultra-Absorbent 3-Ply Kitchen Paper Towels', 'Paper Towels', '6 Mega Rolls', 28.0, 33.0, '-15%', 'cat_household.jpg'],
    ['Recycled Bamboo Kitchen Roll Duo', 'Paper Towels', '2 Double Rolls', 16.0, null, '', 'cat_household.jpg'],
    ['Lotion-Infused Soft Facial Tissue Boxes', 'Facial Tissues', '5 x 150 Sheets', 24.0, 28.0, 'DEAL', 'cat_household.jpg'],
    ['Heavy-Duty Drawstring Trash Bags 50L', 'Trash Bags', '30 Bags Roll', 19.0, null, '', 'cat_household.jpg'],
    ['Biodegradable Compostable Bin Liners', 'Trash Bags', '25 Bags Roll', 21.0, 25.0, '-16%', 'cat_household.jpg'],
    ['Oud & White Musk Linen Room Mist', 'Air Freshener', '250ml Trigger', 34.0, null, '', 'cat_household.jpg'],
    ['Natural Reed Diffuser Sandalwood & Amber', 'Air Freshener', '120ml Glass', 55.0, 65.0, '-15%', 'cat_household.jpg'],
    ['Hand-Poured Soy Wax Fig & Vetiver Candle', 'Scented Candles', '220g Jar • 45h', 68.0, null, '', 'cat_household.jpg'],
    ['French Lavender Relaxing Bedside Candle', 'Scented Candles', '180g Tin', 44.0, null, '', 'cat_household.jpg'],
  ],
  'Cleaning & Laundry': [
    ['Bio-Enzyme 3-in-1 Laundry Detergent Pods', 'Laundry Pods', '32 Capsules Tub', 46.0, 54.0, '-15%', 'cat_cleaning.jpg'],
    ['Sensitive Skin Plant-Based Liquid Detergent', 'Laundry Pods', '1.5L Bottle', 38.0, null, '', 'cat_cleaning.jpg'],
    ['Cotton Blossom Concentrated Fabric Softener', 'Fabric Softener', '1L Bottle', 22.0, 26.0, 'DEAL', 'cat_cleaning.jpg'],
    ['Lemon Verbena Eco Dishwashing Liquid', 'Dishwashing Liquid', '750ml Bottle', 18.0, null, '', 'cat_cleaning.jpg'],
    ['All-in-One Dishwasher Power Tablets', 'Dishwashing Liquid', '40 Tabs Pouch', 48.0, 56.0, '-14%', 'cat_cleaning.jpg'],
    ['Antibacterial Citrus Multi-Surface Spray', 'Surface Spray', '500ml Trigger', 16.5, null, '', 'cat_cleaning.jpg'],
    ['Streak-Free Vinegar Glass & Mirror Cleaner', 'Surface Spray', '500ml Trigger', 15.0, 18.0, 'DEAL', 'cat_cleaning.jpg'],
    ['Plush Microfiber Cleaning Cloth Multipack', 'Microfiber Cloths', '6 Color Cloths', 24.0, null, '', 'cat_cleaning.jpg'],
    ['Heavy-Duty Non-Scratch Cellulose Sponges', 'Microfiber Cloths', '4 Sponges Pack', 12.0, null, '', 'cat_cleaning.jpg'],
  ],
  'Kitchen Utensils': [
    ['German Stainless Steel 8" Chef Knife', 'Chef Knives', '20cm Blade', 85.0, 99.0, '-14%', 'cat_kitchen.jpg'],
    ['Serrated Bread & Tomato Utility Knife', 'Chef Knives', '15cm Blade', 48.0, null, '', 'cat_kitchen.jpg'],
    ['Organic Moso Bamboo Chopping Board with Groove', 'Bamboo Boards', '38 x 26 cm', 54.0, 64.0, '-16%', 'cat_kitchen.jpg'],
    ['Borosilicate Glass Meal Prep Containers', 'Glass Containers', '3 pcs Airtight', 68.0, null, '', 'cat_kitchen.jpg'],
    ['Heat-Resistant Silicone Spatula & Whisk Set', 'Silicone Spatulas', '4 Piece Set', 42.0, 49.0, 'DEAL', 'cat_kitchen.jpg'],
    ['Olive Wood Salad Servers & Cooking Spoon', 'Silicone Spatulas', '2 Piece Set', 38.0, null, '', 'cat_kitchen.jpg'],
    ['Double-Wall Borosilicate French Press Maker', 'French Press', '800ml • 6 Cups', 95.0, 110.0, '-14%', 'cat_kitchen.jpg'],
    ['Digital Precision Kitchen Food Scale', 'French Press', '5kg Max • USB', 58.0, null, '', 'cat_kitchen.jpg'],
    ['Stainless Steel Fine Mesh Strainer Trio', 'Silicone Spatulas', '3 Sizes Set', 34.0, null, '', 'cat_kitchen.jpg'],
  ],
  Disposables: [
    ['Unbleached Non-Stick Baking Parchment Paper', 'Baking Parchment', '15m Cutter Box', 16.0, 19.0, '-16%', 'cat_disposables.jpg'],
    ['Air Fryer Pre-Cut Parchment Liner Sheets', 'Baking Parchment', '100 Sheets', 22.0, null, '', 'cat_disposables.jpg'],
    ['Heavy-Duty Catering Grade Aluminum Foil', 'Aluminum Foil', '20m Roll', 21.0, 25.0, 'DEAL', 'cat_disposables.jpg'],
    ['BPA-Free Easy-Slide Kitchen Cling Wrap', 'Cling Wrap', '60m Roll', 17.5, null, '', 'cat_disposables.jpg'],
    ['Resealable Freezer & Sandwich Ziplock Bags', 'Cling Wrap', '40 Double-Zip', 18.0, 21.0, 'DEAL', 'cat_disposables.jpg'],
    ['Eco Biodegradable Palm & Bamboo Picnic Plates', 'Bamboo Plates', '20 Sturdy Plates', 24.0, null, '', 'cat_disposables.jpg'],
    ['Birchwood Disposable Cutlery Set (Fork/Knife)', 'Bamboo Plates', '24 Piece Pack', 15.0, null, '', 'cat_disposables.jpg'],
    ['Double-Wall Ripple Kraft Hot Coffee Cups', 'Paper Cups', '25 Cups + Lids', 26.0, 30.0, '-13%', 'cat_disposables.jpg'],
    ['Compostable Paper Smoothie Straws', 'Paper Cups', '50 Straws Box', 11.0, null, '', 'cat_disposables.jpg'],
  ],
  'Pet Care': [
    ['Atlantic Salmon & Sweet Potato Adult Cat Food', 'Salmon Cat Food', '1.5 kg Bag', 64.0, 74.0, '-14%', 'cat_pet.jpg'],
    ['Shredded Chicken & Tuna in Gravy Cat Pouches', 'Salmon Cat Food', '6 x 85g Multipack', 34.0, null, '', 'cat_pet.jpg'],
    ['Grain-Free Lamb & Rice Adult Dog Kibble', 'Grain-Free Dog Food', '2 kg Bag', 78.0, 89.0, '-12%', 'cat_pet.jpg'],
    ['Organic Beef & Pumpkin Wet Dog Food Tin', 'Grain-Free Dog Food', '400g Tin', 16.0, null, '', 'cat_pet.jpg'],
    ['Activated Charcoal Ultra-Clumping Cat Litter', 'Clumping Litter', '10L Bag', 48.0, 56.0, '-14%', 'cat_pet.jpg'],
    ['Natural Tofu Flushable Eco Cat Litter', 'Clumping Litter', '6L Vacuum Pack', 42.0, null, '', 'cat_pet.jpg'],
    ['Mint & Chlorophyll Canine Dental Chew Sticks', 'Dental Treats', '14 Sticks Pouch', 26.0, 30.0, 'DEAL', 'cat_pet.jpg'],
    ['Freeze-Dried Pure Salmon Cat Treat Cubes', 'Dental Treats', '50g Tub', 24.0, null, '', 'cat_pet.jpg'],
    ['Aloe & Oatmeal Hypoallergenic Pet Paw Wipes', 'Grooming Wipes', '80 Thick Wipes', 22.0, null, '', 'cat_pet.jpg'],
  ],
  Electronics: [
    ['Duracell Optimum AA Alkaline Batteries', 'AA / AAA Batteries', '8 Pack Blister', 29.0, 34.0, '-15%', 'cat_electronics.jpg'],
    ['Energizer Max AAA Long-Lasting Batteries', 'AA / AAA Batteries', '8 Pack Blister', 27.0, null, '', 'cat_electronics.jpg'],
    ['Braided 100W USB-C to USB-C Fast Charge Cable', 'USB-C Fast Cables', '2m Nylon Cord', 45.0, 54.0, '-17%', 'cat_electronics.jpg'],
    ['MFi Certified USB-C to Lightning iPhone Cable', 'USB-C Fast Cables', '1.5m White', 52.0, null, '', 'cat_electronics.jpg'],
    ['Ultra-Slim 10,000mAh MagSafe Wireless Power Bank', 'Power Banks', '20W PD Fast', 135.0, 159.0, '-15%', 'cat_electronics.jpg'],
    ['Compact 20W Dual-Port GaN Fast Wall Charger', 'Power Banks', 'UK 3-Pin Plug', 68.0, null, '', 'cat_electronics.jpg'],
    ['Wi-Fi Smart Energy Monitoring UK Socket Plug', 'Smart Plugs', 'Works w/ HomeKit', 55.0, 65.0, 'DEAL', 'cat_electronics.jpg'],
    ['Warm White Dimmable E27 LED Filament Bulbs', 'LED Bulbs', '2 Bulbs Box • 9W', 28.0, null, '', 'cat_electronics.jpg'],
    ['Rechargeable Motion-Sensor Under-Cabinet LED Bar', 'LED Bulbs', '30cm Magnetic', 49.0, null, '', 'cat_electronics.jpg'],
  ],
};

export function getCategoryProducts(catName: string): StorefrontItem[] {
  const rows = RAW_AISLE_CATALOG[catName] || RAW_AISLE_CATALOG['Fruits & Vegetables'];
  return rows.map((row, idx) => ({
    id: `${catName.replace(/[^a-zA-Z0-9]/g, '_').toLowerCase()}_${idx}`,
    name: row[0],
    sub: row[1],
    unit: row[2],
    price: row[3],
    oldPrice: row[4],
    badge: row[5],
    img: resolveStoreImage(row[6]),
    category: catName,
  }));
}

export const POPULAR_STOREFRONT_PRODUCTS: StorefrontItem[] = [
  {
    id: 'pop_1',
    name: 'Organic Hass Avocados',
    sub: 'Produce',
    unit: 'Bag of 4 • 650g',
    price: 22.0,
    oldPrice: 26.0,
    badge: '-15%',
    img: BANNER_PRODUCE_URL,
    category: 'Fruits & Vegetables',
  },
  {
    id: 'pop_2',
    name: 'Whole Organic Pasture Milk',
    sub: 'Dairy & Milk',
    unit: '1 Gallon • 3.78L',
    price: 24.0,
    oldPrice: null,
    badge: '',
    img: BANNER_DAIRY_URL,
    category: 'Milk',
  },
  {
    id: 'pop_3',
    name: 'Artisan Country Sourdough',
    sub: 'Bakery',
    unit: '1 Loaf • 700g',
    price: 24.0,
    oldPrice: 28.0,
    badge: 'BAKED TODAY',
    img: HERO_IMAGE_URL,
    category: 'Bakery',
  },
  {
    id: 'pop_4',
    name: 'Sweet Red Strawberries',
    sub: 'Produce',
    unit: '16 oz • 450g',
    price: 25.0,
    oldPrice: 29.0,
    badge: '-14%',
    img: BANNER_PRODUCE_URL,
    category: 'Fruits & Vegetables',
  },
  {
    id: 'pop_5',
    name: 'Pasture-Raised Brown Eggs',
    sub: 'Dairy & Eggs',
    unit: '12 Large Eggs',
    price: 23.0,
    oldPrice: null,
    badge: 'LOCAL',
    img: BANNER_DAIRY_URL,
    category: 'Dairy & Eggs',
  },
  {
    id: 'pop_6',
    name: 'Organic Cavendish Bananas',
    sub: 'Produce',
    unit: '1 Bunch • ~1.1kg',
    price: 9.0,
    oldPrice: null,
    badge: '',
    img: BANNER_PRODUCE_URL,
    category: 'Fruits & Vegetables',
  },
  {
    id: 'pop_7',
    name: 'Heirloom Vine Tomatoes',
    sub: 'Produce',
    unit: '500g Pack',
    price: 16.5,
    oldPrice: 19.0,
    badge: 'DEAL',
    img: BANNER_PRODUCE_URL,
    category: 'Fruits & Vegetables',
  },
  {
    id: 'pop_8',
    name: 'Cold-Pressed Orange Juice',
    sub: 'Drinks',
    unit: '1L Glass Bottle',
    price: 18.0,
    oldPrice: null,
    badge: '',
    img: BANNER_DAIRY_URL,
    category: 'Beverages',
  },
];

export interface SavedQnasAddress {
  id: string;
  label: string;
  icon: string;
  zone: string;
  street: string;
  building: string;
  unit: string;
  note: string;
  fullText: string;
}

export const INITIAL_QNAS_ADDRESSES: SavedQnasAddress[] = [
  {
    id: 'addr_1',
    label: 'Home Villa',
    icon: 'home',
    zone: '54',
    street: 'Street 380',
    building: 'Villa 24',
    unit: 'Main Gate',
    note: 'Ring bell at wooden side gate',
    fullText: 'فريج السودان - Fereej Al Soudan - 54, Doha',
  },
  {
    id: 'addr_2',
    label: 'Al Soudan Compound',
    icon: 'apartment',
    zone: '54',
    street: 'Street 412',
    building: 'Bldg 15',
    unit: 'Apt 3B',
    note: 'Leave with compound security desk',
    fullText: 'فريج السودان - Fereej Al Soudan - 54, Doha',
  },
];

export interface SavedPaymentCard {
  id: string;
  brand: string;
  last4: string;
  holder: string;
  expiry: string;
}
