import {
  type INestApplication,
  UnprocessableEntityException,
  ValidationPipe,
} from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ApiExceptionFilter } from './common/filters/api-exception.filter';

export function buildOpenApiDocument(app: INestApplication) {
  const config = new DocumentBuilder()
    .setTitle('AgriLoop REST API')
    .setDescription(
      'Modular REST API for the AgriLoop simulated web MVP. Fictional food, accounts and payments only.',
    )
    .setVersion('0.1.0')
    .addBearerAuth()
    .addApiKey(
      { type: 'apiKey', name: 'X-Acting-Organization-Id', in: 'header' },
      'acting-organization',
    )
    .build();

  return SwaggerModule.createDocument(app, config);
}

export function configureApp(app: INestApplication): INestApplication {
  app.setGlobalPrefix('api/v1');

  const rawOrigins = process.env.CORS_ALLOWED_ORIGINS ?? 'http://localhost:3000';
  const allowedOrigins = rawOrigins
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.enableCors({
    origin: allowedOrigins,
    credentials: true,
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Acting-Organization-Id',
      'Idempotency-Key',
    ],
    methods: ['GET', 'POST', 'OPTIONS'],
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: (errors) => {
        const details = errors.map((e) => ({
          field: e.property,
          constraints: Object.values(e.constraints ?? {}),
        }));
        return new UnprocessableEntityException({
          code: 'VALIDATION_ERROR',
          message: 'Invalid request payload.',
          details,
        });
      },
    }),
  );

  app.useGlobalFilters(new ApiExceptionFilter());

  if (process.env.NODE_ENV !== 'production') {
    const doc = buildOpenApiDocument(app);
    SwaggerModule.setup('api/v1/docs', app, doc, {
      jsonDocumentUrl: 'api/v1/docs-json',
    });
  }

  return app;
}
