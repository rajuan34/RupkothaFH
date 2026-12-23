export type Language = 'en' | 'bn';

export type AppView =
  | 'home'
  | 'catalog'
  | 'product'
  | 'checkout'
  | 'tracking'
  | 'account'
  | 'admin'
  | 'page';

export type CmsPageSlug =
  | 'about'
  | 'contact'
  | 'delivery-policy'
  | 'return-policy'
  | 'privacy-policy'
  | 'terms';

export type CategoryFilter = 'all' | 'women' | 'baby' | 'wishlist';
export type SortOption = 'featured' | 'newest' | 'price_asc' | 'price_desc';

export type OrderStatus =
  | 'Order Placed'
  | 'Order Confirmed'
  | 'Processing'
  | 'Packed'
  | 'Shipped'
  | 'Out for Delivery'
  | 'Delivered'
  | 'Cancelled'
  | 'Returned';

export type AdvancePaymentMethod = 'bKash' | 'Nagad' | 'BanglaQR';
export type PaymentMethod = 'COD' | AdvancePaymentMethod;
export type PaymentStatus = 'Pending' | 'Verified' | 'Failed';

export type CourierProvider = 'steadfast' | 'redx' | 'pathao';

export type StaffRole = 'super_admin' | 'admin' | 'moderator';

export type AdminPermission =
  | 'dashboard.view'
  | 'orders.manage'
  | 'orders.delete'
  | 'customers.view'
  | 'abandoned.manage'
  | 'products.manage'
  | 'inventory.manage'
  | 'categories.manage'
  | 'banners.manage'
  | 'coupons.manage'
  | 'couriers.manage'
  | 'finance.view'
  | 'finance.manage'
  | 'analytics.view'
  | 'cms.manage'
  | 'redirects.manage'
  | 'settings.manage'
  | 'integrations.manage'
  | 'staff.manage';

export const COD_ADVANCE_AMOUNT = 160;
export const ADMIN_EMAIL = 'rajuan.r34.gameing@gmail.com';

export const ORDER_FLOW_STATUSES: OrderStatus[] = [
  'Order Placed',
  'Order Confirmed',
  'Processing',
  'Packed',
  'Shipped',
  'Out for Delivery',
  'Delivered',
];

export const ALL_ORDER_STATUSES: OrderStatus[] = [
  ...ORDER_FLOW_STATUSES,
  'Cancelled',
  'Returned',
];

export const WOMEN_SUBCATEGORIES = [
  'Three-Piece Collections',
  'Kurti and Kurtis',
  'Sarees',
  'Party Wear',
] as const;

export const BABY_SUBCATEGORIES = [
  'Baby Girls Clothing',
  'Baby Boys Clothing',
] as const;

export const BANGLADESH_DISTRICTS = [
  'Dhaka',
  'Chattogram',
  'Sylhet',
  'Rajshahi',
  'Khulna',
  'Barishal',
  'Rangpur',
  'Mymensingh',
  'Cumilla',
  'Narayanganj',
  'Gazipur',
  "Cox's Bazar",
  'Jashore',
  'Bogura',
  'Tangail',
  'Faridpur',
  'Noakhali',
  'Feni',
  'Dinajpur',
  'Kushtia',
  'Pabna',
  'Brahmanbaria',
] as const;

export interface Product {
  id: string;
  name: string;
  nameBn?: string;
  description: string;
  descriptionBn?: string;
  category: 'women' | 'baby';
  subcategory: string;
  regularPrice: number;
  discountPrice?: number;
  costPrice?: number;
  lowStockThreshold?: number;
  sku: string;
  colors: string[];
  sizes: string[];
  variantStock: Record<string, number>;
  fabric: string;
  material: string;
  careInstructions: string;
  images: string[];
  isFeatured?: boolean;
  isNewArrival?: boolean;
  isBestSeller?: boolean;
  published: boolean;
  createdAt: string;
}

export interface CartItem {
  cartId: string;
  productId: string;
  name: string;
  nameBn?: string;
  price: number;
  image: string;
  selectedColor: string;
  selectedSize: string;
  quantity: number;
  maxStock: number;
}

export interface OrderItem {
  productId: string;
  name: string;
  sku?: string;
  price: number;
  costPrice?: number;
  color: string;
  size: string;
  quantity: number;
  image: string;
}

export interface StatusHistoryEntry {
  status: string;
  timestamp: string;
  note?: string;
  actor?: string;
}

export interface Order {
  id: string;
  userId?: string;
  customerName: string;
  phone: string;
  altPhone?: string;
  district: string;
  upazila?: string;
  address: string;
  orderNotes?: string;
  internalNotes?: string;
  items: OrderItem[];
  subtotal: number;
  deliveryFee: number;
  discount: number;
  couponCode?: string;
  total: number;
  courierCost?: number;
  refundAmount?: number;
  paymentMethod: PaymentMethod;
  advanceMethod?: AdvancePaymentMethod;
  advancePaid?: number;
  dueOnDelivery?: number;
  nonRefundableAdvanceAccepted?: boolean;
  paymentTrxId?: string;
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  courier?: string;
  trackingNumber?: string;
  courierConsignmentId?: string;
  courierStatus?: string;
  stockDeducted?: boolean;
  createdAt: string;
  updatedAt?: string;
  statusHistory: StatusHistoryEntry[];
}

