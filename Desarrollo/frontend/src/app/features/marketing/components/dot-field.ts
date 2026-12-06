import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  viewChild,
} from '@angular/core';

/** Two inks a figure can use: the page's ink, or the brand gradient of the logo's check. */
interface ShapeInks {
  readonly ink: string;
  readonly brand: string;
}

/**
 * Draws a figure in a 100 × 100 box. Strokes in `inks.ink` become dots in the text colour,
 * strokes in `inks.brand` become dots in the brand gradient.
 */
type ShapeDrawer = (c: CanvasRenderingContext2D, inks: ShapeInks) => void;

/** The figures a slot can ask for with `data-dot-figure`. */
export type DotFigure = 'logo' | 'calendar' | 'check' | 'panel' | 'growth' | 'plans' | 'chat';

const FIGURES: Record<DotFigure, ShapeDrawer> = {
  // The AgendaPro mark: the A in ink, the check across it in the brand gradient.
  logo: (c, { ink, brand }) => {
    c.strokeStyle = ink;
    c.lineWidth = 15;
    c.beginPath();
    c.moveTo(16, 90);
    c.lineTo(41, 20);
    c.quadraticCurveTo(48, 6, 55, 20);
    c.lineTo(82, 90);
    c.stroke();
    const check = new Path2D();
    check.moveTo(18, 52);
    check.lineTo(36, 73);
    check.quadraticCurveTo(60, 40, 94, 8);
    // Cut a gap in the A around the check, as the logo's check stands in front of it.
    c.globalCompositeOperation = 'destination-out';
    c.lineWidth = 24;
    c.stroke(check);
    c.globalCompositeOperation = 'source-over';
    c.strokeStyle = brand;
    c.lineWidth = 14;
    c.stroke(check);
  },
  // A calendar sheet with its days.
  calendar: (c, { ink, brand }) => {
    c.strokeStyle = ink;
    c.beginPath();
    c.roundRect(12, 18, 76, 70, 8);
    c.moveTo(12, 36);
    c.lineTo(88, 36);
    c.moveTo(32, 10);
    c.lineTo(32, 26);
    c.moveTo(68, 10);
    c.lineTo(68, 26);
    c.stroke();
    c.fillStyle = brand;
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 4; col++) {
        c.fillRect(21 + col * 16, 46 + row * 13, 9, 7);
      }
    }
  },
  // A check inside a circle.
  check: (c, { ink, brand }) => {
    c.strokeStyle = ink;
    c.beginPath();
    c.arc(50, 50, 40, 0, Math.PI * 2);
    c.stroke();
    c.strokeStyle = brand;
    c.lineWidth = 10;
    c.beginPath();
    c.moveTo(30, 51);
    c.lineTo(45, 66);
    c.lineTo(72, 36);
    c.stroke();
  },
  // The team's panel: four tiles, one of them highlighted.
  panel: (c, { ink, brand }) => {
    c.strokeStyle = ink;
    c.beginPath();
    c.roundRect(10, 10, 36, 46, 6);
    c.roundRect(54, 44, 36, 46, 6);
    c.roundRect(10, 64, 36, 26, 6);
    c.stroke();
    c.fillStyle = brand;
    c.beginPath();
    c.roundRect(54, 10, 36, 26, 6);
    c.fill();
  },
  // A line that goes up.
  growth: (c, { ink, brand }) => {
    c.strokeStyle = ink;
    c.beginPath();
    c.moveTo(8, 92);
    c.lineTo(92, 92);
    c.stroke();
    c.strokeStyle = brand;
    c.lineWidth = 9;
    c.beginPath();
    c.moveTo(10, 76);
    c.lineTo(36, 50);
    c.lineTo(54, 64);
    c.lineTo(88, 28);
    c.moveTo(66, 26);
    c.lineTo(89, 26);
    c.lineTo(89, 49);
    c.stroke();
  },
  // Three columns, one per plan size.
  plans: (c, { ink, brand }) => {
    c.strokeStyle = ink;
    c.beginPath();
    c.roundRect(12, 58, 20, 32, 4);
    c.roundRect(40, 38, 20, 52, 4);
    c.stroke();
    c.fillStyle = brand;
    c.beginPath();
    c.roundRect(68, 14, 20, 76, 4);
    c.fill();
  },
  // A chat bubble: the conversation that starts the demonstration.
  chat: (c, { brand }) => {
    c.strokeStyle = brand;
    c.beginPath();
    c.arc(52, 46, 36, Math.PI * 0.72, Math.PI * 2.62);
    c.lineTo(14, 88);
    c.closePath();
    c.stroke();
    c.fillStyle = brand;
    for (const x of [36, 52, 68]) {
      c.beginPath();
      c.arc(x, 46, 5, 0, Math.PI * 2);
      c.fill();
    }
  },
};

