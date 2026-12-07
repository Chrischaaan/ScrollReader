import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, catchError, finalize, forkJoin, map, tap, throwError } from 'rxjs';
import {
  BollsBibleApiService,
  DEFAULT_HELLOAO_TRANSLATION_ID,
  HelloAOBibleApiService,
  Translation,
  BibleTranslationOption,
} from '@sr/shared/api';

const STORAGE_KEY = 'sr:translation';
const DEFAULT_READER_TRANSLATION_ID = `helloao:${DEFAULT_HELLOAO_TRANSLATION_ID}`;

/** Combines translation catalogs and stores the reader's selected provider and translation. */
@Injectable({
  providedIn: 'root',
})
export class ReaderTranslationService {
  private readonly helloaoBibleApiService = inject(HelloAOBibleApiService);
  private readonly bollsBibleApiService = inject(BollsBibleApiService);

  public readonly translations = signal<BibleTranslationOption[]>([]);
  public readonly selectedTranslationId = signal(this.readSavedTranslationId());
  public readonly isLoading = signal(false);
  public readonly errorMessage = signal<string | null>(null);
  public readonly selectedTranslation = computed<BibleTranslationOption>(() => {
    const selectedId = this.selectedTranslationId();
    return (
      this.translations().find((translation) => translation.id === selectedId) ??
      this.createFallbackTranslation(selectedId)
    );
  });

  /**
   * Loads both provider catalogs and validates the saved selection.
   * @returns {Observable<BibleTranslationOption[]>} Available translations
   */
  public loadTranslations(): Observable<BibleTranslationOption[]> {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    return forkJoin({
      helloao: this.helloaoBibleApiService.getAvailableTranslations(),
      bolls: this.bollsBibleApiService.getAvailableTranslations(),
    }).pipe(
      map(({ helloao, bolls }) => {
        const helloaoOptions = helloao
          .filter((translation) => translation.availableFormats.includes('json'))
          .map((translation) => this.mapHelloaoTranslation(translation));
        const supportedTranslations = [...helloaoOptions, ...bolls];
        if (supportedTranslations.length === 0) {
          throw new Error('No JSON Bible translations are available.');
        }
        return supportedTranslations;
      }),
      tap((translations) => {
        const sortedTranslations = [...translations].sort(
          (left, right) =>
            left.languageName.localeCompare(right.languageName) ||
            left.name.localeCompare(right.name),
        );
        this.translations.set(sortedTranslations);

        const savedId = this.selectedTranslationId();
        const selection =
          translations.find((translation) => translation.id === savedId) ??
          translations.find((translation) => translation.id === DEFAULT_READER_TRANSLATION_ID) ??
          translations[0];
        this.saveSelection(selection.id);
      }),
      catchError((error: unknown) => {
        this.errorMessage.set('Die Übersetzungsliste konnte nicht geladen werden.');
        return throwError(() => error);
      }),
      finalize(() => this.isLoading.set(false)),
    );
  }

  /**
   * Selects and persists one translation from the loaded catalogs.
   * @param {string} translationId Provider-qualified translation ID
   */
  public selectTranslation(translationId: string): void {
    if (!this.translations().some((translation) => translation.id === translationId)) {
      throw new RangeError(`Unknown Bible translation: ${translationId}`);
    }
    this.saveSelection(translationId);
  }

  private saveSelection(translationId: string): void {
    this.selectedTranslationId.set(translationId);
    try {
      localStorage.setItem(STORAGE_KEY, translationId);
    } catch {
      // The selected translation remains available for the current session.
    }
  }

  private readSavedTranslationId(): string {
    try {
      const savedId = localStorage.getItem(STORAGE_KEY);
      if (savedId && /^(helloao|bolls):[A-Za-z0-9_-]+$/.test(savedId)) {
        return savedId;
      }
      if (savedId && /^[A-Za-z0-9_-]+$/.test(savedId)) {
        return `helloao:${savedId}`;
      }
    } catch {
      // Use the default translation when storage is unavailable.
    }
    return DEFAULT_READER_TRANSLATION_ID;
  }

  private mapHelloaoTranslation(translation: Translation): BibleTranslationOption {
    return {
      id: `helloao:${translation.id}`,
      provider: 'helloao',
      providerId: translation.id,
      name: translation.name,
      englishName: translation.englishName,
      shortName: translation.shortName,
      language: translation.language,
      languageName:
        translation.languageName ?? translation.languageEnglishName ?? translation.language,
    };
  }

  private createFallbackTranslation(id: string): BibleTranslationOption {
    const separatorIndex = id.indexOf(':');
    const provider = id.startsWith('bolls:') ? 'bolls' : 'helloao';
    const providerId = id.slice(separatorIndex + 1);
    return {
      id,
      provider,
      providerId,
      name: providerId,
      shortName: providerId,
      language: '',
      languageName: '',
    };
  }
}
