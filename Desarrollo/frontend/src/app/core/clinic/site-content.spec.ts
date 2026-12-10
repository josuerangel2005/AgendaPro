import { describe, expect, it } from 'vitest';

import { DEFAULT_SITE, highlightTitle } from './site-content';

describe('highlightTitle (CP-RF20-16)', () => {
  it('CP-RF20-16: highlights the text between single asterisks and drops the asterisks', () => {
    const segments = highlightTitle('Tu cita en Villadent, *en menos de un minuto.*');

    expect(segments).toEqual([
      { text: 'Tu cita en Villadent, ', highlighted: false },
      { text: 'en menos de un minuto.', highlighted: true },
    ]);
    expect(segments.map((segment) => segment.text).join('')).toBe(
      'Tu cita en Villadent, en menos de un minuto.',
    );
  });

  it('CP-RF20-16: renders an unmatched asterisk literally', () => {
    const segments = highlightTitle('Precio *desde');

    expect(segments).toEqual([{ text: 'Precio *desde', highlighted: false }]);
    expect(segments.map((segment) => segment.text).join('')).toBe('Precio *desde');
  });

  it('CP-RF20-16: never treats the text as HTML', () => {
    const segments = highlightTitle('<b>Oferta</b> *hoy*');

    expect(segments.map((segment) => segment.text).join('')).toBe('<b>Oferta</b> hoy');
    expect(segments.every((segment) => !('html' in segment))).toBe(true);
  });

  it('CP-RF20-16: returns one plain segment when there is no asterisk', () => {
    expect(highlightTitle('Precios claros desde el inicio')).toEqual([
      { text: 'Precios claros desde el inicio', highlighted: false },
    ]);
  });

  it('CP-RF20-16: highlights several fragments of the same title', () => {
    const segments = highlightTitle('*Uno* y *dos*');

    expect(segments.map((segment) => ({ ...segment }))).toEqual([
      { text: 'Uno', highlighted: true },
      { text: ' y ', highlighted: false },
      { text: 'dos', highlighted: true },
    ]);
  });
});

describe('DEFAULT_SITE backward compatibility (S6)', () => {
  it('CP-RF20-18: the default document still has no new fields', () => {
    expect(DEFAULT_SITE.header.sticky).toBeUndefined();
    expect(DEFAULT_SITE.header.whatsappShortcut).toBeUndefined();
    expect(DEFAULT_SITE.seo).toBeUndefined();
    expect(DEFAULT_SITE.blocks.some((block) => block.type === 'testimonials')).toBe(false);
    expect(DEFAULT_SITE.blocks.find((block) => block.id === 'b-hero')?.data).toMatchObject({
      title: 'Tu cita en {clinica}, en menos de un minuto.',
    });
  });
});
