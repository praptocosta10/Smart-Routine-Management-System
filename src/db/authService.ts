import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import { Pool, RowDataPacket } from 'mysql2/promise';
import { AuthSession, AuthUser, SignUpInput, UserRole } from '../types';

/**
 * Authentication service shared by the Express server and the Electron main process.
 *
 * Passwords are hashed with scrypt from node:crypto (no extra dependency) and session
 * tokens are random, stored only as SHA-256 hashes. The account tables deliberately
 * have no foreign keys into the project tables, because saving a project deletes and
 * re-inserts every teacher, batch, room and course row.
 */

const SESSION_TTL_DAYS = 7;
const SCRYPT_KEY_LENGTH = 64;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USER_ROLES: readonly UserRole[] = ['teacher', 'student'];

export class AuthError extends Error {
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = 'AuthError';
    this.status = status;
  }
}

interface UserRow extends RowDataPacket {
  id: string;
  name: string;
  email: string;
  role: string;
  password_hash: string;
  created_at: Date | string;
}

export interface DemoAccount extends SignUpInput {
  label: string;
}

/** Demo accounts created at startup so the login panel can be tried immediately. */
export const DEMO_ACCOUNTS: readonly DemoAccount[] = [
  {
    label: 'Teacher',
    name: 'Demo Teacher',
    email: 'teacher@routine.local',
    password: 'Teacher@123',
    role: 'teacher',
  },
  {
    label: 'Student',
    name: 'Demo Student',
    email: 'student@routine.local',
    password: 'Student@123',
    role: 'student',
  },
];

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, SCRYPT_KEY_LENGTH);
  return `scrypt$${salt}$${derived.toString('hex')}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const [scheme, salt, digest] = stored.split('$');
  if (scheme !== 'scrypt' || !salt || !digest) return false;
  const expected = Buffer.from(digest, 'hex');
  if (expected.length === 0) return false;
  const actual = scryptSync(password, salt, expected.length);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { code?: string }).code === 'ER_DUP_ENTRY'
  );
}

function normalizeEmail(value: unknown): string {
  if (typeof value !== 'string') throw new AuthError('Enter a valid email address.');
  const email = value.trim().toLowerCase();
  if (!EMAIL_PATTERN.test(email) || email.length > 254) {
    throw new AuthError('Enter a valid email address.');
  }
  return email;
}

function requireName(value: unknown): string {
  if (typeof value !== 'string') throw new AuthError('Enter your full name.');
  const name = value.trim();
  if (name.length < 2) throw new AuthError('Enter your full name (at least 2 characters).');
  if (name.length > 150) throw new AuthError('Your name must be 150 characters or fewer.');
  return name;
}

function requirePassword(value: unknown): string {
  if (typeof value !== 'string') throw new AuthError('Enter a password.');
  if (value.length < 8) throw new AuthError('Password must be at least 8 characters long.');
  if (value.length > 200) throw new AuthError('Password must be 200 characters or fewer.');
  return value;
}

function requireRole(value: unknown): UserRole {
  if (typeof value !== 'string' || !USER_ROLES.includes(value as UserRole)) {
    throw new AuthError('Choose the Teacher or Student role.');
  }
  return value as UserRole;
}

function toAuthUser(row: UserRow): AuthUser {
  if (!USER_ROLES.includes(row.role as UserRole)) {
    throw new Error(`Account ${row.id} has an unsupported role: ${row.role}`);
  }
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role as UserRole,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

export interface AuthService {
  /** Creates the account only. Signing up never opens a session: the user must sign in. */
  signUp(input: SignUpInput): Promise<AuthUser>;
  signIn(input: { email?: string; password?: string }): Promise<AuthSession>;
  getSessionUser(token: string | null | undefined): Promise<AuthUser | null>;
  signOut(token: string | null | undefined): Promise<void>;
  ensureDemoAccounts(): Promise<void>;
}

export function createAuthService(pool: Pool): AuthService {
  async function createSession(userId: string): Promise<string> {
    const token = randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);
    await pool.execute('DELETE FROM auth_sessions WHERE expires_at <= NOW()');
    await pool.execute(
      'INSERT INTO auth_sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)',
      [hashToken(token), userId, expiresAt],
    );
    return token;
  }

  return {
    async signUp(input: SignUpInput): Promise<AuthUser> {
      const name = requireName(input?.name);
      const email = normalizeEmail(input?.email);
      const password = requirePassword(input?.password);
      const role = requireRole(input?.role);
      const id = randomUUID();

      try {
        await pool.execute(
          `INSERT INTO users (id, name, email, role, password_hash)
           VALUES (?, ?, ?, ?, ?)`,
          [id, name, email, role, hashPassword(password)],
        );
      } catch (error) {
        if (isDuplicateKeyError(error)) {
          throw new AuthError('An account with this email already exists. Sign in instead.', 409);
        }
        throw error;
      }

      return {
        id,
        name,
        email,
        role,
        createdAt: new Date().toISOString(),
      };
    },

    async signIn(input: { email?: string; password?: string }): Promise<AuthSession> {
      if (
        typeof input?.email !== 'string' ||
        typeof input?.password !== 'string' ||
        input.email.trim().length === 0 ||
        input.password.length === 0
      ) {
        throw new AuthError('Enter your email and password.', 400);
      }

      const email = input.email.trim().toLowerCase();
      const [rows] = await pool.execute<UserRow[]>(
        'SELECT id, name, email, role, password_hash, created_at FROM users WHERE email = ?',
        [email],
      );
      const row = rows[0];
      if (!row || !verifyPassword(input.password, row.password_hash)) {
        throw new AuthError('Invalid email or password.', 401);
      }

      await pool.execute('UPDATE users SET last_login_at = NOW() WHERE id = ?', [row.id]);
      const user = toAuthUser(row);
      const token = await createSession(row.id);
      return { token, user };
    },

    async getSessionUser(token: string | null | undefined): Promise<AuthUser | null> {
      if (!token) return null;
      const [rows] = await pool.execute<UserRow[]>(
        `SELECT u.id, u.name, u.email, u.role, u.password_hash, u.created_at
         FROM auth_sessions s
         JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ? AND s.expires_at > NOW()`,
        [hashToken(token)],
      );
      const row = rows[0];
      return row ? toAuthUser(row) : null;
    },

    async signOut(token: string | null | undefined): Promise<void> {
      if (!token) return;
      await pool.execute('DELETE FROM auth_sessions WHERE token_hash = ?', [hashToken(token)]);
    },

    async ensureDemoAccounts(): Promise<void> {
      for (const account of DEMO_ACCOUNTS) {
        const [existing] = await pool.execute<RowDataPacket[]>(
          'SELECT id FROM users WHERE email = ?',
          [account.email],
        );
        if (existing.length > 0) continue;

        await pool.execute(
          `INSERT INTO users (id, name, email, role, password_hash)
           VALUES (?, ?, ?, ?, ?)`,
          [randomUUID(), account.name, account.email, account.role, hashPassword(account.password)],
        );
        console.info(`Created the demo ${account.role} account ${account.email}.`);
      }
    },
  };
}
