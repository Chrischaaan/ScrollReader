import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of, shareReplay, throwError, timeout } from 'rxjs';
import { BibleVerse } from '../model/bible-verse.model';
import { BibleTranslationOption } from '../model/bible-translation-option.model';
import { TranslationBook } from './translation-books.interface';

const API_URL = 'https://bolls.life/';
const REQUEST_TIMEOUT_MS = 15_000;
const MAX_CHAPTER_CACHE_ENTRIES = 40;
const USFM_BOOK_IDS = [
  'GEN',
  'EXO',
  'LEV',
  'NUM',
  'DEU',
  'JOS',
  'JDG',
  'RUT',
  '1SA',
  '2SA',
  '1KI',
  '2KI',
  '1CH',
  '2CH',
  'EZR',
  'NEH',
  'EST',
  'JOB',
  'PSA',
  'PRO',
  'ECC',
  'SNG',
  'ISA',
  'JER',
  'LAM',
  'EZK',
  'DAN',
  'HOS',
  'JOL',
  'AMO',
  'OBA',
  'JON',
  'MIC',
  'NAM',
  'HAB',
  'ZEP',
  'HAG',
  'ZEC',
  'MAL',
  'MAT',
  'MRK',
  'LUK',
  'JHN',
  'ACT',
  'ROM',
  '1CO',
  '2CO',
  'GAL',
  'EPH',
  'PHP',
  'COL',
  '1TH',
  '2TH',
  '1TI',
  '2TI',
  'TIT',
  'PHM',
  'HEB',
  'JAS',
  '1PE',
  '2PE',
  '1JN',
  '2JN',
  '3JN',
  'JUD',
  'REV',
] as const;

const SUPPORTED_TRANSLATIONS: BibleTranslationOption[] = [
  {
    id: 'bolls:HFA',
    provider: 'bolls',
    providerId: 'HFA',
    name: 'Hoffnung für Alle',
    shortName: 'HFA',
    language: 'deu',
    languageName: 'Deutsch',
  },
  {
    id: 'bolls:NeU',
    provider: 'bolls',
    providerId: 'NeU',
    name: 'Neue evangelistische Übersetzung',
    shortName: 'NeÜ',
    language: 'deu',
    languageName: 'Deutsch',
  },
  {
    id: 'bolls:S00',
    provider: 'bolls',
    providerId: 'S00',
    name: 'Schlachter 2000',
    shortName: 'S00',
    language: 'deu',
    languageName: 'Deutsch',
  },
];

interface BollsBook {
  bookid: number;
  name: string;
  chapters: number;
}

interface BollsVerse {
  verse: number;
  text: string;
}

/** Fetches Bolls Bible books and chapters for the supported German translations. */
@Injectable({
  providedIn: 'root',
})
export class BollsBibleApiService {
  private readonly http = inject(HttpClient);
  private readonly booksCache = new Map<string, Observable<TranslationBook[]>>();
  private readonly chapterCache = new Map<string, Observable<BibleVerse[]>>();

  /**
   * Returns the Bolls translations currently supported by the reader.
   * @returns {Observable<BibleTranslationOption[]>} Supported translations
   */
  public getAvailableTranslations(): Observable<BibleTranslationOption[]> {
    return of([...SUPPORTED_TRANSLATIONS]);
  }

  /**
   * Loads and normalizes the books available in a Bolls translation.
   * @param {string} translationId Bolls translation ID
   * @returns {Observable<TranslationBook[]>} Normalized books
   */
  public getBooks(translationId: string): Observable<TranslationBook[]> {
    const cached = this.booksCache.get(translationId);
    if (cached) {
      return cached;
    }

    const request$ = this.http
      .get<BollsBook[]>(`${API_URL}get-books/${translationId}/`)
      .pipe(
        timeout(REQUEST_TIMEOUT_MS),
        map((books) =>
          books
            .slice()
            .sort((first, second) => first.bookid - second.bookid)
            .map((book) => this.mapBook(translationId, book)),
        ),
        shareReplay({ bufferSize: 1, refCount: false }),
        catchError((error: unknown) => {
          this.booksCache.delete(translationId);
          return throwError(() => error);
        }),
      );
    this.booksCache.set(translationId, request$);
    return request$;
  }

