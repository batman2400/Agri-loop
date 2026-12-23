import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { configureApp } from './app.factory';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  configureApp(app);
  const port = Number.parseInt(process.env.PORT ?? '3001', 10);
  await app.listen(port);
  console.log(`AgriLoop API listening on http://localhost:${port}/api/v1`);
}

bootstrap().catch((err) => {
  console.error('Failed to start AgriLoop API:', err);
  process.exit(1);
});
