import { expect, test, type Page } from '@playwright/test';
import type { Translation, TranslationBook, TranslationBookChapter } from '../src/shared/api';
import type { VersesPerPage } from '../src/app/reader/reader-navigation.util';

const translations: Translation[] = [
  {
    id: 'deu_elbbk',
    name: 'Elberfelder Bibel',
    englishName: 'Elberfelder Bible',
    website: '',
    licenseUrl: '',
    shortName: 'ELB',
    language: 'deu',
    languageName: 'Deutsch',
    languageEnglishName: 'German',
    textDirection: 'ltr',
    availableFormats: ['json'],
    listOfBooksApiLink: '',
    numberOfBooks: 2,
    totalNumberOfChapters: 4,
    totalNumberOfVerses: 12,
  },
  {
    id: 'deu_l12',
    name: 'Lutherbibel 1912',
    englishName: 'Luther Bible 1912',
    website: '',
    licenseUrl: '',
    shortName: 'L12',
    language: 'deu',
    languageName: 'Deutsch',
    languageEnglishName: 'German',
    textDirection: 'ltr',
    availableFormats: ['json'],
    listOfBooksApiLink: '',
    numberOfBooks: 2,
    totalNumberOfChapters: 4,
    totalNumberOfVerses: 12,
  },
];

const books: TranslationBook[] = [
  {
    id: 'MAT',
    name: 'Matthäus',
    commonName: 'Matthäus',
    title: null,
    order: 40,
    numberOfChapters: 2,
    firstChapterNumber: 1,
    firstChapterApiLink: '',
    lastChapterNumber: 2,
    lastChapterApiLink: '',
    totalNumberOfVerses: 6,
  },
  {
    id: 'MRK',
    name: 'Markus',
    commonName: 'Markus',
    title: null,
    order: 41,
    numberOfChapters: 2,
    firstChapterNumber: 1,
    firstChapterApiLink: '',
    lastChapterNumber: 2,
    lastChapterApiLink: '',
    totalNumberOfVerses: 6,
  },
];

const longVerseText =
  'Dies ist ein längerer Beispieltext, der die dynamische Anpassung der Schriftgröße prüft. '.repeat(
    4,
  );

type SwiperElement = HTMLElement & {
  swiper?: { animating: boolean };
};

test.beforeEach(async ({ page }) => {
  await page.route('https://**/*', (route) => route.abort());
  await page.route('https://bible.helloao.org/api/**', async (route) => {
    const requestPath = new URL(route.request().url()).pathname.replace('/api/', '');
    const segments = requestPath.split('/');

    if (requestPath === 'available_translations.json') {
      await route.fulfill({ json: { translations } });
      return;
    }

    if (segments.length === 2 && segments[1] === 'books.json') {
      const translation = translations.find((item) => item.id === segments[0]);
      if (!translation) {
        await route.fulfill({ status: 404, json: { error: 'Not found' } });
        return;
      }

      await route.fulfill({
        json: { translation, books },
      });
      return;
    }

    if (segments.length === 3 && segments[2].endsWith('.json')) {
      const [translationId, bookId, chapterFile] = segments;
      const chapter = Number(chapterFile.replace('.json', ''));
      const book = books.find((item) => item.id === bookId);
      const translation = translations.find((item) => item.id === translationId);

      if (!book || !translation) {
        await route.fulfill({ status: 404, json: { error: 'Not found' } });
        return;
      }

      const textPrefix =
        translationId === 'deu_l12' ? 'Luther' : translation.name.replace(' Bibel', '');
      const chapterResponse: TranslationBookChapter = {
        translation,
        book,
        thisChapterLink: '',
        thisChapterAudioLinks: {},
        nextChapterApiLink: null,
        nextChapterAudioLinks: null,
        previousChapterApiLink: null,
        previousChapterAudioLinks: null,
        numberOfVerses: 3,
        chapter: {
          number: chapter,
          content: [1, 2, 3].map((number) => ({
            type: 'verse',
            number,
            content: [
              `${textPrefix} ${book.commonName} Kapitel ${chapter}, Vers ${number}. ${longVerseText}`,
            ],
          })),
          footnotes: [],
        },
      };
      await route.fulfill({
        json: chapterResponse,
      });
      return;
    }

    await route.fulfill({ status: 404, json: { error: 'Not found' } });
  });
});

async function selectVersesPerPage(page: Page, count: VersesPerPage): Promise<void> {
  const menu = page.locator('sr-reader-settings-menu');
  await menu.getByRole('button', { name: 'Leser-Einstellungen' }).click();
  await menu.getByRole('button', { name: `${count} Verse pro Ansicht` }).click();
}

