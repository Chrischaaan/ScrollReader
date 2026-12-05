import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';
import { HelloAOBibleApiService, extractVerseParts, extractVerseText } from './helloao-bible-api.service';

describe('HelloAOBibleApiService', () => {
  let service: HelloAOBibleApiService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(HelloAOBibleApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('fetches and caches the available HelloAO translations', () => {
    let result: unknown[] = [];

    service.getAvailableTranslations().subscribe((translations) => {
      result = translations;
    });

    const request = httpMock.expectOne(
      'https://bible.helloao.org/api/available_translations.json',
    );
    request.flush({ translations: [{ id: 'deu_elbbk' }] });
    expect(result).toEqual([{ id: 'deu_elbbk' }]);

    service.getAvailableTranslations().subscribe((translations) => {
      result = translations;
    });
    expect(result).toEqual([{ id: 'deu_elbbk' }]);
  });

  it('requests books and chapter content for the selected translation', () => {
    service.getBooks('deu_l12').subscribe();
    httpMock.expectOne('https://bible.helloao.org/api/deu_l12/books.json').flush({ books: [] });

    let verses: unknown[] = [];
    service.getVerses('MAT', 1, 'deu_l12').subscribe((result) => {
      verses = result;
    });

    httpMock
      .expectOne('https://bible.helloao.org/api/deu_l12/MAT/1.json')
      .flush({
        chapter: {
          number: 1,
          footnotes: [],
          content: [{ type: 'verse', number: 1, content: ['Vers aus der Lutherbibel.'] }],
        },
      });

    expect(verses).toEqual([
      {
        type: 'verse',
        number: 1,
        content: 'Vers aus der Lutherbibel.',
        segments: [{ text: 'Vers aus der Lutherbibel.' }],
      },
    ]);
  });

  it('extracts wordsOfJesus and poem objects while stripping footnotes and headings', () => {
    expect(
      extractVerseText([
        'Er aber spricht zu ihnen:',
        { text: 'Wegen eures Unglaubens.', wordsOfJesus: true },
      ]),
    ).toBe('Er aber spricht zu ihnen: Wegen eures Unglaubens.');

    expect(
      extractVerseText([
        { text: 'Glückselig die reinen Herzens sind', wordsOfJesus: true },
        { noteId: 28 },
        { text: ', denn sie werden Gott schauen.', wordsOfJesus: true },
      ]),
    ).toBe('Glückselig die reinen Herzens sind, denn sie werden Gott schauen.');

    expect(
      extractVerseText([
        '(Ein Psalm von David.)',
        { lineBreak: true },
        { text: 'Der HERR ist mein Hirte', poem: 1 },
        { noteId: 158 },
        'und mir wird nichts mangeln.',
      ]),
    ).toBe('(Ein Psalm von David.)\nDer HERR ist mein Hirte und mir wird nichts mangeln.');

    expect(
      extractVerseText([
        { heading: 'Die Seligpreisungen' },
        'Text nach Überschrift',
      ]),
    ).toBe('Text nach Überschrift');
  });

  it('fetches and caches chapter verses without losing formatted segments', () => {
    let result: unknown[] = [];

    service.getVerses('MAT', 5).subscribe((verses) => {
      result = verses;
    });

    const req = httpMock.expectOne('https://bible.helloao.org/api/deu_elbbk/MAT/5.json');
    req.flush({
      chapter: {
        number: 5,
        footnotes: [],
        content: [
          { type: 'line_break' },
          {
            type: 'verse',
            number: 2,
            content: [
              'Er spricht:',
              { text: 'Kommt her!', wordsOfJesus: true },
            ],
          },
          {
            type: 'verse',
            number: 3,
            content: [{ text: 'Glückselig die Armen im Geist.', wordsOfJesus: true }],
          },
          {
            type: 'verse',
            number: 8,
            content: [
              { text: 'Glückselig die reinen Herzens sind', wordsOfJesus: true },
              { noteId: 28 },
              { text: ', denn sie werden Gott schauen.', wordsOfJesus: true },
            ],
          },
        ],
      },
    });

    expect(result).toEqual([
      {
        type: 'verse',
        number: 2,
        content: 'Er spricht: Kommt her!',
        segments: [
          { text: 'Er spricht: ' },
          { text: 'Kommt her!', wordsOfJesus: true },
        ],
      },
      {
        type: 'verse',
        number: 3,
        content: 'Glückselig die Armen im Geist.',
        segments: [{ text: 'Glückselig die Armen im Geist.', wordsOfJesus: true }],
      },
      {
        type: 'verse',
        number: 8,
        content: 'Glückselig die reinen Herzens sind, denn sie werden Gott schauen.',
        segments: [
          {
            text: 'Glückselig die reinen Herzens sind, denn sie werden Gott schauen.',
            wordsOfJesus: true,
          },
        ],
      },
    ]);

    expect(
      extractVerseParts([
        'Er spricht:',
        { text: 'Folgt mir!', wordsOfJesus: true },
        'Und sie folgten ihm.',
      ]).text,
    ).toBe('Er spricht: Folgt mir! Und sie folgten ihm.');

    // Zweiter Aufruf nutzt den Cache (keine weitere HTTP-Anfrage)
    let cachedResult: unknown[] = [];
    service.getVerses('MAT', 5).subscribe((verses) => {
      cachedResult = verses;
    });
    expect(cachedResult).toEqual(result);
  });
});
