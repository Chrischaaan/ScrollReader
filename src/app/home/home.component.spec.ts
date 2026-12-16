import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import {
  BibleTranslationOption,
  BibleVerse,
  BollsBibleApiService,
  HelloAOBibleApiService,
  Translation,
  TranslationBook,
} from '@sr/shared/api';
import { environment } from '../../environments/environment';
import { of, Subject } from 'rxjs';
import { Home } from './home.component';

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
  {
    id: 'REV',
    name: 'Offenbarung',
    commonName: 'Offenbarung',
    title: 'Offenbarung',
    order: 66,
    numberOfChapters: 22,
    firstChapterNumber: 1,
    firstChapterApiLink: '/api/deu_elbbk/REV/1.json',
    lastChapterNumber: 22,
    lastChapterApiLink: '/api/deu_elbbk/REV/22.json',
    totalNumberOfVerses: 404,
  },
];

const MOCK_TRANSLATIONS: Translation[] = [
  {
    id: 'deu_elbbk',
    name: 'Elberfelder Bibel',
    englishName: 'Elberfelder Bible',
    website: 'https://example.test',
    licenseUrl: 'https://example.test/license',
    shortName: 'ELB',
    language: 'deu',
    languageName: 'Deutsch',
    languageEnglishName: 'German',
    textDirection: 'ltr',
    availableFormats: ['json'],
    listOfBooksApiLink: '/api/deu_elbbk/books.json',
    numberOfBooks: 66,
    totalNumberOfChapters: 1189,
    totalNumberOfVerses: 31000,
  },
  {
    id: 'deu_l12',
    name: 'Lutherbibel 1912',
    englishName: 'Luther Bible 1912',
    website: 'https://example.test',
    licenseUrl: 'https://example.test/license',
    shortName: 'L12',
    language: 'deu',
    languageName: 'Deutsch',
    languageEnglishName: 'German',
    textDirection: 'ltr',
    availableFormats: ['json'],
    listOfBooksApiLink: '/api/deu_l12/books.json',
    numberOfBooks: 66,
    totalNumberOfChapters: 1189,
    totalNumberOfVerses: 31000,
  },
  {
    id: 'deu_usfm',
    name: 'USFM-only translation',
    englishName: 'USFM-only translation',
    website: 'https://example.test',
    licenseUrl: 'https://example.test/license',
    shortName: 'USFM',
    language: 'deu',
    languageName: 'Deutsch',
    languageEnglishName: 'German',
    textDirection: 'ltr',
    availableFormats: ['usfm'],
    listOfBooksApiLink: '/api/deu_usfm/books.json',
    numberOfBooks: 66,
    totalNumberOfChapters: 1189,
    totalNumberOfVerses: 31000,
  },
];

const MOCK_BOLLS_TRANSLATIONS: BibleTranslationOption[] = [
  {
    id: 'bolls:HFA',
    provider: 'bolls',
    providerId: 'HFA',
    name: 'Hoffnung für Alle',
    shortName: 'HFA',
    language: 'deu',
    languageName: 'Deutsch',
  },
  {
    id: 'bolls:NeU',
    provider: 'bolls',
    providerId: 'NeU',
    name: 'Neue evangelistische Übersetzung',
    shortName: 'NeÜ',
    language: 'deu',
    languageName: 'Deutsch',
  },
  {
    id: 'bolls:S00',
    provider: 'bolls',
    providerId: 'S00',
    name: 'Schlachter 2000',
    shortName: 'S00',
    language: 'deu',
    languageName: 'Deutsch',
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
      segments: [{ text: 'Buch des Geschlechts ' }, { text: 'Jesu Christi.', wordsOfJesus: true }],
    },
    { type: 'verse', number: 2, content: 'Abraham zeugte Isaak.' },
    { type: 'verse', number: 3, content: 'Juda zeugte Perez.' },
  ],
  'MAT:2': Array.from(
    { length: 10 },
    (_, index): BibleVerse => ({
      type: 'verse',
      number: index + 1,
      content: `Vers ${index + 1}`,
    }),
  ),
  'MAT:28': [
    { type: 'verse', number: 19, content: 'Geht nun hin und macht alle Nationen zu Jüngern.' },
    { type: 'verse', number: 20, content: 'Siehe, ich bin bei euch alle Tage.' },
  ],
  'MRK:1': [{ type: 'verse', number: 1, content: 'Anfang des Evangeliums Jesu Christi.' }],
  'REV:4': [
    ...Array.from(
      { length: 4 },
      (_, index): BibleVerse => ({
        type: 'verse',
        number: index + 1,
        content: `Vers ${index + 1}`,
      }),
    ),
  ],
  'REV:7': Array.from(
    { length: 17 },
    (_, index): BibleVerse => ({
      type: 'verse',
      number: index + 1,
      content: `Kapitel 7, Vers ${index + 1}`,
    }),
  ),
};

