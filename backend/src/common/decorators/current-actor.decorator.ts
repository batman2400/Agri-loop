import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { RequestActor } from '../auth/actor.types';

export const CurrentActor = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): RequestActor => {
    const request = ctx.switchToHttp().getRequest<{ actor: RequestActor }>();
    return request.actor;
  },
);
