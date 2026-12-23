import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import type { RequestActor } from './actor.types';

@Injectable()
export class OperatorGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<{ actor?: RequestActor }>();
    if (!req.actor || !req.actor.isOperator) {
      throw new ForbiddenException({
        code: 'OPERATOR_REQUIRED',
        message: 'Platform operator access is required for this action.',
      });
    }
    return true;
  }
}
