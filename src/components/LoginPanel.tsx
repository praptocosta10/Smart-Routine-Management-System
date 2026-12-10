import React, { useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  GraduationCap,
  Loader2,
  Lock,
  LogIn,
  Mail,
  User as UserIcon,
  UserPlus,
  Users,
} from 'lucide-react';
import { AuthSession, AuthUser, UserRole } from '../types';
import { signIn, signUp } from '../services/authService';

interface LoginPanelProps {
  onAuthenticated: (session: AuthSession) => void;
}

type AuthMode = 'signin' | 'signup';

const DEMO_CREDENTIALS: { label: string; email: string; password: string; role: UserRole }[] = [
  { label: 'Teacher', email: 'teacher@routine.local', password: 'Teacher@123', role: 'teacher' },
  { label: 'Student', email: 'student@routine.local', password: 'Student@123', role: 'student' },
];

const inputClass =
  'w-full rounded-lg border border-slate-700 bg-slate-800/70 pl-9 pr-3 py-2 text-sm text-slate-100 placeholder-slate-500 outline-none transition-colors focus:border-amber-500/70 focus:bg-slate-800';

export const LoginPanel: React.FC<LoginPanelProps> = ({ onAuthenticated }) => {
  const [mode, setMode] = useState<AuthMode>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [role, setRole] = useState<UserRole>('student');
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  // Set right after a successful sign-up so the new account is not signed in automatically.
  const [createdAccount, setCreatedAccount] = useState<AuthUser | null>(null);

  const switchMode = (next: AuthMode) => {
    if (isBusy) return;
    setMode(next);
    setError(null);
    setPassword('');
    setConfirmPassword('');
  };

  const fillDemo = (demo: (typeof DEMO_CREDENTIALS)[number]) => {
    if (isBusy) return;
    setMode('signin');
    setError(null);
    setEmail(demo.email);
    setPassword(demo.password);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isBusy) return;
    setError(null);

    if (mode === 'signup') {
      if (name.trim().length < 2) {
        setError('Enter your full name.');
        return;
      }
      if (password.length < 8) {
        setError('Password must be at least 8 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setError('The two passwords do not match.');
        return;
      }
    } else if (email.trim().length === 0 || password.length === 0) {
      setError('Enter your email and password.');
      return;
    }

    setIsBusy(true);
    try {
      if (mode === 'signin') {
        const session = await signIn(email.trim(), password);
        onAuthenticated(session);
        return;
      }

      // Sign-up must not open the workspace: confirm the account and ask for a sign-in.
      const newUser = await signUp({ name: name.trim(), email: email.trim(), password, role });
      setCreatedAccount(newUser);
      setMode('signin');
      setEmail(newUser.email);
      setName('');
      setPassword('');
      setConfirmPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please retry.');
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-amber-500 selection:text-slate-950">
      <div className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md">
          {/* Brand */}
          <div className="flex items-center gap-3 mb-6">
            <div className="w-11 h-11 rounded-full bg-gradient-to-tr from-amber-600 via-amber-500 to-amber-300 flex items-center justify-center shadow-inner border border-amber-300/40 shrink-0">
              <Calendar className="w-6 h-6 text-slate-950 stroke-[2.2]" />
            </div>
            <div>
              <h1 className="font-serif text-xl font-bold tracking-tight text-white leading-none">
                Smart Routine Maker
              </h1>
              <p className="text-[11px] font-semibold text-amber-400 tracking-wider uppercase mt-1">
                Academic Timetable Generator
              </p>
            </div>
          </div>

          {/* Card */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/80 shadow-2xl shadow-slate-950/60 p-6">
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-800/70 p-1 mb-5">
              <button
                type="button"
                onClick={() => switchMode('signin')}
                className={`flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  mode === 'signin'
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <LogIn className="w-3.5 h-3.5" />
                Sign In
              </button>
              <button
                type="button"
                onClick={() => switchMode('signup')}
                className={`flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  mode === 'signup'
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                Sign Up
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              {mode === 'signup' && (
                <>
                  <label className="block">
                    <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                      Full name
                    </span>
                    <div className="relative">
                      <UserIcon className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        placeholder="e.g. Ayesha Rahman"
                        autoComplete="name"
                        className={inputClass}
                      />
                    </div>
                  </label>

                  <div>
                    <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                      I am a
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      {(['student', 'teacher'] as UserRole[]).map((option) => {
                        const Icon = option === 'student' ? GraduationCap : Users;
                        const isSelected = role === option;
                        return (
                          <button
                            key={option}
                            type="button"
                            onClick={() => setRole(option)}
                            className={`flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold capitalize transition-colors ${
                              isSelected
                                ? 'border-amber-500/70 bg-amber-500/15 text-amber-300'
                                : 'border-slate-700 bg-slate-800/60 text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            <Icon className="w-3.5 h-3.5" />
                            {option}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}

              <label className="block">
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                  Email (user ID)
                </span>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="you@example.com"
                    autoComplete="email"
                    className={inputClass}
                  />
                </div>
              </label>

              <label className="block">
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                  Password
                </span>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder={mode === 'signup' ? 'At least 8 characters' : 'Your password'}
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    className={inputClass}
                  />
                </div>
              </label>

              {mode === 'signup' && (
                <label className="block">
                  <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                    Confirm password
                  </span>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      value={confirmPassword}
                      onChange={(event) => setConfirmPassword(event.target.value)}
                      placeholder="Repeat the password"
                      autoComplete="new-password"
                      className={inputClass}
                    />
                  </div>
                </label>
              )}

              {error && (
                <div className="flex items-start gap-2 rounded-lg border border-red-900/70 bg-red-950/40 px-3 py-2 text-xs text-red-200">
                  <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isBusy}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-amber-500 to-amber-600 px-4 py-2.5 text-sm font-bold text-slate-950 shadow transition-all hover:from-amber-400 hover:to-amber-500 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isBusy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {mode === 'signin' ? 'Signing in…' : 'Creating account…'}
                  </>
                ) : mode === 'signin' ? (
                  <>
                    <LogIn className="w-4 h-4" />
                    Sign in
                  </>
                ) : (
                  <>
                    <UserPlus className="w-4 h-4" />
                    Create account
                  </>
                )}
              </button>
            </form>

            <p className="mt-3 text-center text-[11px] text-slate-500">
              {mode === 'signin' ? 'New to the routine maker? ' : 'Already registered? '}
              <button
                type="button"
                onClick={() => switchMode(mode === 'signin' ? 'signup' : 'signin')}
                className="font-semibold text-amber-400 hover:text-amber-300"
              >
                {mode === 'signin' ? 'Create an account' : 'Sign in instead'}
              </button>
            </p>
          </div>

          {/* Demo accounts */}
          <div className="mt-4 rounded-xl border border-slate-800 bg-slate-900/60 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
              Demo accounts
            </p>
            <div className="space-y-2">
              {DEMO_CREDENTIALS.map((demo) => (
                <div
                  key={demo.email}
                  className="flex items-center justify-between gap-3 rounded-lg bg-slate-800/60 px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-200 capitalize">
                      {demo.role === 'teacher' ? (
                        <Users className="w-3.5 h-3.5 text-amber-400" />
                      ) : (
                        <GraduationCap className="w-3.5 h-3.5 text-amber-400" />
                      )}
                      {demo.label}
                    </p>
                    <p className="truncate font-mono text-[11px] text-slate-400">
                      {demo.email} · {demo.password}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => fillDemo(demo)}
                    className="shrink-0 rounded-md border border-slate-700 px-2.5 py-1 text-[11px] font-semibold text-slate-300 transition-colors hover:border-amber-500/60 hover:text-amber-300"
                  >
                    Use
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Post sign-up confirmation: the new account is never opened automatically */}
      {createdAccount && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 px-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="account-created-title"
            className="w-full max-w-sm rounded-2xl border border-emerald-800/60 bg-slate-900 p-6 text-center shadow-2xl shadow-slate-950/70"
          >
            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full border border-emerald-500/40 bg-emerald-500/15">
              <CheckCircle2 className="h-5 w-5 text-emerald-400" />
            </div>
            <h2 id="account-created-title" className="font-serif text-lg font-bold text-white">
              Account created
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Your <span className="font-semibold text-amber-400 capitalize">{createdAccount.role}</span>{' '}
              account is ready. Please sign in with your new credentials.
            </p>

            <div className="mt-4 rounded-lg border border-slate-700 bg-slate-800/70 px-3 py-2 text-left">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Your login
              </p>
              <p className="truncate font-mono text-xs text-slate-200">{createdAccount.email}</p>
              <p className="mt-0.5 text-[11px] text-slate-500">Use the password you just chose.</p>
            </div>

            <button
              type="button"
              onClick={() => setCreatedAccount(null)}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-amber-500 to-amber-600 px-4 py-2.5 text-sm font-bold text-slate-950 shadow transition-all hover:from-amber-400 hover:to-amber-500 active:scale-[0.99]"
            >
              <LogIn className="w-4 h-4" />
              Continue to sign in
            </button>
          </div>
        </div>
      )}

      <footer className="border-t border-slate-800 bg-slate-900/60 py-3 text-center text-[11px] text-slate-500">
        Smart Routine Maker — sign in as a teacher or a student to open the timetable workspace.
      </footer>
    </div>
  );
};