/** Raster size the figures are sampled at. */
const RASTER = 220;
/** Radius, in CSS px, around the pointer where the dots open up. */
const POINTER_RADIUS = 70;

/** A sampled figure: x,y pairs in 0–1 and, per point, 1 when it takes the brand gradient. */
interface Sample {
  readonly points: Float32Array;
  readonly brand: Uint8Array;
}

/**
 * Dots that form figures over the product landing. Each element marked `data-dot-slot`
 * (with `data-dot-figure`) reserves an empty place in its section; the dots draw that
 * figure there, follow it while the page scrolls and travel to the next one in between.
 * The first figure is the logo. The pointer pushes nearby dots aside.
 *
 * Canvas 2D on purpose: it runs where WebGL does not. It sits above the content but takes no
 * clicks, is hidden from assistive technology and, under reduced motion, jumps from figure to
 * figure instead of flying.
 */
@Component({
  selector: 'app-dot-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'pointer-events-none fixed inset-0 z-[5] block',
    'aria-hidden': 'true',
  },
  template: `<canvas #canvas class="block size-full text-foreground"></canvas>`,
})
export class DotField {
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

    const samples = new Map<string, Sample>();
    const sampleOf = (figure: string): Sample => {
      let sample = samples.get(figure);
      if (!sample) {
        sample = sampleFigure(FIGURES[figure as DotFigure] ?? FIGURES.logo);
        samples.set(figure, sample);
      }
      return sample;
    };

    let width = 0;
    let height = 0;
    let count = 0;
    let px = new Float32Array(0);
    let py = new Float32Array(0);
    let vx = new Float32Array(0);
    let vy = new Float32Array(0);
    let tone = new Float32Array(0);
    let seeded = false;
    let slots: HTMLElement[] = [];
    let ink = '#171717';
    let brandFrom = '#3646bd';
    let brandTo = '#9b50dc';
    let frame = 0;
    let raf = 0;
    let pointerX = -1e4;
    let pointerY = -1e4;

    const readColors = () => {
      const style = getComputedStyle(canvas);
      ink = style.color || ink;
      brandFrom = style.getPropertyValue('--brand-from').trim() || brandFrom;
      brandTo = style.getPropertyValue('--brand-to').trim() || brandTo;
    };

    const findSlots = () => {
      slots = Array.from(document.querySelectorAll<HTMLElement>('[data-dot-slot]')).filter(
        (slot) => slot.offsetWidth > 0,
      );
    };

