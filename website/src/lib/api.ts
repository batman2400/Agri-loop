export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:3001'
).replace(/\/$/, '');

export interface ApiErrorBody {
  code: string;
  message: string;
  details?: unknown;
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/**
 * Validates internal return URLs after sign-in so external open redirects are blocked.
 */
export function validateReturnPath(raw: string | null | undefined): string {
  if (!raw || typeof raw !== 'string') return '/account';
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) {
    return '/account';
  }
  return raw;
}

export interface RequestOptions {
  method?: 'GET' | 'POST';
  body?: unknown;
  token?: string | null;
  actingOrganizationId?: string | null;
  idempotencyKey?: string;
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }
  if (options.actingOrganizationId) {
    headers['X-Acting-Organization-Id'] = options.actingOrganizationId;
  }
  if (method === 'POST') {
    headers['Content-Type'] = 'application/json';
    headers['Idempotency-Key'] = options.idempotencyKey ?? crypto.randomUUID();
  }

  const res = await fetch(`${API_BASE_URL}/api/v1${path}`, {
    method,
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    cache: 'no-store',
  });

  if (!res.ok) {
    let errorBody: ApiErrorBody = {
      code: 'HTTP_ERROR',
      message: `Request failed with status ${res.status}`,
    };
    try {
      const parsed = (await res.json()) as Partial<ApiErrorBody>;
      errorBody = {
        code: parsed.code ?? errorBody.code,
        message: parsed.message ?? errorBody.message,
        details: parsed.details,
      };
    } catch {
      // Keep fallback message
    }
    throw new ApiError(res.status, errorBody.code, errorBody.message, errorBody.details);
  }

  return (await res.json()) as T;
}

export interface MembershipSummary {
  membershipId: string;
  organizationId: string;
  organizationName: string;
  organizationType: 'VENDOR' | 'RECIPIENT';
  organizationStatus: 'PENDING' | 'APPROVED' | 'DECLINED' | 'SUSPENDED';
  role: 'OWNER' | 'MANAGER' | 'STAFF' | 'COLLECTOR';
  vendorProfileId: string | null;
}

export interface MeResponse {
  profile: {
    id: string;
    email: string;
    emailVerified: boolean;
    fullName: string;
    isOperator: boolean;
  };
  actingContext: string;
  actingOrganizationId: string | null;
  personalVendorProfile: {
    id: string;
    publicDisplayName: string;
    areaKey: string;
    verificationStatus: 'UNVERIFIED' | 'PENDING' | 'VERIFIED' | 'DECLINED';
    activeListingLimit: number;
  } | null;
  memberships: MembershipSummary[];
  activeRestrictions: Array<{
    id: string;
    role: 'CUSTOMER' | 'VENDOR';
    reason: string;
    startsAt: string;
    endsAt: string;
  }>;
  applications: Array<{
    id: string;
    applicationType: 'PERSONAL_VENDOR' | 'VENDOR_ORGANIZATION';
    status: 'PENDING' | 'APPROVED' | 'DECLINED' | 'SUSPENDED';
    organizationId: string | null;
    vendorProfileId: string | null;
    organizationName: string | null;
    submittedAt: string;
    reviews: Array<{ decision: string; reason: string; reviewedAt: string }>;
  }>;
}
