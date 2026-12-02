import { DOCUMENT } from '@angular/common';
import { inject, Injectable } from '@angular/core';

const STORAGE_KEY = 'sr:reading-position';
const LEGACY_COOKIE_BOOK_KEY = 'X-SR-Book';
const LEGACY_COOKIE_CHAPTER_KEY = 'X-SR-Chapter';

export const DEFAULT_BOOK_ID = 'MAT';
export const DEFAULT_CHAPTER = 1;
export const DEFAULT_VERSE = 1;

/** Gespeicherte Leseposition in der Bibel. */
export interface ReadingPosition {
  book: string;
  chapter: number;
  verse: number;
}

/** Speichert und lädt die zuletzt gelesene Bibelstelle (Buch, Kapitel und Vers). */
@Injectable({
  providedIn: 'root',
})
export class ReadingProgressService {
  private readonly documentRef = inject(DOCUMENT);

  /**
   * Lädt die zuletzt gespeicherte Leseposition aus `localStorage`
   * mit Fallback auf ältere Cookies oder den Standardstart (Matthäus 1,1).
   * @returns {ReadingPosition} Gültige Startposition
   */
  public load(): ReadingPosition {
    const stored = this.readFromStorage();
    if (stored) {
      return stored;
    }

    const cookieBook = this.readLegacyCookie(LEGACY_COOKIE_BOOK_KEY) || DEFAULT_BOOK_ID;
    const cookieChapter = Number(this.readLegacyCookie(LEGACY_COOKIE_CHAPTER_KEY)) || DEFAULT_CHAPTER;

    return {
      book: cookieBook,
      chapter: Math.max(1, cookieChapter),
      verse: DEFAULT_VERSE,
    };
  }

  /**
   * Persistiert die aktuelle Leseposition lokal.
   * @param {string} book Bibelbuch-ID
   * @param {number} chapter Kapitelnummer
   * @param {number} verse Versnummer
   */
  public save(book: string, chapter: number, verse: number): void {
    const position: ReadingPosition = { book, chapter, verse };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(position));
    } catch {
      // localStorage kann im privaten Modus oder bei vollem Kontingent blockiert sein
    }
  }

  private readFromStorage(): ReadingPosition | null {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return null;
      }
      const parsed = JSON.parse(raw) as Partial<ReadingPosition>;
      if (parsed.book && typeof parsed.chapter === 'number' && typeof parsed.verse === 'number') {
        return {
          book: parsed.book,
          chapter: Math.max(1, parsed.chapter),
          verse: Math.max(1, parsed.verse),
        };
      }
    } catch {
      // Ungültiges JSON oder gesperrter Speicher führt zum Fallback
    }
    return null;
  }

  private readLegacyCookie(name: string): string {
    const cookieHeader = this.documentRef.cookie;
    if (!cookieHeader) {
      return '';
    }
    const prefix = `${encodeURIComponent(name)}=`;
    const match = cookieHeader.split('; ').find((entry) => entry.startsWith(prefix));
    return match ? decodeURIComponent(match.slice(prefix.length)) : '';
  }
}
