import { describe, expect, it } from 'vitest';
import {
  applyClinicAccentColor,
  applyClinicChartColors,
  applyClinicPrimaryColor,
  CLINIC_ACCENT_FOREGROUND_PROPERTY,
  CLINIC_ACCENT_PROPERTY,
  CLINIC_CHART_PROPERTY_PREFIX,
  CLINIC_PRIMARY_PROPERTY,
  clinicAccentColor,
  clinicChartRamp,
  clinicPrimaryColor,
  contrastBetween,
  clinicTitle,
  contrastAgainstWhite,
  MIN_CLINIC_CONTRAST,
  NEUTRAL_DESCRIPTION,
  NEUTRAL_TITLE,
  pageTitle,
  parseHexColor,
  PRODUCT_NAME,
  routeLabel,
} from './clinic-branding';

/**
 * S7: «Si el color no cumple contraste WCAG AA contra blanco, se usa la paleta por
 * defecto.» The decision is a pure function so it is measured here, not inside a
 * component: `#767676` is the classic 4.5:1 grey on white and `#777777` the step below it.
 */
describe('clinic branding', () => {
  const AA_GREY = '#767676';
  const BELOW_AA_GREY = '#777777';

  it('parses the hex colours the API sends and rejects anything else', () => {
    expect(parseHexColor('#0f766e')).toEqual([15, 118, 110]);
    expect(parseHexColor('  #0F766E ')).toEqual([15, 118, 110]);
    expect(parseHexColor('#fff')).toEqual([255, 255, 255]);
    expect(parseHexColor('teal')).toBeNull();
    expect(parseHexColor('#12345')).toBeNull();
    expect(parseHexColor('#0f766')).toBeNull();
    expect(parseHexColor('')).toBeNull();
    expect(parseHexColor(null)).toBeNull();
  });

  it('measures the WCAG 2.x contrast the colour reaches against white', () => {
    expect(contrastAgainstWhite('#000000')).toBeCloseTo(21, 5);
    expect(contrastAgainstWhite('#ffffff')).toBeCloseTo(1, 5);
    expect(contrastAgainstWhite(AA_GREY)).toBeGreaterThanOrEqual(MIN_CLINIC_CONTRAST);
    expect(contrastAgainstWhite(BELOW_AA_GREY)).toBeLessThan(MIN_CLINIC_CONTRAST);
    expect(contrastAgainstWhite('teal')).toBeNull();
  });

  it('feeds the palette with a clinic colour that clears AA, in a stable shape', () => {
    expect(MIN_CLINIC_CONTRAST).toBe(4.5);
    expect(clinicPrimaryColor('#0F766E')).toBe('#0f766e');
    expect(clinicPrimaryColor(AA_GREY)).toBe(AA_GREY);
  });

  it('keeps the default palette when the colour misses AA, is missing or is not a colour', () => {
    // Yellow, white and the grey one step under the threshold all fail against white.
    expect(clinicPrimaryColor('#facc15')).toBeNull();
    expect(clinicPrimaryColor('#ffffff')).toBeNull();
    expect(clinicPrimaryColor(BELOW_AA_GREY)).toBeNull();
    expect(clinicPrimaryColor('teal')).toBeNull();
    expect(clinicPrimaryColor(null)).toBeNull();
    expect(clinicPrimaryColor(undefined)).toBeNull();
  });

  it('writes the accepted colour on :root and removes it again when it must not apply', () => {
    const root = document.createElement('div');

    expect(applyClinicPrimaryColor(root, '#0f766e')).toBe('#0f766e');
    expect(root.style.getPropertyValue(CLINIC_PRIMARY_PROPERTY)).toBe('#0f766e');

    // A later clinic (or a rejected colour) must never leave the previous one behind.
    expect(applyClinicPrimaryColor(root, '#facc15')).toBeNull();
    expect(root.style.getPropertyValue(CLINIC_PRIMARY_PROPERTY)).toBe('');

    applyClinicPrimaryColor(root, '#0f766e');
    expect(applyClinicPrimaryColor(root, null)).toBeNull();
    expect(root.style.getPropertyValue(CLINIC_PRIMARY_PROPERTY)).toBe('');
  });

  it('CP-RNF02-03: measures the accent against each possible foreground and picks the readable one', () => {
    expect(contrastBetween('#000000', '#ffffff')).toBeCloseTo(21, 5);
    // A light accent takes the ink as its label; a dark one takes white.
    expect(clinicAccentColor('#facc15')).toEqual({ color: '#facc15', foreground: '#171717' });
    expect(clinicAccentColor('#0f766e')).toEqual({ color: '#0f766e', foreground: '#ffffff' });
    // A middle grey that clears neither side is discarded: the palette keeps its accent.
    expect(clinicAccentColor('#7d7d7d')).toBeNull();
    expect(clinicAccentColor('teal')).toBeNull();
    expect(clinicAccentColor(null)).toBeNull();
  });

  it('CP-RNF02-03: writes and removes the accent pair together', () => {
    const root = document.createElement('div');

    expect(applyClinicAccentColor(root, '#facc15')).toEqual({
      color: '#facc15',
      foreground: '#171717',
    });
    expect(root.style.getPropertyValue(CLINIC_ACCENT_PROPERTY)).toBe('#facc15');
    expect(root.style.getPropertyValue(CLINIC_ACCENT_FOREGROUND_PROPERTY)).toBe('#171717');

    expect(applyClinicAccentColor(root, '#7d7d7d')).toBeNull();
    expect(root.style.getPropertyValue(CLINIC_ACCENT_PROPERTY)).toBe('');
    expect(root.style.getPropertyValue(CLINIC_ACCENT_FOREGROUND_PROPERTY)).toBe('');
  });

  it('builds the report chart as six steps of the clinic hue on the fixed lightness ramp', () => {
    const ramp = clinicChartRamp('#0f766e');

    expect(ramp).toHaveLength(6);
    expect(new Set(ramp).size).toBe(6);
    const lightness = ramp.map((step) => Number(/^oklch\(([\d.]+) /.exec(step)?.[1]));
    expect(lightness).toEqual([0.2, 0.29, 0.38, 0.46, 0.54, 0.62]);
    // Every step keeps the clinic's own hue; only lightness (and the fitted chroma) moves.
    const hues = ramp.map((step) => / ([\d.]+)\)$/.exec(step)?.[1]);
    expect(new Set(hues).size).toBe(1);
  });

  it('keeps the palette grayscale when the clinic colour must not replace it', () => {
    const neutral = [
      'oklch(0.2 0 0)',
      'oklch(0.29 0 0)',
      'oklch(0.38 0 0)',
      'oklch(0.46 0 0)',
      'oklch(0.54 0 0)',
      'oklch(0.62 0 0)',
    ];

    expect(clinicChartRamp('#facc15')).toEqual(neutral);
    expect(clinicChartRamp('teal')).toEqual(neutral);
    expect(clinicChartRamp(null)).toEqual(neutral);
  });

  it('writes and removes the six chart properties together', () => {
    const root = document.createElement('div');
    const ramp = applyClinicChartColors(root, '#0f766e');

    expect(ramp).toHaveLength(6);
    (ramp ?? []).forEach((value, index) => {
      expect(
        root.style.getPropertyValue(`${CLINIC_CHART_PROPERTY_PREFIX}${index + 1}`),
      ).toBe(value);
    });

    expect(applyClinicChartColors(root, null)).toBeNull();
    for (let index = 1; index <= 6; index += 1) {
      expect(root.style.getPropertyValue(`${CLINIC_CHART_PROPERTY_PREFIX}${index}`)).toBe('');
    }
  });

  it('names the page after the clinic and keeps the product name', () => {
    expect(PRODUCT_NAME).toBe('AgendaPro');
    expect(clinicTitle('Centro Odontológico Villadent')).toBe('Centro Odontológico Villadent · AgendaPro');
    expect(NEUTRAL_TITLE).toBe('AgendaPro');
    // The neutral description names no clinic: it is what a crawler without JS sees.
    expect(NEUTRAL_DESCRIPTION).not.toMatch(/villadent/i);
  });

  /**
   * S7, the defect this pair of functions fixes: the router used to write the static route
   * title on every navigation, so every host ended up as «AgendaPro». The tab has to name
   * the clinic of the host and still say which route the visitor is on.
   */
  describe('page titles', () => {
    const CLINIC_NAME = 'Centro Odontológico Villadent';

    it('names the clinic of the host and the route the visitor is on', () => {
      expect(pageTitle('AgendaPro', CLINIC_NAME)).toBe(
        'Centro Odontológico Villadent · AgendaPro',
      );
      expect(pageTitle('Agendar cita · AgendaPro', CLINIC_NAME)).toBe(
        'Agendar cita · Centro Odontológico Villadent · AgendaPro',
      );
      expect(pageTitle('Panel del personal · AgendaPro', CLINIC_NAME)).toBe(
        'Panel del personal · Centro Odontológico Villadent · AgendaPro',
      );
      // A route with no title at all is still named by the clinic of the host.
      expect(pageTitle(undefined, CLINIC_NAME)).toBe(
        'Centro Odontológico Villadent · AgendaPro',
      );
    });

    it('keeps the neutral product on a host with no clinic, with and without a route label', () => {
      expect(pageTitle('AgendaPro', null)).toBe(NEUTRAL_TITLE);
      expect(pageTitle('Agendar cita · AgendaPro', null)).toBe('Agendar cita · AgendaPro');
      expect(pageTitle('Clínica no encontrada', null)).toBe('Clínica no encontrada · AgendaPro');
      expect(pageTitle(undefined, null)).toBe(NEUTRAL_TITLE);
    });

    it('never repeats the product name, however the route title is written', () => {
      for (const label of [
        'AgendaPro',
        'Agendar cita · AgendaPro',
        'Tu cita · AgendaPro',
        'Ingreso del personal · AgendaPro',
        'Panel del personal · AgendaPro',
        'Plataforma · AgendaPro',
        'Clínica no encontrada',
      ]) {
        for (const name of [CLINIC_NAME, null]) {
          const title = pageTitle(label, name);
          expect(title.match(/AgendaPro/g) ?? []).toHaveLength(1);
          if (name) expect(title).toContain(name);
        }
      }
    });

    it('reads the route label of a title with no label of its own as none', () => {
      expect(routeLabel('AgendaPro')).toBeNull();
      expect(routeLabel(' Tu cita · AgendaPro ')).toBe('Tu cita');
      expect(routeLabel('Clínica no encontrada')).toBe('Clínica no encontrada');
      expect(routeLabel(undefined)).toBeNull();
      expect(routeLabel('')).toBeNull();
    });
  });
});