  /**
   * Fetches one chapter and strips the API's HTML markup into plain verse text.
   * @param {string} translationId Bolls translation ID
   * @param {string} bookCode USFM book code
   * @param {number} chapter Chapter number
   * @returns {Observable<BibleVerse[]>} Normalized verses
   */
  public getVerses(
    translationId: string,
    bookCode: string,
    chapter: number,
  ): Observable<BibleVerse[]> {
    const bookId = USFM_BOOK_IDS.findIndex((id) => id === bookCode) + 1;
    if (bookId === 0) {
      throw new RangeError(`Unsupported Bolls book code: ${bookCode}`);
    }

    const cacheKey = `${translationId}:${bookId}:${chapter}`;
    const cached = this.chapterCache.get(cacheKey);
    if (cached) {
      return cached;
    }

    const request$ = this.http
      .get<BollsVerse[]>(`${API_URL}get-text/${translationId}/${bookId}/${chapter}/`)
      .pipe(
        timeout(REQUEST_TIMEOUT_MS),
        map((verses) =>
          verses
            .map((verse) => ({
              type: 'verse' as const,
              number: verse.verse,
              content: this.stripHtml(verse.text),
            }))
            .filter((verse) => verse.content.length > 0),
        ),
        shareReplay({ bufferSize: 1, refCount: false }),
        catchError((error: unknown) => {
          this.chapterCache.delete(cacheKey);
          return throwError(() => error);
        }),
      );

    if (this.chapterCache.size >= MAX_CHAPTER_CACHE_ENTRIES) {
      const oldestKey = this.chapterCache.keys().next().value;
      if (oldestKey !== undefined) {
        this.chapterCache.delete(oldestKey);
      }
    }
    this.chapterCache.set(cacheKey, request$);
    return request$;
  }

  /**
   * Loads a chapter without surfacing prefetch failures to the reader.
   * @param {string} translationId Bolls translation ID
   * @param {string} bookCode USFM book code
   * @param {number} chapter Chapter number
   * @returns {void} Starts a background chapter request
   */
  public prefetchVerses(translationId: string, bookCode: string, chapter: number): void {
    const bookId = USFM_BOOK_IDS.findIndex((id) => id === bookCode) + 1;
    if (bookId === 0) {
      throw new RangeError(`Unsupported Bolls book code: ${bookCode}`);
    }

    const cacheKey = `${translationId}:${bookId}:${chapter}`;
    if (this.chapterCache.has(cacheKey)) {
      return;
    }

    this.getVerses(translationId, bookCode, chapter).subscribe({
      error: () => {
        // A later explicit chapter load will retry the request.
      },
    });
  }

  private mapBook(translationId: string, book: BollsBook): TranslationBook {
    const id = USFM_BOOK_IDS[book.bookid - 1];
    if (!id) {
      throw new Error(`Unsupported Bolls book ID: ${book.bookid}`);
    }

    return {
      id,
      name: book.name,
      commonName: book.name,
      title: null,
      order: book.bookid,
      numberOfChapters: book.chapters,
      firstChapterNumber: 1,
      firstChapterApiLink: `${API_URL}get-text/${translationId}/${book.bookid}/1/`,
      lastChapterNumber: book.chapters,
      lastChapterApiLink: `${API_URL}get-text/${translationId}/${book.bookid}/${book.chapters}/`,
      totalNumberOfVerses: 0,
    };
  }

  private stripHtml(text: string): string {
    const template = document.createElement('template');
    template.innerHTML = text.replace(/<\/?br\s*\/?>/gi, '\n');
    return (template.content.textContent ?? '').replace(/\u00ad/g, '').trim();
  }
}
