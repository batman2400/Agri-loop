'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState, type FormEvent } from 'react';
import { useAuth } from '@/components/AuthProvider';
import { en } from '@/i18n/en';
import { validateReturnPath } from '@/lib/api';

function SignUpContent() {
  const params = useSearchParams();
  const nextPath = validateReturnPath(params.get('next'));
  const { signUpWithEmailPassword, signInWithGoogle } = useAuth();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await signUpWithEmailPassword(email, password, fullName, nextPath);
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create account.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl rounded-2xl border border-[#e2dac9] bg-white p-6 sm:p-8 space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-bold text-[#1e2420]">{en.auth.signUpTitle}</h1>
        <p className="text-sm text-[#4b554e]">{en.auth.fictionalNotice}</p>
      </div>

      {done ? (
        <div role="status" className="rounded-lg border border-[#b5d6c3] bg-[#e6f2eb] p-4 text-sm text-[#144a2d] space-y-2">
          <p className="font-semibold">Check your email to verify your account.</p>
          <p>After verifying, you can sign in and return to your intended page. No order is placed automatically.</p>
          <Link href="/auth/sign-in" className="inline-block font-semibold underline">
            Go to sign-in
          </Link>
        </div>
      ) : (
        <>
          {error && (
            <div role="alert" className="rounded-lg border border-[#e0b4b0] bg-[#fceceb] px-4 py-3 text-sm text-[#9f2920]">
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={() => signInWithGoogle(nextPath).catch((err) => setError(String(err.message ?? err)))}
            className="flex min-h-[44px] w-full items-center justify-center rounded-lg border border-[#e2dac9] bg-white px-4 text-sm font-semibold text-[#1e2420] hover:bg-[#f2ede3]"
          >
            {en.auth.googleButton}
          </button>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="fullName" className="block text-sm font-medium">Full name (fictional)</label>
              <input
                id="fullName"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-[#cfc5b1] px-3 text-base"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="email" className="block text-sm font-medium">Email address</label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-[#cfc5b1] px-3 text-base"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="password" className="block text-sm font-medium">Password</label>
              <input
                id="password"
                type="password"
                minLength={8}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-[#cfc5b1] px-3 text-base"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] w-full rounded-lg bg-[#1b5e3a] px-4 text-sm font-semibold text-white hover:bg-[#144a2d] disabled:opacity-60"
            >
              {submitting ? 'Creating account…' : 'Create account'}
            </button>
          </form>

          <p className="text-sm text-[#4b554e]">
            Already have an account?{' '}
            <Link href="/auth/sign-in" className="font-medium text-[#1b5e3a] underline">Sign in</Link>
          </p>
        </>
      )}
    </div>
  );
}

export default function SignUpPage() {
  return (
    <Suspense fallback={<p className="text-sm text-[#4b554e]">Loading…</p>}>
      <SignUpContent />
    </Suspense>
  );
}
