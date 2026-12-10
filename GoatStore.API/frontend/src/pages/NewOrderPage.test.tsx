import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { mockFetch, renderAt, sampleProduct, sampleSale, sentBody, signIn } from '../test/helpers';

function openWithProduct(extra: Record<string, unknown> = {}) {
  signIn();
  const fetchMock = mockFetch({
    'GET /api/v1/products/p1': { body: { isSuccess: true, message: '', product: sampleProduct() } },
    'POST /api/v1/sales': { status: 201, body: { isSuccess: true, message: '', sale: sampleSale() } },
    'POST /api/v1/sales/7/status': { body: { isSuccess: true, message: '', sale: sampleSale({ status: 3 }) } },
    'GET /api/v1/sales/7': { body: { isSuccess: true, message: '', sale: sampleSale() } },
    ...extra
  });
  renderAt('/orders/new?product=p1');
  return fetchMock;
}

async function submitWithProduct() {
  await screen.findByText('Куртка Carhartt');
  fireEvent.click(screen.getByRole('button', { name: 'Створити замовлення' }));
}

describe('NewOrderPage', () => {
  it('NoItems_ShowsError', () => {
    signIn();
    mockFetch({});
    renderAt('/orders/new');

    fireEvent.click(screen.getByRole('button', { name: 'Створити замовлення' }));

    expect(screen.getByRole('alert').textContent).toBe('Додайте хоча б одну річ.');
  });

  it('PreselectedProduct_SendsProductId', async () => {
    const fetchMock = openWithProduct();

    await submitWithProduct();
    await screen.findByRole('heading', { name: 'Замовлення №7' });

    expect(sentBody(fetchMock, 'POST /api/v1/sales').items).toEqual([{ productId: 'p1', quantity: 1 }]);
  });

  it('Defaults_OlxWithCashOnDelivery', async () => {
    const fetchMock = openWithProduct();

    await submitWithProduct();
    await screen.findByRole('heading', { name: 'Замовлення №7' });

    expect([sentBody(fetchMock, 'POST /api/v1/sales').channel, sentBody(fetchMock, 'POST /api/v1/sales').paymentMethod]).toEqual([1, 2]);
  });

  it('CustomerName_SentTrimmed', async () => {
    const fetchMock = openWithProduct();
    fireEvent.change(screen.getByLabelText('Покупець'), { target: { value: '  Олена  ' } });

    await submitWithProduct();
    await screen.findByRole('heading', { name: 'Замовлення №7' });

    expect(sentBody(fetchMock, 'POST /api/v1/sales').customerName).toBe('Олена');
  });

  it('DiscountAboveTotal_ShowsError', async () => {
    openWithProduct();
    fireEvent.change(screen.getByLabelText('Знижка, грн'), { target: { value: '9999' } });

    await submitWithProduct();

    expect(screen.getByRole('alert').textContent).toBe('Знижка має бути від 0 до суми замовлення.');
  });

  it('AlreadyReceived_MovesToReceived', async () => {
    const fetchMock = openWithProduct();
    fireEvent.click(screen.getByLabelText('Покупець уже отримав і оплатив'));

    await submitWithProduct();
    await screen.findByRole('heading', { name: 'Замовлення №7' });

    expect(sentBody(fetchMock, 'POST /api/v1/sales/7/status')).toEqual({ status: 3 });
  });

  it('ServerConflict_ShowsMessage', async () => {
    openWithProduct({ 'POST /api/v1/sales': { status: 409, body: { isSuccess: false, message: 'Товар «Куртка» уже продано або заброньовано.' } } });

    await submitWithProduct();

    expect((await screen.findByRole('alert')).textContent).toBe('Товар «Куртка» уже продано або заброньовано.');
  });

  it('Search_AddsFoundProduct', async () => {
    signIn();
    mockFetch({ 'GET /api/v1/products?search=carh&status=0': { body: [sampleProduct()] } });
    renderAt('/orders/new');

    fireEvent.change(screen.getByLabelText('Річ зі складу'), { target: { value: 'carh' } });
    fireEvent.click(await screen.findByRole('button', { name: /Куртка Carhartt/ }, { timeout: 2000 }));

    await vi.waitFor(() => expect(screen.getByRole('button', { name: 'Прибрати Куртка Carhartt' })).toBeDefined());
  });
});
