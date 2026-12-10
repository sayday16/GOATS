import { describe, expect, it, vi } from 'vitest';
import { loadSession } from '../auth/session';
import { mockFetch, sentHeaders, signIn } from '../test/helpers';
import { apiRequest } from './client';
import { changeOrderStatus, createOrder, getSales } from './endpoints';

describe('apiRequest', () => {
  it('SignedIn_SendsBearerToken', async () => {
    signIn();
    const fetchMock = mockFetch({ 'GET /api/v1/products': { body: [] } });

    await apiRequest('/products');

    expect(sentHeaders(fetchMock, 'GET /api/v1/products').Authorization).toBe('Bearer test-token');
  });

  it('ErrorWithMessage_ThrowsServerMessage', async () => {
    mockFetch({ 'GET /api/v1/x': { status: 409, body: { isSuccess: false, message: 'Товар уже продано.' } } });

    await expect(apiRequest('/x')).rejects.toThrow('Товар уже продано.');
  });

  it('ErrorWithoutBody_ThrowsUkrainianFallback', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 503 })));

    await expect(apiRequest('/x')).rejects.toThrow('Сервер тимчасово недоступний. Спробуйте пізніше.');
  });

  it('NetworkFailure_ThrowsConnectionMessage', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));

    await expect(apiRequest('/x')).rejects.toThrow('Немає зв\'язку із сервером. Перевірте інтернет.');
  });

  it('Unauthorized_ClearsSession', async () => {
    signIn();
    mockFetch({ 'GET /api/v1/x': { status: 401, body: {} } });

    await apiRequest('/x').catch(() => undefined);

    expect(loadSession()).toBeNull();
  });
});

describe('endpoints', () => {
  it('createOrder_SendsIdempotencyKey', async () => {
    const fetchMock = mockFetch({ 'POST /api/v1/sales': { status: 201, body: { isSuccess: true, message: '' } } });

    await createOrder({ items: [], channel: 1, paymentMethod: 2, discount: 0 }, 'key-1');

    expect(sentHeaders(fetchMock, 'POST /api/v1/sales')['Idempotency-Key']).toBe('key-1');
  });

  it('getSales_WithStatus_PassesStatusQuery', async () => {
    const fetchMock = mockFetch({ 'GET /api/v1/sales?status=2': { body: [] } });

    await getSales(2);

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('changeOrderStatus_BlankTracking_OmitsTracking', async () => {
    const fetchMock = mockFetch({ 'POST /api/v1/sales/7/status': { body: { isSuccess: true, message: '' } } });

    await changeOrderStatus(7, 1, '   ');

    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ status: 1 });
  });
});
