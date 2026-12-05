import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, map, Observable, shareReplay, throwError, timeout } from 'rxjs';
import { BibleVerse, BibleVerseSegment } from '../model/bible-verse.model';
import { ChapterVerse, TranslationBookChapter } from './translation-book-chapter.interface';
import { TranslationBook, TranslationBooks } from './translation-books.interface';

const MAX_CHAPTER_CACHE_ENTRIES = 40;
const API_REQUEST_TIMEOUT_MS = 15_000;
const OPENING_PUNCTUATION = /[([{«„"']$/;
const CLOSING_OR_JOINED_PUNCTUATION = /^[.,;:!?)\]}»“”’'\-–—]/;

/** Extrahierter Verstext inklusive markierter Segmente (z. B. Worte Jesu). */
export interface ExtractedVerseContent {
  text: string;
  segments: BibleVerseSegment[];
}

interface VerseBuffer {
  segments: BibleVerseSegment[];
  text: string;
}

/**
 * Extrahiert den reinen Verstext samt Segment-Metadaten (z. B. `wordsOfJesus`)
 * aus dem strukturierten helloao-Inhaltsarray.
 */
export function extractVerseParts(content: ChapterVerse['content']): ExtractedVerseContent {
  const buffer: VerseBuffer = { segments: [], text: '' };

  for (const item of content) {
    if (typeof item === 'string') {
      appendNormalizedFragment(buffer, item, false);
      continue;
    }

    if ('text' in item && typeof item.text === 'string') {
      appendNormalizedFragment(buffer, item.text, Boolean(item.wordsOfJesus));
      continue;
    }

    if ('lineBreak' in item && item.lineBreak && buffer.text.length > 0 && !buffer.text.endsWith('\n')) {
      pushSegment(buffer, '\n', false);
    }
    // `noteId` (Kommentare/Fußnoten) und `heading` (Zwischenüberschriften) werden bewusst übersprungen.
  }

  trimBufferEnd(buffer);
  return { text: buffer.text, segments: buffer.segments };
}

/**
 * Extrahiert den reinen Verstext aus dem strukturierten helloao-Inhaltsarray.
 * Entfernt Fußnoten/Kommentare (`noteId`) und Zwischenüberschriften (`heading`),
 * behält aber formatierten Text (`FormattedText`, z. B. Worte Jesu oder Poesie) und Zeilenumbrüche bei.
 */
export function extractVerseText(content: ChapterVerse['content']): string {
  return extractVerseParts(content).text;
}

function pushSegment(buffer: VerseBuffer, chunk: string, wordsOfJesus: boolean): void {
  if (!chunk) {
    return;
  }

  buffer.text += chunk;
  const prev = buffer.segments[buffer.segments.length - 1];
  if (prev && Boolean(prev.wordsOfJesus) === wordsOfJesus) {
    prev.text += chunk;
  } else {
    buffer.segments.push(wordsOfJesus ? { text: chunk, wordsOfJesus: true } : { text: chunk });
  }
}

function appendNormalizedFragment(
  buffer: VerseBuffer,
  rawFragment: string,
  wordsOfJesus: boolean,
): void {
  const trimmedStart = rawFragment.replace(/[ \t]{2,}/g, ' ').trimStart();
  if (!trimmedStart) {
    return;
  }

  if (!buffer.text || buffer.text.endsWith('\n')) {
    pushSegment(buffer, trimmedStart, wordsOfJesus);
    return;
  }

  if (/\s$/.test(buffer.text)) {
    if (CLOSING_OR_JOINED_PUNCTUATION.test(trimmedStart)) {
      stripTrailingSpaceFromLastSegment(buffer);
    }
    pushSegment(buffer, trimmedStart, wordsOfJesus);
    return;
  }

  if (!OPENING_PUNCTUATION.test(buffer.text) && !CLOSING_OR_JOINED_PUNCTUATION.test(trimmedStart)) {
    pushSegment(buffer, ' ', false);
  }
  pushSegment(buffer, trimmedStart, wordsOfJesus);
}

function stripTrailingSpaceFromLastSegment(buffer: VerseBuffer): void {
  const last = buffer.segments[buffer.segments.length - 1];
  if (!last) {
    return;
  }

  const trimmed = last.text.trimEnd();
  buffer.text = buffer.text.slice(0, buffer.text.length - (last.text.length - trimmed.length));
  last.text = trimmed;
  if (!last.text) {
    buffer.segments.pop();
  }
}

function trimBufferEnd(buffer: VerseBuffer): void {
  while (buffer.segments.length > 0 && !buffer.segments[buffer.segments.length - 1].text.trim()) {
    buffer.segments.pop();
  }
  const last = buffer.segments[buffer.segments.length - 1];
  if (last) {
    last.text = last.text.trimEnd();
  }
  buffer.text = buffer.segments.map((s) => s.text).join('');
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
        timeout(API_REQUEST_TIMEOUT_MS),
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
      timeout(API_REQUEST_TIMEOUT_MS),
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

      const extracted = extractVerseParts(item.content);
      if (!extracted.text) {
        continue;
      }

      const existing = versesByNumber.get(item.number);
      if (existing) {
        existing.content = `${existing.content}\n${extracted.text}`;
        existing.segments = [...(existing.segments ?? []), { text: '\n' }, ...extracted.segments];
      } else {
        versesByNumber.set(item.number, {
          type: 'verse',
          number: item.number,
          content: extracted.text,
          segments: extracted.segments,
        });
      }
    }

    return Array.from(versesByNumber.values());
  }
}
