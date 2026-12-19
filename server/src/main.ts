import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { ConsoleLogger, ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { join } from 'path';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: new ConsoleLogger({ json: process.env.NODE_ENV === 'production' }),
  });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true }))
  app.useStaticAssets(join(process.cwd(), 'uploads'), { prefix: '/uploads' })
  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
