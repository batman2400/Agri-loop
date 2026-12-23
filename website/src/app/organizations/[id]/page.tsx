'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '@/components/AuthProvider';
import { en } from '@/i18n/en';
import { apiRequest } from '@/lib/api';

interface OrgDetail {
  id: string;
  name: string;
  organizationType: 'VENDOR' | 'RECIPIENT';
  status: 'PENDING' | 'APPROVED' | 'DECLINED' | 'SUSPENDED';
  areaKey: string;
  actorRole: 'OWNER' | 'MANAGER' | 'STAFF' | 'COLLECTOR' | null;
  members: Array<{
    membershipId: string;
    profileId: string;
    fullName: string;
    email: string;
    role: 'OWNER' | 'MANAGER' | 'STAFF' | 'COLLECTOR';
    status: string;
  }>;
}

interface FinancialsResponse {
  currency: string;
  commissionMinor: number;
  completedSalesCount: number;
  completedDonationsCount: number;
  totalSalesMinor: number;
  label: string;
}

export default function OrganizationPage() {
  const params = useParams<{ id: string }>();
  const orgId = params.id;
  const { token, me } = useAuth();

  const [org, setOrg] = useState<OrgDetail | null>(null);
  const [financials, setFinancials] = useState<FinancialsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'MANAGER' | 'STAFF' | 'COLLECTOR'>('STAFF');
  const [transferTarget, setTransferTarget] = useState('');
  const [transferReason, setTransferReason] = useState('');

  const load = useCallback(async () => {
    if (!token || !orgId) return;
    setError(null);
    try {
      const data = await apiRequest<OrgDetail>(`/organizations/${orgId}`, { token });
      setOrg(data);
      if (data.actorRole === 'OWNER' || data.actorRole === 'MANAGER') {
        try {
          const fin = await apiRequest<FinancialsResponse>(`/organizations/${orgId}/financials`, { token });
          setFinancials(fin);
        } catch {
          setFinancials(null);
        }
      } else {
        setFinancials(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load organization.');
    }
  }, [token, orgId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!token || !me) {
    return (
      <div className="rounded-xl border border-[#e2dac9] bg-white p-6 text-center space-y-3">
        <p>Sign in to view organization team settings.</p>
        <Link href="/auth/sign-in" className="inline-flex min-h-[44px] items-center rounded-lg bg-[#1b5e3a] px-4 text-sm font-semibold text-white">
          Sign in
        </Link>
      </div>
    );
  }

  async function handleAddMember(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setMsg(null);
    try {
      await apiRequest(`/organizations/${orgId}/members`, {
        method: 'POST',
        token,
        body: { email: inviteEmail, role: inviteRole },
      });
      setInviteEmail('');
      setMsg('Member added.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add member.');
    }
  }

  async function handleRemove(memberId: string) {
    setError(null);
    setMsg(null);
    try {
      await apiRequest(`/organizations/${orgId}/members/${memberId}/remove`, {
        method: 'POST',
        token,
      });
      setMsg('Member removed.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove member.');
    }
  }

  async function handleTransfer(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setMsg(null);
    try {
      await apiRequest(`/organizations/${orgId}/transfer`, {
        method: 'POST',
        token,
        body: { newOwnerProfileId: transferTarget, reason: transferReason },
      });
      setTransferReason('');
      setMsg('Ownership transferred. You are now a Manager.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to transfer ownership.');
    }
  }

  return (
    <div className="space-y-6">
      <Link href="/account" className="text-sm font-medium text-[#1b5e3a] underline">
        ← Back to Account
      </Link>

      {error && (
        <div role="alert" className="rounded-lg border border-[#e0b4b0] bg-[#fceceb] px-4 py-3 text-sm text-[#9f2920]">
          {error}
        </div>
      )}
      {msg && (
        <div role="status" className="rounded-lg border border-[#b5d6c3] bg-[#e6f2eb] px-4 py-3 text-sm text-[#144a2d]">
          {msg}
        </div>
      )}

      {org && (
        <>
          <div className="rounded-xl border border-[#e2dac9] bg-white p-6 space-y-2">
            <h1 className="text-2xl font-bold text-[#1e2420]">{org.name}</h1>
            <p className="text-sm text-[#4b554e]">
              {org.organizationType} · {en.statuses[org.status]} · Area: {org.areaKey} · Your role:{' '}
              <span className="font-semibold text-[#1e2420]">
                {org.actorRole ? en.roles[org.actorRole] : 'Operator view'}
              </span>
            </p>
          </div>

          <section className="rounded-xl border border-[#e2dac9] bg-white p-6 space-y-4">
            <h2 className="text-lg font-semibold">Team members</h2>
            <div className="space-y-2">
              {org.members.map((m) => (
                <div
                  key={m.membershipId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#e2dac9] bg-[#faf8f3] px-4 py-3"
                >
                  <div>
                    <p className="font-medium text-[#1e2420]">{m.fullName}</p>
                    <p className="text-xs text-[#4b554e]">
                      {m.email} · {en.roles[m.role]}
                    </p>
                  </div>
                  {(org.actorRole === 'OWNER' && m.role !== 'OWNER') ||
                  (org.actorRole === 'MANAGER' && (m.role === 'STAFF' || m.role === 'COLLECTOR')) ? (
                    <button
                      type="button"
                      onClick={() => void handleRemove(m.membershipId)}
                      className="min-h-[44px] rounded-lg border border-[#e0b4b0] bg-white px-3 text-xs font-semibold text-[#9f2920] hover:bg-[#fceceb]"
                    >
                      Remove
                    </button>
                  ) : null}
                </div>
              ))}
            </div>

            {(org.actorRole === 'OWNER' || org.actorRole === 'MANAGER') && (
              <form onSubmit={handleAddMember} className="grid gap-3 border-t border-[#e2dac9] pt-4 sm:grid-cols-3">
                <input
                  required
                  type="email"
                  placeholder="Member email address"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  className="min-h-[44px] rounded-lg border border-[#cfc5b1] px-3 text-sm"
                />
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as 'MANAGER' | 'STAFF' | 'COLLECTOR')}
                  className="min-h-[44px] rounded-lg border border-[#cfc5b1] bg-white px-3 text-sm"
                >
                  {org.actorRole === 'OWNER' && <option value="MANAGER">Manager</option>}
                  <option value="STAFF">Staff</option>
                  <option value="COLLECTOR">Collector</option>
                </select>
                <button
                  type="submit"
                  className="min-h-[44px] rounded-lg bg-[#1b5e3a] px-4 text-sm font-semibold text-white hover:bg-[#144a2d]"
                >
                  Add member
                </button>
              </form>
            )}
          </section>

          {financials && (
            <section className="rounded-xl border border-[#e2dac9] bg-white p-6 space-y-2">
              <h2 className="text-lg font-semibold">Simulated financial summary</h2>
              <p className="text-xs text-[#4b554e]">{financials.label}</p>
              <div className="grid gap-3 pt-2 sm:grid-cols-3">
                <div className="rounded-lg bg-[#faf8f3] p-4">
                  <p className="text-xs text-[#4b554e]">Reported sales (LKR)</p>
                  <p className="text-xl font-bold">{(financials.totalSalesMinor / 100).toFixed(2)}</p>
                </div>
                <div className="rounded-lg bg-[#faf8f3] p-4">
                  <p className="text-xs text-[#4b554e]">Platform commission</p>
                  <p className="text-xl font-bold">LKR 0.00</p>
                </div>
                <div className="rounded-lg bg-[#faf8f3] p-4">
                  <p className="text-xs text-[#4b554e]">Completed sales / donations</p>
                  <p className="text-xl font-bold">
                    {financials.completedSalesCount} / {financials.completedDonationsCount}
                  </p>
                </div>
              </div>
            </section>
          )}

          {org.actorRole === 'OWNER' && (
            <section className="rounded-xl border border-[#d5c39c] bg-[#fdf2e6]/60 p-6 space-y-3">
              <h2 className="text-lg font-semibold text-[#6e3a0c]">Transfer ownership (Owner only)</h2>
              <form onSubmit={handleTransfer} className="grid gap-3 sm:grid-cols-3">
                <select
                  required
                  value={transferTarget}
                  onChange={(e) => setTransferTarget(e.target.value)}
                  className="min-h-[44px] rounded-lg border border-[#d5c39c] bg-white px-3 text-sm"
                >
                  <option value="">Select active member…</option>
                  {org.members
                    .filter((m) => m.profileId !== me.profile.id)
                    .map((m) => (
                      <option key={m.profileId} value={m.profileId}>
                        {m.fullName} ({en.roles[m.role]})
                      </option>
                    ))}
                </select>
                <input
                  required
                  placeholder="Reason for ownership transfer"
                  value={transferReason}
                  onChange={(e) => setTransferReason(e.target.value)}
                  className="min-h-[44px] rounded-lg border border-[#d5c39c] bg-white px-3 text-sm"
                />
                <button
                  type="submit"
                  className="min-h-[44px] rounded-lg bg-[#6e3a0c] px-4 text-sm font-semibold text-white"
                >
                  Transfer ownership
                </button>
              </form>
            </section>
          )}
        </>
      )}
    </div>
  );
}
