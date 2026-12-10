/**
 * Editable content of one clinic site (S2): the header, the ordered blocks of the landing
 * and the footer text. The backend stores it and serves it with the clinic; the frontend
 * only renders it, so every text stays plain text and never reaches `innerHTML`.
 */

/** Where a link goes: a block of this same site, or an external, phone or mail address. */
export type SiteTarget =
  | { kind: 'block'; blockId: string }
  | { kind: 'url'; url: string };

/** One navigation entry of the public header. */
export interface SiteNavItem {
  label: string;
  target: SiteTarget;
}

export interface SiteHeaderContent {
  navItems: SiteNavItem[];
  ctaLabel: string;
  ctaTarget: SiteTarget;
  /** Fixes the header to the top while scrolling (S6, default true). */
  sticky?: boolean;
  /** Shows the floating WhatsApp shortcut when the clinic has a number (S6, default false). */
  whatsappShortcut?: boolean;
}

export interface SiteFooterContent {
  text: string;
}

export interface SiteImage {
  url: string;
  alt: string;
}

export interface SiteButton {
  label: string;
  target: SiteTarget;
}

export interface HeroData {
  eyebrow?: string;
  title: string;
  subtitle: string;
  image: SiteImage;
  primaryButton: SiteButton;
  secondaryButton?: SiteButton | null;
  showOpenBadge: boolean;
}

export interface QuickInfoData {
  showHours: boolean;
  showPhone: boolean;
  showAddress: boolean;
}

export interface BookingData {
  title: string;
  subtitle: string;
}

export interface ServicesData {
  title: string;
  subtitle: string;
}

export interface TeamData {
  title: string;
  subtitle: string;
  /** Shows each member's specialty/position (S6, default true). */
  showSpecialty?: boolean;
}

export interface HoursLocationData {
  title: string;
  subtitle: string;
  image: SiteImage;
  /** Shows the Google Maps and Waze buttons built from the address (S6, default true). */
  showMapsButtons?: boolean;
  /** Shows the "Llamar a la clínica" button (S6, default true). */
  showCallButton?: boolean;
}

export interface ContactData {
  title: string;
  subtitle: string;
  /** Shows the name + message form that opens WhatsApp (S6, default true). */
  showMessageForm?: boolean;
}

export interface TextData {
  title?: string;
  body: string;
}

export interface ImageTextData {
  title: string;
  body: string;
  image: SiteImage;
  imageSide: 'left' | 'right';
  button?: SiteButton | null;
}

export interface GalleryData {
  title?: string;
  images: SiteImage[];
}

export interface FaqItem {
  question: string;
  answer: string;
}

export interface FaqData {
  title?: string;
  items: FaqItem[];
}

export interface CtaData {
  title: string;
  body?: string;
  button: SiteButton;
}

export interface TestimonialItem {
  quote: string;
  author: string;
}

export interface TestimonialsData {
  title: string;
  subtitle?: string;
  items: TestimonialItem[];
}

/** Metadata for search engines and share cards (S7). */
export interface SiteSeo {
  title?: string;
  description?: string;
  image?: SiteImage;
}

/** Every block type of the catalog (S3). */
export type SiteBlockType =
  | 'hero'
  | 'quickInfo'
  | 'booking'
  | 'services'
  | 'team'
  | 'hoursLocation'
  | 'contact'
  | 'text'
  | 'imageText'
  | 'gallery'
  | 'faq'
  | 'cta'
  | 'testimonials';

/** One block: its identity, its anchor and the data its type needs. */
export type SiteBlock =
  | BlockOf<'hero', HeroData>
  | BlockOf<'quickInfo', QuickInfoData>
  | BlockOf<'booking', BookingData>
  | BlockOf<'services', ServicesData>
  | BlockOf<'team', TeamData>
  | BlockOf<'hoursLocation', HoursLocationData>
  | BlockOf<'contact', ContactData>
  | BlockOf<'text', TextData>
  | BlockOf<'imageText', ImageTextData>
  | BlockOf<'gallery', GalleryData>
  | BlockOf<'faq', FaqData>
  | BlockOf<'cta', CtaData>
  | BlockOf<'testimonials', TestimonialsData>;

