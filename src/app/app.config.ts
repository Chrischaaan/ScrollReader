import { provideHttpClient } from '@angular/common/http';
import {
  ApplicationConfig,
  ApplicationRef,
  inject,
  isDevMode,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
  provideZonelessChangeDetection,
} from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideServiceWorker, SwUpdate } from '@angular/service-worker';
import { concat, first, interval } from 'rxjs';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZonelessChangeDetection(),
    provideRouter(routes),
    provideHttpClient(),
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerWhenStable:30000',
      updateViaCache: 'none',
    }),
    provideAppInitializer((): void => {
      const swUpdate = inject(SwUpdate);
      const appRef = inject(ApplicationRef);

      if (!swUpdate.isEnabled) {
        return;
      }

      const appIsStable$ = appRef.isStable.pipe(first((isStable) => isStable === true));
      const everySixHours$ = interval(6 * 60 * 60 * 1000);
      concat(appIsStable$, everySixHours$).subscribe(() => {
        swUpdate.checkForUpdate().catch(() => undefined);
      });

      swUpdate.versionUpdates.subscribe((event) => {
        if (event.type === 'VERSION_READY') {
          location.reload();
        }
      });
    }),
  ],
};
