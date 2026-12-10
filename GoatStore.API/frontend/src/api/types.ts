export const UserRole = { Admin: 0, Seller: 1 } as const;
export type UserRole = (typeof UserRole)[keyof typeof UserRole];

export const ProductStatus = { InStock: 0, Sold: 1 } as const;
export type ProductStatus = (typeof ProductStatus)[keyof typeof ProductStatus];

export const ProductCondition = { New: 0, Used: 1 } as const;
export type ProductCondition = (typeof ProductCondition)[keyof typeof ProductCondition];

export const PaymentMethod = { Card: 0, Cash: 1, CashOnDelivery: 2 } as const;
export type PaymentMethod = (typeof PaymentMethod)[keyof typeof PaymentMethod];

export const SaleChannel = { Store: 0, Olx: 1, Instagram: 2, Shafa: 3, Other: 4 } as const;
export type SaleChannel = (typeof SaleChannel)[keyof typeof SaleChannel];

export const SaleStatus = { New: 0, Confirmed: 1, Shipped: 2, Received: 3, Refused: 4, Cancelled: 5 } as const;
export type SaleStatus = (typeof SaleStatus)[keyof typeof SaleStatus];

export interface AuthResponse {
  isSuccess: boolean;
  message: string;
  email?: string | null;
  role?: UserRole | null;
  storeName?: string | null;
  accessToken?: string | null;
  accessTokenExpiresAt?: string | null;
}

export interface Product {
  id: string;
  title: string;
  brand: string;
  size: string;
  category: string;
  condition: ProductCondition;
  sku?: string | null;
  purchasePrice: number;
  salePrice: number;
  status: ProductStatus;
  isUnique: boolean;
  quantity: number;
  reservedQuantity: number;
  lowStockThreshold: number;
  isLowStock: boolean;
  createdAt: string;
  soldDate?: string | null;
  version: number;
}

export interface ProductResponse {
  isSuccess: boolean;
  message: string;
  product?: Product | null;
}

export interface SaleItem {
  id: string;
  productId: string;
  title: string;
  sku?: string | null;
  quantity: number;
  returnedQuantity: number;
  unitPrice: number;
}

export interface Sale {
  id: string;
  number: number;
  channel: SaleChannel;
  status: SaleStatus;
  paymentMethod: PaymentMethod;
  subtotal: number;
  discount: number;
  total: number;
  refundedTotal: number;
  createdAt: string;
  receivedAt?: string | null;
  customerName?: string | null;
  customerPhone?: string | null;
  trackingNumber?: string | null;
  items: SaleItem[];
}

export interface SaleResponse {
  isSuccess: boolean;
  message: string;
  sale?: Sale | null;
}

export interface CreateOrderRequest {
  items: { productId: string; quantity: number }[];
  channel: SaleChannel;
  paymentMethod: PaymentMethod;
  discount: number;
  customerName?: string;
  customerPhone?: string;
}

export interface SaveProductRequest {
  title: string;
  brand: string;
  size: string;
  category: string;
  condition: ProductCondition;
  sku?: string;
  purchasePrice: number;
  salePrice: number;
  isUnique: boolean;
  quantity: number;
  version?: number;
}

export interface ProductFilterOptions {
  categories: string[];
  brands: string[];
}