describe('Home', () => {
  let component: Home;
  let fixture: ComponentFixture<Home>;
  let apiMock: {
    getAvailableTranslations: jest.Mock;
    getBooks: jest.Mock;
    getVerses: jest.Mock;
    prefetchVerses: jest.Mock;
  };
  let bollsApiMock: {
    getAvailableTranslations: jest.Mock;
    getBooks: jest.Mock;
    getVerses: jest.Mock;
    prefetchVerses: jest.Mock;
  };

  beforeEach(async () => {
    localStorage.clear();

    apiMock = {
      getAvailableTranslations: jest.fn(() => of(MOCK_TRANSLATIONS)),
      getBooks: jest.fn(() => of(MOCK_BOOKS)),
      getVerses: jest.fn((book: string, chapter: number) =>
        of(MOCK_VERSES[`${book}:${chapter}`] ?? []),
      ),
      prefetchVerses: jest.fn(),
    };
    bollsApiMock = {
      getAvailableTranslations: jest.fn(() => of(MOCK_BOLLS_TRANSLATIONS)),
      getBooks: jest.fn(() => of(MOCK_BOOKS)),
      getVerses: jest.fn((translationId: string, bookId: string, chapter: number) =>
        of(MOCK_VERSES[`${bookId}:${chapter}`] ?? []),
      ),
      prefetchVerses: jest.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [Home],
      providers: [
        provideZonelessChangeDetection(),
        { provide: HelloAOBibleApiService, useValue: apiMock },
        { provide: BollsBibleApiService, useValue: bollsApiMock },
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
    expect(component.reader.selectedBookId()).toBe('MAT');
    expect(component.reader.selectedChapter()).toBe(1);
    expect(component.reader.currentVerseIndex()).toBe(2);
    expect(component.reader.currentVerse()?.number).toBe(3);
  });

  it('loads the initial passage before fetching translation options', async () => {
    fixture = TestBed.createComponent(Home);
    component = fixture.componentInstance;
    await fixture.whenStable();

    expect(component.reader.currentVerse()?.number).toBe(1);
    expect(apiMock.getBooks).toHaveBeenCalledWith('deu_elbbk');
    expect(apiMock.getAvailableTranslations).not.toHaveBeenCalled();

    const settingsButton = (fixture.nativeElement as HTMLElement).querySelector(
      'sr-reader-settings-menu .settings-trigger',
    ) as HTMLButtonElement;
    settingsButton.click();
    await fixture.whenStable();

    expect(apiMock.getAvailableTranslations).toHaveBeenCalledTimes(1);
  });

  it('starts the saved chapter request alongside books and avoids distant chapter prefetches', async () => {
    localStorage.setItem(
      'sr:reading-position',
      JSON.stringify({ book: 'MAT', chapter: 2, verse: 5 }),
    );

    fixture = TestBed.createComponent(Home);
    component = fixture.componentInstance;
    await fixture.whenStable();

    expect(apiMock.prefetchVerses).toHaveBeenCalledWith('MAT', 2, 'deu_elbbk');
    expect(apiMock.prefetchVerses.mock.invocationCallOrder[0]).toBeLessThan(
      apiMock.getBooks.mock.invocationCallOrder[0],
    );
    expect(apiMock.prefetchVerses).toHaveBeenCalledTimes(1);
  });

  it('prefetches adjacent chapters only when the selected three-verse range crosses a boundary', async () => {
    localStorage.setItem(
      'sr:reading-position',
      JSON.stringify({ book: 'MAT', chapter: 1, verse: 1 }),
    );

    fixture = TestBed.createComponent(Home);
    component = fixture.componentInstance;
    await fixture.whenStable();

    expect(apiMock.prefetchVerses).toHaveBeenCalledWith('MAT', 1, 'deu_elbbk');
    expect(apiMock.prefetchVerses).toHaveBeenCalledWith('MAL', 4, 'deu_elbbk');
    expect(apiMock.prefetchVerses).toHaveBeenCalledWith('MAT', 2, 'deu_elbbk');
  });

  it('computes previous and next targets across book boundaries and navigates both ways', async () => {
    localStorage.setItem(
      'sr:reading-position',
      JSON.stringify({ book: 'MAT', chapter: 1, verse: 1 }),
    );

    fixture = TestBed.createComponent(Home);
    component = fixture.componentInstance;
    await fixture.whenStable();

    const prev = component.reader.previousTarget();
    expect(prev?.book.id).toBe('MAL');
    expect(prev?.chapter).toBe(4);
    expect(prev?.isBookChange).toBe(true);

    // Rückwärts ins vorherige Buch springen landet auf dem letzten Vers
    component.reader.navigateToBoundary(prev!, 'prev');
    await fixture.whenStable();

    expect(component.reader.selectedBookId()).toBe('MAL');
    expect(component.reader.selectedChapter()).toBe(4);
    expect(component.reader.currentVerse()?.number).toBe(6);

    // Vom letzten Kapitel in Matthäus vorwärts ins nächste Buch springen landet auf Vers 1
    component.reader.selectBook('MAT');
    component.reader.selectChapter(28);
    await fixture.whenStable();

    const next = component.reader.nextTarget();
    expect(next?.book.id).toBe('MRK');
    expect(next?.chapter).toBe(1);
    expect(next?.isBookChange).toBe(true);

    component.reader.navigateToBoundary(next!, 'next');
    await fixture.whenStable();

    expect(component.reader.selectedBookId()).toBe('MRK');
    expect(component.reader.selectedChapter()).toBe(1);
    expect(component.reader.currentVerse()?.number).toBe(1);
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

  it('uses the unified reader toolbar and boundary card to navigate between books', async () => {
    localStorage.setItem(
      'sr:reading-position',
      JSON.stringify({ book: 'MAT', chapter: 1, verse: 1 }),
    );

    fixture = TestBed.createComponent(Home);
    component = fixture.componentInstance;
    await fixture.whenStable();
    fixture.detectChanges();

    const bookSelect = (fixture.nativeElement as HTMLElement).querySelector(
      'sr-reader-controls select#book',
    ) as HTMLSelectElement;
    expect((fixture.nativeElement as HTMLElement).querySelector('sr-reader-dock')).toBeNull();
    expect(
      (fixture.nativeElement as HTMLElement).querySelectorAll('sr-reader-controls select#book'),
    ).toHaveLength(1);
    bookSelect.value = 'MRK';
    bookSelect.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.reader.selectedBookId()).toBe('MRK');

    const previousButton = (fixture.nativeElement as HTMLElement).querySelector(
      'sr-reader-boundary-card button',
    ) as HTMLButtonElement;
    previousButton.click();
    await fixture.whenStable();

    expect(component.reader.selectedBookId()).toBe('MAT');
    expect(component.reader.selectedChapter()).toBe(28);
    expect(component.reader.currentVerse()?.number).toBe(20);

    const chapterSelect = (fixture.nativeElement as HTMLElement).querySelector(
      'sr-reader-controls select#chapter',
    ) as HTMLSelectElement;
    chapterSelect.value = '1';
    chapterSelect.dispatchEvent(new Event('change'));
    await fixture.whenStable();

    expect(component.reader.selectedChapter()).toBe(1);
    expect(component.reader.currentVerse()?.number).toBe(1);
  });

  it('lets the reader settings menu select a multi-verse page', async () => {
    localStorage.setItem(
      'sr:reading-position',
      JSON.stringify({ book: 'MAT', chapter: 1, verse: 1 }),
    );

    fixture = TestBed.createComponent(Home);
    component = fixture.componentInstance;
    await fixture.whenStable();
    fixture.detectChanges();

    const settingsButton = (fixture.nativeElement as HTMLElement).querySelector(
      'sr-reader-settings-menu .settings-trigger',
    ) as HTMLButtonElement;
    settingsButton.click();
    fixture.detectChanges();

    const settingsVersion = (fixture.nativeElement as HTMLElement).querySelector(
      'sr-reader-settings-menu .settings-version',
    );
    expect(settingsVersion?.textContent?.trim()).toBe(`v${environment.appVersion}`);
    expect(settingsVersion?.closest('.settings-heading')).not.toBeNull();

    const twoVersesButton = (fixture.nativeElement as HTMLElement).querySelector(
      'sr-reader-settings-menu button[aria-label="2 Verse pro Ansicht"]',
    ) as HTMLButtonElement;
    twoVersesButton.click();
    await fixture.whenStable();
    fixture.detectChanges();

    const verseSlides = component.reader.slides().filter((slide) => slide.kind === 'verse');
    expect(component.reader.versesPerPage()).toBe(2);
    expect(verseSlides[0]).toMatchObject({
      kind: 'verse',
      verses: [{ number: 1 }, { number: 2 }],
    });
    expect(
      (fixture.nativeElement as HTMLElement).querySelector(
        'sr-reader-settings-menu .settings-popover',
      ),
    ).toBeNull();
  });

  it('closes the reader settings menu when clicking outside it', async () => {
    fixture = TestBed.createComponent(Home);
    await fixture.whenStable();
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    root.querySelector<HTMLButtonElement>('sr-reader-settings-menu .settings-trigger')?.click();
    fixture.detectChanges();
    expect(root.querySelector('sr-reader-settings-menu .settings-popover')).not.toBeNull();

    root.querySelector<HTMLElement>('.reader-stage')?.click();
    fixture.detectChanges();
    expect(root.querySelector('sr-reader-settings-menu .settings-popover')).toBeNull();
  });

  it('switches the current passage to a selected HelloAO translation', async () => {
    localStorage.setItem(
      'sr:reading-position',
      JSON.stringify({ book: 'MAT', chapter: 1, verse: 2 }),
    );

    fixture = TestBed.createComponent(Home);
    component = fixture.componentInstance;
    await fixture.whenStable();
    fixture.detectChanges();

    const settingsButton = (fixture.nativeElement as HTMLElement).querySelector(
      'sr-reader-settings-menu .settings-trigger',
    ) as HTMLButtonElement;
    settingsButton.click();
    fixture.detectChanges();

    const translationButtons = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
        'sr-reader-settings-menu .translation-option',
      ),
    );
    expect(translationButtons.map((button) => button.textContent).join(' ')).not.toContain(
      'USFM-only translation',
    );
    translationButtons.find((button) => button.textContent?.includes('Lutherbibel 1912'))?.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.reader.selectedTranslationId()).toBe('helloao:deu_l12');
    expect(component.reader.currentVerse()?.number).toBe(2);
    expect(localStorage.getItem('sr:translation')).toBe('helloao:deu_l12');
    expect(apiMock.getBooks).toHaveBeenCalledWith('deu_l12');
    expect(apiMock.getVerses).toHaveBeenCalledWith('MAT', 1, 'deu_l12');
    expect(
      (fixture.nativeElement as HTMLElement).querySelector(
        'sr-reader-settings-menu .settings-popover',
      ),
    ).toBeNull();
  });

  it('switches to a Bolls translation through the second Bible service', async () => {
    fixture = TestBed.createComponent(Home);
    component = fixture.componentInstance;
    await fixture.whenStable();
    fixture.detectChanges();

    const settingsButton = (fixture.nativeElement as HTMLElement).querySelector(
      'sr-reader-settings-menu .settings-trigger',
    ) as HTMLButtonElement;
    settingsButton.click();
    fixture.detectChanges();

    const hopeForAll = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
        'sr-reader-settings-menu .translation-option',
      ),
    ).find((button) => button.textContent?.includes('Hoffnung für Alle'));
    expect(hopeForAll).toBeDefined();
    hopeForAll?.click();
    await fixture.whenStable();

    expect(component.reader.selectedTranslationId()).toBe('bolls:HFA');
    expect(bollsApiMock.getBooks).toHaveBeenCalledWith('HFA');
    expect(bollsApiMock.getVerses).toHaveBeenCalledWith('HFA', 'MAT', 1);
  });

  it('hides the previous chapter while loading and retries the requested chapter after a failure', async () => {
    localStorage.setItem('sr:translation', 'bolls:HFA');
    localStorage.setItem(
      'sr:reading-position',
      JSON.stringify({ book: 'REV', chapter: 7, verse: 17 }),
    );

    fixture = TestBed.createComponent(Home);
    component = fixture.componentInstance;
    await fixture.whenStable();
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(component.reader.currentVerse()?.content).toBe('Kapitel 7, Vers 17');
    expect(root.querySelector('.verse-position')?.textContent?.replace(/\s+/g, '')).toBe(
      'Vers17/17',
    );

    const chapterFourRequest = new Subject<BibleVerse[]>();
    bollsApiMock.getVerses.mockReturnValue(chapterFourRequest);
    component.reader.selectChapter(4);
    fixture.detectChanges();

    expect(component.reader.selectedChapter()).toBe(4);
    expect(component.reader.verses()).toEqual([]);
    expect(component.reader.isLoading()).toBe(true);
    expect(root.querySelector('.verse-swiper')?.classList.contains('is-hidden')).toBe(true);
    expect(root.querySelector('.verse-number')).toBeNull();

    chapterFourRequest.error(new Error('offline'));
    fixture.detectChanges();

    expect(component.reader.errorMessage()).toBe('Dieses Kapitel konnte gerade nicht geladen werden.');
    expect(component.reader.verses()).toEqual([]);
    expect(root.querySelector('.verse-number')).toBeNull();

    bollsApiMock.getVerses.mockImplementation(
      (translationId: string, bookId: string, chapter: number) =>
        of(MOCK_VERSES[`${bookId}:${chapter}`] ?? []),
    );
    component.reader.retryLoad();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(bollsApiMock.getVerses).toHaveBeenLastCalledWith('HFA', 'REV', 4);
    expect(component.reader.currentVerse()?.content).toBe('Vers 1');
    expect(root.querySelector('.verse-position')?.textContent?.replace(/\s+/g, '')).toBe(
      'Vers1/4',
    );
  });
});
