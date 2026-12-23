import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';

interface ErrorEnvelope {
  code: string;
  message: string;
  details?: unknown;
}

const STATUS_CODE_MAP: Record<number, string> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  422: 'VALIDATION_ERROR',
  429: 'RATE_LIMITED',
  500: 'INTERNAL_ERROR',
};

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const raw = exception.getResponse();
      const payload = this.normalizeHttpResponse(status, raw);
      res.status(status).json(payload);
      return;
    }

    // Never expose internal stack traces, SQL errors, credentials, or secrets.
    this.logger.error(
      exception instanceof Error ? exception.message : 'Unhandled exception',
    );
    res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      code: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred.',
    } satisfies ErrorEnvelope);
  }

  private normalizeHttpResponse(status: number, raw: string | object): ErrorEnvelope {
    if (typeof raw === 'string') {
      return {
        code: STATUS_CODE_MAP[status] ?? 'ERROR',
        message: raw,
      };
    }

    const record = raw as Record<string, unknown>;
    const code =
      typeof record.code === 'string'
        ? record.code
        : (STATUS_CODE_MAP[status] ?? 'ERROR');
    const message =
      typeof record.message === 'string'
        ? record.message
        : Array.isArray(record.message)
          ? 'Invalid request payload.'
          : 'Request failed.';

    const envelope: ErrorEnvelope = { code, message };
    if (record.details !== undefined) {
      envelope.details = record.details;
    } else if (Array.isArray(record.message)) {
      envelope.details = record.message;
    }
    return envelope;
  }
}
