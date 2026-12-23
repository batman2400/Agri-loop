'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { en } from '@/i18n/en';
import { getSupabaseBrowserClient } from '@/lib/supabase';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) {
        throw new Error('Supabase Auth is not configured in this environment.');
      }
      const { error: resetErr } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/auth/callback?next=/account`,
      });
      if (resetErr) throw new Error(resetErr.message);
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send reset email.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl rounded-2xl border border-[#e2dac9] bg-white p-6 sm:p-8 space-y-6">
      <h1 className="text-2xl font-bold text-[#1e2420]">{en.auth.forgotTitle}</h1>

      {sent ? (
        <div role="status" className="rounded-lg border border-[#b5d6c3] bg-[#e6f2eb] p-4 text-sm text-[#144a2d] space-y-2">
          <p className="font-semibold">Reset link sent if an account exists for that email.</p>
          <p>Check your test inbox and follow the link before it expires.</p>
          <Link href="/auth/sign-in" className="inline-block font-semibold underline">
            Back to sign-in
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div role="alert" className="rounded-lg border border-[#e0b4b0] bg-[#fceceb] px-4 py-3 text-sm text-[#9f2920]">
              {error}
            </div>
          )}
          <div className="space-y-1.5">
            <label htmlFor="resetEmail" className="block text-sm font-medium">Email address</label>
            <input
              id="resetEmail"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="min-h-[44px] w-full rounded-lg border border-[#cfc5b1] px-3 text-base"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="min-h-[44px] w-full rounded-lg bg-[#1b5e3a] px-4 text-sm font-semibold text-white hover:bg-[#144a2d]"
          >
            {submitting ? 'Sending…' : 'Send password reset link'}
          </button>
          <Link href="/auth/sign-in" className="block text-sm font-medium text-[#1b5e3a] underline">
            Back to sign-in
          </Link>
        </form>
      )}
    </div>
  );
}
