import { BibleVerse, TranslationBook } from '@sr/shared/api';

/** Ziel für Kapitel- oder Buchwechsel beim Scrollen */
export interface ChapterTarget {
  book: TranslationBook;
  chapter: number;
  isBookChange: boolean;
}

/** Vereinheitlichtes Slide-Modell (Grenze oder Bibelvers) */
export type ReaderSlide =
  | {
      kind: 'boundary';
      direction: 'prev' | 'next';
      target: ChapterTarget;
      key: string;
    }
  | {
      kind: 'verse';
      verses: BibleVerse[];
      startIndexInChapter: number;
      key: string;
    };

export type VersesPerPage = 1 | 2 | 3;

export type LandingPosition = 'first' | 'last' | number;

/**
 * Begrenzt einen Zahlenwert auf das geschlossene Intervall `[min, max]`.
 * @param {number} value Eingabewert
 * @param {number} min Untere Grenze
 * @param {number} max Obere Grenze
 * @returns {number} Begrenzter Wert
 */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/**
 * Erzeugt die aufsteigende Kapitelliste eines Bibelbuchs.
 * @param {TranslationBook | undefined} book Ausgewähltes Buch
 * @returns {number[]} Array aller Kapitelnummern
 */
export function getBookChapters(book: TranslationBook | undefined): number[] {
  if (!book) {
    return [];
  }
  const first = book.firstChapterNumber ?? 1;
  const last = book.lastChapterNumber ?? book.numberOfChapters;
  const count = Math.max(0, last - first + 1);
  return Array.from({ length: count }, (_, i) => first + i);
}

/**
 * Ermittelt das vorherige oder nächste Kapitel inklusive Übergang ins Nachbarbuch.
 * @param {TranslationBook[]} books Sortierte Liste aller Bibelbücher
 * @param {TranslationBook | undefined} book Aktuelles Buch
 * @param {number} chapter Aktuelles Kapitel
 * @param {'prev' | 'next'} direction Suchrichtung
 * @returns {ChapterTarget | null} Zielkapitel oder `null` am Bibelrand
 */
export function getAdjacentChapterTarget(
  books: TranslationBook[],
  book: TranslationBook | undefined,
  chapter: number,
  direction: 'prev' | 'next',
): ChapterTarget | null {
  if (!book || books.length === 0) {
    return null;
  }

  if (direction === 'prev') {
    if (chapter > book.firstChapterNumber) {
      return { book, chapter: chapter - 1, isBookChange: false };
    }
    const idx = books.findIndex((b) => b.id === book.id);
    if (idx > 0) {
      const prevBook = books[idx - 1];
      return { book: prevBook, chapter: prevBook.lastChapterNumber, isBookChange: true };
    }
    return null;
  }

  if (chapter < book.lastChapterNumber) {
    return { book, chapter: chapter + 1, isBookChange: false };
  }
  const idx = books.findIndex((b) => b.id === book.id);
  if (idx >= 0 && idx < books.length - 1) {
    const nextBook = books[idx + 1];
    return { book: nextBook, chapter: nextBook.firstChapterNumber, isBookChange: true };
  }
  return null;
}

/**
 * Baut die Swiper-Slide-Liste inklusive optionaler Kapitel- und Buchgrenzen.
 * @param {string} bookId Aktuelle Buch-ID
 * @param {number} chapter Aktuelles Kapitel
 * @param {BibleVerse[]} verses Geladene Verse
 * @param {ChapterTarget | null} prevTarget Vorheriges Kapitel/Buch
 * @param {ChapterTarget | null} nextTarget Nächstes Kapitel/Buch
 * @param {VersesPerPage} versesPerPage Anzahl Verse je Slide
 * @returns {ReaderSlide[]} Fertige Slide-Liste
 */
export function buildReaderSlides(
  bookId: string,
  chapter: number,
  verses: BibleVerse[],
  prevTarget: ChapterTarget | null,
  nextTarget: ChapterTarget | null,
  versesPerPage: VersesPerPage = 1,
): ReaderSlide[] {
  const list: ReaderSlide[] = [];

  if (prevTarget && verses.length > 0) {
    list.push({
      kind: 'boundary',
      direction: 'prev',
      target: prevTarget,
      key: `prev:${prevTarget.book.id}:${prevTarget.chapter}`,
    });
  }

  for (let index = 0; index < verses.length; index += versesPerPage) {
    const pageVerses = verses.slice(index, index + versesPerPage);
    list.push({
      kind: 'verse',
      verses: pageVerses,
      startIndexInChapter: index,
      key: `${bookId}:${chapter}:${pageVerses[0].number}`,
    });
  }

  if (nextTarget && verses.length > 0) {
    list.push({
      kind: 'boundary',
      direction: 'next',
      target: nextTarget,
      key: `next:${nextTarget.book.id}:${nextTarget.chapter}`,
    });
  }

  return list;
}

/**
 * Bestimmt den 0-basierten Startindex im geladenen Kapitel für eine Zielposition.
 * @param {BibleVerse[]} verses Geladene Verse
 * @param {LandingPosition} landing Ziel ('first', 'last' oder Versnummer)
 * @returns {number} 0-basierter Index in `verses`
 */
export function resolveTargetVerseIndex(verses: BibleVerse[], landing: LandingPosition): number {
  if (verses.length === 0 || landing === 'first') {
    return 0;
  }
  if (landing === 'last') {
    return verses.length - 1;
  }
  const exactIndex = verses.findIndex((v) => v.number === landing);
  return exactIndex >= 0 ? exactIndex : clamp(landing - 1, 0, verses.length - 1);
}
