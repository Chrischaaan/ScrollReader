import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { ChapterTarget } from '../../../reader/reader-navigation.util';

/** Übergangskarte am Kapitel- oder Buchende zum Weiter- bzw. Zurückblättern. */
@Component({
  selector: 'sr-reader-boundary-card',
  templateUrl: './reader-boundary-card.component.html',
  styleUrl: './reader-boundary-card.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReaderBoundaryCard {
  public readonly direction = input.required<'prev' | 'next'>();
  public readonly target = input.required<ChapterTarget>();
  public readonly navigate = output<void>();

  public readonly directionLabel = computed<string>(() => {
    const isPrev = this.direction() === 'prev';
    const isBook = this.target().isBookChange;
    if (isPrev) {
      return isBook ? '↑ Vorheriges Buch' : '↑ Vorheriges Kapitel';
    }
    return isBook ? '↓ Nächstes Buch' : '↓ Nächstes Kapitel';
  });

  public readonly buttonLabel = computed<string>(() =>
    this.direction() === 'prev' ? 'Zurück blättern' : 'Weiter lesen',
  );
}
