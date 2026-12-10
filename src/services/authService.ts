import { AuthSession, AuthUser, SignUpInput } from '../types';

/**
 * Renderer-side authentication client. It mirrors src/services/dbService.ts: Electron
 * uses the preload IPC bridge, the web build calls the Express API with a bearer token.
 * The session token is kept in localStorage so a page reload keeps the user signed in.
 */

const TOKEN_STORAGE_KEY = 'smart_routine_maker_auth_token';

export function readStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function storeToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch (error) {
    console.warn('Could not update the stored session token:', error);
  }
}

interface AuthPayload {
  token?: string;
  user?: AuthUser;
  error?: string;
}

/**
 * A dev server without Express behind it (for example a plain `vite` server) answers
 * `/api/*` with its HTML fallback, so a 404 or non-JSON body means the API is missing.
 */
function backendUnavailableError(): Error {
  return new Error(
    'The API server is not running. Start MySQL Server 8.4, run "npm run dev", then open http://127.0.0.1:3000.',
  );
}

async function request(path: string, body: unknown, token?: string | null): Promise<AuthPayload> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body ?? {}),
    });
  } catch (error) {
    throw new Error(
      `Could not reach the server: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) throw backendUnavailableError();

  const data = (await response.json().catch(() => ({}))) as AuthPayload;
  if (!response.ok) {
    if (response.status === 404) throw backendUnavailableError();
    throw new Error(data.error || `Request failed with HTTP ${response.status}.`);
  }
  return data;
}

export async function signIn(email: string, password: string): Promise<AuthSession> {
  const api = window.electronAPI;
  if (api?.signIn) {
    const result = await api.signIn(email, password);
    if (!result.success || !result.session) {
      throw new Error(result.error || 'Sign in failed.');
    }
    return result.session;
  }

  const data = await request('/api/auth/signin', { email, password });
  if (!data.token || !data.user) throw new Error('The server returned an incomplete session.');
  return { token: data.token, user: data.user };
}

/**
 * Creates the account. It deliberately returns the new user, not a session: the caller
 * must show the credentials and let the user sign in themselves.
 */
export async function signUp(input: SignUpInput): Promise<AuthUser> {
  const api = window.electronAPI;
  if (api?.signUp) {
    const result = await api.signUp(input);
    if (!result.success || !result.user) {
      throw new Error(result.error || 'Could not create the account.');
    }
    return result.user;
  }

  const data = await request('/api/auth/signup', input);
  if (!data.user) throw new Error('The server did not return the new account.');
  return data.user;
}

export async function getCurrentUser(token: string): Promise<AuthUser | null> {
  const api = window.electronAPI;
  if (api?.getSessionUser) {
    const result = await api.getSessionUser(token);
    if (!result.success) return null;
    return result.user ?? null;
  }

  let response: Response;
  try {
    response = await fetch('/api/auth/me', {
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch (error) {
    throw new Error(
      `Could not reach the server: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  if (response.status === 401) return null;

  const contentType = response.headers.get('content-type') || '';
  if (response.status === 404 || !contentType.includes('application/json')) {
    throw backendUnavailableError();
  }

  const data = (await response.json().catch(() => ({}))) as AuthPayload;
  if (!response.ok) throw new Error(data.error || `Request failed with HTTP ${response.status}.`);
  return data.user ?? null;
}

export async function signOut(token: string): Promise<void> {
  const api = window.electronAPI;
  try {
    if (api?.signOut) {
      await api.signOut(token);
      return;
    }
    await fetch('/api/auth/signout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch (error) {
    console.warn('The server could not end the session; the local token was cleared anyway:', error);
  }
}
