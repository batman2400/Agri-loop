import { ConflictException, UnprocessableEntityException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { createHash } from 'crypto';
import type { RequestActor } from '../auth/actor.types';

const KEY_PATTERN = /^[A-Za-z0-9_\-:.]{8,128}$/;

export function requireIdempotencyKey(raw: string | string[] | undefined): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value || !KEY_PATTERN.test(value.trim())) {
    throw new UnprocessableEntityException({
      code: 'IDEMPOTENCY_KEY_REQUIRED',
      message: 'Send a client-generated Idempotency-Key header (8–128 URL-safe characters) with every change.',
    });
  }
  return value.trim();
}

/** Stable JSON so semantically identical payloads share a fingerprint. */
function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value) ?? 'null';
  }
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(',')}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(',')}}`;
}

export function fingerprintInput(input: unknown): string {
  return createHash('sha256').update(stableStringify(input)).digest('hex');
}

/**
 * Durable idempotent command runner (docs/02 "Retries", docs/03 "One transaction per stock change").
 *
 * Runs inside the caller's transaction. The operation row is claimed with
 * `INSERT … ON CONFLICT DO NOTHING`; a concurrent retry blocks on the unique index until the
 * first attempt commits, then replays the stored result. Changing the payload under the same
 * key is a conflict. A rolled-back command leaves no operation row, so a retry re-executes.
 */
export async function runIdempotent<T extends Prisma.InputJsonValue>(
  tx: Prisma.TransactionClient,
  actor: Pick<RequestActor, 'profileId' | 'actingContext'>,
  action: string,
  key: string,
  input: unknown,
  handler: () => Promise<{ resultId: string; response: T }>,
): Promise<{ replayed: boolean; response: T }> {
  const fingerprint = fingerprintInput(input);

  const claimed = await tx.$executeRaw`
    INSERT INTO "operations" ("id", "actor_profile_id", "acting_context", "action", "idempotency_key", "input_fingerprint")
    VALUES (gen_random_uuid(), ${actor.profileId}::uuid, ${actor.actingContext}, ${action}, ${key}, ${fingerprint})
    ON CONFLICT ("actor_profile_id", "acting_context", "action", "idempotency_key") DO NOTHING
  `;

  if (claimed === 0) {
    const existing = await tx.operation.findUnique({
      where: {
        actorProfileId_actingContext_action_idempotencyKey: {
          actorProfileId: actor.profileId,
          actingContext: actor.actingContext,
          action,
          idempotencyKey: key,
        },
      },
    });
    if (!existing) {
      throw new ConflictException({
        code: 'OPERATION_IN_PROGRESS',
        message: 'This operation is still being processed. Check its status before retrying.',
      });
    }
    if (existing.inputFingerprint !== fingerprint) {
      throw new ConflictException({
        code: 'IDEMPOTENCY_KEY_REUSED',
        message: 'This Idempotency-Key was already used with different input.',
      });
    }
    if (existing.responsePayload === null) {
      throw new ConflictException({
        code: 'OPERATION_IN_PROGRESS',
        message: 'This operation is still being processed. Check its status before retrying.',
      });
    }
    return { replayed: true, response: existing.responsePayload as T };
  }

  const { resultId, response } = await handler();
  await tx.operation.update({
    where: {
      actorProfileId_actingContext_action_idempotencyKey: {
        actorProfileId: actor.profileId,
        actingContext: actor.actingContext,
        action,
        idempotencyKey: key,
      },
    },
    data: { resultId, responsePayload: response },
  });
  return { replayed: false, response };
}
