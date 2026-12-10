import { clearSession, loadSession } from '../auth/session';

export const ApiBase = '/api/v1';

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const fallbackMessages: Record<number, string> = {
  401: 'Сесія завершилась. Увійдіть знову.',
  403: 'Недостатньо прав для цієї дії.',
  404: 'Не знайдено.',
  429: 'Забагато спроб. Зачекайте хвилину.',
  503: 'Сервер тимчасово недоступний. Спробуйте пізніше.'
};

async function readMessage(response: Response): Promise<string> {
  try {
    const body = await response.json();
    if (body && typeof body.message === 'string' && body.message) return body.message;
  } catch {
    return fallbackMessages[response.status] ?? 'Щось пішло не так. Спробуйте ще раз.';
  }
  return fallbackMessages[response.status] ?? 'Щось пішло не так. Спробуйте ще раз.';
}

export interface RequestOptions {
  method?: string;
  body?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json', ...options.headers };
  const session = loadSession();
  if (session) headers.Authorization = `Bearer ${session.token}`;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';

  let response: Response;
  try {
    response = await fetch(`${ApiBase}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ApiError(0, 'Немає зв\'язку із сервером. Перевірте інтернет.');
  }

  if (response.status === 401 && session) clearSession();

  if (!response.ok) throw new ApiError(response.status, await readMessage(response));

  return (await response.json()) as T;
}
