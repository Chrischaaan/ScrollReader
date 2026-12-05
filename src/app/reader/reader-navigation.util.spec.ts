import { BibleVerse } from '@sr/shared/api';
import { describe, expect, it } from '@jest/globals';
import { buildReaderSlides } from './reader-navigation.util';

const VERSES: BibleVerse[] = [
  { type: 'verse', number: 1, content: 'Erster Vers' },
  { type: 'verse', number: 2, content: 'Zweiter Vers' },
  { type: 'verse', number: 3, content: 'Dritter Vers' },
  { type: 'verse', number: 4, content: 'Vierter Vers' },
];

describe('buildReaderSlides', () => {
  it('groups verses into pages of the selected size and keeps the final partial page', () => {
    const slides = buildReaderSlides('MAT', 1, VERSES, null, null, 3);

    expect(slides).toEqual([
      {
        kind: 'verse',
        verses: VERSES.slice(0, 3),
        startIndexInChapter: 0,
        key: 'MAT:1:1',
      },
      {
        kind: 'verse',
        verses: VERSES.slice(3),
        startIndexInChapter: 3,
        key: 'MAT:1:4',
      },
    ]);
  });

  it('defaults to one verse per page', () => {
    const slides = buildReaderSlides('MAT', 1, VERSES.slice(0, 2), null, null);

    expect(slides).toHaveLength(2);
    expect(slides[0]).toMatchObject({ kind: 'verse', startIndexInChapter: 0 });
    expect(slides[1]).toMatchObject({ kind: 'verse', startIndexInChapter: 1 });
  });
});
