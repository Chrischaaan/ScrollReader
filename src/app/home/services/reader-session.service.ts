import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  BibleTranslationOption,
  BibleVerse,
  BollsBibleApiService,
  HelloAOBibleApiService,
  TranslationBook,
} from '@sr/shared/api';
import { Observable, Subject, Subscription } from 'rxjs';
import {
  DEFAULT_BOOK_ID,
  DEFAULT_CHAPTER,
  ReadingProgressService,
} from '../../services/reading-progress.service';
import { ReaderPreferencesService } from '../../services/reader-preferences.service';
import { ReaderTranslationService } from '../../services/reader-translation.service';
import {
  buildReaderSlides,
  ChapterTarget,
  clamp,
  getAdjacentChapterTarget,
  getBookChapters,
  LandingPosition,
  resolveTargetVerseIndex,
  VersesPerPage,
} from '../../reader/reader-navigation.util';

/** Stores the active reading position and loads books and chapters. */
@Injectable()
export class ReaderSession {
  private readonly helloaoBibleApiService = inject(HelloAOBibleApiService);
  private readonly bollsBibleApiService = inject(BollsBibleApiService);
  private readonly readingProgress = inject(ReadingProgressService);
  private readonly readerPreferences = inject(ReaderPreferencesService);
  private readonly readerTranslation = inject(ReaderTranslationService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly initialPosition = this.readingProgress.load();
  private readonly chapterLoadedSubject = new Subject<number>();
  private activeChapterSubscription?: Subscription;
  private activeBooksSubscription?: Subscription;
  private loadedTranslationId?: string;
  private retryLanding: LandingPosition = 'first';

  public readonly chapterLoaded$ = this.chapterLoadedSubject.asObservable();
  public readonly books = signal<TranslationBook[]>([]);
  public readonly selectedBookId = signal(this.initialPosition.book);
  public readonly selectedChapter = signal(this.initialPosition.chapter);
  public readonly verses = signal<BibleVerse[]>([]);
  public readonly currentVerseIndex = signal(0);
  public readonly isLoading = signal(true);
  public readonly errorMessage = signal<string | null>(null);
  public readonly isBoundaryLoading = signal(false);
  public readonly versesPerPage = this.readerPreferences.versesPerPage;
  public readonly translations = this.readerTranslation.translations;
  public readonly selectedTranslationId = this.readerTranslation.selectedTranslationId;
  public readonly isTranslationsLoading = this.readerTranslation.isLoading;
  public readonly translationsErrorMessage = this.readerTranslation.errorMessage;

  public readonly showLoadingIndicator = computed(() => this.isLoading());
  public readonly isStageHidden = computed(
    () => Boolean(this.errorMessage()) || this.isLoading(),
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
      this.versesPerPage(),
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
    this.destroyRef.onDestroy(() => {
      this.activeBooksSubscription?.unsubscribe();
      this.activeChapterSubscription?.unsubscribe();
    });
  }

  /** Loads the saved reading position. */
  public initialize(): void {
    this.loadBooksForPosition(
      this.initialPosition.book,
      this.initialPosition.chapter,
      this.initialPosition.verse,
    );
  }

  /** Loads translation options when the user opens the translation menu. */
  public loadTranslations(): void {
    if (
      this.translations().length > 0 ||
      this.isTranslationsLoading() ||
      this.translationsErrorMessage()
    ) {
      return;
    }

    this.loadTranslationCatalog();
  }

  /**
   * Selects a book and loads its first chapter.
   * @param {string} bookId Selected book ID
   */
  public selectBook(bookId: string): void {
    const book = this.books().find((item) => item.id === bookId);
    const chapter = book?.firstChapterNumber ?? DEFAULT_CHAPTER;
    this.loadChapter(bookId, chapter, 'first');
  }

  /**
   * Loads the selected chapter.
   * @param {number} chapter Selected chapter number
   */
  public selectChapter(chapter: number): void {
    this.loadChapter(this.selectedBookId(), chapter, 'first');
  }

  /** Retries loading either the book list or the current chapter. */
  public retryLoad(): void {
    if (
      this.books().length === 0 ||
      this.loadedTranslationId !== this.readerTranslation.selectedTranslationId()
    ) {
      this.loadBooksForPosition(
        this.selectedBookId(),
        this.selectedChapter(),
        this.retryLanding,
      );
      return;
    }
    this.loadChapter(this.selectedBookId(), this.selectedChapter(), this.retryLanding);
  }

  /**
   * Retries loading the providers' translation catalogs.
   */
  public retryTranslations(): void {
    if (!this.isTranslationsLoading()) {
      this.loadTranslationCatalog();
    }
  }

  private loadTranslationCatalog(): void {
    const previousTranslationId = this.readerTranslation.selectedTranslationId();
    this.readerTranslation
      .loadTranslations()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          if (this.readerTranslation.selectedTranslationId() !== previousTranslationId) {
            this.loadBooksForPosition(
              this.selectedBookId(),
              this.selectedChapter(),
              this.currentVerse()?.number ?? this.initialPosition.verse,
            );
          }
        },
        error: () => {
          // The service exposes the catalog error and retry action in the settings menu.
        },
      });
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
    this.retryLanding = verseNumber;
    this.readingProgress.save(this.selectedBookId(), this.selectedChapter(), verseNumber);
    this.prefetchAdjacentChaptersForCurrentVerse();
  }

  /**
   * Updates how many consecutive verses are displayed on each page.
   * @param {VersesPerPage} count Number of verses per page
   */
  public setVersesPerPage(count: VersesPerPage): void {
    this.readerPreferences.setVersesPerPage(count);
  }

  /**
   * Selects another provider translation while keeping the current passage.
   * @param {string} translationId Provider-qualified translation ID
   */
  public selectTranslation(translationId: string): void {
    if (translationId === this.readerTranslation.selectedTranslationId()) {
      return;
    }

    this.readerTranslation.selectTranslation(translationId);
    this.loadBooksForPosition(
      this.selectedBookId(),
      this.selectedChapter(),
      this.currentVerse()?.number ?? this.initialPosition.verse,
    );
  }

  private loadBooksForPosition(bookId: string, chapter: number, landing: LandingPosition): void {
    this.activeBooksSubscription?.unsubscribe();
    this.activeChapterSubscription?.unsubscribe();
    this.isLoading.set(true);
    this.errorMessage.set(null);
    this.verses.set([]);
    this.currentVerseIndex.set(0);
    this.retryLanding = landing;

    const translation = this.readerTranslation.selectedTranslation();
    if (!translation) {
      this.isLoading.set(false);
      this.errorMessage.set('Keine gültige Bibelübersetzung ausgewählt.');
      return;
    }

    this.prefetchVerses(translation, bookId, chapter);
    this.activeBooksSubscription = this.getBooks(translation).subscribe({
      next: (books) => {
        this.books.set(books);
        this.loadedTranslationId = translation.id;
        const matchedBook =
          books.find((book) => book.id === bookId) ??
          books.find((book) => book.id === DEFAULT_BOOK_ID) ??
          books[0];

        if (!matchedBook) {
          this.isLoading.set(false);
          this.errorMessage.set('Keine Bibelbücher in dieser Übersetzung gefunden.');
          return;
        }

        const isSameBook = matchedBook.id === bookId;
        const selectedChapter = isSameBook
          ? clamp(chapter, matchedBook.firstChapterNumber, matchedBook.lastChapterNumber)
          : matchedBook.firstChapterNumber;

        this.selectedBookId.set(matchedBook.id);
        this.selectedChapter.set(selectedChapter);
        this.loadChapter(
          matchedBook.id,
          selectedChapter,
          isSameBook ? landing : 'first',
          translation,
        );
      },
      error: () => {
        this.isLoading.set(false);
        this.errorMessage.set(
          'Die Bibeltexte konnten nicht geladen werden. Bitte Verbindung prüfen.',
        );
      },
    });
  }

  private loadChapter(
    bookId: string,
    chapter: number,
    landing: LandingPosition,
    translation: BibleTranslationOption | undefined = this.readerTranslation.selectedTranslation(),
  ): void {
    this.activeChapterSubscription?.unsubscribe();
    this.isLoading.set(true);
    this.errorMessage.set(null);
    this.selectedBookId.set(bookId);
    this.selectedChapter.set(chapter);
    this.verses.set([]);
    this.currentVerseIndex.set(0);
    this.retryLanding = landing;

    if (!translation) {
      this.isLoading.set(false);
      this.errorMessage.set('Keine gültige Bibelübersetzung ausgewählt.');
      return;
    }

    this.activeChapterSubscription = this.getVerses(translation, bookId, chapter).subscribe({
      next: (verses) => {
        this.selectedBookId.set(bookId);
        this.selectedChapter.set(chapter);
        this.verses.set(verses);

        const index = resolveTargetVerseIndex(verses, landing);
        this.currentVerseIndex.set(index);
        this.retryLanding = verses[index]?.number ?? 'first';
        this.readingProgress.save(bookId, chapter, verses[index]?.number ?? 1);
        this.isLoading.set(false);
        this.isBoundaryLoading.set(false);
        this.chapterLoadedSubject.next(index);
        this.prefetchAdjacentChaptersForCurrentVerse();
      },
      error: () => {
        this.isLoading.set(false);
        this.isBoundaryLoading.set(false);
        this.errorMessage.set('Dieses Kapitel konnte gerade nicht geladen werden.');
      },
    });
  }

  private prefetchAdjacentChaptersForCurrentVerse(): void {
    const verses = this.verses();
    const currentIndex = this.currentVerseIndex();
    if (verses.length === 0) {
      return;
    }

    const targets: (ChapterTarget | null)[] = [];
    if (currentIndex < 3) {
      targets.push(this.previousTarget());
    }
    if (verses.length - currentIndex - 1 < 3) {
      targets.push(this.nextTarget());
    }

    const translation = this.readerTranslation.selectedTranslation();
    if (!translation) {
      return;
    }
    for (const target of targets) {
      if (target) {
        this.prefetchVerses(translation, target.book.id, target.chapter);
      }
    }
  }

  private getBooks(translation: BibleTranslationOption): Observable<TranslationBook[]> {
    return translation.provider === 'bolls'
      ? this.bollsBibleApiService.getBooks(translation.providerId)
      : this.helloaoBibleApiService.getBooks(translation.providerId);
  }

  private getVerses(
    translation: BibleTranslationOption,
    bookId: string,
    chapter: number,
  ): Observable<BibleVerse[]> {
    return translation.provider === 'bolls'
      ? this.bollsBibleApiService.getVerses(translation.providerId, bookId, chapter)
      : this.helloaoBibleApiService.getVerses(bookId, chapter, translation.providerId);
  }

  private prefetchVerses(
    translation: BibleTranslationOption,
    bookId: string,
    chapter: number,
  ): void {
    if (translation.provider === 'bolls') {
      this.bollsBibleApiService.prefetchVerses(translation.providerId, bookId, chapter);
      return;
    }
    this.helloaoBibleApiService.prefetchVerses(bookId, chapter, translation.providerId);
  }
}
