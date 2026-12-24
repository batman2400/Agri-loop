'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { Building2, LogOut, ShieldCheck, Store, User } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { en } from '@/i18n/en';
import { apiRequest } from '@/lib/api';

const AREAS = [
  { key: 'dehiwala', label: 'Dehiwala' },
  { key: 'peliyagoda', label: 'Peliyagoda' },
  { key: 'colombo-03', label: 'Colombo 03' },
  { key: 'nugegoda', label: 'Nugegoda' },
  { key: 'maharagama', label: 'Maharagama' },
];

export default function AccountPage() {
  const {
    me,
    token,
    loading,
    error,
    actingOrganizationId,
    setActingOrganizationId,
    refreshMe,
    signOut,
  } = useAuth();

  const [msg, setMsg] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // Personal vendor setup
  const [displayName, setDisplayName] = useState('');
  const [vendorArea, setVendorArea] = useState('dehiwala');

  // Personal wholesale verification
  const [contactNumber, setContactNumber] = useState('');
  const [operatingAddress, setOperatingAddress] = useState('');
  const [activityDescription, setActivityDescription] = useState('');
  const [personalRegOptional, setPersonalRegOptional] = useState('');

  // New organization application
  const [orgName, setOrgName] = useState('');
  const [orgType, setOrgType] = useState<'VENDOR' | 'RECIPIENT'>('VENDOR');
  const [orgArea, setOrgArea] = useState('dehiwala');
  const [orgReg, setOrgReg] = useState('');
  const [orgPhone, setOrgPhone] = useState('');
  const [orgAddress, setOrgAddress] = useState('');
  const [orgActivity, setOrgActivity] = useState('');

  if (loading) {
    return <p className="text-sm text-[#4b554e]">Loading your account…</p>;
  }

  if (!me || !token) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-[#e2dac9] bg-white p-8 text-center space-y-4">
        <h1 className="text-2xl font-bold">Sign in to view your account</h1>
        <p className="text-sm text-[#4b554e]">
          Manage personal selling, wholesale verification, organizations and pickup roles.
        </p>
        <Link
          href="/auth/sign-in?next=/account"
          className="inline-flex min-h-[44px] items-center rounded-lg bg-[#1b5e3a] px-5 text-sm font-semibold text-white hover:bg-[#144a2d]"
        >
          {en.nav.signIn}
        </Link>
      </div>
    );
  }

  async function handleSetupPersonalVendor(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    setFormError(null);
    try {
      await apiRequest('/vendors', {
        method: 'POST',
        token,
        body: {
          ownerType: 'PERSONAL',
          publicDisplayName: displayName,
          areaKey: vendorArea,
        },
      });
      setMsg('Personal vendor profile created. You can publish up to 3 active retail offers.');
      await refreshMe();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to create vendor profile.');
    }
  }

  async function handleRequestVerification(e: FormEvent) {
    e.preventDefault();
    if (!me?.personalVendorProfile) return;
    setMsg(null);
    setFormError(null);
    try {
      await apiRequest(`/vendors/${me.personalVendorProfile.id}/verification`, {
        method: 'POST',
        token,
        body: {
          fullName: me.profile.fullName,
          contactNumber,
          operatingAddress,
          activityDescription,
          ...(personalRegOptional.trim() ? { registrationDetails: personalRegOptional.trim() } : {}),
        },
      });
      setMsg('Wholesale verification request submitted for manual operator review.');
      await refreshMe();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to submit request.');
    }
  }

  async function handleCreateOrg(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    setFormError(null);
    try {
      await apiRequest('/organizations', {
        method: 'POST',
        token,
        body: {
          name: orgName,
          organizationType: orgType,
          areaKey: orgArea,
          registrationDetails: orgReg,
          contactNumber: orgPhone,
          operatingAddress: orgAddress,
          activityDescription: orgActivity,
        },
      });
      setMsg('Organization application submitted for manual operator review. Your personal access remains unchanged.');
      setOrgName('');
      setOrgReg('');
      setOrgPhone('');
      setOrgAddress('');
      setOrgActivity('');
      await refreshMe();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to submit organization application.');
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#1e2420]">{me.profile.fullName}</h1>
          <p className="text-sm text-[#4b554e]">
            {me.profile.email} · {me.profile.emailVerified ? 'Email verified' : 'Email verification pending'}
            {me.profile.isOperator && ' · Platform Operator'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void signOut()}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#e2dac9] bg-white px-4 text-sm font-medium text-[#1e2420] hover:bg-[#f2ede3]"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          {en.nav.signOut}
        </button>
      </div>

      {(error || formError) && (
        <div role="alert" className="rounded-lg border border-[#e0b4b0] bg-[#fceceb] px-4 py-3 text-sm text-[#9f2920]">
          {formError ?? error}
        </div>
      )}
      {msg && (
        <div role="status" className="rounded-lg border border-[#b5d6c3] bg-[#e6f2eb] px-4 py-3 text-sm text-[#144a2d]">
          {msg}
        </div>
      )}

      {/* Context Switcher */}
      <section className="rounded-xl border border-[#e2dac9] bg-white p-6 space-y-4">
        <h2 className="text-lg font-semibold text-[#1e2420]">Active context</h2>
        <p className="text-sm text-[#4b554e]">
          Switching context updates which role you act as. Drafts always remain with their owning vendor.
        </p>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <button
            type="button"
            onClick={() => setActingOrganizationId(null)}
            className={`flex min-h-[64px] items-start gap-3 rounded-xl border p-4 text-left ${
              actingOrganizationId === null
                ? 'border-[#1b5e3a] bg-[#e6f2eb]'
                : 'border-[#e2dac9] bg-[#faf8f3] hover:bg-[#f2ede3]'
            }`}
          >
            <User className="mt-0.5 h-5 w-5 shrink-0 text-[#1b5e3a]" aria-hidden="true" />
            <div>
              <p className="font-semibold text-[#1e2420]">Personal</p>
              <p className="text-xs text-[#4b554e]">Buy, claim donations &amp; personal selling</p>
            </div>
          </button>

          {me.memberships.map((m) => (
            <div
              key={m.membershipId}
              className={`flex flex-col justify-between gap-2 rounded-xl border p-4 ${
                actingOrganizationId === m.organizationId
                  ? 'border-[#1b5e3a] bg-[#e6f2eb]'
                  : 'border-[#e2dac9] bg-[#faf8f3]'
              }`}
            >
              <button
                type="button"
                onClick={() => setActingOrganizationId(m.organizationId)}
                className="flex items-start gap-3 text-left"
              >
                <Building2 className="mt-0.5 h-5 w-5 shrink-0 text-[#1b5e3a]" aria-hidden="true" />
                <div>
                  <p className="font-semibold text-[#1e2420]">{m.organizationName}</p>
                  <p className="text-xs text-[#4b554e]">
                    {en.roles[m.role]} · {m.organizationType} · {en.statuses[m.organizationStatus]}
                  </p>
                </div>
              </button>
              <Link
                href={`/organizations/${m.organizationId}`}
                className="text-xs font-semibold text-[#1b5e3a] underline"
              >
                Open team &amp; organization →
              </Link>
            </div>
          ))}
        </div>

        {me.profile.isOperator && (
          <div className="pt-2">
            <Link
              href="/review"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#1b5e3a] px-4 text-sm font-semibold text-white hover:bg-[#144a2d]"
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              Open operator review queue
            </Link>
          </div>
        )}
      </section>

      {/* Personal Vendor Setup & Wholesale Verification */}
      <section className="rounded-xl border border-[#e2dac9] bg-white p-6 space-y-4">
        <h2 className="flex items-center gap-2 text-lg font-semibold text-[#1e2420]">
          <Store className="h-5 w-5 text-[#1b5e3a]" aria-hidden="true" />
          Sell or donate as yourself
        </h2>

        {me.personalVendorProfile ? (
          <div className="space-y-4">
            <div className="rounded-lg border border-[#e2dac9] bg-[#faf8f3] p-4 text-sm space-y-1">
              <p className="font-semibold">{me.personalVendorProfile.publicDisplayName}</p>
              <p className="text-[#4b554e]">
                Area: {me.personalVendorProfile.areaKey} · Status:{' '}
                <span className="font-medium text-[#1e2420]">
                  {en.statuses[me.personalVendorProfile.verificationStatus]}
                </span>
              </p>
              <p className="text-[#4b554e]">
                Active listing limit: {me.personalVendorProfile.activeListingLimit} (fully held offers still occupy a slot until closed)
              </p>
              <div className="pt-2">
                <Link
                  href="/sell"
                  className="inline-flex min-h-[44px] items-center rounded-lg bg-[#1b5e3a] px-4 text-xs font-semibold text-white hover:bg-[#144a2d]"
                >
                  Open vendor offers &amp; drafts →
                </Link>
              </div>
            </div>

            {me.applications.filter((a) => a.applicationType === 'PERSONAL_VENDOR').slice(0, 1).map((app) => (
              <div key={app.id} className="rounded-lg border border-[#e2dac9] bg-white p-3.5 text-xs space-y-1">
                <p className="font-semibold text-[#1e2420]">
                  Latest personal wholesale verification: {en.statuses[app.status]}
                </p>
                {app.reviews[0] ? (
                  <p className="text-[#4b554e]">
                    Operator note: {app.reviews[0].reason}
                  </p>
                ) : (
                  <p className="text-[#4b554e]">
                    Manual operator review pending. Wholesale purchases and retail selling remain active.
                  </p>
                )}
              </div>
            ))}

            {(me.personalVendorProfile.verificationStatus === 'UNVERIFIED' ||
              me.personalVendorProfile.verificationStatus === 'DECLINED') && (
              <form onSubmit={handleRequestVerification} className="space-y-3 border-t border-[#e2dac9] pt-4">
                <h3 className="font-semibold text-[#1e2420]">Request wholesale verification</h3>
                <p className="text-xs text-[#4b554e]">
                  {en.auth.fictionalNotice} Supporting photographs of the operation are optional and private.
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <input
                    required
                    placeholder="Contact number (review only, no OTP)"
                    value={contactNumber}
                    onChange={(e) => setContactNumber(e.target.value)}
                    className="min-h-[44px] rounded-lg border border-[#cfc5b1] px-3 text-sm"
                  />
                  <input
                    required
                    placeholder="Operating address (fictional)"
                    value={operatingAddress}
                    onChange={(e) => setOperatingAddress(e.target.value)}
                    className="min-h-[44px] rounded-lg border border-[#cfc5b1] px-3 text-sm"
                  />
                </div>
                <input
                  placeholder="Business registration details (optional for individuals)"
                  value={personalRegOptional}
                  onChange={(e) => setPersonalRegOptional(e.target.value)}
                  className="min-h-[44px] w-full rounded-lg border border-[#cfc5b1] px-3 text-sm"
                />
                <textarea
                  required
                  placeholder="Describe your food or farming activity (fictional)"
                  value={activityDescription}
                  onChange={(e) => setActivityDescription(e.target.value)}
                  className="min-h-[80px] w-full rounded-lg border border-[#cfc5b1] p-3 text-sm"
                />
                <button
                  type="submit"
                  className="min-h-[44px] rounded-lg bg-[#1b5e3a] px-4 text-sm font-semibold text-white hover:bg-[#144a2d]"
                >
                  Submit personal wholesale verification
                </button>
              </form>
            )}
          </div>
        ) : (
          <form onSubmit={handleSetupPersonalVendor} className="space-y-3">
            <p className="text-sm text-[#4b554e]">
              No organization needed. Publish up to 3 active retail offers after email verification.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                required
                placeholder="Public vendor name (e.g. Kasun Home Kitchen)"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="min-h-[44px] rounded-lg border border-[#cfc5b1] px-3 text-sm"
              />
              <select
                value={vendorArea}
                onChange={(e) => setVendorArea(e.target.value)}
                className="min-h-[44px] rounded-lg border border-[#cfc5b1] bg-white px-3 text-sm"
              >
                {AREAS.map((a) => (
                  <option key={a.key} value={a.key}>{a.label}</option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              className="min-h-[44px] rounded-lg bg-[#1b5e3a] px-4 text-sm font-semibold text-white hover:bg-[#144a2d]"
            >
              Create personal vendor profile
            </button>
          </form>
        )}
      </section>

      {/* Apply for a new Organization */}
      <section className="rounded-xl border border-[#e2dac9] bg-white p-6 space-y-4">
        <h2 className="text-lg font-semibold text-[#1e2420]">Apply for a vendor or recipient organization</h2>
        <p className="text-xs text-[#4b554e]">{en.auth.fictionalNotice}</p>

        <form onSubmit={handleCreateOrg} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <input
              required
              placeholder="Organization name (fictional)"
              value={orgName}
              onChange={(e) => setOrgName(e.target.value)}
              className="min-h-[44px] rounded-lg border border-[#cfc5b1] px-3 text-sm"
            />
            <select
              value={orgType}
              onChange={(e) => setOrgType(e.target.value as 'VENDOR' | 'RECIPIENT')}
              className="min-h-[44px] rounded-lg border border-[#cfc5b1] bg-white px-3 text-sm"
            >
              <option value="VENDOR">Vendor organization</option>
              <option value="RECIPIENT">Recipient organization</option>
            </select>
            <select
              value={orgArea}
              onChange={(e) => setOrgArea(e.target.value)}
              className="min-h-[44px] rounded-lg border border-[#cfc5b1] bg-white px-3 text-sm"
            >
              {AREAS.map((a) => (
                <option key={a.key} value={a.key}>{a.label}</option>
              ))}
            </select>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              required
              placeholder="Business / NGO registration details (fictional)"
              value={orgReg}
              onChange={(e) => setOrgReg(e.target.value)}
              className="min-h-[44px] rounded-lg border border-[#cfc5b1] px-3 text-sm"
            />
            <input
              required
              placeholder="Contact number (review only, no OTP)"
              value={orgPhone}
              onChange={(e) => setOrgPhone(e.target.value)}
              className="min-h-[44px] rounded-lg border border-[#cfc5b1] px-3 text-sm"
            />
          </div>
          <input
            required
            placeholder="Operating address (fictional)"
            value={orgAddress}
            onChange={(e) => setOrgAddress(e.target.value)}
            className="min-h-[44px] w-full rounded-lg border border-[#cfc5b1] px-3 text-sm"
          />
          <textarea
            required
            placeholder="Organization food activity description (fictional)"
            value={orgActivity}
            onChange={(e) => setOrgActivity(e.target.value)}
            className="min-h-[80px] w-full rounded-lg border border-[#cfc5b1] p-3 text-sm"
          />
          <button
            type="submit"
            className="min-h-[44px] rounded-lg bg-[#1b5e3a] px-4 text-sm font-semibold text-white hover:bg-[#144a2d]"
          >
            Submit organization application
          </button>
        </form>
      </section>
    </div>
  );
}
