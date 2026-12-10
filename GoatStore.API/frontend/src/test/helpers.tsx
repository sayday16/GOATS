import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { vi } from 'vitest';
import { AppRoutes } from '../App';
import { UserRole, type Product, type Sale } from '../api/types';
import { saveSession } from '../auth/session';

export interface FakeResponse {
  status?: number;
  body: unknown;
}

export type FakeRoutes = Record<string, FakeResponse | ((init: RequestInit) => FakeResponse)>;

export function mockFetch(routes: FakeRoutes) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = String(input);
    const key = `${init.method ?? 'GET'} ${url}`;
    const route = routes[key];
    if (!route) return new Response(JSON.stringify({ message: `Немає фейку для ${key}` }), { status: 404 });
    const response = typeof route === 'function' ? route(init) : route;
    return new Response(JSON.stringify(response.body), { status: response.status ?? 200 });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

export function signIn(role: UserRole = UserRole.Admin) {
  saveSession({
    token: 'test-token',
    expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    email: 'owner@goat.store',
    role,
    storeName: 'Test Store'
  });
}

export function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>
  );
}

export function sentBody(fetchMock: ReturnType<typeof mockFetch>, key: string): Record<string, unknown> {
  const call = fetchMock.mock.calls.find(([input, init]) => `${init?.method ?? 'GET'} ${String(input)}` === key);
  return JSON.parse(String(call?.[1]?.body ?? '{}'));
}

export function sentHeaders(fetchMock: ReturnType<typeof mockFetch>, key: string): Record<string, string> {
  const call = fetchMock.mock.calls.find(([input, init]) => `${init?.method ?? 'GET'} ${String(input)}` === key);
  return (call?.[1]?.headers ?? {}) as Record<string, string>;
}

export const sampleProduct = (overrides: Partial<Product> = {}): Product => ({
  id: 'p1',
  title: 'Куртка Carhartt',
  brand: 'Carhartt',
  size: 'L',
  category: 'Куртки',
  condition: 1,
  sku: 'CH-01',
  purchasePrice: 800,
  salePrice: 2500,
  status: 0,
  isUnique: true,
  quantity: 1,
  reservedQuantity: 0,
  lowStockThreshold: 0,
  isLowStock: false,
  createdAt: '2026-12-01T10:00:00Z',
  version: 0,
  ...overrides
});

export const sampleSale = (overrides: Partial<Sale> = {}): Sale => ({
  id: 's1',
  number: 7,
  channel: 1,
  status: 0,
  paymentMethod: 2,
  subtotal: 2500,
  discount: 0,
  total: 2500,
  refundedTotal: 0,
  createdAt: '2026-12-10T10:00:00Z',
  customerName: 'Олена',
  customerPhone: '+380501112233',
  items: [{ id: 'i1', productId: 'p1', title: 'Куртка Carhartt', quantity: 1, returnedQuantity: 0, unitPrice: 2500 }],
  ...overrides
});
