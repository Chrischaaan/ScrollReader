import { ChangeDetectionStrategy, Component, effect, inject, input, output } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { TranslationBook } from '@sr/shared/api';

interface DockFormData {
  book: FormControl<string>;
  chapter: FormControl<number>;
}

/** Untere Navigationsleiste mit Buch-/Kapitelauswahl sowie Hoch-/Runter-Buttons. */
@Component({
  selector: 'sr-reader-dock',
  templateUrl: './reader-dock.html',
  styleUrl: './reader-dock.scss',
  imports: [ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReaderDock {
  private readonly formBuilder = inject(NonNullableFormBuilder);

  public readonly books = input<TranslationBook[]>([]);
  public readonly chapters = input<number[]>([]);
  public readonly selectedBookId = input.required<string>();
  public readonly selectedChapter = input.required<number>();
  public readonly canGoPrev = input<boolean>(false);
  public readonly canGoNext = input<boolean>(false);

  public readonly bookSelected = output<string>();
  public readonly chapterSelected = output<number>();
  public readonly previousRequested = output<void>();
  public readonly nextRequested = output<void>();

  private readonly controls: DockFormData = {
    book: this.formBuilder.control(''),
    chapter: this.formBuilder.control(1),
  };

  /** Formular für Buch- und Kapitelauswahl */
  public readonly form = this.formBuilder.group(this.controls);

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
