import 'reflect-metadata';
import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { config } from './config.js';

export async function createApp(quiet = false) {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger: quiet ? ['error'] : undefined });
  app.set('trust proxy', 1); // hosted behind one proxy, so rate limits see the visitor's address
  app.disable('x-powered-by');
  app.enableCors({ origin: config.corsOrigins });
  app.enableShutdownHooks();
  app.useGlobalPipes(new ValidationPipe({
    transform: true,
    whitelist: true,
    // One readable sentence instead of a list of rule names.
    exceptionFactory: (errors) =>
      new BadRequestException(Object.values(errors[0]?.constraints ?? {}).at(-1) ?? 'Check the form and try again.'),
  }));
  return app;
}
