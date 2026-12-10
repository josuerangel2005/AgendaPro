import type { EnvironmentInjector } from '@angular/core';
import { scrubDeep, sentryEnvironment, sentryTracesSampleRate } from './sentry-scrub';

/** Public by design: a browser DSN only lets a page send events to this one project. */
const SENTRY_DSN =
  'https://bd4d7a6f44319dab44e5d8506093d16d@o4512540405923840.ingest.us.sentry.io/4512540420079616';

/** Errors queued while the SDK chunk is still in flight. */
const MAX_PENDING_ERRORS = 20;

type SentryAngular = typeof import('@sentry/angular');

/** The loaded SDK, or `null` while its lazy chunk is still on the wire. */
let sdk: SentryAngular | null = null;

/** Errors raised before the SDK arrived; reported as soon as it does. */
const pending: unknown[] = [];

/**
 * Starts error and performance monitoring. The SDK is not needed to paint the first
 * screen, so it travels in its own lazy chunk instead of the initial bundle; anything
 * that fails before it arrives waits here and is reported once it loads. No Session
 * Replay: the screens show patients' names and phones.
 */
export function initSentry(hostname: string): void {
  const environment = sentryEnvironment(hostname);
  void import('@sentry/angular')
    .then((Sentry) => {
      Sentry.init({
        dsn: SENTRY_DSN,
        environment,
        // Booking bodies and the session carry patients' names, phones and tokens: collect none.
        dataCollection: {
          userInfo: false,
          cookies: false,
          httpHeaders: false,
          httpBodies: [],
          urlQueryParams: false,
        },
        integrations: [Sentry.browserTracingIntegration()],
        tracesSampleRate: sentryTracesSampleRate(environment),
        // The API is reached on the same origin through the Vercel rewrite.
        tracePropagationTargets: [/^\/api\//],
        beforeSend: (event) => scrubDeep(event),
        beforeSendTransaction: (event) => scrubDeep(event),
        beforeBreadcrumb: (breadcrumb) => scrubDeep(breadcrumb),
      });
      sdk = Sentry;
      for (const error of pending.splice(0)) Sentry.captureException(error);
    })
    .catch(() => {
      // Monitoring is best effort: a blocked chunk must never break the app.
    });
}

/** Reports an uncaught error to Sentry, queuing it while the lazy chunk is still loading. */
export function reportSentryError(error: unknown): void {
  if (sdk) {
    sdk.captureException(error);
    return;
  }
  if (pending.length < MAX_PENDING_ERRORS) pending.push(error);
}

/**
 * Instantiates the Angular `TraceService` (page-load and navigation traces named after the
 * route) once the router exists. It lives in the same lazy chunk as the SDK, so it is
 * created here instead of being provided during bootstrap.
 */
export async function attachSentryTracing(injector: EnvironmentInjector): Promise<void> {
  try {
    const Sentry = await import('@sentry/angular');
    injector.get(Sentry.TraceService);
  } catch {
    // Monitoring is best effort.
  }
}
