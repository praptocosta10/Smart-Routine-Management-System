import type { AuthUser, AuthSession, SignUpInput, UserRole } from '../types';

/**
 * Local/mock fallback for the authentication layer.
 *
 * The real implementation (server/src/db) validates credentials against MySQL
 * and issues server-side sessions. Until a backend is running, this keeps the
 * frontend login flow usable with built-in demo credentials and localStorage
 * tokens. Nothing here talks to the network.
 *
 * Demo accounts (mirrored from LoginPanel.tsx):
 *   teacher@routine.local / Teacher@123  (role: teacher)
 *   student@routine.local / Student@123  (role: student)
 */
const TOKEN_KEY = 'smart-routine-token';
const USER_KEY = 'smart-routine-user';

const DEMO_USERS: { email: string; password: string; user: AuthUser }[] = [
  {
    email: 'teacher@routine.local',
    password: 'Teacher@123',
    user: {
      id: 'u-1',
      name: 'Demo Teacher',
      email: 'teacher@routine.local',
      role: 'teacher',
      createdAt: new Date().toISOString(),
    },
  },
  {
    email: 'student@routine.local',
    password: 'Student@123',
    user: {
      id: 'u-2',
      name: 'Demo Student',
      email: 'student@routine.local',
      role: 'student',
      createdAt: new Date().toISOString(),
    },
  },
];

function nowIso(): string {
  return new Date().toISOString();
}

export function readStoredToken(): string | null {
  if (typeof localStorage === 'undefined') return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function storeToken(token: string | null): void {
  if (typeof localStorage === 'undefined') return;
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export async function getCurrentUser(token: string): Promise<AuthUser | null> {
  if (!token) return null;
  try {
    const raw = localStorage.getItem(USER_KEY);
    if (!raw) return null;
    const user = JSON.parse(raw) as AuthUser;
    if (!user || !user.id || !user.email) return null;
    return user;
  } catch {
    return null;
  }
}

export async function signOut(token: string): Promise<void> {
  storeToken(null);
  localStorage.removeItem(USER_KEY);
}

export async function signIn(email: string, password: string): Promise<AuthSession> {
  const demo = DEMO_USERS.find(
    (d) => d.email.toLowerCase() === email.toLowerCase().trim() && d.password === password,
  );
  if (!demo) {
    throw new Error('Invalid email or password. Please retry.');
  }
  const token = `demo-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  storeToken(token);
  localStorage.setItem(USER_KEY, JSON.stringify(demo.user));
  return { token, user: demo.user };
}

export async function signUp(input: SignUpInput): Promise<AuthUser> {
  const existing = DEMO_USERS.some((d) => d.email.toLowerCase() === input.email.toLowerCase().trim());
  if (existing) {
    throw new Error('An account with this email already exists.');
  }
  const user: AuthUser = {
    id: `u-${Date.now()}`,
    name: input.name.trim(),
    email: input.email.trim(),
    role: input.role,
    createdAt: nowIso(),
  };
  localStorage.setItem(USER_KEY, JSON.stringify(user));
  return user;
}
