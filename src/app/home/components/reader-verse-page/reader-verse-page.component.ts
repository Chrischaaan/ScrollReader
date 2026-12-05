import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { BibleVerse } from '@sr/shared/api';
import { ReaderVerse } from '../reader-verse/reader-verse.component';

/** Displays one page containing a small group of consecutive verses. */
@Component({
  selector: 'sr-reader-verse-page',
  templateUrl: './reader-verse-page.component.html',
  styleUrl: './reader-verse-page.component.scss',
  imports: [ReaderVerse],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReaderVersePage {
  public readonly verses = input.required<BibleVerse[]>();
}