async function waitForSwiperToSettle(page: Page): Promise<void> {
  await expect
    .poll(() =>
      page
        .locator('swiper-container')
        .evaluate((element) => !(element as SwiperElement).swiper?.animating),
    )
    .toBe(true);
}

test('navigates to one book and chapter selector in the reader toolbar', async ({ page }) => {
  await page.goto('./');

  const controls = page.locator('sr-reader-controls');
  const bookSelect = controls.locator('select#book');
  const chapterSelect = controls.locator('select#chapter');

  await expect(bookSelect).toHaveCount(1);
  await expect(chapterSelect).toHaveCount(1);
  await expect(page.locator('sr-reader-dock')).toHaveCount(0);

  await bookSelect.selectOption('MRK');
  await expect(
    page.locator('.verse-text').filter({ hasText: 'Markus Kapitel 1, Vers 1' }),
  ).toBeVisible();

  await chapterSelect.selectOption('2');
  await expect(chapterSelect).toHaveValue('2');
  await expect(
    page.locator('.verse-text').filter({ hasText: 'Markus Kapitel 2, Vers 1' }),
  ).toBeVisible();
});

test('closes the settings menu after clicking outside', async ({ page }) => {
  await page.goto('./');

  const menu = page.locator('sr-reader-settings-menu');
  await menu.getByRole('button', { name: 'Leser-Einstellungen' }).click();
  await expect(menu.locator('.settings-popover')).toBeVisible();

  await page.locator('.reader-stage').click({ position: { x: 20, y: 20 } });
  await expect(menu.locator('.settings-popover')).toHaveCount(0);
});

test('loads the passage before requesting the translation catalog', async ({ page }) => {
  const catalogRequests: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/available_translations.json')) {
      catalogRequests.push(request.url());
    }
  });

  await page.goto('./');
  await expect(page.locator('.verse-text').first()).toBeVisible();
  expect(catalogRequests).toHaveLength(0);

  const menu = page.locator('sr-reader-settings-menu');
  await menu.getByRole('button', { name: 'Leser-Einstellungen' }).click();
  await expect(menu.locator('.translation-option').first()).toBeVisible();
  expect(catalogRequests).toHaveLength(1);
});

test('switches translation and keeps the current verse in the browser', async ({ page }) => {
  await page.goto('./');
  await selectVersesPerPage(page, 1);

  const activeSlide = page.locator('swiper-slide.swiper-slide-active');
  await expect(activeSlide.locator('.verse-text')).toContainText('Elberfelder Matthäus Kapitel 1');
  await page.locator('.reader-stage').hover();
  await page.mouse.wheel(0, 500);
  await expect(page.locator('.verse-current')).toHaveText('Vers 2');

  const menu = page.locator('sr-reader-settings-menu');
  await menu.getByRole('button', { name: 'Leser-Einstellungen' }).click();
  await menu.getByRole('button', { name: /Lutherbibel 1912/ }).click();

  await expect(page.locator('.verse-current')).toHaveText('Vers 2');
  await expect(page.locator('swiper-slide.swiper-slide-active .verse-text')).toContainText(
    'Luther Matthäus Kapitel 1, Vers 2',
  );
  await expect(menu.locator('.settings-popover')).toHaveCount(0);
});

test('scrolls through verses and restores the last read verse after reload', async ({ page }) => {
  await page.goto('./');
  await selectVersesPerPage(page, 1);
  await expect(page.locator('.verse-current')).toHaveText('Vers 1');

  await page.locator('.reader-stage').hover();
  await page.mouse.wheel(0, 500);
  await expect(page.locator('.verse-current')).toHaveText('Vers 2');
  await waitForSwiperToSettle(page);
  await page.mouse.wheel(0, 500);
  await expect(page.locator('.verse-current')).toHaveText('Vers 3');
  await waitForSwiperToSettle(page);
  await expect
    .poll(() =>
      page.evaluate(() => {
        const savedPosition = localStorage.getItem('sr:reading-position');
        if (!savedPosition) {
          return null;
        }

        const parsed: unknown = JSON.parse(savedPosition);
        return typeof parsed === 'object' &&
          parsed !== null &&
          'verse' in parsed &&
          typeof parsed.verse === 'number'
          ? parsed.verse
          : null;
      }),
    )
    .toBe(3);

  await page.reload();
  await expect(page.locator('.verse-current')).toHaveText('Vers 3');
  await expect(page.locator('swiper-slide.swiper-slide-active .verse-text')).toContainText(
    'Matthäus Kapitel 1, Vers 3',
  );
});

