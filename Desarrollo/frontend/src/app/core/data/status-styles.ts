import { AppointmentStatus } from '../models';

/**
 * Single source of truth for appointment status.
 *
 * The UI audit found two divergent maps (badges vs. the report chart) that gave the
 * same status a different colour, order and shape depending on the screen, and one
 * place that printed the raw enum value. Everything that renders a status reads from
 * here: the badge, the agenda block, the agenda legend and the chart series.
 *
 * Two palettes, one canon. `badge` and `series` keep the monochrome system the rest of
 * the app uses. `dot`, `pill` and `block` carry the agenda reference the user attached:
 * the six hues of the `--agenda-*` tokens in `styles.css`, read only by the agenda view.
 */
export interface StatusStyle {
  /** Visible Spanish copy. Never render the enum value directly. */
  readonly label: string;
  /** Canonical order, used by every legend and by the chart's stacking order. */
  readonly order: number;
  readonly badge: string;
  /**
   * The agenda card: a white plate with the status edge as its only colour. The status
   * is still printed in words by the pill, so the edge is a second cue, not the only one.
   */
  readonly block: string;
  /** Solid hue of the agenda legend dot and of the card's left edge. */
  readonly dot: string;
  /** Tinted, uppercase pill of the agenda card, over its white plate. */
  readonly pill: string;
  /** Solid colour for the chart bar and its legend swatch. */
  readonly series: string;
}

const STYLES: Record<AppointmentStatus, StatusStyle> = {
  Pendiente: {
    label: 'Pendiente',
    order: 0,
    badge: 'bg-warning/20 text-warning-foreground border-warning/40',
    block: 'border-l-4 border-l-agenda-pendiente text-foreground',
    dot: 'bg-agenda-pendiente',
    pill: 'bg-agenda-pendiente/15 text-agenda-pendiente-ink border-agenda-pendiente/30',
    series: 'var(--chart-pendiente)',
  },
  Confirmada: {
    label: 'Confirmada',
    order: 1,
    badge: 'bg-primary/10 text-primary border-primary/30',
    block: 'border-l-4 border-l-agenda-confirmada text-foreground',
    dot: 'bg-agenda-confirmada',
    pill: 'bg-agenda-confirmada/15 text-agenda-confirmada-ink border-agenda-confirmada/30',
    series: 'var(--chart-confirmada)',
  },
  Reprogramada: {
    label: 'Reprogramada',
    order: 2,
    badge: 'bg-accent text-accent-foreground border-primary/20',
    block: 'border-l-4 border-l-agenda-reprogramada text-foreground',
    dot: 'bg-agenda-reprogramada',
    pill: 'bg-agenda-reprogramada/15 text-agenda-reprogramada-ink border-agenda-reprogramada/30',
    series: 'var(--chart-reprogramada)',
  },
  Atendida: {
    label: 'Atendida',
    order: 3,
    badge: 'bg-success/15 text-success border-success/30',
    block: 'border-l-4 border-l-agenda-atendida text-foreground',
    dot: 'bg-agenda-atendida',
    pill: 'bg-agenda-atendida/15 text-agenda-atendida-ink border-agenda-atendida/30',
    series: 'var(--chart-atendida)',
  },
  'No asistió': {
    label: 'No asistió',
    order: 4,
    badge: 'bg-muted text-muted-foreground border-border',
    block: 'border-l-4 border-l-agenda-no-asistio text-muted-foreground',
    dot: 'bg-agenda-no-asistio',
    pill: 'bg-agenda-no-asistio/15 text-agenda-no-asistio-ink border-agenda-no-asistio/30',
    series: 'var(--chart-no-asistio)',
  },
  Cancelada: {
    label: 'Cancelada',
    order: 5,
    badge: 'bg-destructive/10 text-destructive border-destructive/30',
    block: 'border-l-4 border-l-agenda-cancelada text-muted-foreground line-through',
    dot: 'bg-agenda-cancelada',
    pill: 'bg-agenda-cancelada/15 text-agenda-cancelada-ink border-agenda-cancelada/30',
    series: 'var(--chart-cancelada)',
  },
};

export const STATUS_STYLES = STYLES;

/** Canonical workflow order shared by every legend and by the chart. */
export const STATUS_ORDER: readonly AppointmentStatus[] = (
  Object.keys(STYLES) as AppointmentStatus[]
).sort((a, b) => STYLES[a].order - STYLES[b].order);

/** Chart series in stacking order (bottom to top), derived from the canonical order. */
export const REPORT_SERIES: readonly {
  status: AppointmentStatus;
  label: string;
  color: string;
}[] = STATUS_ORDER.map((status) => ({
  status,
  label: STYLES[status].label,
  color: STYLES[status].series,
}));

/**
 * Single-hue palette for the report bars only: badges keep the semantic colours
 * above, while the chart reads the monochrome ramp in `styles.css`. Labels and
 * order mirror REPORT_SERIES so legends and tables stay aligned.
 */
const CHART_SERIES_COLORS: Record<AppointmentStatus, string> = {
  Pendiente: 'var(--chart-series-1)',
  Confirmada: 'var(--chart-series-2)',
  Reprogramada: 'var(--chart-series-3)',
  Atendida: 'var(--chart-series-4)',
  'No asistió': 'var(--chart-series-5)',
  Cancelada: 'var(--chart-series-6)',
};

export const REPORT_CHART_SERIES: readonly {
  status: AppointmentStatus;
  label: string;
  color: string;
}[] = STATUS_ORDER.map((status) => ({
  status,
  label: STYLES[status].label,
  color: CHART_SERIES_COLORS[status],
}));
