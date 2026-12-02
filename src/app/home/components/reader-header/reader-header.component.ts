import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Zeigt das aktuelle Buch, Kapitel, die Versnummer sowie den Kapitel-Fortschrittsbalken. */
@Component({
  selector: 'sr-reader-header',
  templateUrl: './reader-header.component.html',
  styleUrl: './reader-header.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReaderHeader {
  public readonly bookName = input<string>('Bibel');
  public readonly chapter = input.required<number>();
  public readonly verseNumber = input<number | null>(null);
  public readonly totalVerses = input<number>(0);
  public readonly progressPercent = input<number>(0);
}
