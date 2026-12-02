import { DOCUMENT } from '@angular/common';
import { ApplicationRef, inject, Injectable } from '@angular/core';
import { SwUpdate, VersionReadyEvent } from '@angular/service-worker';
import { concat, first, interval } from 'rxjs';

const SW_RELOAD_GUARD_KEY = 'sr-sw-reloaded-hash';
const SW_UNRECOVERABLE_GUARD_KEY = 'sr-sw-unrecoverable-reload';
const UPDATE_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
const VISIBILITY_THROTTLE_MS = 60 * 60 * 1000;

/** Verwaltet Service-Worker-Updates und Cache-Wiederherstellung für die installierte PWA. */
@Injectable({
  providedIn: 'root',
})
export class PwaUpdateService {
  private readonly swUpdate = inject(SwUpdate);
  private readonly appRef = inject(ApplicationRef);
  private readonly documentRef = inject(DOCUMENT);

  /** Startet Update-Prüfungen und Fehlerbehandlung, sofern der Service Worker aktiv ist. */
  public initialize(): void {
    if (!this.swUpdate.isEnabled) {
      return;
    }

    this.schedulePeriodicChecks();
    this.registerVisibilityCheck();
    this.listenForVersionReady();
    this.listenForUnrecoverableState();
  }

  private schedulePeriodicChecks(): void {
    const appIsStable$ = this.appRef.isStable.pipe(first((isStable) => isStable === true));
    const periodic$ = interval(UPDATE_CHECK_INTERVAL_MS);
    concat(appIsStable$, periodic$).subscribe(() => this.safeCheckForUpdate());
  }

  private registerVisibilityCheck(): void {
    let lastCheck = 0;
    this.documentRef.addEventListener('visibilitychange', () => {
      if (this.documentRef.visibilityState !== 'visible') {
        return;
      }
      const now = Date.now();
      if (now - lastCheck <= VISIBILITY_THROTTLE_MS) {
        return;
      }
      lastCheck = now;
      this.safeCheckForUpdate();
    });
  }

  private listenForVersionReady(): void {
    this.swUpdate.versionUpdates.subscribe((evt) => {
      if (evt.type !== 'VERSION_READY') {
        return;
      }
      this.activateAndReloadOnce(evt);
    });
  }

  private activateAndReloadOnce(evt: VersionReadyEvent): void {
    const targetHash = evt.latestVersion.hash;
    if (this.getSessionItem(SW_RELOAD_GUARD_KEY) === targetHash) {
      return;
    }
    this.setSessionItem(SW_RELOAD_GUARD_KEY, targetHash);

    this.swUpdate
      .activateUpdate()
      .then(() => this.documentRef.location.reload())
      .catch(() => undefined);
  }

  private listenForUnrecoverableState(): void {
    this.swUpdate.unrecoverable.subscribe(async () => {
      if (this.getSessionItem(SW_UNRECOVERABLE_GUARD_KEY)) {
        return;
      }
      this.setSessionItem(SW_UNRECOVERABLE_GUARD_KEY, '1');

      await this.clearCachesAndWorkers();
      this.documentRef.location.reload();
    });
  }

  private async clearCachesAndWorkers(): Promise<void> {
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
      // Speicherbereinigung im privaten Modus oder ohne Browser-API still überspringen
    }
  }

  private safeCheckForUpdate(): void {
    this.swUpdate.checkForUpdate().catch(() => undefined);
  }

  private getSessionItem(key: string): string | null {
    try {
      return sessionStorage.getItem(key);
    } catch {
      return null;
    }
  }

  private setSessionItem(key: string, value: string): void {
    try {
      sessionStorage.setItem(key, value);
    } catch {
      // sessionStorage kann im privaten Modus eingeschränkt sein
    }
  }
}
