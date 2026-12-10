import { useEffect } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';
import { clearSession } from '../auth/session';
import { useSession } from '../auth/useSession';

export function Layout() {
  const session = useSession();
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="app">
      <header className="topbar">
        <span className="logo">GOAT<span className="logo-accent">STORE</span></span>
        <span className="store-name">{session?.storeName}</span>
        <button type="button" className="link-button" onClick={clearSession}>Вийти</button>
      </header>
      <main className="content">
        <Outlet />
      </main>
      <nav className="tabbar">
        <NavLink to="/stock">Склад</NavLink>
        <NavLink to="/orders">Замовлення</NavLink>
        <NavLink to="/orders/new" className="tab-new">+ Нове</NavLink>
      </nav>
    </div>
  );
}

export function Message({ error, loading, empty }: { error?: string | null; loading?: boolean; empty?: string | null }) {
  if (error) return <p className="message message-error" role="alert">{error}</p>;
  if (loading) return <p className="message">Завантаження…</p>;
  if (empty) return <p className="message">{empty}</p>;
  return null;
}
