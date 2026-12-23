'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/components/AuthProvider';
import { en } from '@/i18n/en';
import { apiRequest } from '@/lib/api';

interface ApplicationItem {
  id: string;
  applicationType: 'PERSONAL_VENDOR' | 'VENDOR_ORGANIZATION';
  status: 'PENDING' | 'APPROVED' | 'DECLINED' | 'SUSPENDED';
  fullName: string;
  verifiedEmail: string;
  contactNumber: string;
  operatingAddress: string;
  activityDescription: string;
  organizationName: string | null;
  registrationDetails: string | null;
  organizationId: string | null;
  vendorProfileId: string | null;
}

interface ReviewQueue {
  organizationApplications: ApplicationItem[];
  personalApplications: ApplicationItem[];
}

export default function ReviewPage() {
  const { token, me } = useAuth();
  const [queue, setQueue] = useState<ReviewQueue | null>(null);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token || !me?.profile.isOperator) return;
    setError(null);
    try {
      const data = await apiRequest<ReviewQueue>('/reviews', { token });
      setQueue(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load review queue.');
    }
  }, [token, me]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!token || !me) {
    return (
      <div className="rounded-xl border border-[#e2dac9] bg-white p-6 text-center space-y-3">
        <p>Sign in with an operator account to review applications.</p>
        <Link href="/auth/sign-in?next=/review" className="inline-flex min-h-[44px] items-center rounded-lg bg-[#1b5e3a] px-4 text-sm font-semibold text-white">
          Sign in
        </Link>
      </div>
    );
  }

  if (!me.profile.isOperator) {
    return (
      <div role="alert" className="rounded-xl border border-[#e0b4b0] bg-[#fceceb] p-6 text-sm text-[#9f2920]">
        Platform operator access is required to view this review queue.
      </div>
    );
  }

  async function decideOrg(orgId: string, appId: string, decision: 'APPROVED' | 'DECLINED' | 'SUSPENDED') {
    const reason = (reasons[appId] ?? '').trim();
    if (reason.length < 3) {
      setError('Enter a short review reason (at least 3 characters) before recording a decision.');
      return;
    }
    setError(null);
    setMsg(null);
    try {
      await apiRequest(`/organizations/${orgId}/review`, {
        method: 'POST',
        token,
        body: { decision, reason },
      });
      setMsg(`Organization marked ${decision}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Decision failed.');
    }
  }

  async function decidePersonal(vendorId: string, appId: string, decision: 'APPROVED' | 'DECLINED') {
    const reason = (reasons[appId] ?? '').trim();
    if (reason.length < 3) {
      setError('Enter a short review reason (at least 3 characters) before recording a decision.');
      return;
    }
    setError(null);
    setMsg(null);
    try {
      await apiRequest(`/vendors/${vendorId}/verification/review`, {
        method: 'POST',
        token,
        body: { decision, reason },
      });
      setMsg(`Personal vendor verification marked ${decision}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Decision failed.');
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-[#1e2420]">Operator review queue</h1>
        <p className="text-sm text-[#4b554e]">
          Review fictional organization and personal wholesale vendor applications separately. All decisions require a reason and are audited.
        </p>
      </div>

      {error && <div role="alert" className="rounded-lg border border-[#e0b4b0] bg-[#fceceb] px-4 py-3 text-sm text-[#9f2920]">{error}</div>}
      {msg && <div role="status" className="rounded-lg border border-[#b5d6c3] bg-[#e6f2eb] px-4 py-3 text-sm text-[#144a2d]">{msg}</div>}

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Vendor organization applications</h2>
        {queue?.organizationApplications.map((app) => (
          <div key={app.id} className="rounded-xl border border-[#e2dac9] bg-white p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold text-[#1e2420]">{app.organizationName ?? app.fullName}</p>
              <span className="rounded-full bg-[#f2ede3] px-3 py-1 text-xs font-medium">{en.statuses[app.status]}</span>
            </div>
            <p className="text-sm text-[#4b554e]">
              Representative: {app.fullName} ({app.verifiedEmail}) · Reg: {app.registrationDetails ?? 'None'} · {app.operatingAddress}
            </p>
            <p className="text-sm">{app.activityDescription}</p>
            {app.organizationId && (
              <div className="flex flex-wrap gap-2 pt-2">
                <input
                  placeholder="Decision reason (required)"
                  value={reasons[app.id] ?? ''}
                  onChange={(e) => setReasons((prev) => ({ ...prev, [app.id]: e.target.value }))}
                  className="min-h-[44px] flex-1 min-w-[200px] rounded-lg border border-[#cfc5b1] px-3 text-sm"
                />
                <button
                  type="button"
                  onClick={() => void decideOrg(app.organizationId!, app.id, 'APPROVED')}
                  className="min-h-[44px] rounded-lg bg-[#1b5e3a] px-4 text-sm font-semibold text-white"
                >
                  Approve
                </button>
                <button
                  type="button"
                  onClick={() => void decideOrg(app.organizationId!, app.id, 'DECLINED')}
                  className="min-h-[44px] rounded-lg border border-[#e0b4b0] bg-white px-4 text-sm font-semibold text-[#9f2920]"
                >
                  Decline
                </button>
              </div>
            )}
          </div>
        ))}
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Personal wholesale vendor verifications</h2>
        {queue?.personalApplications.map((app) => (
          <div key={app.id} className="rounded-xl border border-[#e2dac9] bg-white p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold text-[#1e2420]">{app.fullName}</p>
              <span className="rounded-full bg-[#f2ede3] px-3 py-1 text-xs font-medium">{en.statuses[app.status]}</span>
            </div>
            <p className="text-sm text-[#4b554e]">
              {app.verifiedEmail} · Contact: {app.contactNumber} · {app.operatingAddress}
            </p>
            <p className="text-sm">{app.activityDescription}</p>
            {app.vendorProfileId && (
              <div className="flex flex-wrap gap-2 pt-2">
                <input
                  placeholder="Decision reason (required)"
                  value={reasons[app.id] ?? ''}
                  onChange={(e) => setReasons((prev) => ({ ...prev, [app.id]: e.target.value }))}
                  className="min-h-[44px] flex-1 min-w-[200px] rounded-lg border border-[#cfc5b1] px-3 text-sm"
                />
                <button
                  type="button"
                  onClick={() => void decidePersonal(app.vendorProfileId!, app.id, 'APPROVED')}
                  className="min-h-[44px] rounded-lg bg-[#1b5e3a] px-4 text-sm font-semibold text-white"
                >
                  Approve
                </button>
                <button
                  type="button"
                  onClick={() => void decidePersonal(app.vendorProfileId!, app.id, 'DECLINED')}
                  className="min-h-[44px] rounded-lg border border-[#e0b4b0] bg-white px-4 text-sm font-semibold text-[#9f2920]"
                >
                  Decline
                </button>
              </div>
            )}
          </div>
        ))}
      </section>
    </div>
  );
}
