import { Product, Coupon, WebsiteSettings } from '../types';

export const HERO_CAMPAIGN_IMAGE = '/src/assets/images/hero_rupkotha_campaign_1797680672496.jpg';

export const INITIAL_PRODUCTS: Product[] = [
  {
    id: 'prod-jamdani-ivory',
    name: 'Dhakai Jamdani Muslin Saree',
    nameBn: 'ঢাকাই জামদানি মসলিন শাড়ি',
    description:
      'Handwoven fine cotton muslin saree featuring traditional geometric and floral zari motifs across the body and pallu. Breathable and luminous for weddings, Eid, and cultural evenings.',
    descriptionBn:
      'সূক্ষ্ম সুতি মসলিনে হাতে বোনা ঐতিহ্যবাহী জ্যামিতিক ও ফ্লোরাল জরি নকশার ঢাকাই জামদানি শাড়ি। বিয়ে, ঈদ ও উৎসবের সন্ধ্যার জন্য হালকা ও আভিজাত্যময়।',
    category: 'women',
    subcategory: 'Sarees',
    regularPrice: 7500,
    discountPrice: 6500,
    sku: 'RK-SR-001',
    colors: ['Ivory & Gold', 'Crimson', 'Blush Pink'],
    sizes: ['Free Size'],
    variantStock: {
      'Ivory & Gold-Free Size': 8,
      'Crimson-Free Size': 4,
      'Blush Pink-Free Size': 3,
    },
    fabric: 'Fine Cotton Muslin with Zari',
    material: 'Cotton Muslin & Zari',
    careInstructions: 'Dry clean recommended. Store folded in soft muslin cloth.',
    images: ['/src/assets/images/prod_dhakai_jamdani_1797680672588.jpg'],
    isFeatured: true,
    isNewArrival: true,
    isBestSeller: true,
    published: true,
    createdAt: '2026-12-01T10:00:00.000Z',
  },
  {
    id: 'prod-crimson-3pc',
    name: 'Royal Crimson Embroidered Three-Piece',
    nameBn: 'রয়্যাল ক্রিমসন এমব্রয়ডারি থ্রি-পিস',
    description:
      'Deep crimson georgette salwar kameez detailed with antique gold zari and resham embroidery along the neckline and hem. Finished with shantoon trousers and a sheer chiffon dupatta.',
    descriptionBn:
      'গলা ও দামানে অ্যান্টিক গোল্ড জরি ও রেশমের সূক্ষ্ম কাজ করা গভীর ক্রিমসন জর্জেট থ্রি-পিস। সঙ্গে শ্যান্টুন পায়জামা ও শিফন দোপাট্টা।',
    category: 'women',
    subcategory: 'Three-Piece Collections',
    regularPrice: 4850,
    discountPrice: 4200,
    sku: 'RK-3PC-002',
    colors: ['Crimson Red', 'Royal Navy', 'Emerald'],
    sizes: ['S', 'M', 'L', 'XL', 'XXL'],
    variantStock: {
      'Crimson Red-S': 4,
      'Crimson Red-M': 10,
      'Crimson Red-L': 12,
      'Crimson Red-XL': 6,
      'Crimson Red-XXL': 2,
      'Royal Navy-M': 5,
      'Royal Navy-L': 8,
      'Emerald-L': 4,
    },
    fabric: 'Pure Georgette with Shantoon Lining',
    material: 'Georgette & Chiffon',
    careInstructions: 'Dry clean only. Cool iron on reverse side.',
    images: ['/src/assets/images/prod_crimson_threepiece_1797680672315.jpg'],
    isFeatured: true,
    isNewArrival: true,
    isBestSeller: true,
    published: true,
    createdAt: '2026-12-03T10:00:00.000Z',
  },
  {
    id: 'prod-mustard-kurti',
    name: 'Mustard Ochre Hand-Block Cotton Kurti',
    nameBn: 'সরিষা হলুদ হ্যান্ড-ব্লক কটন কুর্তি',
    description:
      'Breathable cambric cotton kurti adorned with delicate hand-block botanical prints in ivory and deep ink. Tailored for relaxed everyday comfort and warm Dhaka afternoons.',
    descriptionBn:
      'আইভরি ও ডিপ ইঙ্ক রঙে হ্যান্ড-ব্লক ফুলের নকশা করা আরামদায়ক ক্যামব্রিক কটন কুর্তি। প্রতিদিনের ব্যবহার ও গরমের দিনের জন্য আদর্শ।',
    category: 'women',
    subcategory: 'Kurti and Kurtis',
    regularPrice: 1850,
    discountPrice: 1550,
    sku: 'RK-KRT-003',
    colors: ['Mustard Ochre', 'Teal', 'Off-White'],
    sizes: ['S', 'M', 'L', 'XL', 'XXL'],
    variantStock: {
      'Mustard Ochre-S': 8,
      'Mustard Ochre-M': 18,
      'Mustard Ochre-L': 20,
      'Mustard Ochre-XL': 11,
      'Mustard Ochre-XXL': 3,
      'Teal-M': 9,
      'Off-White-L': 10,
    },
    fabric: '100% Cambric Cotton',
    material: 'Pure Cotton',
    careInstructions: 'Hand wash separately in cold water with mild detergent.',
    images: ['/src/assets/images/prod_mustard_kurti_1797680672371.jpg'],
    isFeatured: true,
    isNewArrival: false,
    isBestSeller: true,
    published: true,
    createdAt: '2026-12-05T10:00:00.000Z',
  },
  {
    id: 'prod-baby-frock',
    name: 'Peach Velvet & Tulle Festive Frock',
    nameBn: 'পিচ ভেলভেট ও টিউল বেবি ফ্রক',
    description:
      'Soft velvet bodice paired with a multi-layer airy tulle skirt and satin ribbon sash. Fully lined with breathable cotton so little ones stay comfortable throughout celebrations.',
    descriptionBn:
      'নরম ভেলভেট বডিস ও বহু-স্তরের হালকা টিউল স্কার্টের সাথে স্যাটিন বো স্যাশ। ভেতরে আরামদায়ক সুতি লাইনিং থাকায় শিশুর জন্য সম্পূর্ণ স্বস্তিদায়ক।',
    category: 'baby',
    subcategory: 'Baby Girls Clothing',
    regularPrice: 1650,
    discountPrice: 1390,
    sku: 'RK-BBG-004',
    colors: ['Peach Blush', 'Ivory', 'Mint'],
    sizes: ['0–3 Months', '3–6 Months', '6–12 Months', '12–18 Months', '2–3 Years'],
    variantStock: {
      'Peach Blush-0–3 Months': 5,
      'Peach Blush-3–6 Months': 9,
      'Peach Blush-6–12 Months': 10,
      'Peach Blush-12–18 Months': 6,
      'Peach Blush-2–3 Years': 4,
      'Ivory-6–12 Months': 5,
      'Mint-12–18 Months': 3,
    },
    fabric: 'Cotton Lining with Velvet & Soft Tulle',
    material: 'Cotton, Velvet & Net',
    careInstructions: 'Gentle hand wash in lukewarm water. Line dry in shade.',
    images: ['/src/assets/images/prod_baby_frock_1797680672728.jpg'],
    isFeatured: true,
    isNewArrival: true,
    isBestSeller: true,
    published: true,
    createdAt: '2026-12-08T10:00:00.000Z',
  },
  {
    id: 'prod-baby-panjabi',
    name: 'Organic Cotton Baby Panjabi Set',
    nameBn: 'অর্গানিক কটন বেবি পাঞ্জাবি সেট',
    description:
      'Traditional ivory slub cotton Panjabi with tonal thread embroidery along the mandarin collar, paired with soft elasticated pajama trousers. Made for Eid mornings and family gatherings.',
    descriptionBn:
      'ম্যান্ডারিন কলারে সূক্ষ্ম সুতার কাজের অফ-হোয়াইট স্লাব কটন পাঞ্জাবি ও নরম ইলাস্টিক পায়জামা সেট। ঈদ ও পারিবারিক অনুষ্ঠানের জন্য পরিপাটি ও আরামদায়ক।',
    category: 'baby',
    subcategory: 'Baby Boys Clothing',
    regularPrice: 1450,
    discountPrice: 1250,
    sku: 'RK-BBB-005',
    colors: ['Ivory', 'Navy', 'Maroon'],
    sizes: ['6–12 Months', '12–18 Months', '18–24 Months', '2–3 Years', '3–4 Years'],
    variantStock: {
      'Ivory-6–12 Months': 6,
      'Ivory-12–18 Months': 12,
      'Ivory-18–24 Months': 9,
      'Ivory-2–3 Years': 10,
      'Ivory-3–4 Years': 4,
      'Navy-18–24 Months': 5,
      'Maroon-2–3 Years': 3,
    },
    fabric: '100% Organic Slub Cotton',
    material: 'Organic Cotton',
    careInstructions: 'Machine wash cold on gentle cycle. Warm iron.',
    images: ['/src/assets/images/prod_baby_panjabi_1797680674697.jpg'],
    isFeatured: true,
    isNewArrival: true,
    isBestSeller: false,
    published: true,
    createdAt: '2026-12-10T10:00:00.000Z',
  },
];

