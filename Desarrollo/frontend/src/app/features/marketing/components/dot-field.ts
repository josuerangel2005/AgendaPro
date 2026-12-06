import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  viewChild,
} from '@angular/core';

/** A shape drawn with canvas strokes in a 100 × 100 box, later sampled into dot targets. */
type ShapeDrawer = (c: CanvasRenderingContext2D) => void;

/**
 * One figure per landing section, in page order after the hero (the hero is the plain grid).
 * Each one is a product idea: the calendar, the right fit, the panel, the impact, the plans
 * and the WhatsApp conversation.
 */
const SHAPES: readonly ShapeDrawer[] = [
  // Qué es: a calendar sheet with its days.
  (c) => {
    c.beginPath();
    c.roundRect(12, 18, 76, 70, 8);
    c.moveTo(12, 36);
    c.lineTo(88, 36);
    c.moveTo(32, 10);
    c.lineTo(32, 26);
    c.moveTo(68, 10);
    c.lineTo(68, 26);
    c.stroke();
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 4; col++) {
        c.fillRect(21 + col * 16, 46 + row * 13, 9, 7);
      }
    }
  },
  // Para quién: a check inside a circle.
  (c) => {
    c.beginPath();
    c.arc(50, 50, 38, 0, Math.PI * 2);
    c.moveTo(31, 51);
    c.lineTo(45, 65);
    c.lineTo(70, 37);
    c.stroke();
  },
  // Funciones: the panel, four tiles.
  (c) => {
    c.beginPath();
    c.roundRect(12, 12, 34, 44, 6);
    c.roundRect(54, 12, 34, 24, 6);
    c.roundRect(54, 44, 34, 44, 6);
    c.roundRect(12, 64, 34, 24, 6);
    c.stroke();
  },
  // Impacto: a line that goes up.
  (c) => {
    c.beginPath();
    c.moveTo(10, 74);
    c.lineTo(36, 48);
    c.lineTo(54, 62);
    c.lineTo(88, 26);
    c.moveTo(66, 26);
    c.lineTo(88, 26);
    c.lineTo(88, 48);
    c.moveTo(10, 90);
    c.lineTo(90, 90);
    c.stroke();
  },
  // Planes: three columns, one per plan size.
  (c) => {
    c.beginPath();
    c.roundRect(14, 58, 18, 32, 4);
    c.roundRect(41, 38, 18, 52, 4);
    c.roundRect(68, 14, 18, 76, 4);
    c.stroke();
  },
  // Demostración: a chat bubble, the conversation that starts the demo.
  (c) => {
    c.beginPath();
    c.arc(52, 46, 36, Math.PI * 0.72, Math.PI * 2.62);
    c.lineTo(14, 88);
    c.closePath();
    c.stroke();
    for (const x of [36, 52, 68]) {
      c.beginPath();
      c.arc(x, 46, 4.5, 0, Math.PI * 2);
      c.fill();
    }
  },
];

/** Raster size the shapes are sampled at; finer than any dot spacing on screen. */
const RASTER = 200;
/** Radius, in CSS px, around the pointer where the dots open up. */
const POINTER_RADIUS = 120;

/**
 * Decorative field of dots behind the product landing. In the hero the dots sit in a tight
 * grid; the pointer pushes the nearby ones aside, and as the page scrolls they travel to
 * form one figure per section, then back. Canvas 2D on purpose: it runs where WebGL does not.
 *
 * It stays still for people who ask the system for reduced motion, never takes a click and
 * is hidden from assistive technology.
 */