export interface TrashedOrder {
  id: string;
  order: Order;
  trashedAt: string;
  trashedBy: string;
}

export interface OrderTracking {
  id: string;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  courier?: string;
  trackingNumber?: string;
  itemCount: number;
  total: number;
  updatedAt: string;
  statusHistory: StatusHistoryEntry[];
}

export interface UserProfile {
  uid: string;
  email: string;
  name: string;
  phone?: string;
  addresses?: {
    id: string;
    title: string;
    district: string;
    address: string;
  }[];
  wishlist?: string[];
  createdAt?: string;
}

export interface Coupon {
  id: string;
  code: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  minOrderValue: number;
  expiryDate: string;
  usageLimit: number;
  usedCount: number;
  active: boolean;
}

export interface WebsiteSettings {
  storeName?: string;
  logoUrl?: string;
  storeAddress?: string;
  storeAddressBn?: string;
  currency?: string;
  timezone?: string;
  defaultCourier?: CourierProvider | '';
  extraDeliveryFee?: number;
  orderPrefix?: string;
  heroTitle: string;
  heroTitleBn?: string;
  heroSubtitle: string;
  heroSubtitleBn?: string;
  heroImage: string;
  aboutUs: string;
  aboutUsBn?: string;
  returnPolicy: string;
  returnPolicyBn?: string;
  deliveryInfo: string;
  deliveryInfoBn?: string;
  privacyPolicy?: string;
  privacyPolicyBn?: string;
  termsConditions?: string;
  termsConditionsBn?: string;
  contactInfo?: string;
  contactInfoBn?: string;
  footerTagline?: string;
  footerTaglineBn?: string;
  promoBarText?: string;
  promoBarTextBn?: string;
  promoBarEnabled?: boolean;
  freeDeliveryThreshold: number;
  dhakaDeliveryFee: number;
  outsideDhakaDeliveryFee: number;
  merchantPhone: string;
  supportEmail: string;
  ga4MeasurementId?: string;
  metaPixelId?: string;
}

export interface ManagedCategory {
  id: string;
  name: string;
  nameBn?: string;
  slug: string;
  imageUrl?: string;
  bannerUrl?: string;
  description?: string;
  descriptionBn?: string;
  displayOrder: number;
  enabled: boolean;
  createdAt?: string;
}

export interface Banner {
  id: string;
  title: string;
  titleBn?: string;
  subtitle?: string;
  subtitleBn?: string;
  imageUrl: string;
  linkUrl?: string;
  ctaLabel?: string;
  ctaLabelBn?: string;
  displayOrder: number;
  active: boolean;
  createdAt?: string;
}

export type AbandonedStatus = 'new' | 'contacted' | 'recovered' | 'dismissed';

export interface AbandonedCheckout {
  id: string;
  customerName: string;
  phone: string;
  district: string;
  address: string;
  items: CartItem[];
  subtotal: number;
  progressStep: string;
  status: AbandonedStatus;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type ExpenseCategory = 'product_purchase' | 'courier' | 'packaging' | 'marketing' | 'other';

export interface ExpenseEntry {
  id: string;
  category: ExpenseCategory;
  amount: number;
  description: string;
  expenseDate: string;
  createdBy?: string;
  createdAt?: string;
}

export type IncomeCategory = 'other' | 'adjustment' | 'wholesale';

export interface IncomeEntry {
  id: string;
  category: IncomeCategory;
  amount: number;
  description: string;
  entryDate: string;
  createdBy?: string;
  createdAt?: string;
}

export interface SearchLogEntry {
  id: string;
  keyword: string;
  normalizedKeyword: string;
  resultCount: number;
  matchedProductIds: string[];
  createdAt: string;
}

export interface UrlRedirect {
  id: string;
  sourcePath: string;
  destinationUrl: string;
  statusCode: 301 | 302;
  active: boolean;
  hitCount: number;
  createdAt?: string;
}

export interface CourierShipment {
  id: string;
  orderId: string;
  provider: CourierProvider;
  consignmentId?: string;
  trackingCode?: string;
  status: string;
  codAmount: number;
  deliveryCharge: number;
  responseSummary?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface InventoryMovement {
  id: string;
  productId: string;
  variantKey: string;
  delta: number;
  previousQty?: number;
  newQty?: number;
  reason: string;
  orderId?: string;
  createdBy?: string;
  createdAt: string;
}

export interface StaffUserPublic {
  id: string;
  username: string;
  displayName: string;
  email?: string;
  role: StaffRole;
  permissions: AdminPermission[];
  active: boolean;
  tokenVersion: number;
  lastLoginAt?: string;
  createdAt?: string;
}

export interface IntegrationStatus {
  supabaseAdmin: boolean;
  couriers: Record<CourierProvider, { configured: boolean; missingVars: string[] }>;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}

export interface AuthUser {
  uid: string;
  email: string | null;
  displayName?: string | null;
  emailVerified: boolean;
}
