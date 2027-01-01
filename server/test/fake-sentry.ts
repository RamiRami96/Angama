import * as Sentry from '@sentry/node';

export function catchSentryEvents() {
  const events: Sentry.ErrorEvent[] = [];

  Sentry.init({
    dsn: 'https://key@sentry.invalid/1',
    defaultIntegrations: false,
    beforeSend: (event) => {
      events.push(event);
      return null;
    },
  });

  return events;
}

export const stopSentry = () => Sentry.close();
