'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect } from 'react';
import { validateReturnPath } from '@/lib/api';
import { getSupabaseBrowserClient } from '@/lib/supabase';

function CallbackInner() {
  const router = useRouter();
  const params = useSearchParams();

  useEffect(() => {
    const errParam = params.get('error');
    const nextPath = validateReturnPath(params.get('next'));
    if (errParam) {
      const code = errParam === 'access_denied' ? 'cancelled' : 'expired';
      router.replace(`/auth/sign-in?error=${code}&next=${encodeURIComponent(nextPath)}`);
      return;
    }

    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      router.replace('/auth/sign-in?error=expired');
      return;
    }

    supabase.auth.getSession().then(({ data, error }) => {
      if (error || !data.session) {
        router.replace(`/auth/sign-in?error=expired&next=${encodeURIComponent(nextPath)}`);
        return;
      }
      router.replace(nextPath);
    });
  }, [params, router]);

  return (
    <div className="mx-auto max-w-md rounded-xl border border-[#e2dac9] bg-white p-6 text-center text-sm text-[#4b554e]">
      Completing sign-in…
    </div>
  );
}

export default function AuthCallbackPage() {
  return (
    <Suspense fallback={<p className="text-sm text-[#4b554e]">Completing sign-in…</p>}>
      <CallbackInner />
    </Suspense>
  );
}
