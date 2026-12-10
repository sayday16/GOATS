import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { SaleStatus } from '../api/types';
import { mockFetch, renderAt, sampleSale, signIn } from '../test/helpers';

describe('OrdersPage', () => {
  it('Default_ShowsNewOrders', async () => {
    signIn();
    mockFetch({ 'GET /api/v1/sales?status=0': { body: [sampleSale()] } });

    renderAt('/orders');

    expect(await screen.findByText('№7 · Олена')).toBeDefined();
  });

  it('NoCustomer_ShowsOnlyNumber', async () => {
    signIn();
    mockFetch({ 'GET /api/v1/sales?status=0': { body: [sampleSale({ customerName: null })] } });

    renderAt('/orders');

    expect(await screen.findByText('№7')).toBeDefined();
  });

  it('AllTab_RequestsWithoutStatus', async () => {
    signIn();
    const fetchMock = mockFetch({ 'GET /api/v1/sales?status=0': { body: [] }, 'GET /api/v1/sales': { body: [] } });
    renderAt('/orders');
    await screen.findByText('Замовлень немає.');

    fireEvent.click(screen.getByRole('button', { name: 'Усі' }));

    await vi.waitFor(() => expect(fetchMock.mock.calls.some(([url]) => String(url) === '/api/v1/sales')).toBe(true));
  });
});

describe('OrderPage', () => {
  function openOrder(status: SaleStatus) {
    signIn();
    const fetchMock = mockFetch({
      'GET /api/v1/sales/7': { body: { isSuccess: true, message: '', sale: sampleSale({ status }) } },
      'POST /api/v1/sales/7/status': init => ({
        body: { isSuccess: true, message: 'Статус змінено.', sale: sampleSale({ status: JSON.parse(String(init.body)).status }) }
      })
    });
    renderAt('/orders/7');
    return fetchMock;
  }

  it('NewOrder_OffersCancel', async () => {
    openOrder(0);

    expect(await screen.findByRole('button', { name: 'Скасувати' })).toBeDefined();
  });

  it('ShippedOrder_DoesNotOfferCancel', async () => {
    openOrder(2);
    await screen.findByRole('button', { name: 'Відмова' });

    expect(screen.queryByRole('button', { name: 'Скасувати' })).toBeNull();
  });

  it('ReceivedOrder_HasNoActions', async () => {
    openOrder(3);
    await screen.findByRole('heading', { name: 'Замовлення №7' });

    expect(screen.queryByRole('button', { name: 'Отримано' })).toBeNull();
  });

  it('Confirm_SendsConfirmedStatus', async () => {
    const fetchMock = openOrder(0);

    fireEvent.click(await screen.findByRole('button', { name: 'Підтвердити' }));
    await screen.findByText('Статус змінено.');

    expect(JSON.parse(String(fetchMock.mock.calls.find(([url]) => String(url).endsWith('/status'))?.[1]?.body))).toEqual({ status: 1 });
  });

  it('Ship_SendsTrackingNumber', async () => {
    const fetchMock = openOrder(1);
    fireEvent.change(await screen.findByLabelText('Номер накладної'), { target: { value: '20450000000000' } });

    fireEvent.click(screen.getByRole('button', { name: 'Відправлено' }));
    await screen.findByText('Статус змінено.');

    expect(JSON.parse(String(fetchMock.mock.calls.find(([url]) => String(url).endsWith('/status'))?.[1]?.body)).trackingNumber).toBe('20450000000000');
  });

  it('CancelNotConfirmed_DoesNotSend', async () => {
    const fetchMock = openOrder(0);
    vi.spyOn(window, 'confirm').mockReturnValue(false);

    fireEvent.click(await screen.findByRole('button', { name: 'Скасувати' }));

    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/status'))).toBe(false);
  });
});
