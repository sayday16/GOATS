import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { loadSession } from '../auth/session';
import { mockFetch, renderAt, sentBody } from '../test/helpers';

interface Form {
  storeName?: string;
  storePassword?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
}

function fill(form: Form = {}) {
  const values = {
    storeName: 'Vintage Goat',
    storePassword: 'store-code-1',
    email: 'owner@goat.store',
    password: 'password-1',
    confirmPassword: 'password-1',
    ...form
  };
  fireEvent.change(screen.getByLabelText('Назва магазину'), { target: { value: values.storeName } });
  fireEvent.change(screen.getByLabelText('Секретний код магазину'), { target: { value: values.storePassword } });
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: values.email } });
  fireEvent.change(screen.getByLabelText('Пароль'), { target: { value: values.password } });
  fireEvent.change(screen.getByLabelText('Повторіть пароль'), { target: { value: values.confirmPassword } });
}

const success = {
  status: 201,
  body: { isSuccess: true, message: '', accessToken: 'jwt', accessTokenExpiresAt: '2099-01-01T00:00:00Z', role: 0, storeName: 'Vintage Goat' }
};

describe('RegisterPage', () => {
  it('Owner_SendsAdminRole', async () => {
    const fetchMock = mockFetch({ 'POST /api/v1/auth/register': success, 'GET /api/v1/sales?status=0': { body: [] } });
    renderAt('/register');
    fill();

    fireEvent.submit(screen.getByLabelText('Email').closest('form')!);
    await screen.findByRole('heading', { name: 'Замовлення' });

    expect(sentBody(fetchMock, 'POST /api/v1/auth/register').role).toBe(0);
  });

  it('Success_StartsSession', async () => {
    mockFetch({ 'POST /api/v1/auth/register': success, 'GET /api/v1/sales?status=0': { body: [] } });
    renderAt('/register');
    fill();

    fireEvent.submit(screen.getByLabelText('Email').closest('form')!);
    await screen.findByRole('heading', { name: 'Замовлення' });

    expect(loadSession()?.token).toBe('jwt');
  });

  it('JoinStore_SendsSellerRole', async () => {
    const fetchMock = mockFetch({ 'POST /api/v1/auth/register': { ...success, body: { ...success.body, role: 1 } }, 'GET /api/v1/sales?status=0': { body: [] } });
    renderAt('/register');
    fireEvent.click(screen.getByRole('button', { name: 'Приєднатися', pressed: false }));
    fill();

    fireEvent.submit(screen.getByLabelText('Email').closest('form')!);
    await screen.findByRole('heading', { name: 'Замовлення' });

    expect(sentBody(fetchMock, 'POST /api/v1/auth/register').role).toBe(1);
  });

  it('PasswordsDiffer_ShowsError', () => {
    mockFetch({});
    renderAt('/register');
    fill({ confirmPassword: 'other-password' });

    fireEvent.submit(screen.getByLabelText('Email').closest('form')!);

    expect(screen.getByRole('alert').textContent).toBe('Паролі не збігаються.');
  });

  it('ShortStoreCodeForOwner_ShowsError', () => {
    mockFetch({});
    renderAt('/register');
    fill({ storePassword: '123' });

    fireEvent.submit(screen.getByLabelText('Email').closest('form')!);

    expect(screen.getByRole('alert').textContent).toBe('Секретний код магазину має містити щонайменше 8 символів.');
  });

  it('EmptyFields_DoesNotCallServer', () => {
    const fetchMock = mockFetch({});
    renderAt('/register');

    fireEvent.submit(screen.getByLabelText('Email').closest('form')!);

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('StoreNameTaken_ShowsServerMessage', async () => {
    mockFetch({ 'POST /api/v1/auth/register': { status: 409, body: { isSuccess: false, message: 'Магазин із такою назвою вже існує! Придумайте іншу назву.' } } });
    renderAt('/register');
    fill();

    fireEvent.submit(screen.getByLabelText('Email').closest('form')!);

    expect((await screen.findByRole('alert')).textContent).toBe('Магазин із такою назвою вже існує! Придумайте іншу назву.');
  });

  it('LoginPage_LinksToRegister', () => {
    renderAt('/login');

    expect(screen.getByRole('link', { name: 'Зареєструватися' }).getAttribute('href')).toBe('/register');
  });
});
