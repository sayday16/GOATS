import { useState, type FormEvent } from 'react';
import { Link, Navigate } from 'react-router';
import { register } from '../api/endpoints';
import { UserRole } from '../api/types';
import { startSession } from '../auth/session';
import { useSession } from '../auth/useSession';

const MinPasswordLength = 8;

export function RegisterPage() {
  const session = useSession();
  const [role, setRole] = useState<UserRole>(UserRole.Admin);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [storeName, setStoreName] = useState('');
  const [storePassword, setStorePassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (session) return <Navigate to="/orders" replace />;

  const isOwner = role === UserRole.Admin;

  function validate(): string | null {
    if (!email.trim() || !password || !storeName.trim() || !storePassword) return 'Заповніть усі поля.';
    if (password.length < MinPasswordLength) return `Пароль має містити щонайменше ${MinPasswordLength} символів.`;
    if (password !== confirmPassword) return 'Паролі не збігаються.';
    if (isOwner && storePassword.length < MinPasswordLength) return `Секретний код магазину має містити щонайменше ${MinPasswordLength} символів.`;
    return null;
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const problem = validate();
    if (problem) {
      setError(problem);
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const result = await register({
        email: email.trim(),
        password,
        confirmPassword,
        role,
        storeName: storeName.trim(),
        storePassword
      });
      if (!startSession(result, email.trim())) setError(result.message || 'Не вдалося зареєструватися.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Не вдалося зареєструватися.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login">
      <h1 className="logo logo-big">GOAT<span className="logo-accent">STORE</span></h1>
      <form className="card form" onSubmit={submit} noValidate>
        <div className="segmented" role="group" aria-label="Тип реєстрації">
          <button type="button" className={isOwner ? 'chip chip-active' : 'chip'} aria-pressed={isOwner} onClick={() => setRole(UserRole.Admin)}>
            Створити магазин
          </button>
          <button type="button" className={isOwner ? 'chip' : 'chip chip-active'} aria-pressed={!isOwner} onClick={() => setRole(UserRole.Seller)}>
            Приєднатися
          </button>
        </div>
        <p className="hint">
          {isOwner
            ? 'Ви станете власником нового магазину. Секретний код магазину потрібен працівникам, щоб приєднатися.'
            : 'Попросіть у власника назву магазину й секретний код.'}
        </p>
        <label>
          Назва магазину
          <input value={storeName} maxLength={100} autoComplete="organization" onChange={e => setStoreName(e.target.value)} />
        </label>
        <label>
          Секретний код магазину
          <input type="password" value={storePassword} autoComplete="off" onChange={e => setStorePassword(e.target.value)} />
        </label>
        <label>
          Email
          <input type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} />
        </label>
        <label>
          Пароль
          <input type="password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} />
        </label>
        <label>
          Повторіть пароль
          <input type="password" autoComplete="new-password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} />
        </label>
        {error && <p className="message message-error" role="alert">{error}</p>}
        <button type="submit" className="button button-primary" disabled={busy}>
          {busy ? 'Реєструємо…' : isOwner ? 'Створити магазин' : 'Приєднатися'}
        </button>
      </form>
      <p className="auth-switch">Уже є акаунт? <Link to="/login">Увійти</Link></p>
    </div>
  );
}
