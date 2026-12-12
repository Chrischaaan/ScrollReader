import { ChangeDetectionStrategy, Component, effect, inject, input, output } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { BibleTranslationOption, TranslationBook } from '@sr/shared/api';
import { VersesPerPage } from '../../../reader/reader-navigation.util';
import { ReaderSettingsMenu } from '../reader-settings-menu/reader-settings-menu.component';

/** Reader controls for passage navigation, progress, and reader settings. */
@Component({
  selector: 'sr-reader-controls',
  templateUrl: './reader-controls.component.html',
  styleUrl: './reader-controls.component.scss',
  imports: [ReactiveFormsModule, ReaderSettingsMenu],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReaderControls {
  private readonly formBuilder = inject(NonNullableFormBuilder);

  public readonly books = input<TranslationBook[]>([]);
  public readonly chapters = input<number[]>([]);
  public readonly selectedBookId = input.required<string>();
  public readonly bookName = input<string>('Bibel');
  public readonly chapter = input.required<number>();
  public readonly verseNumber = input<number | null>(null);
  public readonly totalVerses = input<number>(0);
  public readonly progressPercent = input<number>(0);
  public readonly versesPerPage = input.required<VersesPerPage>();
  public readonly translations = input<BibleTranslationOption[]>([]);
  public readonly selectedTranslationId = input.required<string>();
  public readonly translationsLoading = input(false);
  public readonly translationsError = input<string | null>(null);

  public readonly bookSelected = output<string>();
  public readonly chapterSelected = output<number>();
  public readonly versesPerPageSelected = output<VersesPerPage>();
  public readonly translationsRequested = output<void>();
  public readonly translationSelected = output<string>();
  public readonly retryTranslations = output<void>();

  public readonly form = this.formBuilder.group({
    book: this.formBuilder.control(''),
    chapter: this.formBuilder.control(1),
  });

  /** Keeps the passage selectors synchronized with the reader's current location. */
  constructor() {
    effect(() => {
      this.form.patchValue(
        { book: this.selectedBookId(), chapter: this.chapter() },
        { emitEvent: false },
      );
    });

    this.form.controls.book.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((bookId) => this.bookSelected.emit(bookId));

    this.form.controls.chapter.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((rawChapter) => this.chapterSelected.emit(Number(rawChapter)));
  }
}
