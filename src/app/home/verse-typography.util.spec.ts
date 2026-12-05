import { describe, expect, it, jest } from '@jest/globals';
import { estimateVerseFontSizeCss, fitVisibleVerseElements } from './verse-typography.util';

describe('estimateVerseFontSizeCss', () => {
  it('uses larger type for short verses and caps long ones', () => {
    expect(estimateVerseFontSizeCss('Jesus weinte.')).toContain('5.2rem');
    expect(estimateVerseFontSizeCss('A'.repeat(320))).toContain('1.6rem');
  });
});

describe('fitVisibleVerseElements', () => {
  it('fits nearby verses with canvas metrics without reading DOM layout', () => {
    const container = document.createElement('div');
    const text = document.createElement('p');
    text.className = 'verse-text';
    text.textContent = 'A'.repeat(80);
    const body = document.createElement('article');
    body.className = 'slide-body';
    Object.defineProperty(body, 'clientWidth', {
      get: () => {
        throw new Error('Must not read layout dimensions');
      },
    });
    Object.defineProperty(body, 'clientHeight', {
      get: () => {
        throw new Error('Must not read layout dimensions');
      },
    });
    body.append(text);
    Object.defineProperty(text, 'scrollWidth', {
      get: () => {
        throw new Error('Must not measure layout dimensions');
      },
    });
    Object.defineProperty(text, 'scrollHeight', {
      get: () => {
        throw new Error('Must not measure layout dimensions');
      },
    });
    container.append(body);

    const groupedBody = document.createElement('article');
    groupedBody.className = 'slide-body';
    const shortVerse = document.createElement('p');
    shortVerse.className = 'verse-text';
    shortVerse.textContent = 'Kurz.';
    const middleVerse = document.createElement('p');
    middleVerse.className = 'verse-text';
    middleVerse.textContent = 'Ein weiterer Vers.';
    const longVerse = document.createElement('p');
    longVerse.className = 'verse-text';
    longVerse.textContent = 'A'.repeat(320);
    groupedBody.append(shortVerse, middleVerse, longVerse);
    container.append(groupedBody);

    let activeFont = '';
    const measureText = jest.fn((value: string) => ({
      width: value.length * Number.parseFloat(activeFont) * 0.5,
    }));
    const context = {
      /**
       * Returns the current canvas font.
       * @returns {string} Active font
       */
      get font() {
        return activeFont;
      },
      /** Sets the current canvas font. */
      set font(value: string) {
        activeFont = value;
      },
      measureText,
    } as unknown as CanvasRenderingContext2D;
    const getContext = jest
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockReturnValue(context);

    try {
      fitVisibleVerseElements(container, 0, 400, 600);

      expect(text.style.fontSize).toBe('50px');
      expect(shortVerse.style.fontSize).toBe(middleVerse.style.fontSize);
      expect(shortVerse.style.fontSize).toBe(longVerse.style.fontSize);
      expect(Number.parseFloat(longVerse.style.fontSize)).toBeLessThan(50);
      expect(measureText).toHaveBeenCalled();
    } finally {
      getContext.mockRestore();
    }
  });
});
