import * as Sentry from '@sentry/node';

// Keeps the real events that would go to Sentry, and sends nothing. The same settings as in src/instrument.ts.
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
