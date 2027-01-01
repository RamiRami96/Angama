import type { INestApplication } from '@nestjs/common';
import helmet from 'helmet';

export function setupApp(app: INestApplication) {
  app.use(helmet());
}
