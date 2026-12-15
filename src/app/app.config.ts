/** Angular Imports */
import {
    provideHttpClient,
    withFetch,
    withInterceptors,
    withInterceptorsFromDi,
} from '@angular/common/http';
import {
    ApplicationConfig,
    provideBrowserGlobalErrorListeners,
    provideZonelessChangeDetection,
} from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';

/** Core Imports */
import { provideEnvironmentInitializer } from '@core';
import { mockBackendInterceptor } from '@core/mocks/mock-backend.interceptor';

/** Local Imports */
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
    providers: [
        provideBrowserGlobalErrorListeners(),
        provideZonelessChangeDetection(),
        provideRouter(routes, withComponentInputBinding()),
        provideHttpClient(
            withFetch(),
            withInterceptors([mockBackendInterceptor]),
            withInterceptorsFromDi(),
        ),
        provideEnvironmentInitializer(),
    ],
};
