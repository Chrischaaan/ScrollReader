import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, map, Observable, shareReplay, throwError } from 'rxjs';
import { BibleVerse } from '../model/bible-verse.model';
import { ChapterVerse, TranslationBookChapter } from './translation-book-chapter.interface';
import { TranslationBook, TranslationBooks } from './translation-books.interface';

const MAX_CHAPTER_CACHE_ENTRIES = 40;
const OPENING_PUNCTUATION = /[([{«„"']$/;
const CLOSING_OR_JOINED_PUNCTUATION = /^[.,;:!?)\]}»“”’'\-–—]/;

/**
 * Extrahiert den reinen Verstext aus dem strukturierten helloao-Inhaltsarray.
 * Entfernt Fußnoten/Kommentare (`noteId`) und Zwischenüberschriften (`heading`),
 * behält aber formatierten Text (`FormattedText`, z. B. Worte Jesu oder Poesie) und Zeilenumbrüche bei.
 */
export function extractVerseText(content: ChapterVerse['content']): string {
  let result = '';

  for (const item of content) {
    if (typeof item === 'string') {
      result = appendTextFragment(result, item);
      continue;
    }

    if ('text' in item && typeof item.text === 'string') {
      result = appendTextFragment(result, item.text);
      continue;
    }

    if ('lineBreak' in item && item.lineBreak) {
      if (result.length > 0 && !result.endsWith('\n')) {
        result += '\n';
      }
    }
    // `noteId` (Kommentare/Fußnoten) und `heading` (Zwischenüberschriften) werden bewusst übersprungen.
  }

  return result
    .split('\n')
    .map((line) => line.replace(/[ \t]{2,}/g, ' ').trim())
    .filter((line) => line.length > 0)
    .join('\n');
}

function appendTextFragment(current: string, rawFragment: string): string {
  const fragment = rawFragment.replace(/[ \t]{2,}/g, ' ');
  const trimmedStart = fragment.trimStart();
  if (!trimmedStart) {
    return current;
  }

  if (!current || current.endsWith('\n')) {
    return current + trimmedStart;
  }

  if (/\s$/.test(current)) {
    return CLOSING_OR_JOINED_PUNCTUATION.test(trimmedStart)
      ? current.trimEnd() + trimmedStart
      : current + trimmedStart;
  }

  if (OPENING_PUNCTUATION.test(current) || CLOSING_OR_JOINED_PUNCTUATION.test(trimmedStart)) {
    return current + trimmedStart;
  }

  return `${current} ${trimmedStart}`;
}

/** Bibeltexte abfragen */
@Injectable({
  providedIn: 'root',
})
export class BibleApiService {
  private http = inject(HttpClient);
  private readonly translation = 'deu_elbbk/';
  private server = 'https://bible.helloao.org/api/';

  private booksCache$?: Observable<TranslationBook[]>;
  private chapterCache = new Map<string, Observable<BibleVerse[]>>();

  /** Gibt alle biblischen Bücher sortiert in der üblichen Reihenfolge zurück. */
  public getBooks(): Observable<TranslationBook[]> {
    if (!this.booksCache$) {
      const url = `${this.server}${this.translation}books.json`;
      this.booksCache$ = this.http.get<TranslationBooks>(url).pipe(
        map((res) => [...res.books].sort((a, b) => a.order - b.order)),
        shareReplay({ bufferSize: 1, refCount: false }),
        catchError((error) => {
          this.booksCache$ = undefined;
          return throwError(() => error);
        }),
      );
    }

    return this.booksCache$;
  }

  /**
   * Liefert die Bibelverse eines Kapitels zurück und cached erfolgreiche Antworten im Speicher.
   * @param {string} book Bibelbuch-ID
   * @param {number} chapter Kapitelnummer
   * @returns {Observable<BibleVerse[]>} Array mit Versen des Kapitels
   */
  public getVerses(book: string, chapter: number): Observable<BibleVerse[]> {
    const cacheKey = `${book}:${chapter}`;
    const cached = this.chapterCache.get(cacheKey);
    if (cached) {
      return cached;
    }

    const url = `${this.server}${this.translation}${book}/${chapter}.json`;
    const request$ = this.http.get<TranslationBookChapter>(url).pipe(
      map((bookChapter: TranslationBookChapter) => this.mapChapterToVerses(bookChapter)),
      shareReplay({ bufferSize: 1, refCount: false }),
      catchError((error) => {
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

  /** Lädt ein Kapitel still im Hintergrund vor, sofern es noch nicht im Cache liegt. */
  public prefetchVerses(book: string, chapter: number): void {
    const cacheKey = `${book}:${chapter}`;
    if (this.chapterCache.has(cacheKey)) {
      return;
    }

    this.getVerses(book, chapter).subscribe({
      error: () => {
        // Prefetch-Fehler still ignorieren; beim echten Öffnen wird erneut geladen.
      },
    });
  }

  private mapChapterToVerses(bookChapter: TranslationBookChapter): BibleVerse[] {
    const versesByNumber = new Map<number, BibleVerse>();

    for (const item of bookChapter.chapter.content) {
      if (item.type !== 'verse') {
        continue;
      }

      const text = extractVerseText(item.content);
      if (!text) {
        continue;
      }

      const existing = versesByNumber.get(item.number);
      if (existing) {
        existing.content = `${existing.content}\n${text}`;
      } else {
        versesByNumber.set(item.number, {
          type: 'verse',
          number: item.number,
          content: text,
        });
      }
    }

    return Array.from(versesByNumber.values());
  }
}
