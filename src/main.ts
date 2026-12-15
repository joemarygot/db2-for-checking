/** Angular Imports */
import { bootstrapApplication } from '@angular/platform-browser';

/** Local Imports */
import { App } from './app/app';
import { appConfig } from './app/app.config';
import { installMockFetch } from './app/core/mocks/mock-fetch';

installMockFetch();

bootstrapApplication(App, appConfig).catch(() => undefined);
