export interface BibleVerseSegment {
  text: string;
  wordsOfJesus?: boolean;
}

export interface BibleVerse {
  content: string;
  segments?: BibleVerseSegment[];
  type: 'verse';
  number: number;
}