@Component({
  selector: 'app-dot-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'pointer-events-none fixed inset-0 z-0 block',
    'aria-hidden': 'true',
  },
  template: `<canvas #canvas class="block size-full text-foreground"></canvas>`,
})
export class DotField {
  /** Ids of the sections, in page order: the first holds the grid, the rest a figure each. */
  readonly sectionIds = input.required<readonly string[]>();

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const stop = this.start();
      destroyRef.onDestroy(stop);
    });
  }

  /** Starts the animation and returns the function that stops it. */
  private start(): () => void {
    if (typeof window.matchMedia !== 'function') return () => undefined;
    const canvas = this.canvas().nativeElement;
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext('2d');
    } catch {
      ctx = null;
    }
    if (!ctx) return () => undefined;
    const g = ctx;

    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const samples = SHAPES.map(sampleShape);

    let width = 0;
    let height = 0;
    let count = 0;
    let px = new Float32Array(0);
    let py = new Float32Array(0);
    let vx = new Float32Array(0);
    let vy = new Float32Array(0);
    /** targets[k] holds x,y pairs: k = 0 is the grid, k ≥ 1 the section figures. */
    let targets: Float32Array[] = [];
    let color = '#171717';
    let frame = 0;
    let raf = 0;
    let pointerX = -1e4;
    let pointerY = -1e4;

    const layout = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);

      const spacing = width < 640 ? 18 : 20;
      const cols = Math.ceil(width / spacing) + 1;
      const rows = Math.ceil(height / spacing) + 1;
      count = cols * rows;
      const grid = new Float32Array(count * 2);
      for (let i = 0; i < count; i++) {
        grid[i * 2] = (i % cols) * spacing + spacing / 2;
        grid[i * 2 + 1] = Math.floor(i / cols) * spacing + spacing / 2;
      }

      // Figures sit in a square centred on the viewport, as large as the screen allows.
      const box = Math.min(width * 0.78, height * 0.62, 560);
      const left = (width - box) / 2;
      const top = (height - box) / 2 + 24;
      targets = [grid];
      for (const sample of samples) {
        const shape = new Float32Array(count * 2);
        for (let i = 0; i < count; i++) {
          // A third of the dots stay on the grid, so the background never goes blank.
          if (i % 3 === 0) {
            shape[i * 2] = grid[i * 2];
            shape[i * 2 + 1] = grid[i * 2 + 1];
            continue;
          }
          const s = ((i * 7919) % (sample.length / 2)) * 2;
          shape[i * 2] = left + sample[s] * box;
          shape[i * 2 + 1] = top + sample[s + 1] * box;
        }
        targets.push(shape);
      }

      px = new Float32Array(count);
      py = new Float32Array(count);
      for (let i = 0; i < count; i++) {
        px[i] = grid[i * 2];
        py[i] = grid[i * 2 + 1];
      }
      vx = new Float32Array(count);
      vy = new Float32Array(count);
    };

    /** Which pair of targets to blend, and how far: holds a figure, morphs near the edge. */
    const progress = (): { from: number; to: number; t: number } => {
      const ids = this.sectionIds();
      const anchor = height * 0.5;
      let index = 0;
      let within = 0;
      for (let k = 0; k < ids.length; k++) {
        const rect = document.getElementById(ids[k])?.getBoundingClientRect();
        if (!rect || rect.top > anchor) break;
        index = k;
        within = rect.height > 0 ? (anchor - rect.top) / rect.height : 0;
      }
      const last = Math.min(ids.length, targets.length) - 1;
      const from = Math.min(index, last);
      const to = Math.min(index + 1, last);
      const edge = Math.min(Math.max((within - 0.6) / 0.4, 0), 1);
      return { from, to, t: edge * edge * (3 - 2 * edge) };
    };

    const draw = () => {
      g.clearRect(0, 0, width, height);
      g.fillStyle = color;
      g.globalAlpha = 0.3;
      for (let i = 0; i < count; i++) {
        g.fillRect(px[i] - 0.9, py[i] - 0.9, 1.8, 1.8);
      }
    };

    const readColor = () => {
      color = getComputedStyle(canvas).color || color;
    };

    const tick = () => {
      raf = requestAnimationFrame(tick);
      if (frame++ % 30 === 0) readColor();
      const { from, to, t } = progress();
      const a = targets[from];
      const b = targets[to];
      const r2 = POINTER_RADIUS * POINTER_RADIUS;
      for (let i = 0; i < count; i++) {
        const tx = a[i * 2] + (b[i * 2] - a[i * 2]) * t;
        const ty = a[i * 2 + 1] + (b[i * 2 + 1] - a[i * 2 + 1]) * t;
        let ax = (tx - px[i]) * 0.06;
        let ay = (ty - py[i]) * 0.06;
        const dx = px[i] - pointerX;
        const dy = py[i] - pointerY;
        const d2 = dx * dx + dy * dy;
        if (d2 < r2 && d2 > 0.01) {
          const d = Math.sqrt(d2);
          const push = (1 - d / POINTER_RADIUS) * 2.4;
          ax += (dx / d) * push;
          ay += (dy / d) * push;
        }
        vx[i] = (vx[i] + ax) * 0.8;
        vy[i] = (vy[i] + ay) * 0.8;
        px[i] += vx[i];
        py[i] += vy[i];
      }
      draw();
    };

    const onPointer = (event: PointerEvent) => {
      pointerX = event.clientX;
      pointerY = event.clientY;
    };
    const onLeave = () => {
      pointerX = -1e4;
      pointerY = -1e4;
    };
    let resizeQueued = false;
    const onResize = () => {
      if (resizeQueued) return;
      resizeQueued = true;
      requestAnimationFrame(() => {
        resizeQueued = false;
        layout();
        if (still) draw();
      });
    };

    layout();
    readColor();
    window.addEventListener('resize', onResize, { passive: true });
    if (still) {
      // Reduced motion: the grid only, redrawn when the theme or the size changes.
      draw();
      const observer = new MutationObserver(() => {
        readColor();
        draw();
      });
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
      return () => {
        observer.disconnect();
        window.removeEventListener('resize', onResize);
      };
    }

    window.addEventListener('pointermove', onPointer, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onPointer);
      document.documentElement.removeEventListener('pointerleave', onLeave);
    };
  }
}

/** Rasterises one shape and returns the filled pixels as x,y pairs in the 0–1 range. */
function sampleShape(drawShape: ShapeDrawer): Float32Array {
  const raster = document.createElement('canvas');
  raster.width = RASTER;
  raster.height = RASTER;
  const c = raster.getContext('2d', { willReadFrequently: true });
  if (!c) return new Float32Array([0.5, 0.5]);
  c.scale(RASTER / 100, RASTER / 100);
  c.lineWidth = 6;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.strokeStyle = '#000';
  c.fillStyle = '#000';
  drawShape(c);

  const { data } = c.getImageData(0, 0, RASTER, RASTER);
  const points: number[] = [];
  for (let y = 0; y < RASTER; y += 2) {
    for (let x = 0; x < RASTER; x += 2) {
      if (data[(y * RASTER + x) * 4 + 3] > 128) points.push(x / RASTER, y / RASTER);
    }
  }
  // Shuffle once with a fixed seed, so every dot keeps the same place in the figure.
  let seed = 42;
  for (let i = points.length / 2 - 1; i > 0; i--) {
    seed = (seed * 16807) % 2147483647;
    const j = seed % (i + 1);
    [points[i * 2], points[j * 2]] = [points[j * 2], points[i * 2]];
    [points[i * 2 + 1], points[j * 2 + 1]] = [points[j * 2 + 1], points[i * 2 + 1]];
  }
  return points.length ? Float32Array.from(points) : new Float32Array([0.5, 0.5]);
}
