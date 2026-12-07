/**
 * Brand of the clinic this host serves (S7).
 *
 * `branding.primaryColor` reaches the theme through one decision, measured here and not
 * inside a component: the palette of `styles.css` is monochrome and every pair in it
 * clears WCAG AA, so a clinic colour is accepted only when it clears the same bar
 * against white. A colour that misses it — or no colour at all — leaves the palette in
 * place, which is why this module never needs to know a palette value.
 *
 * Contract: `clinic-branding.spec.ts`.
 */

/** WCAG 2.x AA threshold for normal text: the bar a clinic colour must clear. */
export const MIN_CLINIC_CONTRAST = 4.5;

/** Custom property written on `:root`; `styles.css` feeds `--primary` from it. */
export const CLINIC_PRIMARY_PROPERTY = '--clinic-primary';

/** Product name the app ships with, and the whole of the neutral brand. */
export const PRODUCT_NAME = 'AgendaPro';

/**
 * Static brand of `index.html` (S7), written there by hand because the HTML cannot import
 * it. The clinic name replaces it once the configuration arrives; a crawler that does not
 * run JS keeps this neutral one (accepted SEO impact, §6.2).
 */
export const NEUTRAL_TITLE = PRODUCT_NAME;

/** Static description of `index.html`, naming no clinic (S7). */
export const NEUTRAL_DESCRIPTION = 'Agenda tu cita en línea y recibe el recordatorio por WhatsApp.';

/** Page title of a clinic host: the clinic names the page, the product closes it. */
export function clinicTitle(clinicName: string): string {
  return `${clinicName} · ${PRODUCT_NAME}`;
}

/** The product suffix every route title in the router carries (`Agendar cita · AgendaPro`). */
const PRODUCT_SUFFIX = ` · ${PRODUCT_NAME}`;

/**
 * What a route title says about the page, without the product name: `Tu cita`. A title that
 * is only the product (`AgendaPro`, the landing route) has no label of its own, and neither
 * has an untitled route.
 */
export function routeLabel(routeTitle: string | null | undefined): string | null {
  const title = routeTitle?.trim() ?? '';
  const label = title.endsWith(PRODUCT_SUFFIX)
    ? title.slice(0, -PRODUCT_SUFFIX.length).trim()
    : title;
  return label && label !== PRODUCT_NAME ? label : null;
}

/**
 * Title of the tab (S7): the route the visitor is on, the clinic of the host and the product,
 * each once. A host with no clinic keeps the neutral product name, so no clinic's name —
 * Villadent's included — can ever appear on another host. This is the only place the tab is
 * named: `ClinicTitleStrategy` writes it on every navigation and whenever the clinic arrives.
 */
export function pageTitle(
  routeTitle: string | null | undefined,
  clinicName: string | null | undefined,
): string {
  const label = routeLabel(routeTitle);
  const brand = clinicName ? clinicTitle(clinicName) : NEUTRAL_TITLE;
  return label ? `${label} · ${brand}` : brand;
}

type Rgb = readonly [number, number, number];

/** `#rgb` and `#rrggbb`: the two shapes the API sends (`"primaryColor": "#0E7490"`). */
const HEX_COLOR = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** Parses a hex colour; anything else (named colours, `rgb()`, junk) is no colour. */
export function parseHexColor(color: string | null | undefined): Rgb | null {
  const value = color?.trim() ?? '';
  const match = HEX_COLOR.exec(value);
  if (!match) return null;
  const digits = match[1].length === 3 ? [...match[1]].map((digit) => digit + digit).join('') : match[1];
  return [
    Number.parseInt(digits.slice(0, 2), 16),
    Number.parseInt(digits.slice(2, 4), 16),
    Number.parseInt(digits.slice(4, 6), 16),
  ];
}

