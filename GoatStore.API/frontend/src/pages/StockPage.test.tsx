import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { UserRole } from '../api/types';
import { mockFetch, renderAt, sampleProduct, signIn } from '../test/helpers';

describe('StockPage', () => {
  it('InStock_ShowsProducts', async () => {
    signIn();
    mockFetch({ 'GET /api/v1/products?status=0': { body: [sampleProduct()] } });

    renderAt('/stock');

    expect(await screen.findByText('Куртка Carhartt')).toBeDefined();
  });

  it('ReservedProduct_ShowsReservationBadge', async () => {
    signIn();
    mockFetch({ 'GET /api/v1/products?status=0': { body: [sampleProduct({ reservedQuantity: 1 })] } });

    renderAt('/stock');

    expect(await screen.findByText('бронь 1')).toBeDefined();
  });

  it('SoldTab_RequestsSoldProducts', async () => {
    signIn();
    const fetchMock = mockFetch({
      'GET /api/v1/products?status=0': { body: [] },
      'GET /api/v1/products?status=1': { body: [sampleProduct({ title: 'Продана річ', status: 1 })] }
    });
    renderAt('/stock');
    await screen.findByText('Нічого не знайдено.');

    fireEvent.click(screen.getByRole('button', { name: 'Продані' }));

    await screen.findByText('Продана річ');
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('status=1'))).toBe(true);
  });
});

describe('ProductPage', () => {
  it('Seller_DoesNotSeePurchasePrice', async () => {
    signIn(UserRole.Seller);
    mockFetch({ 'GET /api/v1/products/p1': { body: { isSuccess: true, message: '', product: sampleProduct() } } });

    renderAt('/stock/p1');
    await screen.findByText('Carhartt');

    expect(screen.queryByText('Закупівля')).toBeNull();
  });

  it('FreeProduct_LinksToNewOrder', async () => {
    signIn();
    mockFetch({ 'GET /api/v1/products/p1': { body: { isSuccess: true, message: '', product: sampleProduct() } } });

    renderAt('/stock/p1');

    expect((await screen.findByRole('link', { name: 'Продати' })).getAttribute('href')).toBe('/orders/new?product=p1');
  });

  it('FullyReserved_HidesSellButton', async () => {
    signIn();
    mockFetch({ 'GET /api/v1/products/p1': { body: { isSuccess: true, message: '', product: sampleProduct({ reservedQuantity: 1 }) } } });

    renderAt('/stock/p1');

    expect(await screen.findByText('Усе заброньовано під замовлення.')).toBeDefined();
  });
});
