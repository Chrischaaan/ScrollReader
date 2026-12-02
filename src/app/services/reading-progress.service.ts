import { Injectable } from '@angular/core';

const STORAGE_KEY = 'sr:reading-position';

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
  /**
   * Lädt die zuletzt gespeicherte Leseposition aus `localStorage`
   * oder den Standardstart (Matthäus 1,1).
   * @returns {ReadingPosition} Gültige Startposition
   */
  public load(): ReadingPosition {
    return (
      this.readFromStorage() ?? {
        book: DEFAULT_BOOK_ID,
        chapter: DEFAULT_CHAPTER,
        verse: DEFAULT_VERSE,
      }
    );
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

}
