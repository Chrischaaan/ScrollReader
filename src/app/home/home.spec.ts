import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { BibleApiService, BibleVerse, TranslationBook } from '@sr/shared/api';
import { of } from 'rxjs';
import { Home } from './home';

const MOCK_BOOKS: TranslationBook[] = [
  {
    id: 'MAL',
    name: 'Maleachi',
    commonName: 'Maleachi',
    title: 'Maleachi',
    order: 39,
    numberOfChapters: 4,
    firstChapterNumber: 1,
    firstChapterApiLink: '/api/deu_elbbk/MAL/1.json',
    lastChapterNumber: 4,
    lastChapterApiLink: '/api/deu_elbbk/MAL/4.json',
    totalNumberOfVerses: 55,
  },
  {
    id: 'MAT',
    name: 'Matthäus',
    commonName: 'Matthäus',
    title: 'Matthäus',
    order: 40,
    numberOfChapters: 28,
    firstChapterNumber: 1,
    firstChapterApiLink: '/api/deu_elbbk/MAT/1.json',
    lastChapterNumber: 28,
    lastChapterApiLink: '/api/deu_elbbk/MAT/28.json',
    totalNumberOfVerses: 1071,
  },
  {
    id: 'MRK',
    name: 'Markus',
    commonName: 'Markus',
    title: 'Markus',
    order: 41,
    numberOfChapters: 16,
    firstChapterNumber: 1,
    firstChapterApiLink: '/api/deu_elbbk/MRK/1.json',
    lastChapterNumber: 16,
    lastChapterApiLink: '/api/deu_elbbk/MRK/16.json',
    totalNumberOfVerses: 678,
  },
];

const MOCK_VERSES: Record<string, BibleVerse[]> = {
  'MAL:4': [
    { type: 'verse', number: 1, content: 'Denn siehe, der Tag kommt.' },
    { type: 'verse', number: 6, content: 'Und er wird das Herz der Väter umwenden.' },
  ],
  'MAT:1': [
    {
      type: 'verse',
      number: 1,
      content: 'Buch des Geschlechts Jesu Christi.',
      segments: [
        { text: 'Buch des Geschlechts ' },
        { text: 'Jesu Christi.', wordsOfJesus: true },
      ],
    },
    { type: 'verse', number: 2, content: 'Abraham zeugte Isaak.' },
    { type: 'verse', number: 3, content: 'Juda zeugte Perez.' },
  ],
  'MAT:28': [
    { type: 'verse', number: 19, content: 'Geht nun hin und macht alle Nationen zu Jüngern.' },
    { type: 'verse', number: 20, content: 'Siehe, ich bin bei euch alle Tage.' },
  ],
  'MRK:1': [{ type: 'verse', number: 1, content: 'Anfang des Evangeliums Jesu Christi.' }],
};

describe('Home', () => {
  let component: Home;
  let fixture: ComponentFixture<Home>;
  let apiMock: {
    getBooks: jest.Mock;
    getVerses: jest.Mock;
    prefetchVerses: jest.Mock;
  };

  beforeEach(async () => {
    localStorage.clear();

    apiMock = {
      getBooks: jest.fn(() => of(MOCK_BOOKS)),
      getVerses: jest.fn((book: string, chapter: number) =>
        of(MOCK_VERSES[`${book}:${chapter}`] ?? []),
      ),
      prefetchVerses: jest.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [Home],
      providers: [
        provideZonelessChangeDetection(),
        { provide: BibleApiService, useValue: apiMock },
      ],
    }).compileComponents();
  });

  it('restores saved book, chapter and verse position on startup', async () => {
    localStorage.setItem(
      'sr:reading-position',
      JSON.stringify({ book: 'MAT', chapter: 1, verse: 3 }),
    );

    fixture = TestBed.createComponent(Home);
    component = fixture.componentInstance;
    await fixture.whenStable();

    expect(component).toBeTruthy();
    expect(component.selectedBookId()).toBe('MAT');
    expect(component.selectedChapter()).toBe(1);
    expect(component.currentVerseIndex()).toBe(2);
    expect(component.currentVerse()?.number).toBe(3);
  });

  it('computes previous and next targets across book boundaries and navigates both ways', async () => {
    localStorage.setItem(
      'sr:reading-position',
      JSON.stringify({ book: 'MAT', chapter: 1, verse: 1 }),
    );

    fixture = TestBed.createComponent(Home);
    component = fixture.componentInstance;
    await fixture.whenStable();

    const prev = component.previousTarget();
    expect(prev?.book.id).toBe('MAL');
    expect(prev?.chapter).toBe(4);
    expect(prev?.isBookChange).toBe(true);

    // Rückwärts ins vorherige Buch springen landet auf dem letzten Vers
    component.navigateToBoundary(prev!, 'prev');
    await fixture.whenStable();

    expect(component.selectedBookId()).toBe('MAL');
    expect(component.selectedChapter()).toBe(4);
    expect(component.currentVerse()?.number).toBe(6);

    // Vom letzten Kapitel in Matthäus vorwärts ins nächste Buch springen landet auf Vers 1
    component.form.controls.book.setValue('MAT');
    component.form.controls.chapter.setValue(28);
    await fixture.whenStable();

    const next = component.nextTarget();
    expect(next?.book.id).toBe('MRK');
    expect(next?.chapter).toBe(1);
    expect(next?.isBookChange).toBe(true);

    component.navigateToBoundary(next!, 'next');
    await fixture.whenStable();

    expect(component.selectedBookId()).toBe('MRK');
    expect(component.selectedChapter()).toBe(1);
    expect(component.currentVerse()?.number).toBe(1);
  });

  it('estimates larger font sizes for shorter verses than for longer verses', async () => {
    fixture = TestBed.createComponent(Home);
    component = fixture.componentInstance;
    await fixture.whenStable();

    const shortCss = component.estimateFontSizeCss('Jesus weinte.');
    const longCss = component.estimateFontSizeCss('A'.repeat(320));

    expect(shortCss).toContain('5.2rem');
    expect(longCss).toContain('1.6rem');
  });

  it('highlights wordsOfJesus segments with the words-of-jesus class', async () => {
    localStorage.setItem(
      'sr:reading-position',
      JSON.stringify({ book: 'MAT', chapter: 1, verse: 1 }),
    );

    fixture = TestBed.createComponent(Home);
    await fixture.whenStable();
    fixture.detectChanges();

    const jesusEl = (fixture.nativeElement as HTMLElement).querySelector('.words-of-jesus');
    expect(jesusEl?.textContent).toBe('Jesu Christi.');
  });
});
