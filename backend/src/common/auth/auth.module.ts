import { Global, Module } from '@nestjs/common';
import { OperatorGuard } from './operator.guard';
import { SupabaseAuthGuard } from './supabase-auth.guard';
import { TokenVerifierService } from './token-verifier.service';

@Global()
@Module({
  providers: [TokenVerifierService, SupabaseAuthGuard, OperatorGuard],
  exports: [TokenVerifierService, SupabaseAuthGuard, OperatorGuard],
})
export class AuthModule {}
