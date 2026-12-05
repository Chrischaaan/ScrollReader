import { ChangeDetectionStrategy, Component, effect, inject, input, output } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { BibleTranslationOption, TranslationBook } from '@sr/shared/api';
import { VersesPerPage } from '../../../reader/reader-navigation.util';
import { ReaderSettingsMenu } from '../reader-settings-menu/reader-settings-menu.component';

/** Lower reader bar with book, chapter, and reader settings. */
@Component({
  selector: 'sr-reader-dock',
  templateUrl: './reader-dock.component.html',
  styleUrl: './reader-dock.component.scss',
  imports: [ReactiveFormsModule, ReaderSettingsMenu],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReaderDock {
  private readonly formBuilder = inject(NonNullableFormBuilder);

  public readonly books = input<TranslationBook[]>([]);
  public readonly chapters = input<number[]>([]);
  public readonly selectedBookId = input.required<string>();
  public readonly selectedChapter = input.required<number>();
  public readonly versesPerPage = input.required<VersesPerPage>();
  public readonly translations = input<BibleTranslationOption[]>([]);
  public readonly selectedTranslationId = input.required<string>();
  public readonly translationsLoading = input(false);
  public readonly translationsError = input<string | null>(null);

  public readonly bookSelected = output<string>();
  public readonly chapterSelected = output<number>();
  public readonly versesPerPageSelected = output<VersesPerPage>();
  public readonly translationSelected = output<string>();
  public readonly retryTranslations = output<void>();

  /** Formular für Buch- und Kapitelauswahl */
  public readonly form = this.formBuilder.group({
    book: this.formBuilder.control(''),
    chapter: this.formBuilder.control(1),
  });

  /** Synchronizes the form and forwards user selections. */
  constructor() {
    effect(() => {
      this.form.patchValue(
        { book: this.selectedBookId(), chapter: this.selectedChapter() },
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
