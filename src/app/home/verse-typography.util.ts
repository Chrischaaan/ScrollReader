const MIN_FONT_PX = 16;
const MAX_FONT_PX = 112;
const VERSE_FONT = "'Newsreader', Georgia, 'Times New Roman', serif";
const REM_PX = 16;

const FONT_SIZE_TIERS: readonly { maxLength: number; css: string }[] = [
  { maxLength: 32, css: 'clamp(2.2rem, 8.2vw, 5.2rem)' },
  { maxLength: 85, css: 'clamp(1.7rem, 5.6vw, 3.8rem)' },
  { maxLength: 170, css: 'clamp(1.35rem, 4.1vw, 2.7rem)' },
  { maxLength: 280, css: 'clamp(1.15rem, 3.2vw, 2.05rem)' },
];

let textMeasurer: CanvasRenderingContext2D | null | undefined;

/**
 * Liefert eine CSS-Grundgröße für die anschließende dynamische Anpassung.
 * @param {string} text Verstext
 * @returns {string} CSS `clamp(...)`-Ausdruck für die Schriftgröße
 */
export function estimateVerseFontSizeCss(text: string): string {
  const tier = FONT_SIZE_TIERS.find((entry) => text.length <= entry.maxLength);
  return tier?.css ?? 'clamp(1rem, 2.6vw, 1.6rem)';
}

/**
 * Fits nearby verses using canvas measurements without forcing DOM layout.
 * @param {HTMLElement} container Swiper-Container-Element
 * @param {number} activeVerseIndex 0-basierter DOM-Index des aktiven Verses
 * @param {number} stageWidth Available reader width from ResizeObserver
 * @param {number} stageHeight Available reader height from ResizeObserver
 */
export function fitVisibleVerseElements(
  container: HTMLElement,
  activeVerseIndex: number,
  stageWidth: number,
  stageHeight: number,
): void {
  const context = getTextMeasurer();
  if (!context || stageWidth <= 0 || stageHeight <= 0) {
    return;
  }

  const slideBodies = Array.from(container.querySelectorAll<HTMLElement>('.slide-body'));
  if (slideBodies.length === 0) {
    return;
  }

  const viewportWidth = window.innerWidth;
  const paddingX = clamp(viewportWidth * 0.06, 1.25 * REM_PX, 4.5 * REM_PX);
  const paddingY = clamp(viewportWidth * 0.04, 1.25 * REM_PX, 3 * REM_PX);
  const maxWidth = stageWidth - paddingX * 2;
  const maxHeight = stageHeight - paddingY * 2;
  if (maxWidth <= 0 || maxHeight <= 0) {
    return;
  }

  const dynamicMax = Math.min(
    MAX_FONT_PX,
    Math.max(36, Math.round(Math.min(maxHeight * 0.22, maxWidth * 0.18))),
  );
  const start = Math.max(0, activeVerseIndex - 2);
  const end = Math.min(slideBodies.length - 1, activeVerseIndex + 2);
  const verseGap = clamp(window.innerHeight * 0.02, 0.35 * REM_PX, 1.1 * REM_PX);

  for (const body of slideBodies.slice(start, end + 1)) {
    const textElements = Array.from(body.querySelectorAll<HTMLElement>('.verse-text'));
    if (textElements.length === 0) {
      continue;
    }

    const texts = textElements.map((textEl) => textEl.textContent ?? '');
    const fontSizes = texts.map((text) =>
      findVerseFontSize(
        text,
        maxWidth,
        maxHeight,
        dynamicMax,
        context,
      ),
    );
    const averageFontSize = Math.round(
      fontSizes.reduce((total, fontSize) => total + fontSize, 0) / fontSizes.length,
    );
    const sharedFontSize = fitSharedVerseFontSize(
      texts,
      maxWidth,
      maxHeight - verseGap * (textElements.length - 1),
      averageFontSize,
      context,
    );

    for (const textEl of textElements) {
      applyTypography(textEl, sharedFontSize);
    }
  }
}

/**
 * Finds the largest font size whose estimated line layout fits the available space.
 * @param {string} text Plain verse text
 * @param {number} maxWidth Available line width
 * @param {number} maxHeight Available text height
 * @param {number} dynamicMax Upper font-size bound
 * @param {CanvasRenderingContext2D} context Canvas text measurer
 * @returns {number} Largest font size that fits
 */
