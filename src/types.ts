export type Language = 'en' | 'bn';

export type AppView =
  | 'home'
  | 'catalog'
  | 'product'
  | 'checkout'
  | 'tracking'
  | 'account'
  | 'admin';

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
  price: number;
  color: string;
  size: string;
  quantity: number;
  image: string;
}

export interface StatusHistoryEntry {
  status: string;
  timestamp: string;
  note?: string;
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
  items: OrderItem[];
  subtotal: number;
  deliveryFee: number;
  discount: number;
  couponCode?: string;
  total: number;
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
  createdAt: string;
  statusHistory: StatusHistoryEntry[];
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
  freeDeliveryThreshold: number;
  dhakaDeliveryFee: number;
  outsideDhakaDeliveryFee: number;
  merchantPhone: string;
  supportEmail: string;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}
