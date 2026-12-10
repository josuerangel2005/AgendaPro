import { moveItemInArray } from '@angular/cdk/drag-drop';
import {
  SiteBlock,
  SiteBlockType,
  SiteContent,
} from '../../../../core/clinic/site-content';

export type BlockData = SiteBlock['data'];

/**
 * Scale that fits a device frame inside the preview pane for the «Ajustar» zoom.
 * Mirrors the v0 mockup: the available width is the pane width minus the canvas
 * padding, clamped between 0.2 and 1 so the frame never grows past its real size.
 */
export function fitScale(paneWidth: number, frameWidth: number, padding = 48): number {
  if (!Number.isFinite(frameWidth) || frameWidth <= 0) {
    return 1;
  }
  const available = paneWidth - padding;
  return Math.min(1, Math.max(0.2, available / frameWidth));
}

/**
 * Returns a reordered copy of `items`, or a copy in the same order when the
 * move is out of bounds. Drag and drop, the move buttons and the keyboard
 * shortcuts all go through this single code path.
 */
export function moveItem<T>(items: readonly T[], fromIndex: number, toIndex: number): T[] {
  const next = [...items];
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= next.length ||
    toIndex >= next.length
  ) {
    return next;
  }
  moveItemInArray(next, fromIndex, toIndex);
  return next;
}

export const BLOCK_TYPE_LABELS: Record<SiteBlockType, string> = {
  hero: 'Portada',
  quickInfo: 'Información rápida',
  booking: 'Agendamiento',
  services: 'Servicios',
  team: 'Equipo',
  hoursLocation: 'Horarios y ubicación',
  contact: 'Contacto',
  text: 'Texto',
  imageText: 'Imagen y texto',
  gallery: 'Galería',
  faq: 'Preguntas frecuentes',
  cta: 'Llamada a la acción',
  testimonials: 'Testimonios',
};

const BLOCK_ANCHOR_BASE: Record<SiteBlockType, string> = {
  hero: 'inicio',
  quickInfo: 'informacion',
  booking: 'agendar',
  services: 'servicios',
  team: 'equipo',
  hoursLocation: 'horarios',
  contact: 'contacto',
  text: 'texto',
  imageText: 'imagen-texto',
  gallery: 'galeria',
  faq: 'preguntas',
  cta: 'llamada',
  testimonials: 'testimonios',
};

export const BLOCK_CATALOG: readonly SiteBlockType[] = [
  'hero',
  'quickInfo',
  'booking',
  'services',
  'team',
  'hoursLocation',
  'contact',
  'text',
  'imageText',
  'gallery',
  'faq',
  'cta',
  'testimonials',
];

export function newBlockId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `blk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function uniqueAnchor(base: string, used: ReadonlySet<string>): string {
  const clean =
    base
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9-]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 36) || 'seccion';
  if (!used.has(clean)) {
    return clean;
  }
  let suffix = 2;
  let candidate = `${clean}-${suffix}`;
  while (used.has(candidate)) {
    suffix += 1;
    candidate = `${clean}-${suffix}`;
  }
  return candidate.slice(0, 40);
}

export function targetLabel(block: SiteBlock): string {
  return `${BLOCK_TYPE_LABELS[block.type]} (#${block.anchor})`;
}

function blockTarget(bookingId: string) {
  return { kind: 'block' as const, blockId: bookingId };
}

function defaultBlockData(type: SiteBlockType, bookingId: string): BlockData {
  switch (type) {
    case 'hero':
      return {
        eyebrow: '',
        title: 'Tu cita en {clinica}, en menos de un minuto.',
        subtitle: '',
        image: { url: 'asset:hero', alt: '' },
        primaryButton: { label: 'Agendar cita', target: blockTarget(bookingId) },
        secondaryButton: null,
        showOpenBadge: true,
      };
    case 'quickInfo':
      return { showHours: true, showPhone: true, showAddress: true };
    case 'booking':
      return { title: 'Reserva tu cita en pocos pasos', subtitle: '' };
    case 'services':
      return { title: 'Nuestros servicios', subtitle: '' };
    case 'team':
      return { title: 'Nuestro equipo', subtitle: '' };
    case 'hoursLocation':
      return {
        title: 'Cuándo atendemos',
        subtitle: '',
        image: { url: 'asset:clinica', alt: '' },
      };
    case 'contact':
      return { title: 'Contáctanos', subtitle: '' };
    case 'text':
      return { title: '', body: '' };
    case 'imageText':
      return {
        title: '',
        body: '',
        image: { url: 'asset:clinica', alt: '' },
        imageSide: 'left',
        button: null,
      };
    case 'gallery':
      return { title: '', images: [{ url: 'asset:clinica', alt: '' }] };
    case 'faq':
      return { title: '', items: [{ question: '', answer: '' }] };
    case 'cta':
      return {
        title: '',
        body: '',
        button: { label: 'Agendar cita', target: blockTarget(bookingId) },
      };
    case 'testimonials':
      return {
        title: 'Lo que dicen nuestros pacientes',
        subtitle: '',
        items: [{ quote: '', author: '' }],
      };
  }
}

export function createBlock(type: SiteBlockType, site: SiteContent): SiteBlock {
  const used = new Set(site.blocks.map((block) => block.anchor));
  const bookingId = site.blocks.find((block) => block.type === 'booking')?.id ?? '';
  return {
    id: newBlockId(),
    type,
    hidden: false,
    anchor: uniqueAnchor(BLOCK_ANCHOR_BASE[type], used),
    data: defaultBlockData(type, bookingId),
  } as SiteBlock;
}

export function duplicateBlock(block: SiteBlock, site: SiteContent): SiteBlock {
  const used = new Set(site.blocks.map((item) => item.anchor));
  return {
    ...block,
    id: newBlockId(),
    anchor: uniqueAnchor(block.anchor, used),
    data: structuredClone(block.data),
  } as SiteBlock;
}
