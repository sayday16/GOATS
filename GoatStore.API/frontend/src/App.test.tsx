import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { mockFetch, renderAt, signIn } from './test/helpers';

describe('AppRoutes', () => {
  it('NoSession_RedirectsToLogin', () => {
    renderAt('/orders');

    expect(screen.getByRole('button', { name: 'Увійти' })).toBeDefined();
  });

  it('UnknownPathWithSession_OpensOrders', async () => {
    signIn();
    mockFetch({ 'GET /api/v1/sales?status=0': { body: [] } });

    renderAt('/nowhere');

    expect(await screen.findByRole('heading', { name: 'Замовлення' })).toBeDefined();
  });

  it('Navigation_ScrollsToTop', async () => {
    signIn();
    mockFetch({ 'GET /api/v1/sales?status=0': { body: [] }, 'GET /api/v1/products?status=0': { body: [] } });
    renderAt('/orders');
    await screen.findByText('Замовлень немає.');
    vi.mocked(window.scrollTo).mockClear();

    fireEvent.click(screen.getByRole('link', { name: 'Склад' }));

    await vi.waitFor(() => expect(window.scrollTo).toHaveBeenCalledWith(0, 0));
  });
});
