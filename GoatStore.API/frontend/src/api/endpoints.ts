import { apiRequest } from './client';
import type { AuthResponse, UserRole, CreateOrderRequest, Product, ProductResponse, SaleResponse, Sale, SaleStatus } from './types';

export const login = (email: string, password: string) =>
  apiRequest<AuthResponse>('/auth/login', { method: 'POST', body: { email, password } });

export interface RegisterRequest {
  email: string;
  password: string;
  confirmPassword: string;
  role: UserRole;
  storeName: string;
  storePassword: string;
}

export const register = (request: RegisterRequest) =>
  apiRequest<AuthResponse>('/auth/register', { method: 'POST', body: request });

export interface ProductQuery {
  search?: string;
  status?: number;
}

export function getProducts(query: ProductQuery, signal?: AbortSignal) {
  const params = new URLSearchParams();
  if (query.search?.trim()) params.set('search', query.search.trim());
  if (query.status !== undefined) params.set('status', String(query.status));
  const suffix = params.size > 0 ? `?${params}` : '';
  return apiRequest<Product[]>(`/products${suffix}`, { signal });
}

export const getProduct = (id: string, signal?: AbortSignal) =>
  apiRequest<ProductResponse>(`/products/${encodeURIComponent(id)}`, { signal });

export function getSales(status: SaleStatus | undefined, signal?: AbortSignal) {
  const suffix = status === undefined ? '' : `?status=${status}`;
  return apiRequest<Sale[]>(`/sales${suffix}`, { signal });
}

export const getSale = (number: number, signal?: AbortSignal) =>
  apiRequest<SaleResponse>(`/sales/${number}`, { signal });

export const createOrder = (request: CreateOrderRequest, idempotencyKey: string) =>
  apiRequest<SaleResponse>('/sales', { method: 'POST', body: request, headers: { 'Idempotency-Key': idempotencyKey } });

export const changeOrderStatus = (number: number, status: SaleStatus, trackingNumber?: string) =>
  apiRequest<SaleResponse>(`/sales/${number}/status`, {
    method: 'POST',
    body: { status, trackingNumber: trackingNumber?.trim() || undefined }
  });
