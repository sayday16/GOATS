import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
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

describe('StockPage tags and actions', () => {
  it('UsedProduct_ShowsUsedTag', async () => {
    signIn();
    mockFetch({ 'GET /api/v1/products?status=0': { body: [sampleProduct()] } });

    renderAt('/stock');

    expect(await screen.findByText('Вживаний')).toBeDefined();
  });

  it('LowStock_ShowsLowTag', async () => {
    signIn();
    mockFetch({ 'GET /api/v1/products?status=0': { body: [sampleProduct({ isUnique: false, quantity: 1, lowStockThreshold: 2, isLowStock: true })] } });

    renderAt('/stock');

    expect(await screen.findByText('Мало')).toBeDefined();
  });

  it('Owner_SeesAddButton', async () => {
    signIn();
    mockFetch({ 'GET /api/v1/products?status=0': { body: [] } });

    renderAt('/stock');

    expect((await screen.findByRole('link', { name: '+ Річ' })).getAttribute('href')).toBe('/stock/new');
  });

  it('Seller_DoesNotSeeAddButton', async () => {
    signIn(UserRole.Seller);
    mockFetch({ 'GET /api/v1/products?status=0': { body: [] } });
    renderAt('/stock');
    await screen.findByText('Нічого не знайдено.');

    expect(screen.queryByRole('link', { name: '+ Річ' })).toBeNull();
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

  it('Owner_SeesEditLink', async () => {
    signIn();
    mockFetch({ 'GET /api/v1/products/p1': { body: { isSuccess: true, message: '', product: sampleProduct() } } });

    renderAt('/stock/p1');

    expect((await screen.findByRole('link', { name: 'Редагувати' })).getAttribute('href')).toBe('/stock/p1/edit');
  });

  it('Seller_DoesNotSeeDelete', async () => {
    signIn(UserRole.Seller);
    mockFetch({ 'GET /api/v1/products/p1': { body: { isSuccess: true, message: '', product: sampleProduct() } } });
    renderAt('/stock/p1');
    await screen.findByText('Carhartt');

    expect(screen.queryByRole('button', { name: 'Видалити' })).toBeNull();
  });

  it('DeleteConfirmed_ReturnsToStock', async () => {
    signIn();
    const fetchMock = mockFetch({
      'GET /api/v1/products/p1': { body: { isSuccess: true, message: '', product: sampleProduct() } },
      'DELETE /api/v1/products/p1': { body: { isSuccess: true, message: 'Товар видалено.' } },
      'GET /api/v1/products?status=0': { body: [] }
    });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    renderAt('/stock/p1');

    fireEvent.click(await screen.findByRole('button', { name: 'Видалити' }));
    await screen.findByRole('heading', { name: 'Склад' });

    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(true);
  });

  it('DeleteNotConfirmed_DoesNotSend', async () => {
    signIn();
    const fetchMock = mockFetch({ 'GET /api/v1/products/p1': { body: { isSuccess: true, message: '', product: sampleProduct() } } });
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    renderAt('/stock/p1');

    fireEvent.click(await screen.findByRole('button', { name: 'Видалити' }));

    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(false);
  });

  it('DeleteRejected_ShowsServerMessage', async () => {
    signIn();
    mockFetch({
      'GET /api/v1/products/p1': { body: { isSuccess: true, message: '', product: sampleProduct() } },
      'DELETE /api/v1/products/p1': { status: 409, body: { isSuccess: false, message: 'Товар є в чеках, його не можна видалити.' } }
    });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    renderAt('/stock/p1');

    fireEvent.click(await screen.findByRole('button', { name: 'Видалити' }));

    expect((await screen.findByRole('alert')).textContent).toBe('Товар є в чеках, його не можна видалити.');
  });
});
