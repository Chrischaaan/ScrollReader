import { Injectable, signal } from '@angular/core';
import { VersesPerPage } from '../reader/reader-navigation.util';

const STORAGE_KEY = 'sr:reader-preferences';
const DEFAULT_VERSES_PER_PAGE: VersesPerPage = 1;

/** Stores reader display preferences between visits. */
@Injectable({
  providedIn: 'root',
})
export class ReaderPreferencesService {
  public readonly versesPerPage = signal(this.loadVersesPerPage());

  /**
   * Saves the number of verses displayed on each reader page.
   * @param {VersesPerPage} count Number of verses per page
   */
  public setVersesPerPage(count: VersesPerPage): void {
    this.versesPerPage.set(count);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ versesPerPage: count }));
    } catch {
      // Preferences remain available for the current session when storage is unavailable.
    }
  }

  private loadVersesPerPage(): VersesPerPage {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (
          typeof parsed === 'object' &&
          parsed !== null &&
          'versesPerPage' in parsed &&
          (parsed.versesPerPage === 1 ||
            parsed.versesPerPage === 2 ||
            parsed.versesPerPage === 3)
        ) {
          return parsed.versesPerPage;
        }
      }
    } catch {
      // Invalid JSON or unavailable storage falls back to the default.
    }
    return DEFAULT_VERSES_PER_PAGE;
  }
}
