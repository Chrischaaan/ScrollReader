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
import { BibleVerse } from '@sr/shared/api';
import { BibleApiService } from '@sr/shared/api/api/bible-helloao-api.service';
import { TranslationBook } from '@sr/shared/api/api/translation-books.interface';
import { CookieService } from 'ngx-cookie-service';
import { Subscription } from 'rxjs';
import Swiper from 'swiper';
import { register as registerSwiper } from 'swiper/element/bundle';

registerSwiper();

const STORAGE_KEY = 'sr:reading-position';
const COOKIE_BOOK_KEY = 'X-SR-Book';
const COOKIE_CHAPTER_KEY = 'X-SR-Chapter';
const COOKIE_VERSE_KEY = 'X-SR-Verse';
const DEFAULT_BOOK_ID = 'MAT';
const DEFAULT_CHAPTER = 1;
const DEFAULT_VERSE = 1;
const MIN_FONT_PX = 16;
const MAX_FONT_PX = 112;

interface ReadingPosition {
  book: string;
  chapter: number;
  verse: number;
}

interface BibleFormData {
  book: FormControl<string>;
  chapter: FormControl<number>;
}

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
      verse: BibleVerse;
      indexInChapter: number;
      key: string;
    };

interface SwiperHostElement extends HTMLElement {
  swiper?: Swiper;
}

type LandingPosition = 'first' | 'last' | number;

/** Home-Komponente für versweises Bibel-Scrolling im Shorts-Stil */
@Component({
  selector: 'sr-home',
  templateUrl: './home.html',
  styleUrl: './home.scss',
  imports: [ReactiveFormsModule],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
})
export class Home implements OnInit, AfterViewInit {
  private bibleApiService = inject(BibleApiService);
  private formBuilder = inject(NonNullableFormBuilder);
  private cookieService = inject(CookieService);
  private destroyRef = inject(DestroyRef);

  @ViewChild('swiperContainer') private swiperContainer?: ElementRef<SwiperHostElement>;
  @ViewChild('stageViewport') private stageViewport?: ElementRef<HTMLElement>;

  private readonly initialPosition = this.loadSavedPosition();

  private controls: BibleFormData = {
    book: this.formBuilder.control(this.initialPosition.book),
    chapter: this.formBuilder.control(this.initialPosition.chapter),
  };

  /** Formular für Buch- und Kapitelauswahl */
  public form = this.formBuilder.group(this.controls);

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

  /** Aktuelles Buchobjekt */
  public readonly currentBook = computed<TranslationBook | undefined>(() => {
    const id = this.selectedBookId();
    return this.books().find((book) => book.id === id);
  });

  /** Kapitelliste für das ausgewählte Buch */
  public readonly chapters = computed<number[]>(() => {
    const book = this.currentBook();
    if (!book) {
      return [];
    }
    const first = book.firstChapterNumber ?? 1;
    const last = book.lastChapterNumber ?? book.numberOfChapters;
    const count = Math.max(0, last - first + 1);
    return Array.from({ length: count }, (_, i) => first + i);
  });

  /** Vorheriges Kapitel oder vorheriges Buch (falls am Kapitelanfang) */
  public readonly previousTarget = computed<ChapterTarget | null>(() => {
    const allBooks = this.books();
    const book = this.currentBook();
    const chapter = this.selectedChapter();
    if (!book || allBooks.length === 0) {
      return null;
    }

    if (chapter > book.firstChapterNumber) {
      return { book, chapter: chapter - 1, isBookChange: false };
    }

    const idx = allBooks.findIndex((b) => b.id === book.id);
    if (idx > 0) {
      const prevBook = allBooks[idx - 1];
      return {
        book: prevBook,
        chapter: prevBook.lastChapterNumber,
        isBookChange: true,
      };
    }

    return null;
  });

  /** Nächstes Kapitel oder nächstes Buch (falls am Kapitelende) */
  public readonly nextTarget = computed<ChapterTarget | null>(() => {
    const allBooks = this.books();
    const book = this.currentBook();
    const chapter = this.selectedChapter();
    if (!book || allBooks.length === 0) {
      return null;
    }

    if (chapter < book.lastChapterNumber) {
      return { book, chapter: chapter + 1, isBookChange: false };
    }

    const idx = allBooks.findIndex((b) => b.id === book.id);
    if (idx >= 0 && idx < allBooks.length - 1) {
      const nextBook = allBooks[idx + 1];
      return {
        book: nextBook,
        chapter: nextBook.firstChapterNumber,
        isBookChange: true,
      };
    }

    return null;
  });

