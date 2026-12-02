import {
  AfterViewInit,
  Component,
  computed,
  CUSTOM_ELEMENTS_SCHEMA,
  DestroyRef,
  ElementRef,
  inject,
  OnInit,
  signal,
  ViewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { BibleApiService, BibleVerse, TranslationBook } from '@sr/shared/api';
import { Subscription } from 'rxjs';
import Swiper from 'swiper';
import { register as registerSwiper } from 'swiper/element/bundle';
import { DEFAULT_BOOK_ID, DEFAULT_CHAPTER, ReadingProgressService } from '../services/reading-progress.service';
import {
  buildReaderSlides,
  ChapterTarget,
  clamp,
  getAdjacentChapterTarget,
  getBookChapters,
  LandingPosition,
  ReaderSlide,
  resolveTargetVerseIndex,
} from './bible-navigation.util';
import { estimateVerseFontSizeCss, fitVisibleVerseElements } from './verse-typography.util';

registerSwiper();

interface BibleFormData {
  book: FormControl<string>;
  chapter: FormControl<number>;
}

interface SwiperHostElement extends HTMLElement {
  swiper?: Swiper;
}

/** Home-Komponente für versweises Bibel-Scrolling im Shorts-Stil */
@Component({
  selector: 'sr-home',
  templateUrl: './home.html',
  styleUrl: './home.scss',
  imports: [ReactiveFormsModule],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
})
export class Home implements OnInit, AfterViewInit {
  private readonly bibleApiService = inject(BibleApiService);
  private readonly formBuilder = inject(NonNullableFormBuilder);
  private readonly readingProgress = inject(ReadingProgressService);
  private readonly destroyRef = inject(DestroyRef);

  @ViewChild('swiperContainer') private swiperContainer?: ElementRef<SwiperHostElement>;
  @ViewChild('stageViewport') private stageViewport?: ElementRef<HTMLElement>;

  private readonly initialPosition = this.readingProgress.load();

  private readonly controls: BibleFormData = {
    book: this.formBuilder.control(this.initialPosition.book),
    chapter: this.formBuilder.control(this.initialPosition.chapter),
  };

  /** Formular für Buch- und Kapitelauswahl */
  public readonly form = this.formBuilder.group(this.controls);

  /** Geladene Bibelbücher */
  public readonly books = signal<TranslationBook[]>([]);

  /** Aktuell ausgewähltes Buch (ID) */
  public readonly selectedBookId = signal<string>(this.initialPosition.book);

  /** Aktuell ausgewähltes Kapitel */
  public readonly selectedChapter = signal<number>(this.initialPosition.chapter);

  /** Geladene Verse des aktuellen Kapitels */
  public readonly verses = signal<BibleVerse[]>([]);

  /** 0-basierter Index des aktiven Verses im Kapitel */
  public readonly currentVerseIndex = signal<number>(0);

  /** Ladezustand für Bücher oder Kapitel */
  public readonly isLoading = signal<boolean>(true);

  /** Fehlermeldung bei Netzwerkproblemen */
  public readonly errorMessage = signal<string | null>(null);

  /** Zeigt den Ladezustand, solange noch keine Verse sichtbar sind */
  public readonly showInitialLoader = computed<boolean>(
    () => this.isLoading() && this.verses().length === 0,
  );

  /** Blendet den Swiper bei Fehler oder leerem Initial-Ladevorgang aus */
  public readonly isStageHidden = computed<boolean>(
    () => Boolean(this.errorMessage()) || this.showInitialLoader(),
  );

  /** Aktuelles Buchobjekt */
  public readonly currentBook = computed<TranslationBook | undefined>(() =>
    this.books().find((book) => book.id === this.selectedBookId()),
  );

  /** Kapitelliste für das ausgewählte Buch */
  public readonly chapters = computed<number[]>(() => getBookChapters(this.currentBook()));

  /** Vorheriges Kapitel oder vorheriges Buch (falls am Kapitelanfang) */
  public readonly previousTarget = computed<ChapterTarget | null>(() =>
    getAdjacentChapterTarget(this.books(), this.currentBook(), this.selectedChapter(), 'prev'),
  );

  /** Nächstes Kapitel oder nächstes Buch (falls am Kapitelende) */
  public readonly nextTarget = computed<ChapterTarget | null>(() =>
    getAdjacentChapterTarget(this.books(), this.currentBook(), this.selectedChapter(), 'next'),
  );

  /** Alle Swiper-Slides inklusive optionaler Kapitel-/Buch-Übergänge */
  public readonly slides = computed<ReaderSlide[]>(() =>
    buildReaderSlides(
      this.selectedBookId(),
      this.selectedChapter(),
      this.verses(),
      this.previousTarget(),
      this.nextTarget(),
    ),
  );

  /** Aktueller Vers */
  public readonly currentVerse = computed<BibleVerse | undefined>(
    () => this.verses()[this.currentVerseIndex()],
  );

  /** Fortschritt im aktuellen Kapitel in Prozent (0-100) */
  public readonly chapterProgressPercent = computed<number>(() => {
    const total = this.verses().length;
    return total === 0 ? 0 : Math.round(((this.currentVerseIndex() + 1) / total) * 100);
  });

  private swiper?: Swiper;
  private resizeObserver?: ResizeObserver;
  private activeChapterSubscription?: Subscription;
  private boundaryTimerId?: ReturnType<typeof setTimeout>;
  private slideSyncTimerId?: ReturnType<typeof setTimeout>;
  private fitRafId?: number;
  private isProgrammaticSlide = false;
  private isBoundaryLoading = false;

  /** @inheritdoc */
  public ngOnInit(): void {
    this.setupFormListeners();
    this.loadBooksAndInitialChapter();

    this.destroyRef.onDestroy(() => {
      this.activeChapterSubscription?.unsubscribe();
      this.clearTimers();
      this.resizeObserver?.disconnect();
    });
  }

  /** @inheritdoc */
  public ngAfterViewInit(): void {
    this.swiper = this.swiperContainer?.nativeElement?.swiper;
    this.observeStageResize();

    if (this.verses().length > 0) {
      this.syncSwiperToVerse(this.currentVerseIndex());
    }
  }

  /** Lädt Buchliste oder aktuelles Kapitel nach einem Fehler neu. */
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

  /** Wechselt per Klick oder Barrierefreiheit zum vorherigen Vers oder Kapitel. */
  public goToPreviousSlide(): void {
    const swiper = this.getSwiper();
    if (swiper && !this.isBoundaryLoading && swiper.activeIndex > 0) {
      swiper.slidePrev();
    }
  }

  /** Wechselt per Klick oder Barrierefreiheit zum nächsten Vers oder Kapitel. */
  public goToNextSlide(): void {
    const swiper = this.getSwiper();
    if (swiper && !this.isBoundaryLoading && swiper.activeIndex < this.slides().length - 1) {
      swiper.slideNext();
    }
  }

  /**
   * Öffnet gezielt ein Grenz-Kapitel oder -Buch (z. B. per Tippen auf die Übergangskarte).
   * @param {ChapterTarget} target Zielkapitel bzw. -buch
   * @param {'prev' | 'next'} direction Übergangsrichtung (`prev` oder `next`)
   */
  public navigateToBoundary(target: ChapterTarget, direction: 'prev' | 'next'): void {
    if (this.isBoundaryLoading) {
      return;
    }
    this.isBoundaryLoading = true;
    this.loadChapter(target.book.id, target.chapter, direction === 'prev' ? 'last' : 'first');
  }

  /**
   * Reagiert auf abgeschlossene Swiper-Slide-Wechsel.
   * @param {Event} event Swiper-Change-Event
   */
  public onSlideChange(event: Event): void {
    if (this.isProgrammaticSlide) {
      return;
    }

    const swiper = (event as CustomEvent<[Swiper]>).detail?.[0] ?? this.getSwiper();
    const slide = swiper ? this.slides()[swiper.activeIndex] : undefined;
    if (!swiper || !slide) {
      return;
    }

    this.clearBoundaryTimer();

    if (slide.kind === 'boundary') {
      const targetIndex = swiper.activeIndex;
      this.boundaryTimerId = setTimeout(() => {
        if (this.getSwiper()?.activeIndex === targetIndex && !this.isBoundaryLoading) {
          this.navigateToBoundary(slide.target, slide.direction);
        }
      }, 180);
      return;
    }

    this.currentVerseIndex.set(slide.indexInChapter);
    this.readingProgress.save(this.selectedBookId(), this.selectedChapter(), slide.verse.number);
    this.scheduleFitVisibleVerses();
  }

  /**
   * Liefert eine schnelle CSS-Schätzung für die Schriftgröße vor der exakten DOM-Messung.
   * @param {string} text Verstext
   * @returns {string} CSS `clamp(...)`-Ausdruck für die Schriftgröße
   */
  public estimateFontSizeCss(text: string): string {
    return estimateVerseFontSizeCss(text);
  }

  private setupFormListeners(): void {
    this.form.controls.book.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((bookId) => {
        const book = this.books().find((b) => b.id === bookId);
        const firstChapter = book?.firstChapterNumber ?? DEFAULT_CHAPTER;
        this.selectedBookId.set(bookId);
        this.form.controls.chapter.setValue(firstChapter, { emitEvent: false });
        this.loadChapter(bookId, firstChapter, 'first');
      });

    this.form.controls.chapter.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((rawChapter) => {
        this.loadChapter(this.selectedBookId(), Number(rawChapter), 'first');
      });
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
      books.find((b) => b.id === this.initialPosition.book) ??
      books.find((b) => b.id === DEFAULT_BOOK_ID) ??
      books[0];

    if (!matchedBook) {
      this.isLoading.set(false);
      this.errorMessage.set('Keine Bibelbücher gefunden.');
      return;
    }

    const isSameBook = matchedBook.id === this.initialPosition.book;
    const clampedChapter = isSameBook
      ? clamp(
          this.initialPosition.chapter,
          matchedBook.firstChapterNumber,
          matchedBook.lastChapterNumber,
        )
      : matchedBook.firstChapterNumber;

    this.selectedBookId.set(matchedBook.id);
    this.selectedChapter.set(clampedChapter);
    this.form.patchValue({ book: matchedBook.id, chapter: clampedChapter }, { emitEvent: false });

    this.loadChapter(
      matchedBook.id,
      clampedChapter,
      isSameBook ? this.initialPosition.verse : 'first',
    );
  }

  private loadChapter(bookId: string, chapter: number, landing: LandingPosition): void {
    this.activeChapterSubscription?.unsubscribe();
    this.isLoading.set(true);
    this.errorMessage.set(null);

    this.activeChapterSubscription = this.bibleApiService.getVerses(bookId, chapter).subscribe({
      next: (loadedVerses) => {
        this.selectedBookId.set(bookId);
        this.selectedChapter.set(chapter);
        this.form.patchValue({ book: bookId, chapter }, { emitEvent: false });

        this.verses.set(loadedVerses);
        const targetIndex = resolveTargetVerseIndex(loadedVerses, landing);
        this.currentVerseIndex.set(targetIndex);
        this.readingProgress.save(bookId, chapter, loadedVerses[targetIndex]?.number ?? 1);

        this.isLoading.set(false);
        this.isBoundaryLoading = false;

        this.syncSwiperToVerse(targetIndex);
        this.prefetchAdjacentChapters();
      },
      error: () => {
        this.isLoading.set(false);
        this.isBoundaryLoading = false;
        this.errorMessage.set('Dieses Kapitel konnte gerade nicht geladen werden.');
      },
    });
  }

  private syncSwiperToVerse(verseIndex: number): void {
    if (this.slideSyncTimerId !== undefined) {
      clearTimeout(this.slideSyncTimerId);
    }

    this.slideSyncTimerId = setTimeout(() => {
      const swiper = this.getSwiper();
      const targetSlideIndex = this.getPrevBoundaryOffset() + verseIndex;

      if (swiper) {
        this.isProgrammaticSlide = true;
        swiper.update();
        swiper.slideTo(targetSlideIndex, 0, false);
        setTimeout(() => {
          this.isProgrammaticSlide = false;
        }, 40);
      }

      this.scheduleFitVisibleVerses();
    }, 0);
  }

  private prefetchAdjacentChapters(): void {
    const prev = this.previousTarget();
    if (prev) {
      this.bibleApiService.prefetchVerses(prev.book.id, prev.chapter);
    }
    const next = this.nextTarget();
    if (next) {
      this.bibleApiService.prefetchVerses(next.book.id, next.chapter);
    }
  }

  private observeStageResize(): void {
    const host = this.stageViewport?.nativeElement;
    if (!host || typeof ResizeObserver === 'undefined') {
      return;
    }

    this.resizeObserver = new ResizeObserver(() => this.scheduleFitVisibleVerses());
    this.resizeObserver.observe(host);
  }

  private scheduleFitVisibleVerses(): void {
    if (typeof requestAnimationFrame === 'undefined') {
      return;
    }
    if (this.fitRafId !== undefined) {
      cancelAnimationFrame(this.fitRafId);
    }
    this.fitRafId = requestAnimationFrame(() => {
      this.fitRafId = undefined;
      const containerEl = this.swiperContainer?.nativeElement;
      if (!containerEl) {
        return;
      }
      const activeSlideIdx = this.getSwiper()?.activeIndex ?? 0;
      const activeVerseDomIdx = Math.max(0, activeSlideIdx - this.getPrevBoundaryOffset());
      fitVisibleVerseElements(containerEl, activeVerseDomIdx);
    });
  }

  private getPrevBoundaryOffset(): number {
    return this.previousTarget() && this.verses().length > 0 ? 1 : 0;
  }

  private getSwiper(): Swiper | undefined {
    this.swiper ??= this.swiperContainer?.nativeElement?.swiper;
    return this.swiper;
  }

  private clearBoundaryTimer(): void {
    if (this.boundaryTimerId !== undefined) {
      clearTimeout(this.boundaryTimerId);
      this.boundaryTimerId = undefined;
    }
  }

  private clearTimers(): void {
    this.clearBoundaryTimer();
    if (this.slideSyncTimerId !== undefined) {
      clearTimeout(this.slideSyncTimerId);
    }
    if (this.fitRafId !== undefined && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(this.fitRafId);
    }
  }
}
