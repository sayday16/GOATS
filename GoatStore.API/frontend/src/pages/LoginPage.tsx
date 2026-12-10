import { useState, type FormEvent } from 'react';
import { Link, Navigate } from 'react-router';
import { login } from '../api/endpoints';
import { startSession } from '../auth/session';
import { useSession } from '../auth/useSession';

export function LoginPage() {
  const session = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (session) return <Navigate to="/orders" replace />;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!email.trim() || !password) {
      setError('Введіть email і пароль.');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const result = await login(email.trim(), password);
      if (!startSession(result, email.trim())) setError(result.message || 'Не вдалося увійти.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Не вдалося увійти.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login">
      <h1 className="logo logo-big">GOAT<span className="logo-accent">STORE</span></h1>
      <form className="card form" onSubmit={submit} noValidate>
        <label>
          Email
          <input type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} />
        </label>
        <label>
          Пароль
          <input type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} />
        </label>
        {error && <p className="message message-error" role="alert">{error}</p>}
        <button type="submit" className="button button-primary" disabled={busy}>
          {busy ? 'Входимо…' : 'Увійти'}
        </button>
      </form>
      <p className="auth-switch">Ще немає акаунта? <Link to="/register">Зареєструватися</Link></p>
    </div>
  );
}
