import {
  AfterViewInit,
  Component,
  CUSTOM_ELEMENTS_SCHEMA,
  DestroyRef,
  ElementRef,
  inject,
  OnInit,
  ViewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ReaderBoundaryCard } from './components/reader-boundary-card/reader-boundary-card.component';
import { ReaderDock } from './components/reader-dock/reader-dock.component';
import { ReaderHeader } from './components/reader-header/reader-header.component';
import { ReaderVersePage } from './components/reader-verse-page/reader-verse-page.component';
import { ReaderSwiperController, SwiperHostElement } from './reader-swiper.controller';
import { ReaderSession } from './services/reader-session.service';
import { ReaderSlide, VersesPerPage } from '../reader/reader-navigation.util';

/** Home-Komponente für versweises Bibel-Scrolling im Shorts-Stil */
@Component({
  selector: 'sr-home',
  templateUrl: './home.component.html',
  styleUrl: './home.component.scss',
  imports: [ReaderBoundaryCard, ReaderDock, ReaderHeader, ReaderVersePage],
  providers: [ReaderSession],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
})
export class Home implements OnInit, AfterViewInit {
  private readonly destroyRef = inject(DestroyRef);
  public readonly reader = inject(ReaderSession);

  @ViewChild('swiperContainer') private swiperContainer?: ElementRef<SwiperHostElement>;
  @ViewChild('stageViewport') private stageViewport?: ElementRef<HTMLElement>;

  private readonly swiper = new ReaderSwiperController({
    slides: (): ReaderSlide[] => this.reader.slides(),
    versesPerPage: (): VersesPerPage => this.reader.versesPerPage(),
    previousBoundaryOffset: (): number => this.reader.previousBoundaryOffset(),
    isBoundaryLoading: (): boolean => this.reader.isBoundaryLoading(),
    onVerseChange: (slide): void =>
      this.reader.setActiveVerse(
        slide.startIndexInChapter,
        slide.verses[0]?.number ?? 1,
      ),
    onBoundaryReached: (slide): void =>
      this.reader.navigateToBoundary(slide.target, slide.direction),
  });

  /** @inheritdoc */
  public ngOnInit(): void {
    this.reader.chapterLoaded$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((index) => this.swiper.syncToVerse(index));
    this.reader.initialize();
    this.destroyRef.onDestroy(() => this.swiper.destroy());
  }

  /** @inheritdoc */
  public ngAfterViewInit(): void {
    this.swiper.initialize(
      this.swiperContainer?.nativeElement,
      this.stageViewport?.nativeElement,
    );
  }

  /**
   * Changes the page size and keeps the current verse visible.
   * @param {VersesPerPage} count Number of verses per page
   */
  public setVersesPerPage(count: VersesPerPage): void {
    this.reader.setVersesPerPage(count);
    this.swiper.syncToVerse(this.reader.currentVerseIndex());
  }

  /**
   * Reagiert auf abgeschlossene Swiper-Slide-Wechsel.
   * @param {Event} event Swiper-Change-Event
   */
  public onSlideChange(event: Event): void {
    this.swiper.onSlideChange(event);
  }
}
