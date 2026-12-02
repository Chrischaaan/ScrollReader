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
import { ReaderVerse } from './components/reader-verse/reader-verse.component';
import { ReaderSwiperController, SwiperHostElement } from './reader-swiper.controller';
import { ReaderSession } from './reader-session.service';
import { ReaderSlide } from './bible-navigation.util';

/** Home-Komponente für versweises Bibel-Scrolling im Shorts-Stil */
@Component({
  selector: 'sr-home',
  templateUrl: './home.component.html',
  styleUrl: './home.component.scss',
  imports: [ReaderBoundaryCard, ReaderDock, ReaderHeader, ReaderVerse],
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
    previousBoundaryOffset: (): number => this.reader.previousBoundaryOffset(),
    isBoundaryLoading: (): boolean => this.reader.isBoundaryLoading(),
    onVerseChange: (slide): void =>
      this.reader.setActiveVerse(slide.indexInChapter, slide.verse.number),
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

  /** Wechselt per Klick oder Barrierefreiheit zum vorherigen Vers oder Kapitel. */
  public goToPreviousSlide(): void {
    this.swiper.goToPreviousSlide();
  }

  /** Wechselt per Klick oder Barrierefreiheit zum nächsten Vers oder Kapitel. */
  public goToNextSlide(): void {
    this.swiper.goToNextSlide();
  }

  /**
   * Reagiert auf abgeschlossene Swiper-Slide-Wechsel.
   * @param {Event} event Swiper-Change-Event
   */
  public onSlideChange(event: Event): void {
    this.swiper.onSlideChange(event);
  }
}
