import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';
import { attachSentryTracing, initSentry } from './app/core/monitoring/sentry';

initSentry(window.location.hostname);

bootstrapApplication(App, appConfig)
  .then((appRef) => attachSentryTracing(appRef.injector))
  .catch((err) => console.error(err));
