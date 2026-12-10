import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { loadSession } from '../auth/session';
import { mockFetch, renderAt } from '../test/helpers';

function submitLogin(email: string, password: string) {
  renderAt('/login');
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: email } });
  fireEvent.change(screen.getByLabelText('Пароль'), { target: { value: password } });
  fireEvent.click(screen.getByRole('button', { name: 'Увійти' }));
}

describe('LoginPage', () => {
  it('ValidCredentials_SavesToken', async () => {
    mockFetch({
      'POST /api/v1/auth/login': { body: { isSuccess: true, message: '', accessToken: 'jwt', accessTokenExpiresAt: '2099-01-01T00:00:00Z', role: 0, storeName: 'S' } },
      'GET /api/v1/sales?status=0': { body: [] }
    });

    submitLogin('owner@goat.store', 'secret');

    await screen.findByRole('heading', { name: 'Замовлення' });
    expect(loadSession()?.token).toBe('jwt');
  });

  it('WrongPassword_ShowsServerMessage', async () => {
    mockFetch({ 'POST /api/v1/auth/login': { status: 401, body: { isSuccess: false, message: 'Невірний email або пароль.' } } });

    submitLogin('owner@goat.store', 'bad');

    expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'Невірний email або пароль.');
  });

  it('EmptyFields_ShowsValidation', () => {
    const fetchMock = mockFetch({});

    submitLogin('', '');

    expect(fetchMock).not.toHaveBeenCalled();
  });
});
