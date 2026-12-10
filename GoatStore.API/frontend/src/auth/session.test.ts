import { describe, expect, it } from 'vitest';
import { UserRole } from '../api/types';
import { clearSession, loadSession, saveSession, type Session } from './session';

const session = (expiresAt: string): Session => ({ token: 't', expiresAt, email: 'a@b.c', role: UserRole.Admin, storeName: 'S' });

describe('session', () => {
  it('loadSession_Saved_ReturnsToken', () => {
    saveSession(session('2099-01-01T00:00:00Z'));

    expect(loadSession()?.token).toBe('t');
  });

  it('loadSession_Expired_ReturnsNull', () => {
    saveSession(session('2020-01-01T00:00:00Z'));

    expect(loadSession()).toBeNull();
  });

  it('loadSession_BrokenJson_ReturnsNull', () => {
    localStorage.setItem('goatstore.session', '{oops');

    expect(loadSession()).toBeNull();
  });

  it('clearSession_RemovesSession', () => {
    saveSession(session('2099-01-01T00:00:00Z'));

    clearSession();

    expect(loadSession()).toBeNull();
  });
});
