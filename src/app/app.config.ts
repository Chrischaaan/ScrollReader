import { DOCUMENT } from '@angular/common';
import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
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
import { environment } from '@sr/environments/environment';
import { provideApi } from '@sr/shared/api';
import { concat, first, interval } from 'rxjs';
import { routes } from './app.routes';

const SW_RELOAD_GUARD_KEY = 'sr-sw-reloaded-hash';
const SW_UNRECOVERABLE_GUARD_KEY = 'sr-sw-unrecoverable-reload';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZonelessChangeDetection(),
    provideRouter(routes),
    provideHttpClient(withInterceptorsFromDi()),
    provideApi(environment.apiUrl),
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerWhenStable:10000',
      updateViaCache: 'none',
    }),
    provideAppInitializer((): void => {
      const swUpdate = inject(SwUpdate);
      const appRef = inject(ApplicationRef);
      const documentRef = inject(DOCUMENT);

      if (!swUpdate.isEnabled) {
        return;
      }

      const safeCheckForUpdate = (): void => {
        swUpdate.checkForUpdate().catch(() => undefined);
      };

      const appIsStable$ = appRef.isStable.pipe(first((isStable) => isStable === true));
      const everySixHours$ = interval(6 * 60 * 60 * 1000);

      concat(appIsStable$, everySixHours$).subscribe(() => safeCheckForUpdate());

      // Auch beim Wiederaufrufen der installierten PWA aus dem Hintergrund kurz auf Updates prüfen
      let lastVisibilityCheck = 0;
      documentRef.addEventListener('visibilitychange', () => {
        if (documentRef.visibilityState !== 'visible') {
          return;
        }
        const now = Date.now();
        if (now - lastVisibilityCheck > 60 * 60 * 1000) {
          lastVisibilityCheck = now;
          safeCheckForUpdate();
        }
      });

      // Neues Update erst aktivieren und mit Guard genau einmal neu laden (verhindert Neustart-Hänger)
      swUpdate.versionUpdates.subscribe((evt) => {
        if (evt.type === 'VERSION_READY') {
          const targetHash = evt.latestVersion.hash;
          try {
            if (sessionStorage.getItem(SW_RELOAD_GUARD_KEY) === targetHash) {
              return;
            }
            sessionStorage.setItem(SW_RELOAD_GUARD_KEY, targetHash);
          } catch {
            // sessionStorage kann im privaten Modus eingeschränkt sein
          }

          swUpdate
            .activateUpdate()
            .then(() => documentRef.location.reload())
            .catch(() => undefined);
        }
      });

      // Bei inkonsistentem/defektem Cache nach App-Neustart sauber wiederherstellen
      swUpdate.unrecoverable.subscribe(async () => {
        try {
          if (sessionStorage.getItem(SW_UNRECOVERABLE_GUARD_KEY)) {
            return;
          }
          sessionStorage.setItem(SW_UNRECOVERABLE_GUARD_KEY, '1');
        } catch {
          // ignorieren
        }

        try {
          if ('caches' in window) {
            const keys = await caches.keys();
            await Promise.all(keys.map((key) => caches.delete(key)));
          }
          if ('serviceWorker' in navigator) {
            const registrations = await navigator.serviceWorker.getRegistrations();
            await Promise.all(registrations.map((reg) => reg.unregister()));
          }
        } catch {
          // ignorieren
        }

        documentRef.location.reload();
      });
    }),
  ],
};
