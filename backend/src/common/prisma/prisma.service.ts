import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import type { RequestActor } from '../auth/actor.types';

/**
 * PrismaService wraps PostgreSQL access and guarantees transaction-local
 * session settings for RLS policies on pooled connections.
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  async onModuleInit(): Promise<void> {
    const dbUrl = process.env.DATABASE_URL ?? '';
    if (
      process.env.SKIP_DB_CONNECT_ON_BOOT === 'true' ||
      !dbUrl ||
      dbUrl.includes('<REPLACE_WITH_')
    ) {
      return;
    }
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    const dbUrl = process.env.DATABASE_URL ?? '';
    if (
      process.env.SKIP_DB_CONNECT_ON_BOOT === 'true' ||
      !dbUrl ||
      dbUrl.includes('<REPLACE_WITH_')
    ) {
      return;
    }
    await this.$disconnect();
  }

  /**
   * Executes a callback inside a transaction with transaction-local PostgreSQL
   * actor context (`is_local = true`). Prevents pooled connections from leaking
   * identity between consecutive requests from different accounts.
   */
  async runAsActor<T>(
    actor: Pick<RequestActor, 'profileId' | 'supabaseAuthId' | 'isOperator'>,
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    return this.$transaction(async (tx) => {
      await tx.$executeRaw`
        SELECT
          set_config('app.current_profile_id', ${actor.profileId}, true),
          set_config('app.current_auth_id', ${actor.supabaseAuthId}, true),
          set_config('app.is_operator', ${actor.isOperator ? 'true' : 'false'}, true)
      `;
      return fn(tx);
    });
  }
}
