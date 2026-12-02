import Swiper from 'swiper';
import { register as registerSwiper } from 'swiper/element/bundle';
import { ReaderSlide } from './bible-navigation.util';
import { fitVisibleVerseElements } from './verse-typography.util';

registerSwiper();

export interface SwiperHostElement extends HTMLElement {
  swiper?: Swiper;
}

type VerseSlide = Extract<ReaderSlide, { kind: 'verse' }>;
type BoundarySlide = Extract<ReaderSlide, { kind: 'boundary' }>;

interface ReaderSwiperCallbacks {
  slides: () => ReaderSlide[];
  previousBoundaryOffset: () => number;
  isBoundaryLoading: () => boolean;
  onVerseChange: (slide: VerseSlide) => void;
  onBoundaryReached: (slide: BoundarySlide) => void;
}

/** Owns Swiper navigation, synchronization, and verse fitting. */
export class ReaderSwiperController {
  private container?: SwiperHostElement;
  private swiper?: Swiper;
  private resizeObserver?: ResizeObserver;
  private stageSize?: { width: number; height: number };
  private boundaryTimerId?: ReturnType<typeof setTimeout>;
  private slideSyncTimerId?: ReturnType<typeof setTimeout>;
  private fitRafId?: number;
  private isProgrammaticSlide = false;

  /**
   * Creates a controller with callbacks for the active reader session.
   * @param {ReaderSwiperCallbacks} callbacks Reader state callbacks
   */
  constructor(private readonly callbacks: ReaderSwiperCallbacks) {}

  /**
   * Attaches to the rendered Swiper and observes its viewport.
   * @param {SwiperHostElement | undefined} container Swiper container element
   * @param {HTMLElement | undefined} viewport Element used for resize observation
   */
  public initialize(container?: SwiperHostElement, viewport?: HTMLElement): void {
    this.container = container;
    this.swiper = this.container?.swiper;

    if (viewport && typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver((entries) => {
        const { width, height } = entries[0].contentRect;
        this.stageSize = { width, height };
        this.scheduleFitVisibleVerses();
      });
      this.resizeObserver.observe(viewport);
    }
  }

  /** Moves to the previous slide when boundary navigation is idle. */
  public goToPreviousSlide(): void {
    const swiper = this.getSwiper();
    if (swiper && !this.callbacks.isBoundaryLoading() && swiper.activeIndex > 0) {
      swiper.slidePrev();
    }
  }

  /** Moves to the next slide when boundary navigation is idle. */
  public goToNextSlide(): void {
    const swiper = this.getSwiper();
    if (
      swiper &&
      !this.callbacks.isBoundaryLoading() &&
      swiper.activeIndex < this.callbacks.slides().length - 1
    ) {
      swiper.slideNext();
    }
  }

  /**
   * Handles a user-driven Swiper slide change.
   * @param {Event} event Swiper slide-change event
   */
  public onSlideChange(event: Event): void {
    if (this.isProgrammaticSlide) {
      return;
    }

    const swiper = (event as CustomEvent<[Swiper]>).detail?.[0] ?? this.getSwiper();
    const slide = swiper ? this.callbacks.slides()[swiper.activeIndex] : undefined;
    if (!swiper || !slide) {
      return;
    }

    this.clearBoundaryTimer();

    if (slide.kind === 'boundary') {
      const targetIndex = swiper.activeIndex;
      this.boundaryTimerId = setTimeout(() => {
        if (
          this.getSwiper()?.activeIndex === targetIndex &&
          !this.callbacks.isBoundaryLoading()
        ) {
          this.callbacks.onBoundaryReached(slide);
        }
      }, 180);
      return;
    }

    this.callbacks.onVerseChange(slide);
    this.scheduleFitVisibleVerses();
  }

  /**
   * Synchronizes Swiper after a chapter load and refits nearby verses.
   * @param {number} verseIndex Zero-based active verse index
   */
  public syncToVerse(verseIndex: number): void {
    if (this.slideSyncTimerId !== undefined) {
      clearTimeout(this.slideSyncTimerId);
    }

    this.slideSyncTimerId = setTimeout(() => {
      const swiper = this.getSwiper();
      const targetSlideIndex = this.callbacks.previousBoundaryOffset() + verseIndex;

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

  /** Releases timers and observers owned by this controller. */
  public destroy(): void {
    this.clearBoundaryTimer();
    if (this.slideSyncTimerId !== undefined) {
      clearTimeout(this.slideSyncTimerId);
    }
    if (this.fitRafId !== undefined && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(this.fitRafId);
    }
    this.resizeObserver?.disconnect();
  }

  private getSwiper(): Swiper | undefined {
    this.swiper ??= this.container?.swiper;
    return this.swiper;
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
      if (!this.container) {
        return;
      }
      const activeSlideIndex = this.getSwiper()?.activeIndex ?? 0;
      const activeVerseIndex = Math.max(
        0,
        activeSlideIndex - this.callbacks.previousBoundaryOffset(),
      );
      if (this.stageSize) {
        fitVisibleVerseElements(
          this.container,
          activeVerseIndex,
          this.stageSize.width,
          this.stageSize.height,
        );
      }
    });
  }

  private clearBoundaryTimer(): void {
    if (this.boundaryTimerId !== undefined) {
      clearTimeout(this.boundaryTimerId);
      this.boundaryTimerId = undefined;
    }
  }
}
