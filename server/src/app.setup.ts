import { INestApplication, ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';

export function setupApp(app: INestApplication) {
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );
  app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
}
