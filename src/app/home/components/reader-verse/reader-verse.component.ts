import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { BibleVerse } from '@sr/shared/api';
import { estimateVerseFontSizeCss } from '../../verse-typography.util';

/** Displays a verse and highlights spoken words of Jesus. */
@Component({
  selector: 'sr-reader-verse',
  templateUrl: './reader-verse.component.html',
  styleUrl: './reader-verse.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReaderVerse {
  public readonly verse = input.required<BibleVerse>();

  /**
   * Estimates the initial font size before the visible verse is measured.
   * @param {string} text Verse content
   * @returns {string} CSS font-size expression
   */
  public estimateFontSize(text: string): string {
    return estimateVerseFontSizeCss(text);
  }
}