    const layout = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const next = width < 640 ? 1000 : 1600;
      if (next !== count) {
        count = next;
        px = new Float32Array(count);
        py = new Float32Array(count);
        vx = new Float32Array(count);
        vy = new Float32Array(count);
        tone = new Float32Array(count);
        seeded = false;
      }
      findSlots();
    };

    /** The square a slot's figure fills, in viewport px, read once per frame. */
    interface Box {
      left: number;
      top: number;
      size: number;
      sample: Sample;
    }
    const boxOf = (slot: HTMLElement): Box => {
      const rect = slot.getBoundingClientRect();
      const size = Math.min(rect.width, rect.height);
      return {
        left: rect.left + (rect.width - size) / 2,
        top: rect.top + (rect.height - size) / 2,
        size,
        sample: sampleOf(slot.dataset['dotFigure'] ?? 'logo'),
      };
    };

    /** Where dot `i` belongs in the figure of `box`, and whether it is a brand dot. */
    const targetIn = (box: Box, i: number, out: Float32Array) => {
      const { sample, size } = box;
      const s = (i * 7919) % sample.brand.length;
      out[0] = box.left + sample.points[s * 2] * size;
      out[1] = box.top + sample.points[s * 2 + 1] * size;
      out[2] = sample.brand[s];
    };

    /** The two slots to blend and how far: a figure holds, then flies near the middle. */
    const progress = (): { from: number; to: number; t: number } => {
      const anchor = height * 0.5;
      let from = 0;
      let to = 0;
      let t = 0;
      for (let k = 0; k < slots.length; k++) {
        const rect = slots[k].getBoundingClientRect();
        const centre = rect.top + rect.height / 2;
        if (centre <= anchor) {
          from = k;
          to = Math.min(k + 1, slots.length - 1);
          if (to !== from) {
            const next = slots[to].getBoundingClientRect();
            const span = next.top + next.height / 2 - centre;
            t = span > 0 ? (anchor - centre) / span : 0;
          }
        }
      }
      const edge = Math.min(Math.max((t - 0.3) / 0.4, 0), 1);
      if (still) return { from, to, t: edge < 0.5 ? 0 : 1 };
      return { from, to, t: edge * edge * (3 - 2 * edge) };
    };

    const a = new Float32Array(3);
    const b = new Float32Array(3);

    /** Draws the dots; the brand gradient runs across `box`, blue low-left to violet high-right. */
    const draw = (box: Box) => {
      g.clearRect(0, 0, width, height);
      const gradient = g.createLinearGradient(
        box.left,
        box.top + box.size,
        box.left + box.size,
        box.top,
      );
      gradient.addColorStop(0, brandFrom);
      gradient.addColorStop(1, brandTo);
      g.globalAlpha = 0.9;
      // Two passes, one fill each: the ink dots, then the brand dots.
      g.fillStyle = ink;
      for (let i = 0; i < count; i++) {
        if (tone[i] < 0.5) g.fillRect(px[i] - 1.25, py[i] - 1.25, 2.5, 2.5);
      }
      g.fillStyle = gradient;
      for (let i = 0; i < count; i++) {
        if (tone[i] >= 0.5) g.fillRect(px[i] - 1.25, py[i] - 1.25, 2.5, 2.5);
      }
    };

    const tick = () => {
      raf = requestAnimationFrame(tick);
      if (frame % 30 === 0) readColors();
      if (frame % 60 === 0) findSlots();
      frame++;
      if (!slots.length) {
        g.clearRect(0, 0, width, height);
        return;
      }
      const { from, to, t } = progress();
      const boxA = boxOf(slots[from]);
      const boxB = to === from ? boxA : boxOf(slots[to]);
      const time = frame / 60;
      const r2 = POINTER_RADIUS * POINTER_RADIUS;
      for (let i = 0; i < count; i++) {
        targetIn(boxA, i, a);
        targetIn(boxB, i, b);
        // A slight drift, so a figure at rest still breathes.
        const drift = still ? 0 : Math.sin(time * 1.6 + i) * 0.6;
        const tx = a[0] + (b[0] - a[0]) * t + drift;
        const ty = a[1] + (b[1] - a[1]) * t + drift;
        tone[i] = a[2] + (b[2] - a[2]) * t;
        if (!seeded || still) {
          px[i] = tx;
          py[i] = ty;
          continue;
        }
        let ax = (tx - px[i]) * 0.08;
        let ay = (ty - py[i]) * 0.08;
        const dx = px[i] - pointerX;
        const dy = py[i] - pointerY;
        const d2 = dx * dx + dy * dy;
        if (d2 < r2 && d2 > 0.01) {
          const d = Math.sqrt(d2);
          const push = (1 - d / POINTER_RADIUS) * 3;
          ax += (dx / d) * push;
          ay += (dy / d) * push;
        }
        vx[i] = (vx[i] + ax) * 0.78;
        vy[i] = (vy[i] + ay) * 0.78;
        px[i] += vx[i];
        py[i] += vy[i];
      }
      seeded = true;
      draw(t < 0.5 ? boxA : boxB);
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
      });
    };

    layout();
    readColors();
    window.addEventListener('resize', onResize, { passive: true });
    if (!still) {
      window.addEventListener('pointermove', onPointer, { passive: true });
      document.documentElement.addEventListener('pointerleave', onLeave);
    }
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onPointer);
      document.documentElement.removeEventListener('pointerleave', onLeave);
    };
  }
}

/**
 * Rasterises one figure and returns its filled pixels in the 0–1 range, each marked as ink
 * or brand. Ink is drawn in red and brand in blue, so one readback tells them apart.
 */
function sampleFigure(drawFigure: ShapeDrawer): Sample {
  const raster = document.createElement('canvas');
  raster.width = RASTER;
  raster.height = RASTER;
  const c = raster.getContext('2d', { willReadFrequently: true });
  if (!c) return { points: new Float32Array([0.5, 0.5]), brand: new Uint8Array([0]) };
  c.scale(RASTER / 100, RASTER / 100);
  c.lineWidth = 7;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  drawFigure(c, { ink: '#ff0000', brand: '#0000ff' });

  const { data } = c.getImageData(0, 0, RASTER, RASTER);
  const points: number[] = [];
  const brand: number[] = [];
  for (let y = 0; y < RASTER; y += 2) {
    for (let x = 0; x < RASTER; x += 2) {
      const at = (y * RASTER + x) * 4;
      if (data[at + 3] < 128) continue;
      points.push(x / RASTER, y / RASTER);
      brand.push(data[at + 2] > data[at] ? 1 : 0);
    }
  }
  if (!brand.length) return { points: new Float32Array([0.5, 0.5]), brand: new Uint8Array([0]) };
  // Shuffle once with a fixed seed, so every dot keeps the same place in the figure.
  let seed = 42;
  for (let i = brand.length - 1; i > 0; i--) {
    seed = (seed * 16807) % 2147483647;
    const j = seed % (i + 1);
    [points[i * 2], points[j * 2]] = [points[j * 2], points[i * 2]];
    [points[i * 2 + 1], points[j * 2 + 1]] = [points[j * 2 + 1], points[i * 2 + 1]];
    [brand[i], brand[j]] = [brand[j], brand[i]];
  }
  return { points: Float32Array.from(points), brand: Uint8Array.from(brand) };
}
