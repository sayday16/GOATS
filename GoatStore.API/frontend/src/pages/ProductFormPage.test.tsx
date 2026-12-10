import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { UserRole } from '../api/types';
import { mockFetch, renderAt, sampleProduct, sentBody, signIn } from '../test/helpers';

const filters = { 'GET /api/v1/products/filters': { body: { categories: ['Куртки'], brands: ['Carhartt'] } } };
const created = sampleProduct({ id: 'new1', title: 'Худі Chase' });

function openNew(extra = {}) {
  signIn();
  const fetchMock = mockFetch({
    ...filters,
    'POST /api/v1/products': { status: 201, body: { isSuccess: true, message: '', product: created } },
    'GET /api/v1/products/new1': { body: { isSuccess: true, message: '', product: created } },
    ...extra
  });
  renderAt('/stock/new');
  return fetchMock;
}

function fillRequired() {
  fireEvent.change(screen.getByLabelText('Назва'), { target: { value: '  Худі Chase ' } });
  fireEvent.change(screen.getByLabelText('Бренд'), { target: { value: 'Carhartt' } });
  fireEvent.change(screen.getByLabelText('Категорія'), { target: { value: 'Худі' } });
  fireEvent.change(screen.getByLabelText('Розмір'), { target: { value: 'L' } });
  fireEvent.change(screen.getByLabelText('Ціна продажу, грн'), { target: { value: '1 250,5' } });
}

const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Додати на склад' }));

describe('ProductFormPage new', () => {
  it('Valid_SendsTrimmedTitle', async () => {
    const fetchMock = openNew();
    fillRequired();

    submit();
    await screen.findByRole('heading', { name: 'Худі Chase' });

    expect(sentBody(fetchMock, 'POST /api/v1/products').title).toBe('Худі Chase');
  });

  it('PriceWithSpaceAndComma_ParsedAsNumber', async () => {
    const fetchMock = openNew();
    fillRequired();

    submit();
    await screen.findByRole('heading', { name: 'Худі Chase' });

    expect(sentBody(fetchMock, 'POST /api/v1/products').salePrice).toBe(1250.5);
  });

  it('Default_UsedUniqueSingleItem', async () => {
    const fetchMock = openNew();
    fillRequired();

    submit();
    await screen.findByRole('heading', { name: 'Худі Chase' });

    const body = sentBody(fetchMock, 'POST /api/v1/products');
    expect([body.condition, body.isUnique, body.quantity]).toEqual([1, true, 1]);
  });

  it('NotUnique_SendsQuantity', async () => {
    const fetchMock = openNew();
    fillRequired();
    fireEvent.click(screen.getByLabelText('Унікальна річ (один екземпляр)'));
    fireEvent.change(screen.getByLabelText('Кількість, шт.'), { target: { value: '5' } });

    submit();
    await screen.findByRole('heading', { name: 'Худі Chase' });

    expect(sentBody(fetchMock, 'POST /api/v1/products').quantity).toBe(5);
  });

  it('EmptyTitle_ShowsErrorWithoutRequest', () => {
    const fetchMock = openNew();

    submit();

    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false);
  });

  it('EmptySalePrice_ShowsError', () => {
    openNew();
    fillRequired();
    fireEvent.change(screen.getByLabelText('Ціна продажу, грн'), { target: { value: '' } });

    submit();

    expect(screen.getByRole('alert').textContent).toBe('Вкажіть ціну продажу.');
  });

  it('DuplicateSku_ShowsServerMessage', async () => {
    openNew({ 'POST /api/v1/products': { status: 409, body: { isSuccess: false, message: 'Товар з таким артикулом уже є.' } } });
    fillRequired();

    submit();

    expect((await screen.findByRole('alert')).textContent).toBe('Товар з таким артикулом уже є.');
  });

  it('BrandSuggestions_FromFilters', async () => {
    openNew();

    await vi.waitFor(() => expect(document.querySelector('#brand-options option')?.getAttribute('value')).toBe('Carhartt'));
  });

  it('Seller_RedirectedToStock', async () => {
    signIn(UserRole.Seller);
    mockFetch({ ...filters, 'GET /api/v1/products?status=0': { body: [] } });

    renderAt('/stock/new');

    expect(await screen.findByRole('heading', { name: 'Склад' })).toBeDefined();
  });
});

describe('ProductFormPage edit', () => {
  function openEdit(product = sampleProduct({ version: 3 }), extra = {}) {
    signIn();
    const fetchMock = mockFetch({
      ...filters,
      'GET /api/v1/products/p1': { body: { isSuccess: true, message: '', product } },
      'PUT /api/v1/products/p1': { body: { isSuccess: true, message: '', product } },
      ...extra
    });
    renderAt('/stock/p1/edit');
    return fetchMock;
  }

  it('Existing_FillsTitle', async () => {
    openEdit();

    expect(await screen.findByDisplayValue('Куртка Carhartt')).toBeDefined();
  });

  it('Save_SendsVersion', async () => {
    const fetchMock = openEdit();
    await screen.findByDisplayValue('Куртка Carhartt');

    fireEvent.click(screen.getByRole('button', { name: 'Зберегти зміни' }));
    await screen.findByRole('heading', { name: 'Куртка Carhartt' });

    expect(sentBody(fetchMock, 'PUT /api/v1/products/p1').version).toBe(3);
  });

  it('ChangedMeanwhile_ShowsServerMessage', async () => {
    openEdit(undefined, { 'PUT /api/v1/products/p1': { status: 409, body: { isSuccess: false, message: 'Товар щойно змінили. Оновіть дані.' } } });
    await screen.findByDisplayValue('Куртка Carhartt');

    fireEvent.click(screen.getByRole('button', { name: 'Зберегти зміни' }));

    expect((await screen.findByRole('alert')).textContent).toBe('Товар щойно змінили. Оновіть дані.');
  });

  it('SoldProduct_CannotBeEdited', async () => {
    openEdit(sampleProduct({ status: 1 }));

    expect(await screen.findByText('Проданий товар не можна змінювати.')).toBeDefined();
  });
});