  /** Alle Swiper-Slides inklusive optionaler Kapitel-/Buch-Übergänge */
  public readonly slides = computed<ReaderSlide[]>(() => {
    const bookId = this.selectedBookId();
    const chapter = this.selectedChapter();
    const verseList = this.verses();
    const prev = this.previousTarget();
    const next = this.nextTarget();

    const list: ReaderSlide[] = [];
    if (prev && verseList.length > 0) {
      list.push({
        kind: 'boundary',
        direction: 'prev',
        target: prev,
        key: `prev:${prev.book.id}:${prev.chapter}`,
      });
    }

    verseList.forEach((verse, index) => {
      list.push({
        kind: 'verse',
        verse,
        indexInChapter: index,
        key: `${bookId}:${chapter}:${verse.number}`,
      });
    });

    if (next && verseList.length > 0) {
      list.push({
        kind: 'boundary',
        direction: 'next',
        target: next,
        key: `next:${next.book.id}:${next.chapter}`,
      });
    }

    return list;
  });

  /** Aktueller Vers */
  public readonly currentVerse = computed<BibleVerse | undefined>(() => {
    return this.verses()[this.currentVerseIndex()];
  });

  /** Fortschritt im aktuellen Kapitel in Prozent (0-100) */
  public readonly chapterProgressPercent = computed<number>(() => {
    const total = this.verses().length;
    if (total === 0) {
      return 0;
    }
    return Math.round(((this.currentVerseIndex() + 1) / total) * 100);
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

  /** Lädt Buchliste neu, falls der Initialstart fehlgeschlagen ist. */
  public retryLoad(): void {
    if (this.books().length === 0) {
      this.loadBooksAndInitialChapter();
      return;
    }
    const currentNumber = this.currentVerse()?.number ?? 1;
    this.loadChapter(this.selectedBookId(), this.selectedChapter(), currentNumber);
  }

  /** Wechselt per Klick oder Barrierefreiheit zum vorherigen Vers oder Kapitel. */
  public goToPreviousSlide(): void {
    const swiper = this.getSwiper();
    if (!swiper || this.isBoundaryLoading) {
      return;
    }
    if (swiper.activeIndex > 0) {
      swiper.slidePrev();
    }
  }

  /** Wechselt per Klick oder Barrierefreiheit zum nächsten Vers oder Kapitel. */
  public goToNextSlide(): void {
    const swiper = this.getSwiper();
    if (!swiper || this.isBoundaryLoading) {
      return;
    }
    if (swiper.activeIndex < this.slides().length - 1) {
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
    const landing: LandingPosition = direction === 'prev' ? 'last' : 'first';
    this.loadChapter(target.book.id, target.chapter, landing);
  }

  /**
   * Reagiert auf abgeschlossene Swiper-Slide-Wechsel.
   * @param {Event} event Swiper-Change-Event
   */
  public onSlideChange(event: Event): void {
    if (this.isProgrammaticSlide) {
      return;
    }

    const swiperFromEvent = (event as CustomEvent<[Swiper]>).detail?.[0];
    const swiper = swiperFromEvent ?? this.getSwiper();
    if (!swiper) {
      return;
    }

    const slide = this.slides()[swiper.activeIndex];
    if (!slide) {
      return;
    }

    if (this.boundaryTimerId !== undefined) {
      clearTimeout(this.boundaryTimerId);
      this.boundaryTimerId = undefined;
    }

    if (slide.kind === 'boundary') {
      const targetIndex = swiper.activeIndex;
      this.boundaryTimerId = setTimeout(() => {
        const active = this.getSwiper()?.activeIndex;
        if (active === targetIndex && !this.isBoundaryLoading) {
          this.navigateToBoundary(slide.target, slide.direction);
        }
      }, 180);
      return;
    }

    this.currentVerseIndex.set(slide.indexInChapter);
    this.savePosition(this.selectedBookId(), this.selectedChapter(), slide.verse.number);
    this.scheduleFitVisibleVerses();
  }

  /**
   * Liefert eine schnelle CSS-Schätzung für die Schriftgröße vor der exakten DOM-Messung.
   * @param {string} text Verstext
   * @returns {string} CSS `clamp(...)`-Ausdruck für die Schriftgröße
   */
  public estimateFontSizeCss(text: string): string {
    const len = text.length;
    if (len <= 32) {
      return 'clamp(2.2rem, 8.2vw, 5.2rem)';
    }
    if (len <= 85) {
      return 'clamp(1.7rem, 5.6vw, 3.8rem)';
    }
    if (len <= 170) {
      return 'clamp(1.35rem, 4.1vw, 2.7rem)';
    }
    if (len <= 280) {
      return 'clamp(1.15rem, 3.2vw, 2.05rem)';
    }
    return 'clamp(1rem, 2.6vw, 1.6rem)';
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
        const chapter = Number(rawChapter);
        this.loadChapter(this.selectedBookId(), chapter, 'first');
      });
  }

  private loadBooksAndInitialChapter(): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    this.bibleApiService
      .getBooks()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (books: TranslationBook[]) => {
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
            ? this.clamp(
                this.initialPosition.chapter,
                matchedBook.firstChapterNumber,
                matchedBook.lastChapterNumber,
              )
            : matchedBook.firstChapterNumber;

          const landingVerse: LandingPosition = isSameBook ? this.initialPosition.verse : 'first';

          this.selectedBookId.set(matchedBook.id);
          this.selectedChapter.set(clampedChapter);
          this.form.patchValue(
            { book: matchedBook.id, chapter: clampedChapter },
            { emitEvent: false },
          );

          this.loadChapter(matchedBook.id, clampedChapter, landingVerse);
        },
        error: () => {
          this.isLoading.set(false);
          this.errorMessage.set(
            'Die Bibeltexte konnten nicht geladen werden. Bitte Verbindung prüfen.',
          );
        },
      });
  }

  private loadChapter(bookId: string, chapter: number, landing: LandingPosition): void {
    this.activeChapterSubscription?.unsubscribe();
    this.isLoading.set(true);
    this.errorMessage.set(null);

    this.activeChapterSubscription = this.bibleApiService.getVerses(bookId, chapter).subscribe({
      next: (loadedVerses: BibleVerse[]) => {
        this.selectedBookId.set(bookId);
        this.selectedChapter.set(chapter);
        this.form.patchValue({ book: bookId, chapter }, { emitEvent: false });

        this.verses.set(loadedVerses);
        const targetIndex = this.resolveTargetVerseIndex(loadedVerses, landing);
        this.currentVerseIndex.set(targetIndex);

        const activeVerse = loadedVerses[targetIndex];
        if (activeVerse) {
          this.savePosition(bookId, chapter, activeVerse.number);
        } else {
          this.savePosition(bookId, chapter, DEFAULT_VERSE);
        }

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

  private resolveTargetVerseIndex(verses: BibleVerse[], landing: LandingPosition): number {
    if (verses.length === 0) {
      return 0;
    }
    if (landing === 'first') {
      return 0;
    }
    if (landing === 'last') {
      return verses.length - 1;
    }
    const exactIndex = verses.findIndex((v) => v.number === landing);
    if (exactIndex >= 0) {
      return exactIndex;
    }
    return this.clamp(landing - 1, 0, verses.length - 1);
  }

  private syncSwiperToVerse(verseIndex: number): void {
    if (this.slideSyncTimerId !== undefined) {
      clearTimeout(this.slideSyncTimerId);
    }

    this.slideSyncTimerId = setTimeout(() => {
      const swiper = this.getSwiper();
      const offset = this.previousTarget() && this.verses().length > 0 ? 1 : 0;
      const targetSlideIndex = offset + verseIndex;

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

    this.resizeObserver = new ResizeObserver(() => {
      this.scheduleFitVisibleVerses();
    });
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
      this.fitVisibleVerses();
    });
  }

  private fitVisibleVerses(): void {
    const containerEl = this.swiperContainer?.nativeElement;
    if (!containerEl) {
      return;
    }

    const slideBodies = Array.from(containerEl.querySelectorAll<HTMLElement>('.slide-body'));
    if (slideBodies.length === 0) {
      return;
    }

    const activeSlideIdx = this.getSwiper()?.activeIndex ?? 0;
    const prevOffset = this.previousTarget() && this.verses().length > 0 ? 1 : 0;
    const activeVerseDomIdx = Math.max(0, activeSlideIdx - prevOffset);

    const start = Math.max(0, activeVerseDomIdx - 2);
    const end = Math.min(slideBodies.length - 1, activeVerseDomIdx + 2);

    for (let i = start; i <= end; i++) {
      this.fitSingleVerse(slideBodies[i]);
    }
  }

  private fitSingleVerse(bodyEl: HTMLElement): void {
    const textEl = bodyEl.querySelector<HTMLElement>('.verse-text');
    if (!textEl) {
      return;
    }

    const style = getComputedStyle(bodyEl);
    const padX = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
    const padY = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
    const maxWidth = bodyEl.clientWidth - padX;
    const maxHeight = bodyEl.clientHeight - padY;

    if (maxWidth <= 0 || maxHeight <= 0) {
      return;
    }

    const dynamicMax = Math.min(
      MAX_FONT_PX,
      Math.max(36, Math.round(Math.min(maxHeight * 0.22, maxWidth * 0.18))),
    );

    let low = MIN_FONT_PX;
    let high = dynamicMax;
    let best = MIN_FONT_PX;

    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      const lineHeight = mid >= 52 ? 1.14 : mid >= 32 ? 1.24 : 1.36;
      textEl.style.fontSize = `${mid}px`;
      textEl.style.lineHeight = String(lineHeight);

      const fitsHeight = textEl.scrollHeight <= maxHeight + 1;
      const fitsWidth = textEl.scrollWidth <= maxWidth + 1;

      if (fitsHeight && fitsWidth) {
        best = mid;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }

    const finalLineHeight = best >= 52 ? 1.14 : best >= 32 ? 1.24 : 1.36;
    textEl.style.fontSize = `${best}px`;
    textEl.style.lineHeight = String(finalLineHeight);
  }

  private getSwiper(): Swiper | undefined {
    if (!this.swiper) {
      this.swiper = this.swiperContainer?.nativeElement?.swiper;
    }
    return this.swiper;
  }

  private loadSavedPosition(): ReadingPosition {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<ReadingPosition>;
        if (parsed.book && typeof parsed.chapter === 'number' && typeof parsed.verse === 'number') {
          return {
            book: parsed.book,
            chapter: Math.max(1, parsed.chapter),
            verse: Math.max(1, parsed.verse),
          };
        }
      }
    } catch {
      // Fallback auf Cookies falls localStorage blockiert oder ungültig
    }

    const cookieBook = this.cookieService.get(COOKIE_BOOK_KEY) || DEFAULT_BOOK_ID;
    const cookieChapter = Number(this.cookieService.get(COOKIE_CHAPTER_KEY)) || DEFAULT_CHAPTER;
    const cookieVerse = Number(this.cookieService.get(COOKIE_VERSE_KEY)) || DEFAULT_VERSE;

    return {
      book: cookieBook,
      chapter: Math.max(1, cookieChapter),
      verse: Math.max(1, cookieVerse),
    };
  }

  private savePosition(book: string, chapter: number, verse: number): void {
    const position: ReadingPosition = { book, chapter, verse };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(position));
    } catch {
      // Speicher voll oder eingeschränkt
    }

    this.cookieService.set(COOKIE_BOOK_KEY, book, 90);
    this.cookieService.set(COOKIE_CHAPTER_KEY, String(chapter), 90);
    this.cookieService.set(COOKIE_VERSE_KEY, String(verse), 90);
  }

  private clamp(value: number, min: number, max: number): number {
    return Math.min(Math.max(value, min), max);
  }

  private clearTimers(): void {
    if (this.boundaryTimerId !== undefined) {
      clearTimeout(this.boundaryTimerId);
    }
    if (this.slideSyncTimerId !== undefined) {
      clearTimeout(this.slideSyncTimerId);
    }
    if (this.fitRafId !== undefined && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(this.fitRafId);
    }
  }
}
