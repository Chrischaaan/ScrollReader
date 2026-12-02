import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from '@jest/globals';
import { DEFAULT_BOOK_ID, DEFAULT_CHAPTER, ReadingProgressService } from './reading-progress.service';

describe('ReadingProgressService', () => {
  let service: ReadingProgressService;

  beforeEach(() => {
    localStorage.clear();

    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });
    service = TestBed.inject(ReadingProgressService);
  });

  it('returns default position when nothing is stored', () => {
    expect(service.load()).toEqual({
      book: DEFAULT_BOOK_ID,
      chapter: DEFAULT_CHAPTER,
      verse: 1,
    });
  });

  it('persists and restores book, chapter and verse from localStorage', () => {
    service.save('PSA', 23, 4);
    expect(service.load()).toEqual({ book: 'PSA', chapter: 23, verse: 4 });
  });

  it('ignores legacy cookies when localStorage is empty', () => {
    document.cookie = 'X-SR-Book=JHN; path=/';
    document.cookie = 'X-SR-Chapter=3; path=/';

    expect(service.load()).toEqual({
      book: DEFAULT_BOOK_ID,
      chapter: DEFAULT_CHAPTER,
      verse: 1,
    });
  });
});