function findVerseFontSize(
  text: string,
  maxWidth: number,
  maxHeight: number,
  dynamicMax: number,
  context: CanvasRenderingContext2D,
): number {
  let low = MIN_FONT_PX;
  let high = dynamicMax;
  let best = MIN_FONT_PX;

  while (low <= high) {
    const fontSize = Math.floor((low + high) / 2);
    context.font = `${fontSize}px ${VERSE_FONT}`;

    const textWidth = Math.min(maxWidth, context.measureText('0').width * 34);
    const lineCount = countLines(text, textWidth, context);
    const lineHeight = getLineHeight(fontSize);

    if (lineCount * fontSize * lineHeight <= maxHeight + 1) {
      best = fontSize;
      low = fontSize + 1;
    } else {
      high = fontSize - 1;
    }
  }

  return best;
}

/**
 * Reduces the average size only as much as needed for the complete verse group to fit.
 * @param {string[]} texts Verse contents
 * @param {number} maxWidth Available line width
 * @param {number} maxHeight Available combined text height
 * @param {number} upperBound Average font size to preserve when it fits
 * @param {CanvasRenderingContext2D} context Canvas text measurer
 * @returns {number} Largest shared size that fits the group
 */
function fitSharedVerseFontSize(
  texts: string[],
  maxWidth: number,
  maxHeight: number,
  upperBound: number,
  context: CanvasRenderingContext2D,
): number {
  let low = MIN_FONT_PX;
  let high = upperBound;
  let best = MIN_FONT_PX;

  while (low <= high) {
    const fontSize = Math.floor((low + high) / 2);
    context.font = `${fontSize}px ${VERSE_FONT}`;
    const textWidth = Math.min(maxWidth, context.measureText('0').width * 34);
    const lineHeight = getLineHeight(fontSize);
    const groupHeight = texts.reduce(
      (total, text) =>
        total + countLines(text, textWidth, context) * fontSize * lineHeight,
      0,
    );

    if (groupHeight <= maxHeight + 1) {
      best = fontSize;
      low = fontSize + 1;
    } else {
      high = fontSize - 1;
    }
  }

  return best;
}

/**
 * Estimates wrapped lines using canvas text widths.
 * @param {string} text Verse content
 * @param {number} maxWidth Maximum width per line
 * @param {CanvasRenderingContext2D} context Canvas text measurer
 * @returns {number} Estimated rendered line count
 */
function countLines(text: string, maxWidth: number, context: CanvasRenderingContext2D): number {
  const spaceWidth = context.measureText(' ').width;
  return text.split(/\r?\n/).reduce((total, paragraph) => {
    if (!paragraph.trim()) {
      return total + 1;
    }

    let lines = 1;
    let lineWidth = 0;
    for (const word of paragraph.trim().split(/\s+/)) {
      const wordWidth = context.measureText(word).width;
      if (lineWidth > 0 && lineWidth + spaceWidth + wordWidth > maxWidth) {
        lines++;
        lineWidth = 0;
      }

      if (wordWidth > maxWidth) {
        const wrappedLines = Math.ceil(wordWidth / maxWidth);
        lines += wrappedLines - 1;
        lineWidth = wordWidth % maxWidth || maxWidth;
      } else if (lineWidth === 0) {
        lineWidth = wordWidth;
      } else {
        lineWidth += spaceWidth + wordWidth;
      }
    }

    return total + lines;
  }, 0);
}

/**
 * Returns the shared canvas text-measurement context.
 * @returns {CanvasRenderingContext2D | null} Shared context or `null` when unavailable
 */
function getTextMeasurer(): CanvasRenderingContext2D | null {
  if (textMeasurer === undefined) {
    textMeasurer = document.createElement('canvas').getContext('2d');
  }
  return textMeasurer;
}

/**
 * Clamps a value between its lower and upper bounds.
 * @param {number} value Value to clamp
 * @param {number} min Lower bound
 * @param {number} max Upper bound
 * @returns {number} Clamped value
 */
function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/**
 * Returns the line-height ratio used by verse text.
 * @param {number} fontSizePx Font size in pixels
 * @returns {number} Line-height ratio
 */
function getLineHeight(fontSizePx: number): number {
  return fontSizePx >= 52 ? 1.14 : fontSizePx >= 32 ? 1.24 : 1.36;
}

/**
 * Setzt Schriftgröße und abgestimmte Zeilenhöhe auf dem Verstext-Element.
 * @param {HTMLElement} textEl Verstext-Element
 * @param {number} fontSizePx Schriftgröße in Pixeln
 */
function applyTypography(textEl: HTMLElement, fontSizePx: number): void {
  textEl.style.fontSize = `${fontSizePx}px`;
  textEl.style.lineHeight = String(getLineHeight(fontSizePx));
}