test('scrolls across the next and previous book boundaries', async ({ page }) => {
  await page.goto('./');
  await selectVersesPerPage(page, 1);

  const controls = page.locator('sr-reader-controls');
  await controls.locator('select#chapter').selectOption('2');
  await expect(page.locator('.verse-current')).toHaveText('Vers 1');
  await page.locator('.reader-stage').hover();

  for (const verseNumber of [2, 3]) {
    await page.mouse.wheel(0, 500);
    await expect(page.locator('.verse-current')).toHaveText(`Vers ${verseNumber}`);
    await waitForSwiperToSettle(page);
  }
  await page.mouse.wheel(0, 500);
  await expect(controls.locator('select#book')).toHaveValue('MRK');
  await expect(controls.locator('select#chapter')).toHaveValue('1');
  await expect(page.locator('.verse-current')).toHaveText('Vers 1');

  await page.mouse.wheel(0, -500);
  await expect(controls.locator('select#book')).toHaveValue('MAT');
  await expect(controls.locator('select#chapter')).toHaveValue('2');
  await expect(page.locator('.verse-current')).toHaveText('Vers 3');
});

test('fits typography for one, two, and three verses per page', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('./');

  const activeSlide = page.locator('swiper-slide.swiper-slide-active');
  const sizes: number[] = [];

  for (const count of [1, 2, 3] as const) {
    await selectVersesPerPage(page, count);

    const textElements = activeSlide.locator('.verse-text');
    await expect(textElements).toHaveCount(count);
    await expect
      .poll(() =>
        textElements.evaluateAll((elements) =>
          elements.every((element) => (element as HTMLElement).style.fontSize !== ''),
        ),
      )
      .toBe(true);

    const fontSizes = await textElements.evaluateAll((elements) =>
      elements.map((element) => Number.parseFloat((element as HTMLElement).style.fontSize)),
    );
    expect(fontSizes.every((size) => size === fontSizes[0])).toBe(true);
    sizes.push(fontSizes[0]);
  }

  expect(sizes[0]).toBeGreaterThan(sizes[1]);
  expect(sizes[1]).toBeGreaterThan(sizes[2]);
});

test('keeps the navigation and settings controls visible on a narrow phone viewport', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('./');

  await expect(page.locator('sr-reader-settings-menu .settings-trigger')).toBeInViewport();
  const controls = page.locator('sr-reader-controls');
  await expect(controls.locator('select#book')).toBeInViewport();
  await expect(controls.locator('select#chapter')).toBeInViewport();
  const controlsBox = await controls.boundingBox();
  const stageBox = await page.locator('.reader-stage').boundingBox();
  const chapterBox = await controls.locator('select#chapter').boundingBox();
  const settingsBox = await page.locator('sr-reader-settings-menu .settings-trigger').boundingBox();
  expect(controlsBox).not.toBeNull();
  expect(stageBox).not.toBeNull();
  expect(chapterBox).not.toBeNull();
  expect(settingsBox).not.toBeNull();
  expect(stageBox!.y + stageBox!.height).toBeLessThanOrEqual(controlsBox!.y + 1);
  expect(settingsBox!.x).toBeGreaterThan(chapterBox!.x + chapterBox!.width);
  expect(controlsBox!.y + controlsBox!.height).toBeGreaterThanOrEqual(800 - 2);

  await page.locator('sr-reader-settings-menu .settings-trigger').click();
  const headerBox = await controls.locator('nav#reader-navigation').boundingBox();
  const popover = page.locator('sr-reader-settings-menu .settings-popover');
  await expect(popover).toBeVisible();
  const popoverBox = await popover.boundingBox();
  expect(headerBox).not.toBeNull();
  expect(popoverBox).not.toBeNull();
  expect(popoverBox!.x).toBeCloseTo(headerBox!.x + 1, 0);
  expect(popoverBox!.x + popoverBox!.width).toBeCloseTo(
    headerBox!.x + headerBox!.width - 1,
    0,
  );
  expect(popoverBox!.y + popoverBox!.height).toBeCloseTo(headerBox!.y, 0);

  const longTranslationName = page.locator('.translation-name').first();
  await expect(longTranslationName).toBeVisible();
  await longTranslationName.evaluate((element) => {
    element.textContent = 'SehrLangeÜbersetzung'.repeat(20);
  });
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
    .toBe(true);
  const options = page.locator('.translation-options');
  await expect
    .poll(() =>
      options.evaluate((element) => element.scrollWidth <= element.clientWidth),
    )
    .toBe(true);
});
