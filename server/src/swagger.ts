import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, OpenAPIObject, SwaggerModule } from '@nestjs/swagger';

export const DOCS_PATH = 'docs';

export function buildApiDocument(app: INestApplication): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle('Angama API')
    .setDescription(
      [
        'API of the Angama app: speaking clubs, applications to join them, and your profile.',
        '',
        '**Log in first.** Call `POST /v1/auth/login`, copy the `token` from the answer, press **Authorize** and paste it.',
        '',
        '**Errors** always have the same shape (`statusCode`, `message`, `requestId`). Every response has an `x-request-id` header.',
        '',
        '**Rate limits:** 100 requests a minute per IP address, and 5 a minute for login and register. Over the limit the answer is `429` with a `Retry-After` header.',
      ].join('\n'),
    )
    .setVersion('1.0')
    .addBearerAuth()
    .build();

  return SwaggerModule.createDocument(app, config);
}

export function setupSwagger(app: INestApplication) {
  SwaggerModule.setup(DOCS_PATH, app, buildApiDocument(app), {
    jsonDocumentUrl: `${DOCS_PATH}/json`,
    swaggerOptions: { persistAuthorization: true },
  });
}
