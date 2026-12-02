import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { BibleApiService, BibleVerse, TranslationBook } from '@sr/shared/api';
import { Subject, Subscription } from 'rxjs';
import { DEFAULT_BOOK_ID, DEFAULT_CHAPTER, ReadingProgressService } from '../services/reading-progress.service';
import {
  buildReaderSlides,
  ChapterTarget,
  clamp,
  getAdjacentChapterTarget,
  getBookChapters,
  LandingPosition,
  resolveTargetVerseIndex,
} from './bible-navigation.util';

/** Stores the active reading position and loads books and chapters. */
@Injectable()
export class ReaderSession {
  private readonly bibleApiService = inject(BibleApiService);
  private readonly readingProgress = inject(ReadingProgressService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly initialPosition = this.readingProgress.load();
  private readonly chapterLoadedSubject = new Subject<number>();
  private activeChapterSubscription?: Subscription;

  public readonly chapterLoaded$ = this.chapterLoadedSubject.asObservable();
  public readonly books = signal<TranslationBook[]>([]);
  public readonly selectedBookId = signal(this.initialPosition.book);
  public readonly selectedChapter = signal(this.initialPosition.chapter);
  public readonly verses = signal<BibleVerse[]>([]);
  public readonly currentVerseIndex = signal(0);
  public readonly isLoading = signal(true);
  public readonly errorMessage = signal<string | null>(null);
  public readonly isBoundaryLoading = signal(false);

  public readonly showInitialLoader = computed(
    () => this.isLoading() && this.verses().length === 0,
  );
  public readonly isStageHidden = computed(
    () => Boolean(this.errorMessage()) || this.showInitialLoader(),
  );
  public readonly currentBook = computed(() =>
    this.books().find((book) => book.id === this.selectedBookId()),
  );
  public readonly chapters = computed(() => getBookChapters(this.currentBook()));
  public readonly previousTarget = computed(() =>
    getAdjacentChapterTarget(this.books(), this.currentBook(), this.selectedChapter(), 'prev'),
  );
  public readonly nextTarget = computed(() =>
    getAdjacentChapterTarget(this.books(), this.currentBook(), this.selectedChapter(), 'next'),
  );
  public readonly slides = computed(() =>
    buildReaderSlides(
      this.selectedBookId(),
      this.selectedChapter(),
      this.verses(),
      this.previousTarget(),
      this.nextTarget(),
    ),
  );
  public readonly currentVerse = computed<BibleVerse | undefined>(
    () => this.verses()[this.currentVerseIndex()],
  );
  public readonly chapterProgressPercent = computed(() => {
    const total = this.verses().length;
    return total === 0 ? 0 : Math.round(((this.currentVerseIndex() + 1) / total) * 100);
  });
  public readonly previousBoundaryOffset = computed(() =>
    this.previousTarget() && this.verses().length > 0 ? 1 : 0,
  );

  /** Cleans up the active API request with the component-scoped service. */
  constructor() {
    this.destroyRef.onDestroy(() => this.activeChapterSubscription?.unsubscribe());
  }

  /** Loads the saved reading position. */
  public initialize(): void {
    this.loadBooksAndInitialChapter();
  }

  /** Retries loading either the book list or the current chapter. */
  public retryLoad(): void {
    if (this.books().length === 0) {
      this.loadBooksAndInitialChapter();
      return;
    }
    this.loadChapter(
      this.selectedBookId(),
      this.selectedChapter(),
      this.currentVerse()?.number ?? 1,
    );
  }

  /**
   * Selects a book and loads its first chapter.
   * @param {string} bookId Selected book ID
   */
  public selectBook(bookId: string): void {
    const book = this.books().find((item) => item.id === bookId);
    const chapter = book?.firstChapterNumber ?? DEFAULT_CHAPTER;
    this.selectedBookId.set(bookId);
    this.selectedChapter.set(chapter);
    this.loadChapter(bookId, chapter, 'first');
  }

  /**
   * Loads the selected chapter.
   * @param {number} chapter Selected chapter number
   */
  public selectChapter(chapter: number): void {
    this.loadChapter(this.selectedBookId(), chapter, 'first');
  }

  /**
   * Loads the target chapter from a boundary card or slide.
   * @param {ChapterTarget} target Target book and chapter
   * @param {'prev' | 'next'} direction Transition direction
   */
  public navigateToBoundary(target: ChapterTarget, direction: 'prev' | 'next'): void {
    if (this.isBoundaryLoading()) {
      return;
    }
    this.isBoundaryLoading.set(true);
    this.loadChapter(target.book.id, target.chapter, direction === 'prev' ? 'last' : 'first');
  }

  /**
   * Persists the active verse after a user-driven slide change.
   * @param {number} index Zero-based verse index
   * @param {number} verseNumber Verse number
   */
  public setActiveVerse(index: number, verseNumber: number): void {
    this.currentVerseIndex.set(index);
    this.readingProgress.save(this.selectedBookId(), this.selectedChapter(), verseNumber);
  }

  private loadBooksAndInitialChapter(): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    this.bibleApiService
      .getBooks()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (books) => this.applyLoadedBooks(books),
        error: () => {
          this.isLoading.set(false);
          this.errorMessage.set(
            'Die Bibeltexte konnten nicht geladen werden. Bitte Verbindung prüfen.',
          );
        },
      });
  }

  private applyLoadedBooks(books: TranslationBook[]): void {
    this.books.set(books);
    const matchedBook =
      books.find((book) => book.id === this.initialPosition.book) ??
      books.find((book) => book.id === DEFAULT_BOOK_ID) ??
      books[0];

    if (!matchedBook) {
      this.isLoading.set(false);
      this.errorMessage.set('Keine Bibelbücher gefunden.');
      return;
    }

    const isSameBook = matchedBook.id === this.initialPosition.book;
    const chapter = isSameBook
      ? clamp(
          this.initialPosition.chapter,
          matchedBook.firstChapterNumber,
          matchedBook.lastChapterNumber,
        )
      : matchedBook.firstChapterNumber;

    this.selectedBookId.set(matchedBook.id);
    this.selectedChapter.set(chapter);
    this.loadChapter(matchedBook.id, chapter, isSameBook ? this.initialPosition.verse : 'first');
  }

  private loadChapter(bookId: string, chapter: number, landing: LandingPosition): void {
    this.activeChapterSubscription?.unsubscribe();
    this.isLoading.set(true);
    this.errorMessage.set(null);

    this.activeChapterSubscription = this.bibleApiService.getVerses(bookId, chapter).subscribe({
      next: (verses) => {
        this.selectedBookId.set(bookId);
        this.selectedChapter.set(chapter);
        this.verses.set(verses);

        const index = resolveTargetVerseIndex(verses, landing);
        this.currentVerseIndex.set(index);
        this.readingProgress.save(bookId, chapter, verses[index]?.number ?? 1);
        this.isLoading.set(false);
        this.isBoundaryLoading.set(false);
        this.chapterLoadedSubject.next(index);
        this.prefetchAdjacentChapters();
      },
      error: () => {
        this.isLoading.set(false);
        this.isBoundaryLoading.set(false);
        this.errorMessage.set('Dieses Kapitel konnte gerade nicht geladen werden.');
      },
    });
  }

  private prefetchAdjacentChapters(): void {
    for (const target of [this.previousTarget(), this.nextTarget()]) {
      if (target) {
        this.bibleApiService.prefetchVerses(target.book.id, target.chapter);
      }
    }
  }
}
