import { ErrorHandler } from '@angular/core';
import { reportSentryError } from './sentry';

/**
 * Same behaviour as `Sentry.createErrorHandler()` (log to the console, then report), but
 * without importing the SDK during bootstrap: the initial bundle stays small and the
 * error is queued until the monitoring chunk loads. See `sentry.ts`.
 */
export class SentryErrorHandler implements ErrorHandler {
  handleError(error: unknown): void {
    console.error(error);
    reportSentryError(error);
  }
}
