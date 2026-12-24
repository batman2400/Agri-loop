import type { Prisma } from '@prisma/client';

/**
 * Supabase Realtime signal helpers (docs/03-architecture.md "Live availability").
 *
 * Revisions are bumped inside the same transaction as the business change through
 * SECURITY DEFINER functions so the runtime role never needs write access to the
 * revision tables. IDs are passed to PostgreSQL which locks rows in stable key order.
 * No listing rows, references or private details travel through Realtime — only a
 * public area key / the caller's own Auth id and a monotonically increasing revision.
 */
export async function bumpCatalogRevision(
  tx: Prisma.TransactionClient,
  areaKeys: Array<string | null | undefined>,
): Promise<void> {
  const keys = [...new Set(areaKeys.filter((k): k is string => Boolean(k)))].sort();
  if (keys.length === 0) return;
  await tx.$executeRaw`SELECT bump_catalog_revision(${keys}::text[])`;
}

export async function bumpInboxRevision(
  tx: Prisma.TransactionClient,
  profileIds: Array<string | null | undefined>,
): Promise<void> {
  const ids = [...new Set(profileIds.filter((id): id is string => Boolean(id)))].sort();
  if (ids.length === 0) return;
  await tx.$executeRaw`SELECT bump_inbox_revision(${ids}::uuid[])`;
}
