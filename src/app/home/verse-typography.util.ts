const MIN_FONT_PX = 16;
const MAX_FONT_PX = 112;

const FONT_SIZE_TIERS: readonly { maxLength: number; css: string }[] = [
  { maxLength: 32, css: 'clamp(2.2rem, 8.2vw, 5.2rem)' },
  { maxLength: 85, css: 'clamp(1.7rem, 5.6vw, 3.8rem)' },
  { maxLength: 170, css: 'clamp(1.35rem, 4.1vw, 2.7rem)' },
  { maxLength: 280, css: 'clamp(1.15rem, 3.2vw, 2.05rem)' },
];

/**
 * Liefert eine schnelle CSS-Schätzung für die Schriftgröße vor der exakten DOM-Messung.
 * @param {string} text Verstext
 * @returns {string} CSS `clamp(...)`-Ausdruck für die Schriftgröße
 */
export function estimateVerseFontSizeCss(text: string): string {
  const tier = FONT_SIZE_TIERS.find((entry) => text.length <= entry.maxLength);
  return tier?.css ?? 'clamp(1rem, 2.6vw, 1.6rem)';
}

/**
 * Passt die Schriftgröße der sichtbaren und direkt angrenzenden Vers-Slides im Container an.
 * @param {HTMLElement} container Swiper-Container-Element
 * @param {number} activeVerseIndex 0-basierter DOM-Index des aktiven Verses
 */
export function fitVisibleVerseElements(container: HTMLElement, activeVerseIndex: number): void {
  const slideBodies = Array.from(container.querySelectorAll<HTMLElement>('.slide-body'));
  if (slideBodies.length === 0) {
    return;
  }

  const start = Math.max(0, activeVerseIndex - 2);
  const end = Math.min(slideBodies.length - 1, activeVerseIndex + 2);

  for (let i = start; i <= end; i++) {
    fitSingleVerseElement(slideBodies[i]);
  }
}

/**
 * Passt die Schriftgröße eines einzelnen Vers-Containers per Binärsuche optimal an.
 * @param {HTMLElement} bodyEl Umschließender `.slide-body`-Container
 */
function fitSingleVerseElement(bodyEl: HTMLElement): void {
  const textEl = bodyEl.querySelector<HTMLElement>('.verse-text');
  if (!textEl) {
    return;
  }

  const style = getComputedStyle(bodyEl);
  const padX = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
  const padY = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
  const maxWidth = bodyEl.clientWidth - padX;
  const maxHeight = bodyEl.clientHeight - padY;

  if (maxWidth <= 0 || maxHeight <= 0) {
    return;
  }

  const dynamicMax = Math.min(
    MAX_FONT_PX,
    Math.max(36, Math.round(Math.min(maxHeight * 0.22, maxWidth * 0.18))),
  );

  let low = MIN_FONT_PX;
  let high = dynamicMax;
  let best = MIN_FONT_PX;

  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    applyTypography(textEl, mid);

    if (textEl.scrollHeight <= maxHeight + 1 && textEl.scrollWidth <= maxWidth + 1) {
      best = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  applyTypography(textEl, best);
}

/**
 * Setzt Schriftgröße und abgestimmte Zeilenhöhe auf dem Verstext-Element.
 * @param {HTMLElement} textEl Verstext-Element
 * @param {number} fontSizePx Schriftgröße in Pixeln
 */
function applyTypography(textEl: HTMLElement, fontSizePx: number): void {
  const lineHeight = fontSizePx >= 52 ? 1.14 : fontSizePx >= 32 ? 1.24 : 1.36;
  textEl.style.fontSize = `${fontSizePx}px`;
  textEl.style.lineHeight = String(lineHeight);
}
