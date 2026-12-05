import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';
import type { TranslationBook } from './translation-books.interface';
import { BollsBibleApiService } from './bolls-bible-api.service';

describe('BollsBibleApiService', () => {
  let service: BollsBibleApiService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(BollsBibleApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('exposes the requested German Bolls translations', () => {
    let ids: string[] = [];
    service.getAvailableTranslations().subscribe((translations) => {
      ids = translations.map((translation) => translation.providerId);
    });
    expect(ids).toEqual(['HFA', 'NeU', 'S00']);
  });

  it('maps Bolls book IDs to USFM codes and strips HTML from chapter text', () => {
    let books: TranslationBook[] = [];
    service.getBooks('HFA').subscribe((result) => {
      books = result;
    });

    httpMock.expectOne('https://bolls.life/get-books/HFA/').flush([
      { bookid: 40, name: 'Matthäus berichtet von Jesus', chapters: 28 },
      { bookid: 1, name: '1. Mose', chapters: 50 },
    ]);

    expect(books.map((book) => book.id)).toEqual(['GEN', 'MAT']);

    let verses: unknown[] = [];
    service.getVerses('HFA', 'MAT', 21).subscribe((result) => {
      verses = result;
    });
    httpMock.expectOne('https://bolls.life/get-text/HFA/40/21/').flush([
      { pk: 123, verse: 1, text: 'Jesus <sup>sprach</sup></br>zu ihnen.' },
    ]);

    expect(verses).toEqual([
      {
        type: 'verse',
        number: 1,
        content: 'Jesus sprach\nzu ihnen.',
      },
    ]);
  });
});