export const INITIAL_COUPONS: Coupon[] = [
  {
    id: 'coup-rupkotha10',
    code: 'RUPKOTHA10',
    discountType: 'percentage',
    discountValue: 10,
    minOrderValue: 2000,
    expiryDate: '2027-12-31',
    usageLimit: 500,
    usedCount: 42,
    active: true,
  },
  {
    id: 'coup-eid500',
    code: 'EID500',
    discountType: 'fixed',
    discountValue: 500,
    minOrderValue: 5000,
    expiryDate: '2027-12-31',
    usageLimit: 200,
    usedCount: 15,
    active: true,
  },
];

export const INITIAL_SETTINGS: WebsiteSettings = {
  heroTitle: 'Heritage Craft, Tailored for Today',
  heroTitleBn: 'ঐতিহ্যের বুনন, আধুনিক রুচির ছোঁয়া',
  heroSubtitle:
    'Handwoven Dhakai Jamdani sarees, embroidered three-pieces, and gentle cotton babywear delivered across Bangladesh.',
  heroSubtitleBn:
    'হাতে বোনা ঢাকাই জামদানি শাড়ি, এমব্রয়ডারি থ্রি-পিস এবং শিশুদের নরম সুতির পোশাক—সরাসরি আপনার দোরগোড়ায়।',
  heroImage: HERO_CAMPAIGN_IMAGE,
  aboutUs:
    'Based at Ma Lokkhi Super Market, Trishal, Mymensingh, Rupkotha brings together traditional Bangladeshi weaving with calm, contemporary tailoring for women and little ones.',
  aboutUsBn:
    'মা লক্ষ্মী সুপার মার্কেট, ত্রিশাল, ময়মনসিংহে অবস্থিত রূপকথা ঐতিহ্যবাহী বাংলাদেশী তাঁত ও সূক্ষ্ম কারুকাজের সাথে আধুনিক নকশার মেলবন্ধনে তৈরি করে নারী ও শিশুদের পোশাক।',
  returnPolicy:
    'Unworn garments with original tags may be exchanged or returned within 7 days of delivery anywhere in Bangladesh.',
  returnPolicyBn:
    'পণ্য হাতে পাওয়ার ৭ দিনের মধ্যে অব্যবহৃত ও মূল ট্যাগসহ সারাদেশের যেকোনো জেলা থেকে সহজে এক্সচেঞ্জ বা রিটার্ন করা যাবে।',
  deliveryInfo:
    'Flat ৳160 nationwide delivery across all of Bangladesh (1–5 business days).',
  deliveryInfoBn:
    'ঢাকাসহ সারা বাংলাদেশে ডেলিভারি চার্জ ফ্ল্যাট ৳১৬০ (১–৫ কর্মদিবস)।',
  freeDeliveryThreshold: 0,
  dhakaDeliveryFee: 160,
  outsideDhakaDeliveryFee: 160,
  merchantPhone: '01795465214',
  supportEmail: 'support@rupkothafashion.com',
};

export const STORE_CONTACT_PHONE = '01961258862';
export const STORE_WHATSAPP_NUMBER = '01961258862';
