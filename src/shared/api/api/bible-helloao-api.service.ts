import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, map, Observable, shareReplay, throwError } from 'rxjs';
import { BibleVerse, BibleVerseSegment } from '../model/bible-verse.model';
import { ChapterVerse, TranslationBookChapter } from './translation-book-chapter.interface';
import { TranslationBook, TranslationBooks } from './translation-books.interface';

const MAX_CHAPTER_CACHE_ENTRIES = 40;
const OPENING_PUNCTUATION = /[([{«„"']$/;
const CLOSING_OR_JOINED_PUNCTUATION = /^[.,;:!?)\]}»“”’'\-–—]/;

/** Extrahierter Verstext inklusive markierter Segmente (z. B. Worte Jesu). */
export interface ExtractedVerseContent {
  text: string;
  segments: BibleVerseSegment[];
}

/**
 * Extrahiert den reinen Verstext samt Segment-Metadaten (z. B. `wordsOfJesus`)
 * aus dem strukturierten helloao-Inhaltsarray.
 */
export function extractVerseParts(content: ChapterVerse['content']): ExtractedVerseContent {
  const segments: BibleVerseSegment[] = [];
  let fullText = '';

  const pushSegment = (chunk: string, wordsOfJesus: boolean): void => {
    if (!chunk) {
      return;
    }
    fullText += chunk;
    const prev = segments[segments.length - 1];
    if (prev && Boolean(prev.wordsOfJesus) === wordsOfJesus) {
      prev.text += chunk;
    } else {
      segments.push(wordsOfJesus ? { text: chunk, wordsOfJesus: true } : { text: chunk });
    }
  };

  const appendFragment = (rawFragment: string, wordsOfJesus: boolean): void => {
    const fragment = rawFragment.replace(/[ \t]{2,}/g, ' ');
    const trimmedStart = fragment.trimStart();
    if (!trimmedStart) {
      return;
    }

    if (!fullText || fullText.endsWith('\n')) {
      pushSegment(trimmedStart, wordsOfJesus);
      return;
    }

    if (/\s$/.test(fullText)) {
      if (CLOSING_OR_JOINED_PUNCTUATION.test(trimmedStart)) {
        // Überflüssiges Leerzeichen vor Satzzeichen entfernen
        const last = segments[segments.length - 1];
        if (last) {
          const trimmedPrev = last.text.trimEnd();
          fullText = fullText.slice(0, fullText.length - (last.text.length - trimmedPrev.length));
          last.text = trimmedPrev;
          if (!last.text) {
            segments.pop();
          }
        }
      }
      pushSegment(trimmedStart, wordsOfJesus);
      return;
    }

    if (OPENING_PUNCTUATION.test(fullText) || CLOSING_OR_JOINED_PUNCTUATION.test(trimmedStart)) {
      pushSegment(trimmedStart, wordsOfJesus);
      return;
    }

    pushSegment(' ', false);
    pushSegment(trimmedStart, wordsOfJesus);
  };

  for (const item of content) {
    if (typeof item === 'string') {
      appendFragment(item, false);
      continue;
    }

    if ('text' in item && typeof item.text === 'string') {
      appendFragment(item.text, Boolean(item.wordsOfJesus));
      continue;
    }

    if ('lineBreak' in item && item.lineBreak) {
      if (fullText.length > 0 && !fullText.endsWith('\n')) {
        pushSegment('\n', false);
      }
    }
    // `noteId` (Kommentare/Fußnoten) und `heading` (Zwischenüberschriften) werden bewusst übersprungen.
  }

  // Rand-Leerzeichen bereinigen, damit Segmente und Gesamttext exakt übereinstimmen
  while (segments.length > 0 && !segments[segments.length - 1].text.trim()) {
    segments.pop();
  }
  const last = segments[segments.length - 1];
  if (last) {
    last.text = last.text.trimEnd();
  }

  return {
    text: segments.map((s) => s.text).join(''),
    segments,
  };
}

/**
 * Extrahiert den reinen Verstext aus dem strukturierten helloao-Inhaltsarray.
 * Entfernt Fußnoten/Kommentare (`noteId`) und Zwischenüberschriften (`heading`),
 * behält aber formatierten Text (`FormattedText`, z. B. Worte Jesu oder Poesie) und Zeilenumbrüche bei.
 */
export function extractVerseText(content: ChapterVerse['content']): string {
  return extractVerseParts(content).text;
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

      const extracted = extractVerseParts(item.content);
      if (!extracted.text) {
        continue;
      }

      const existing = versesByNumber.get(item.number);
      if (existing) {
        existing.content = `${existing.content}\n${extracted.text}`;
        existing.segments = [
          ...(existing.segments ?? []),
          { text: '\n' },
          ...extracted.segments,
        ];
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
