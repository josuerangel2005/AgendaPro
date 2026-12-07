import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  viewChild,
} from '@angular/core';

/**
 * Inks a figure can use: the page's ink, the ridge of an ink stroke (its nearest, brightest
 * part, which gives the stroke volume) and the brand gradient of the logo's check.
 */
interface ShapeInks {
  readonly ink: string;
  readonly core: string;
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
  // The AgendaPro mark: a thick rounded A in ink, its ridge brighter, and the check across
  // it in the brand gradient, thick and blue at the bottom, thin and violet at the tip.
  logo: (c, { ink, core, brand }) => {
    const a = new Path2D();
    a.moveTo(84, 93);
    a.lineTo(60, 25);
    a.quadraticCurveTo(50, 2, 40, 25);
    a.lineTo(17, 80);
    a.quadraticCurveTo(12, 95, 27, 94);
    a.quadraticCurveTo(35, 93, 41, 84);
    c.strokeStyle = ink;
    c.lineWidth = 18;
    c.stroke(a);
    c.strokeStyle = core;
    c.lineWidth = 7;
    c.stroke(a);
    const check = new Path2D();
    check.moveTo(22, 57);
    check.lineTo(37, 72);
    check.quadraticCurveTo(60, 38, 95, 7);
    // Cut a gap in the A around the check, as the logo's check stands in front of it.
    c.globalCompositeOperation = 'destination-out';
    c.lineWidth = 24;
    c.stroke(check);
    c.globalCompositeOperation = 'source-over';
    c.strokeStyle = brand;
    c.fillStyle = brand;
    c.lineWidth = 15;
    c.beginPath();
    c.moveTo(22, 57);
    c.lineTo(37, 72);
    c.lineTo(50, 55);
    c.stroke();
    // The tail tapers: ever thinner strokes along the curve to the tip.
    const tail: [number, number][] = [
      [50, 55],
      [60, 43],
      [70, 32],
      [80, 22],
      [88, 14],
      [95, 7],
    ];
    for (let k = 0; k < tail.length - 1; k++) {
      c.lineWidth = 14 - k * 2.2;
      c.beginPath();
      c.moveTo(tail[k][0], tail[k][1]);
      c.lineTo(tail[k + 1][0], tail[k + 1][1]);
      c.stroke();
    }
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
/** Share of the dots that form the halo around a figure instead of drawing it. */
const LOOSE = 0.12;
/** Depth layers the dots are drawn in, far to near: radius and opacity grow with each. */
const LAYERS = [0.5, 0.68, 0.84, 1];

/**
 * A sampled figure: x,y pairs in 0–1 and, per point, 1 when it takes the brand gradient
 * and 1 when it lies on the ridge of an ink stroke.
 */
interface Sample {
  readonly points: Float32Array;
  readonly brand: Uint8Array;
  readonly core: Uint8Array;
}

/**
 * Dots that form figures behind the product landing. Each element marked `data-dot-slot`
 * (with `data-dot-figure`) reserves an empty place in its section; the dots draw that
 * figure there, follow it while the page scrolls and travel to the next one in between.
 * The first figure is the logo. The pointer pushes nearby dots aside.
 *
 * Every figure has depth: it sways slowly in 3D, leans toward the pointer and is seen in
 * perspective, so near dots are larger and brighter than far ones; a few loose dots float
 * around it, and between figures the dots travel as streams.
 *
 * Canvas 2D on purpose: it runs where WebGL does not. It sits behind the content, so text
 * and cards always stay on top; it takes no clicks, is hidden from assistive technology and,
 * under reduced motion, stands still and jumps from figure to figure instead of flying.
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
    // Where each dot is and how fast it moves, in viewport px.
    let px = new Float32Array(0);
    let py = new Float32Array(0);
    let vx = new Float32Array(0);
    let vy = new Float32Array(0);
    // What each dot looks like this frame: tone (0 ink, 1 brand), perspective scale, layer.
    let tone = new Float32Array(0);
    let scale = new Float32Array(0);
    let layer = new Uint8Array(0);
    // What each dot is, fixed: depth inside the figure, loose or not, and its stream offset.
    let depth = new Float32Array(0);
    let loose = new Uint8Array(0);
    let orbit = new Float32Array(0);
    let reach = new Float32Array(0);
    let lane = new Float32Array(0);
    let grain = new Float32Array(0);
    let seeded = false;
    let slots: HTMLElement[] = [];
    let ink = '#171717';
    let brandFrom = '#3646bd';
    let brandTo = '#9b50dc';
    let frame = 0;
    let raf = 0;
    let pointerX = -1e4;
    let pointerY = -1e4;
    // The pointer's lean, smoothed: -1 to 1 across the viewport.
    let leanX = 0;
    let leanY = 0;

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
      const next = width < 640 ? 1600 : 3600;
      if (next !== count) {
        count = next;
        px = new Float32Array(count);
        py = new Float32Array(count);
        vx = new Float32Array(count);
        vy = new Float32Array(count);
        tone = new Float32Array(count);
        scale = new Float32Array(count);
        layer = new Uint8Array(count);
        depth = new Float32Array(count);
        loose = new Uint8Array(count);
        orbit = new Float32Array(count);
        reach = new Float32Array(count);
        lane = new Float32Array(count);
        grain = new Float32Array(count);
        let seed = 7;
        const random = () => {
          seed = (seed * 16807) % 2147483647;
          return seed / 2147483647;
        };
        for (let i = 0; i < count; i++) {
          depth[i] = random() * 2 - 1;
          loose[i] = random() < LOOSE ? 1 : 0;
          orbit[i] = random() * Math.PI * 2;
          reach[i] = 0.42 + random() * 0.22;
          lane[i] = random() * 2 - 1;
          // Grains of mixed size; a few large ones, like pebbles.
          const roll = random();
          grain[i] = roll > 0.96 ? 1.9 + random() * 0.8 : 0.65 + roll * 0.7;
        }
        seeded = false;
      }
      findSlots();
    };

    /** The square a slot's figure fills, in viewport px, read once per frame. */
    interface Box {
      left: number;
      top: number;
      size: number;
      cx: number;
      cy: number;
      sample: Sample;
    }
    const boxOf = (slot: HTMLElement): Box => {
      const rect = slot.getBoundingClientRect();
      const size = Math.min(rect.width, rect.height);
      return {
        left: rect.left + (rect.width - size) / 2,
        top: rect.top + (rect.height - size) / 2,
        size,
        cx: rect.left + rect.width / 2,
        cy: rect.top + rect.height / 2,
        sample: sampleOf(slot.dataset['dotFigure'] ?? 'logo'),
      };
    };

    // The figures' turn this frame, shared by every dot.
    let cosY = 1;
    let sinY = 0;
    let cosX = 1;
    let sinX = 0;
    let time = 0;

    /**
     * Where dot `i` belongs in the figure of `box`, seen in perspective:
     * x, y on screen, tone, perspective scale and depth (-1 far to 1 near).
     */
    const targetIn = (box: Box, i: number, out: Float32Array) => {
      const { sample, size } = box;
      let lx: number;
      let ly: number;
      let lz: number;
      const s = (i * 7919) % sample.brand.length;
      const fx = sample.points[s * 2] - 0.5;
      const fy = sample.points[s * 2 + 1] - 0.5;
      if (loose[i]) {
        // A halo dot hangs just outside the figure, on the line from its centre through a
        // point of the figure, and drifts slowly in and out.
        const swell = reach[i] * 0.3 + (still ? 0 : Math.sin(time * 0.5 + orbit[i]) * 0.04);
        const push = 1.06 + swell;
        lx = fx * size * push + Math.cos(orbit[i]) * size * 0.03;
        ly = fy * size * push + Math.sin(orbit[i]) * size * 0.03;
        lz = depth[i] * size * 0.3;
        out[2] = sample.brand[s];
      } else {
        lx = fx * size;
        ly = fy * size;
        // The figure is a slab, not a sheet: each dot sits at its own depth inside it. The
        // ridge of a stroke stands forward and its sides fall back, so the stroke looks
        // round; the brand stands in front of the ink, as the check does in the logo.
        const relief = sample.brand[s] ? 0.1 : sample.core[s] ? 0.05 : -0.04;
        lz = (depth[i] * 0.1 + relief) * size;
        out[2] = sample.brand[s];
      }
      const x1 = lx * cosY + lz * sinY;
      const z1 = lz * cosY - lx * sinY;
      const y1 = ly * cosX - z1 * sinX;
      const z2 = ly * sinX + z1 * cosX;
      const focal = size * 2.4;
      const k = focal / (focal - z2);
      out[0] = box.cx + x1 * k;
      out[1] = box.cy + y1 * k;
      out[3] = k;
      out[4] = Math.max(-1, Math.min(1, z2 / (size * 0.25)));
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

    const a = new Float32Array(5);
    const b = new Float32Array(5);

    /**
     * Draws the dots far to near, one fill per layer and tone, so near dots cover far ones.
     * The brand gradient runs across the figure, blue low-left to violet high-right; dots in
     * flight fade a little, so they never compete with the text in front of them.
     */
    const draw = (left: number, top: number, size: number, flight: number) => {
      // Larger figures get larger grains, within limits.
      const grainSize = Math.min(1.35, Math.max(0.85, size / 320));
      g.clearRect(0, 0, width, height);
      const gradient = g.createLinearGradient(left, top + size, left + size, top);
      gradient.addColorStop(0, brandFrom);
      gradient.addColorStop(1, brandTo);
      const fade = 1 - 0.4 * flight;
      for (let level = 0; level < LAYERS.length; level++) {
        g.globalAlpha = LAYERS[level] * fade;
        for (let brand = 0; brand < 2; brand++) {
          g.fillStyle = brand ? gradient : ink;
          g.beginPath();
          for (let i = 0; i < count; i++) {
            if (layer[i] !== level || (tone[i] >= 0.5 ? 1 : 0) !== brand) continue;
            const r =
              (loose[i] ? 0.7 : brand ? 1.45 : 1.2) * grain[i] * grainSize * scale[i] * scale[i];
            g.moveTo(px[i] + r, py[i]);
            g.arc(px[i], py[i], r, 0, Math.PI * 2);
          }
          g.fill();
        }
      }
      g.globalAlpha = 1;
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
      time = frame / 60;
      const hasPointer = pointerX > -1e3;
      leanX += ((hasPointer ? (pointerX / width) * 2 - 1 : 0) - leanX) * 0.04;
      leanY += ((hasPointer ? (pointerY / height) * 2 - 1 : 0) - leanY) * 0.04;
      const yaw = still ? 0.18 : Math.sin(time * 0.45) * 0.32 + leanX * 0.3;
      const pitch = still ? -0.08 : Math.sin(time * 0.31) * 0.12 - leanY * 0.18;
      cosY = Math.cos(yaw);
      sinY = Math.sin(yaw);
      cosX = Math.cos(pitch);
      sinX = Math.sin(pitch);

      const { from, to, t } = progress();
      const boxA = boxOf(slots[from]);
      const boxB = to === from ? boxA : boxOf(slots[to]);
      // In flight the dots leave the straight line and travel as streams, side by side.
      const flight = Math.sin(Math.PI * t);
      const dx = boxB.cx - boxA.cx;
      const dy = boxB.cy - boxA.cy;
      const distance = Math.hypot(dx, dy) || 1;
      const spread = still ? 0 : Math.min(180, distance * 0.3) * flight;
      const nx = -dy / distance;
      const ny = dx / distance;
      const r2 = POINTER_RADIUS * POINTER_RADIUS;
      for (let i = 0; i < count; i++) {
        targetIn(boxA, i, a);
        targetIn(boxB, i, b);
        // A slight drift, so a figure at rest still breathes.
        const drift = still ? 0 : Math.sin(time * 1.6 + i) * 0.6;
        const side = spread * lane[i];
        const tx = a[0] + (b[0] - a[0]) * t + nx * side + drift;
        const ty = a[1] + (b[1] - a[1]) * t + ny * side + drift;
        tone[i] = a[2] + (b[2] - a[2]) * t;
        scale[i] = a[3] + (b[3] - a[3]) * t + 0.35 * flight * lane[i];
        const z = a[4] + (b[4] - a[4]) * t + flight * lane[i];
        layer[i] = Math.max(
          0,
          Math.min(LAYERS.length - 1, Math.floor(((z + 1) / 2) * LAYERS.length)),
        );
        if (!seeded || still) {
          px[i] = tx;
          py[i] = ty;
          continue;
        }
        let ax = (tx - px[i]) * 0.08;
        let ay = (ty - py[i]) * 0.08;
        const ox = px[i] - pointerX;
        const oy = py[i] - pointerY;
        const d2 = ox * ox + oy * oy;
        if (d2 < r2 && d2 > 0.01) {
          const d = Math.sqrt(d2);
          const push = (1 - d / POINTER_RADIUS) * 3;
          ax += (ox / d) * push;
          ay += (oy / d) * push;
        }
        vx[i] = (vx[i] + ax) * 0.78;
        vy[i] = (vy[i] + ay) * 0.78;
        px[i] += vx[i];
        py[i] += vy[i];
      }
      seeded = true;
      draw(
        boxA.left + (boxB.left - boxA.left) * t,
        boxA.top + (boxB.top - boxA.top) * t,
        boxA.size + (boxB.size - boxA.size) * t,
        flight,
      );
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
  if (!c) return emptySample();
  c.scale(RASTER / 100, RASTER / 100);
  c.lineWidth = 7;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  drawFigure(c, { ink: '#ff0000', core: '#ffff00', brand: '#0000ff' });

  const { data } = c.getImageData(0, 0, RASTER, RASTER);
  const points: number[] = [];
  const brand: number[] = [];
  const core: number[] = [];
  for (let y = 0; y < RASTER; y += 2) {
    for (let x = 0; x < RASTER; x += 2) {
      const at = (y * RASTER + x) * 4;
      if (data[at + 3] < 128) continue;
      points.push(x / RASTER, y / RASTER);
      brand.push(data[at + 2] > data[at] ? 1 : 0);
      core.push(data[at] > 128 && data[at + 1] > 128 ? 1 : 0);
    }
  }
  if (!brand.length) return emptySample();
  // Shuffle once with a fixed seed, so every dot keeps the same place in the figure.
  let seed = 42;
  for (let i = brand.length - 1; i > 0; i--) {
    seed = (seed * 16807) % 2147483647;
    const j = seed % (i + 1);
    [points[i * 2], points[j * 2]] = [points[j * 2], points[i * 2]];
    [points[i * 2 + 1], points[j * 2 + 1]] = [points[j * 2 + 1], points[i * 2 + 1]];
    [brand[i], brand[j]] = [brand[j], brand[i]];
    [core[i], core[j]] = [core[j], core[i]];
  }
  return {
    points: Float32Array.from(points),
    brand: Uint8Array.from(brand),
    core: Uint8Array.from(core),
  };
}

/** One dot in the middle, for a figure that drew nothing. */
function emptySample(): Sample {
  return {
    points: new Float32Array([0.5, 0.5]),
    brand: new Uint8Array([0]),
    core: new Uint8Array([0]),
  };
}
