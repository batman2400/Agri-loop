'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState, type FormEvent } from 'react';
import { useAuth } from '@/components/AuthProvider';
import { en } from '@/i18n/en';
import { validateReturnPath } from '@/lib/api';

function SignInContent() {
  const router = useRouter();
  const params = useSearchParams();
  const nextPath = validateReturnPath(params.get('next'));
  const authError = params.get('error');

  const {
    isDemoAuthEnabled,
    signInWithDemoEmail,
    signInWithEmailPassword,
    signInWithGoogle,
  } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(
    authError === 'cancelled'
      ? 'Sign-in was cancelled. You can try again below.'
      : authError === 'expired'
        ? 'That sign-in or verification link has expired. Request a new link or sign in again.'
        : null,
  );

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await signInWithEmailPassword(email, password);
      router.push(nextPath);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogle() {
    setError(null);
    try {
      await signInWithGoogle(nextPath);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    }
  }

  async function handleDemoPersona(demoEmail: string) {
    setSubmitting(true);
    setError(null);
    try {
      await signInWithDemoEmail(demoEmail);
      router.push(nextPath);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div className="rounded-2xl border border-[#e2dac9] bg-white p-6 sm:p-8 space-y-6">
        <div className="space-y-2">
          <h1 className="text-2xl font-bold text-[#1e2420]">{en.auth.signInTitle}</h1>
          <p className="text-sm text-[#4b554e]">
            Sign in returns you to your selected page without automatically placing a reservation.
          </p>
        </div>

        {error && (
          <div role="alert" className="rounded-lg border border-[#e0b4b0] bg-[#fceceb] px-4 py-3 text-sm text-[#9f2920]">
            {error}
          </div>
        )}

        <button
          type="button"
          onClick={handleGoogle}
          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-[#e2dac9] bg-white px-4 text-sm font-semibold text-[#1e2420] hover:bg-[#f2ede3]"
        >
          {en.auth.googleButton}
        </button>

        <div className="relative flex items-center py-1">
          <div className="flex-grow border-t border-[#e2dac9]" />
          <span className="mx-3 text-xs uppercase tracking-wide text-[#4b554e]">or email</span>
          <div className="flex-grow border-t border-[#e2dac9]" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="email" className="block text-sm font-medium text-[#1e2420]">
              Email address
            </label>
            <input
              id="email"
              name="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="min-h-[44px] w-full rounded-lg border border-[#cfc5b1] bg-white px-3 text-base"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="password" className="block text-sm font-medium text-[#1e2420]">
              Password
            </label>
            <input
              id="password"
              name="password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="min-h-[44px] w-full rounded-lg border border-[#cfc5b1] bg-white px-3 text-base"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="min-h-[44px] w-full rounded-lg bg-[#1b5e3a] px-4 text-sm font-semibold text-white hover:bg-[#144a2d] disabled:opacity-60"
          >
            {submitting ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        <div className="flex flex-wrap justify-between gap-2 text-sm">
          <Link href={`/auth/sign-up?next=${encodeURIComponent(nextPath)}`} className="font-medium text-[#1b5e3a] underline">
            Create account
          </Link>
          <Link href="/auth/forgot-password" className="font-medium text-[#1b5e3a] underline">
            Forgot password?
          </Link>
        </div>

        <p className="text-xs text-[#4b554e]">{en.auth.noPhoneNote}</p>
      </div>

      {isDemoAuthEnabled && (
        <section className="rounded-2xl border border-[#d5c39c] bg-[#fdf2e6]/70 p-6 space-y-4">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-[#6e3a0c]">
              Demo Persona Switcher (local/demo only)
            </h2>
            <p className="text-sm text-[#6e3a0c]/90">
              Sign in as any seeded fictional fixture to test personal selling, organization roles and operator reviews.
            </p>
          </div>
          <div className="grid gap-2">
            {en.demoPersonas.map((p) => (
              <button
                key={p.email}
                type="button"
                disabled={submitting}
                onClick={() => handleDemoPersona(p.email)}
                className="flex min-h-[44px] flex-col items-start rounded-lg border border-[#d5c39c] bg-white px-4 py-2.5 text-left hover:bg-[#faf8f3] disabled:opacity-60"
              >
                <span className="text-sm font-semibold text-[#1e2420]">{p.label}</span>
                <span className="text-xs text-[#4b554e]">{p.summary}</span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export default function SignInPage() {
  return (
    <Suspense fallback={<p className="text-sm text-[#4b554e]">Loading sign-in…</p>}>
      <SignInContent />
    </Suspense>
  );
}
