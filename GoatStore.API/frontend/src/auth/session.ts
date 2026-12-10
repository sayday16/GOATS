import { UserRole, type AuthResponse } from '../api/types';

export interface Session {
  token: string;
  expiresAt: string;
  email: string;
  role: UserRole;
  storeName: string;
}

const StorageKey = 'goatstore.session';

type Listener = (session: Session | null) => void;
const listeners = new Set<Listener>();

export function loadSession(now: Date = new Date()): Session | null {
  const raw = localStorage.getItem(StorageKey);
  if (!raw) return null;

  try {
    const session = JSON.parse(raw) as Session;
    if (!session.token || new Date(session.expiresAt) <= now) {
      localStorage.removeItem(StorageKey);
      return null;
    }
    return session;
  } catch {
    localStorage.removeItem(StorageKey);
    return null;
  }
}

export function saveSession(session: Session): void {
  localStorage.setItem(StorageKey, JSON.stringify(session));
  listeners.forEach(listener => listener(session));
}

export function clearSession(): void {
  localStorage.removeItem(StorageKey);
  listeners.forEach(listener => listener(null));
}

export function onSessionChange(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const isAdmin = (session: Session | null) => session?.role === UserRole.Admin;

export function startSession(result: AuthResponse, fallbackEmail: string): boolean {
  if (!result.isSuccess || !result.accessToken) return false;
  saveSession({
    token: result.accessToken,
    expiresAt: result.accessTokenExpiresAt ?? new Date(Date.now() + 8 * 3600 * 1000).toISOString(),
    email: result.email ?? fallbackEmail,
    role: result.role ?? UserRole.Seller,
    storeName: result.storeName ?? ''
  });
  return true;
}