/** WCAG 2.x relative luminance: linearise each channel, then weight them. */
function relativeLuminance([red, green, blue]: Rgb): number {
  const [r, g, b] = [red, green, blue].map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Contrast of a colour against white; `null` when the value is not a hex colour. */
export function contrastAgainstWhite(color: string | null | undefined): number | null {
  const rgb = parseHexColor(color);
  if (!rgb) return null;
  // White has the maximum luminance (1), so the other side needs no measurement.
  return 1.05 / (relativeLuminance(rgb) + 0.05);
}

/**
 * The clinic colour in a stable shape (lowercase `#rrggbb`), or `null` when it must not
 * replace the palette. `/10` badge tints and `--primary-foreground` are built from
 * `--primary`, so the same threshold covers them: white on the accepted fill is exactly
 * the measured ratio.
 */
export function clinicPrimaryColor(primaryColor: string | null | undefined): string | null {
  const rgb = parseHexColor(primaryColor);
  const contrast = contrastAgainstWhite(primaryColor);
  if (!rgb || contrast === null || contrast < MIN_CLINIC_CONTRAST) return null;
  return `#${rgb.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
}

/**
 * Writes the clinic colour on the document root, or removes a previous one, so a clinic
 * with no colour of its own never inherits the palette of the previous one.
 */
export function applyClinicPrimaryColor(
  root: HTMLElement,
  primaryColor: string | null | undefined,
): string | null {
  const color = clinicPrimaryColor(primaryColor);
  if (color) root.style.setProperty(CLINIC_PRIMARY_PROPERTY, color);
  else root.style.removeProperty(CLINIC_PRIMARY_PROPERTY);
  return color;
}

/** Custom property prefix of the report chart ramp written on `:root`. */
export const CLINIC_CHART_PROPERTY_PREFIX = '--clinic-chart-';

/**
 * Lightness of the six report steps. The chart is a single-hue ramp, so only the hue and
 * chroma come from the clinic; lightness stays fixed and keeps the steps apart.
 */
const CHART_RAMP_LIGHTNESS = [0.2, 0.29, 0.38, 0.46, 0.54, 0.62] as const;

/** Reach of the ramp's chroma. Higher values leave sRGB at the darkest steps. */
const MAX_CHART_CHROMA = 0.14;

/** The palette's grayscale ramp (`styles.css`), used when the clinic has no valid colour. */
const NEUTRAL_CHART_RAMP = [
  'oklch(0.2 0 0)',
  'oklch(0.29 0 0)',
  'oklch(0.38 0 0)',
  'oklch(0.46 0 0)',
  'oklch(0.54 0 0)',
  'oklch(0.62 0 0)',
] as const;

interface Oklch {
  chroma: number;
  hue: number;
}

function srgbToLinear(channel: number): number {
  const value = channel / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

/** Hue and chroma of a hex colour in OKLCH; lightness is re-applied per step. */
function hexToOklch([red, green, blue]: Rgb): Oklch {
  const [r, g, b] = [red, green, blue].map(srgbToLinear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const hue = (Math.atan2(bb, a) * 180) / Math.PI;
  return { chroma: Math.hypot(a, bb), hue: hue < 0 ? hue + 360 : hue };
}

function oklchToLinearSrgb(lightness: number, chroma: number, hue: number): Rgb {
  const radians = (hue * Math.PI) / 180;
  const a = chroma * Math.cos(radians);
  const b = chroma * Math.sin(radians);
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

function inGamut(rgb: Rgb): boolean {
  return rgb.every((channel) => channel >= -1e-4 && channel <= 1 + 1e-4);
}

/** Largest chroma the step can carry inside sRGB, found by bisection. */
function fitChroma(lightness: number, chroma: number, hue: number): number {
  if (inGamut(oklchToLinearSrgb(lightness, chroma, hue))) return chroma;
  let low = 0;
  let high = chroma;
  for (let step = 0; step < 20; step += 1) {
    const middle = (low + high) / 2;
    if (inGamut(oklchToLinearSrgb(lightness, middle, hue))) low = middle;
    else high = middle;
  }
  return low;
}

/**
 * Six-step ramp of the report chart that follows the clinic's hue, or the palette's
 * grayscale when the colour does not clear AA. Lightness is fixed per step so the clinic
 * ramp keeps the contrast of the neutral one whatever the clinic picks.
 */
export function clinicChartRamp(primaryColor: string | null | undefined): string[] {
  const color = clinicPrimaryColor(primaryColor);
  const rgb = parseHexColor(color);
  if (!color || !rgb) return [...NEUTRAL_CHART_RAMP];
  const { chroma, hue } = hexToOklch(rgb);
  const reach = Math.min(chroma, MAX_CHART_CHROMA);
  return CHART_RAMP_LIGHTNESS.map(
    (lightness) =>
      `oklch(${lightness} ${fitChroma(lightness, reach, hue).toFixed(3)} ${hue.toFixed(1)})`,
  );
}

/**
 * Writes the chart ramp on the document root, or removes a previous one, so a clinic with
 * no colour of its own falls back to the palette's grayscale.
 */
export function applyClinicChartColors(
  root: HTMLElement,
  primaryColor: string | null | undefined,
): string[] | null {
  const color = clinicPrimaryColor(primaryColor);
  if (!color) {
    CHART_RAMP_LIGHTNESS.forEach((_, index) =>
      root.style.removeProperty(`${CLINIC_CHART_PROPERTY_PREFIX}${index + 1}`),
    );
    return null;
  }
  const ramp = clinicChartRamp(color);
  ramp.forEach((value, index) =>
    root.style.setProperty(`${CLINIC_CHART_PROPERTY_PREFIX}${index + 1}`, value),
  );
  return ramp;
}

/** Custom property of the clinic's accent surface (light theme only). */
export const CLINIC_ACCENT_PROPERTY = '--clinic-accent';

/** Custom property of the text the accent surface carries. */
export const CLINIC_ACCENT_FOREGROUND_PROPERTY = '--clinic-accent-foreground';

/** The palette's ink (`--p-ink` in `styles.css`), the dark foreground of a light accent. */
const INK = '#171717';

/** WCAG 2.x contrast between two hex colours; `null` when either is not a colour. */
export function contrastBetween(a: string, b: string): number | null {
  const first = parseHexColor(a);
  const second = parseHexColor(b);
  if (!first || !second) return null;
  const [lighter, darker] =
    relativeLuminance(first) >= relativeLuminance(second)
      ? [relativeLuminance(first), relativeLuminance(second)]
      : [relativeLuminance(second), relativeLuminance(first)];
  return (lighter + 0.05) / (darker + 0.05);
}

/** The accent to paint and the text colour that keeps it readable. */
export interface ClinicAccent {
  color: string;
  foreground: string;
}

function stableHex(rgb: Rgb): string {
  return `#${rgb.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
}

/**
 * The accent in a stable shape with its foreground, or `null` when it must not replace
 * the palette. The accent is a surface (`--accent`), so the decision is a pair: it is
 * accepted only when white or the palette's ink reaches AA on it, and the one that does
 * is written as `--accent-foreground`. `#767676` clears AA against white and is rejected
 * against ink; the caller gets whichever side wins.
 */
export function clinicAccentColor(accent: string | null | undefined): ClinicAccent | null {
  const rgb = parseHexColor(accent);
  if (!rgb) return null;
  const color = stableHex(rgb);
  const onWhite = contrastAgainstWhite(color);
  const onInk = contrastBetween(color, INK);
  if (onWhite === null || onInk === null) return null;
  const foreground = onInk >= onWhite ? INK : '#ffffff';
  const contrast = Math.max(onWhite, onInk);
  if (contrast < MIN_CLINIC_CONTRAST) return null;
  return { color, foreground };
}

/**
 * Writes the accent and its foreground on the document root, or removes a previous pair,
 * so a clinic with no accent never inherits the one of the previous clinic. The dark theme
 * does not read these properties: it keeps the palette's own accent on purpose.
 */
export function applyClinicAccentColor(
  root: HTMLElement,
  accent: string | null | undefined,
): ClinicAccent | null {
  const applied = clinicAccentColor(accent);
  if (applied) {
    root.style.setProperty(CLINIC_ACCENT_PROPERTY, applied.color);
    root.style.setProperty(CLINIC_ACCENT_FOREGROUND_PROPERTY, applied.foreground);
  } else {
    root.style.removeProperty(CLINIC_ACCENT_PROPERTY);
    root.style.removeProperty(CLINIC_ACCENT_FOREGROUND_PROPERTY);
  }
  return applied;
}