export interface BlockOf<T extends SiteBlockType, D> {
  id: string;
  type: T;
  hidden: boolean;
  anchor: string;
  data: D;
}

export interface SiteContent {
  schemaVersion: 1;
  header: SiteHeaderContent;
  blocks: SiteBlock[];
  footer: SiteFooterContent;
  /** Public metadata for search engines and share cards (S7). */
  seo?: SiteSeo;
}

/** Token the backend and the editor write where the clinic name goes (S2). */
export const CLINIC_TOKEN = '{clinica}';

/** Replaces every `{clinica}` of a plain text with the clinic name of this host. */
export function fillClinic(text: string, clinicName: string): string {
  return text.split(CLINIC_TOKEN).join(clinicName);
}

/**
 * Splits a plain text into the paragraphs a block prints. One newline starts a new
 * paragraph; blank runs never print an empty `<p>`. Text is never parsed as HTML.
 */
export function paragraphs(text: string, clinicName: string): string[] {
  return fillClinic(text, clinicName)
    .split(/\n+/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

/** One contiguous run of a title: plain text, or text the site highlights. */
export interface HighlightSegment {
  text: string;
  highlighted: boolean;
}

/**
 * Splits a plain title into the plain and highlighted runs of the editor's highlight syntax
 * (S6): text between single `*...*` renders in the brand color and the asterisks disappear;
 * an unmatched asterisk renders literally. It never parses HTML, it only slices the string.
 */
export function highlightTitle(text: string): HighlightSegment[] {
  const segments: HighlightSegment[] = [];
  let index = 0;
  while (index < text.length) {
    const open = text.indexOf('*', index);
    if (open < 0) {
      segments.push({ text: text.slice(index), highlighted: false });
      break;
    }
    if (open > index) {
      segments.push({ text: text.slice(index, open), highlighted: false });
    }
    const close = text.indexOf('*', open + 1);
    if (close < 0) {
      segments.push({ text: text.slice(open), highlighted: false });
      break;
    }
    segments.push({ text: text.slice(open + 1, close), highlighted: true });
    index = close + 1;
  }
  return segments.reduce<HighlightSegment[]>((merged, segment) => {
    const previous = merged[merged.length - 1];
    if (previous && previous.highlighted === segment.highlighted) {
      previous.text += segment.text;
    } else {
      merged.push({ ...segment });
    }
    return merged;
  }, []);
}

/** Assets the editor can reference by name instead of pasting a URL. */
export function resolveImageUrl(url: string): string {
  switch (url) {
    case 'asset:hero':
      return 'marketing/hero.webp';
    case 'asset:clinica':
      return 'marketing/clinica.webp';
    default:
      return url;
  }
}

/** Blocks the visitor sees, in document order; the hidden ones never render. */
export function visibleBlocks(site: SiteContent): SiteBlock[] {
  return site.blocks.filter((block) => !block.hidden);
}

export function findBlock(site: SiteContent, blockId: string): SiteBlock | undefined {
  return site.blocks.find((block) => block.id === blockId);
}

/** The anchor a target points to, or `null` when it points nowhere this site renders. */
export function targetAnchor(target: SiteTarget, site: SiteContent): string | null {
  if (target.kind === 'url') return null;
  const block = findBlock(site, target.blockId);
  return block && !block.hidden ? block.anchor : null;
}

/** In-page href of a target (`#anchor` or the URL), or `''` when it points nowhere. */
export function targetHref(target: SiteTarget, site: SiteContent): string {
  if (target.kind === 'url') return target.url;
  const anchor = targetAnchor(target, site);
  return anchor ? `#${anchor}` : '';
}

/**
 * Header href of a target: the same page on the landing (`/#anchor`) so another route
 * loads the landing first; `''` when the block is hidden or missing.
 */
export function headerTargetHref(target: SiteTarget, site: SiteContent): string {
  if (target.kind === 'url') return target.url;
  const anchor = targetAnchor(target, site);
  return anchor ? `/#${anchor}` : '';
}

/** Renderable navigation entry: the label the editor wrote and its resolved link. */
export interface ResolvedNavItem {
  label: string;
  href: string;
  anchor: string | null;
}

/** Navigation entries that point somewhere; hidden and missing blocks are not offered. */
export function headerNavItems(site: SiteContent): ResolvedNavItem[] {
  return site.header.navItems
    .map((item) => ({
      label: item.label,
      href: headerTargetHref(item.target, site),
      anchor: targetAnchor(item.target, site),
    }))
    .filter((item) => item.href.length > 0);
}

/** Header call to action resolved against the document; `null` when it points nowhere. */
export function headerCta(site: SiteContent): { label: string; href: string; anchor: string | null } | null {
  const href = headerTargetHref(site.header.ctaTarget, site);
  if (!href) return null;
  return {
    label: site.header.ctaLabel,
    href,
    anchor: targetAnchor(site.header.ctaTarget, site),
  };
}

/**
 * The default document (S4): exactly today's landing and header, with the clinic name as
 * `{clinica}`. It is the copy the backend generates for a clinic that never edited its
 * site, and the fallback when an older backend sends no `site`.
 */
export const DEFAULT_SITE: SiteContent = {
  schemaVersion: 1,
  header: {
    navItems: [
      { label: 'Servicios', target: { kind: 'block', blockId: 'b-services' } },
      { label: 'Equipo', target: { kind: 'block', blockId: 'b-team' } },
      { label: 'Horarios', target: { kind: 'block', blockId: 'b-hours' } },
      { label: 'Ubicación', target: { kind: 'block', blockId: 'b-hours' } },
      { label: 'Contacto', target: { kind: 'block', blockId: 'b-contact' } },
    ],
    ctaLabel: 'Agendar cita',
    ctaTarget: { kind: 'block', blockId: 'b-booking' },
  },
  blocks: [
    {
      id: 'b-hero',
      type: 'hero',
      hidden: false,
      anchor: 'inicio',
      data: {
        title: 'Tu cita en {clinica}, en menos de un minuto.',
        subtitle:
          'Sin llamadas ni esperas. Escoge procedimiento, profesional y hora; te confirmamos y recordamos por WhatsApp.',
        image: { url: 'asset:hero', alt: 'Paciente sonriendo en el sillón odontológico' },
        primaryButton: { label: 'Agendar cita', target: { kind: 'block', blockId: 'b-booking' } },
        secondaryButton: { label: 'Ver precios', target: { kind: 'block', blockId: 'b-services' } },
        showOpenBadge: true,
      },
    },
    {
      id: 'b-quick',
      type: 'quickInfo',
      hidden: false,
      anchor: 'informacion',
      data: { showHours: true, showPhone: true, showAddress: true },
    },
    {
      id: 'b-booking',
      type: 'booking',
      hidden: false,
      anchor: 'agendar',
      data: {
        title: 'Reserva tu cita en pocos pasos',
        subtitle: 'Tu resumen se actualiza a medida que eliges. Puedes volver atrás cuando quieras.',
      },
    },
    {
      id: 'b-services',
      type: 'services',
      hidden: false,
      anchor: 'servicios',
      data: { title: 'Precios claros desde el inicio', subtitle: '' },
    },
    {
      id: 'b-team',
      type: 'team',
      hidden: false,
      anchor: 'equipo',
      data: { title: 'Las personas que te atienden', subtitle: '' },
    },
    {
      id: 'b-hours',
      type: 'hoursLocation',
      hidden: false,
      anchor: 'horarios',
      data: {
        title: 'Cuándo atendemos',
        subtitle: '',
        image: { url: 'asset:clinica', alt: 'Recepción de la clínica' },
      },
    },
    {
      id: 'b-contact',
      type: 'contact',
      hidden: false,
      anchor: 'contacto',
      data: {
        title: '¿Tienes una pregunta antes de agendar?',
        subtitle: 'Escríbenos y te respondemos por WhatsApp dentro del horario de atención.',
      },
    },
  ],
  footer: { text: '¡No dejes pasar la oportunidad de cuidar tu sonrisa!' },
};
