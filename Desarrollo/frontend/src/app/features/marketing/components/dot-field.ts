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

/** The tapering tail of the logo's check, the same outline as in the SVG mark. */
const CHECK_TAIL =
  'M50.99 66.16 L52.41 63.95 L53.89 61.75 L55.42 59.53 L56.99 57.28 L58.59 55.02 L60.23 52.73 L61.91 50.42 L63.62 48.09 L65.36 45.73 L67.14 43.36 L68.96 40.95 L70.80 38.52 L72.68 36.07 L74.60 33.60 L76.54 31.10 L78.52 28.57 L80.54 26.03 L82.58 23.45 L84.66 20.86 L86.77 18.24 L88.92 15.59 L91.10 12.92 L93.31 10.23 L95.55 7.51 L94.45 6.49 L91.89 8.91 L89.36 11.31 L86.86 13.69 L84.39 16.04 L81.95 18.37 L79.54 20.67 L77.16 22.95 L74.81 25.20 L72.49 27.43 L70.19 29.64 L67.93 31.82 L65.70 33.98 L63.49 36.11 L61.32 38.21 L59.17 40.30 L57.05 42.35 L54.96 44.39 L52.89 46.39 L50.86 48.37 L48.85 50.33 L46.86 52.26 L44.90 54.16 L42.95 56.02 L41.01 57.84 Z';

/** The check's own blue and violet, as in the mark: livelier than the buttons' pair. */
const CHECK_FROM = '#2f3fe0';
const CHECK_TO = '#a548f2';
/** Steps of the check's gradient a grain can take. */
const HUES = 8;

const FIGURES: Record<DotFigure, ShapeDrawer> = {
  // The AgendaPro mark, as drawn in public/brand/agendapro-mark.svg: a thick rounded A, its
  // ridge brighter, and the check in front of it, thick at the bottom and tapering to the tip.
  logo: (c, { ink, core, brand }) => {
    const a = new Path2D('M15 84 L40 26 Q50 7 60 26 L85 84');
    c.strokeStyle = ink;
    c.lineWidth = 19;
    c.stroke(a);
    c.strokeStyle = core;
    c.lineWidth = 8;
    c.stroke(a);
    const base = new Path2D('M23 57 L39 73 L52 57');
    const tail = new Path2D(CHECK_TAIL);
    // Cut a gap in the A around the check, as the logo's check stands in front of it.
    c.globalCompositeOperation = 'destination-out';
    c.lineWidth = 23;
    c.stroke(base);
    c.lineWidth = 8;
    c.stroke(tail);
    c.fill(tail);
    c.globalCompositeOperation = 'source-over';
    c.strokeStyle = brand;
    c.fillStyle = brand;
    c.lineWidth = 14;
    c.stroke(base);
    c.fill(tail);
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
const LOOSE = 0.1;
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
  /** Per point, its own colour as a 15-bit key (5 bits a channel), when the figure has one. */
  readonly colour?: Uint16Array;
}

/**
 * The brand's own artwork of the mark (the A folded like a ribbon, the check from blue to
 * violet, their shading and the shadow between them). The logo figure is sampled from it, so
 * its dots take the shape and the colours of the mark exactly; the drawn logo above only
 * stands in while the image loads.
 */
const MARK_IMAGE = 'brand/agendapro-mark.png';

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
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let still = motion.matches;

    const samples = new Map<string, Sample>();
    const sampleOf = (figure: string): Sample => {
      let sample = samples.get(figure);
      if (!sample) {
        sample = sampleFigure(FIGURES[figure as DotFigure] ?? FIGURES.logo);
        samples.set(figure, sample);
      }
      return sample;
    };
    const mark = new Image();
    mark.decoding = 'async';
    mark.onload = () => {
      const sample = sampleImage(mark);
      if (sample) samples.set('logo', sample);
    };
    mark.src = MARK_IMAGE;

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
    let lit = new Float32Array(0);
    let hue = new Int32Array(0);
    let seeded = false;
    // The scroll position of the previous frame, to tell a real jump (an anchor link, a hash
    // restore) from ordinary scrolling.
    let lastScrollY = window.scrollY;
    // After a jump the destination figure is held whole until the reader scrolls again,
    // instead of freezing the mid-blend the jump happened to land on.
    let heldFrom = -1;
    let heldY = 0;
    let slots: HTMLElement[] = [];
    let ink = '#171717';
    let frame = 0;
    let raf = 0;
    let pointerX = -1e4;
    let pointerY = -1e4;
    // The pointer's lean, smoothed: -1 to 1 across the viewport.
    let leanX = 0;
    let leanY = 0;

    // Grains are little spheres, drawn once as sprites and stamped: a bright and a dim ink
    // (the ridge and the sides of a stroke) and the steps of the check's gradient.
    let inkBright: HTMLCanvasElement | null = null;
    let inkDim: HTMLCanvasElement | null = null;
    let hues: HTMLCanvasElement[] = [];
    let paintedInk = '';
    // Sprites of the mark's own colours, made on demand. On a light ground its white and
    // greys turn to the matching dark greys, so the A still shows; the check keeps its hues.
    const painted = new Map<number, HTMLCanvasElement>();
    const spriteOf = (key: number): HTMLCanvasElement => {
      let sprite = painted.get(key);
      if (!sprite) {
        let r = ((key >> 10) & 31) * 8 + 4;
        let gr = ((key >> 5) & 31) * 8 + 4;
        let b = (key & 31) * 8 + 4;
        if (!isLight(ink) && Math.max(r, gr, b) - Math.min(r, gr, b) < 48) {
          const shift = 255 - (r + gr + b) / 3 - (r + gr + b) / 3;
          r = clamp255(r + shift * 0.85);
          gr = clamp255(gr + shift * 0.85);
          b = clamp255(b + shift * 0.85);
        }
        const colour = hex(r, gr, b);
        sprite = sphere(mix(colour, '#ffffff', 0.2), colour, mix(colour, '#000000', 0.2));
        painted.set(key, sprite);
      }
      return sprite;
    };
    const readColors = () => {
      const style = getComputedStyle(canvas);
      ink = style.color || ink;
      if (ink === paintedInk) return;
      paintedInk = ink;
      painted.clear();
      const light = isLight(ink);
      inkBright = light
        ? sphere('#ffffff', '#e4e4e8', '#7a7a82')
        : sphere('#6b6b74', '#2a2a30', '#0c0c0e');
      inkDim = light
        ? sphere('#d6d6dc', '#9a9aa3', '#45454c')
        : sphere('#9a9aa3', '#55555d', '#2a2a30');
      if (!hues.length) {
        for (let h = 0; h < HUES; h++) {
          const base = mix(CHECK_FROM, CHECK_TO, h / (HUES - 1));
          hues.push(sphere(mix(base, '#ffffff', 0.45), base, mix(base, '#000000', 0.45)));
        }
      }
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
      const next = width < 640 ? 2600 : 7000;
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
        lit = new Float32Array(count);
        hue = new Int32Array(count);
        let seed = 7;
        const random = () => {
          seed = (seed * 16807) % 2147483647;
          return seed / 2147483647;
        };
        for (let i = 0; i < count; i++) {
          depth[i] = random() * 2 - 1;
          loose[i] = random() < LOOSE ? 1 : 0;
          orbit[i] = random() * Math.PI * 2;
          // Most halo dots stay close to the outline; a few spray further out.
          reach[i] = random() ** 2;
          lane[i] = random() * 2 - 1;
          // Grains of mixed size; a few large ones, like pebbles.
          const roll = random();
          grain[i] = roll > 0.98 ? 1.5 + random() * 0.5 : 0.7 + roll * 0.5;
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
        const swell = reach[i] * 0.22 + (still ? 0 : Math.sin(time * 0.5 + orbit[i]) * 0.02);
        const push = 1.02 + swell;
        lx = fx * size * push + Math.cos(orbit[i]) * size * 0.02;
        ly = fy * size * push + Math.sin(orbit[i]) * size * 0.02;
        lz = depth[i] * size * 0.2;
        out[2] = sample.brand[s];
        out[5] = 1;
        out[6] = sample.colour ? sample.colour[s] : -1;
      } else {
        lx = fx * size;
        ly = fy * size;
        // The figure is a slab, not a sheet: each dot sits at its own depth inside it. The
        // ridge of a stroke stands forward and its sides fall back, so the stroke looks
        // round; the brand stands in front of the ink, as the check does in the logo.
        const relief = sample.brand[s] ? 0.1 : sample.core[s] ? 0.04 : -0.03;
        lz = (depth[i] * 0.05 + relief) * size;
        out[2] = sample.brand[s];
        out[5] = sample.core[s];
        out[6] = sample.colour ? sample.colour[s] : -1;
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
      if (heldFrom >= 0 && heldFrom < slots.length) {
        return { from: heldFrom, to: heldFrom, t: 0 };
      }
      const anchor = height * 0.5;
      // The footer carries the closing logo. At the end of the page its slot can never
      // cross the centre anchor, so its own entry into the viewport drives the last flight.
      const last = slots.length - 1;
      if (last > 0) {
        const rect = slots[last].getBoundingClientRect();
        const bottomTop =
          rect.top + window.scrollY - (document.documentElement.scrollHeight - height);
        const span = height - bottomTop;
        if (span > 0 && rect.bottom > 0 && rect.top < height) {
          const raw = Math.min(1, Math.max(0, (height - rect.top) / span));
          const t = raw * raw * (3 - 2 * raw);
          if (still) {
            const held = t < 0.5 ? last - 1 : last;
            return { from: held, to: held, t: 0 };
          }
          return { from: last - 1, to: last, t };
        }
      }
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

    const a = new Float32Array(7);
    const b = new Float32Array(7);

    /**
     * Draws the dots far to near, one fill per layer and tone, so near dots cover far ones.
     * The brand gradient runs across the figure, blue low-left to violet high-right; dots in
     * flight fade a little, so they never compete with the text in front of them.
     */
    const draw = (left: number, top: number, size: number, flight: number) => {
      g.clearRect(0, 0, width, height);
      if (!inkBright || !inkDim || !hues.length) return;
      // Larger figures get larger grains, within limits.
      const grainSize = Math.min(1.6, Math.max(0.8, size / 300));
      const fade = 1 - 0.4 * flight;
      const span = size || 1;
      for (let level = 0; level < LAYERS.length; level++) {
        g.globalAlpha = LAYERS[level] * fade;
        for (let i = 0; i < count; i++) {
          if (layer[i] !== level) continue;
          const brand = tone[i] >= 0.5;
          const r =
            (loose[i] ? 0.6 : brand ? 1.5 : 1.35) * grain[i] * grainSize * scale[i] * scale[i];
          let sprite: HTMLCanvasElement;
          if (hue[i] >= 0) {
            sprite = spriteOf(hue[i]);
          } else if (brand) {
            // The check runs blue at its base to violet at its tip, left to right.
            const u = ((px[i] - left) / span - 0.24) / 0.68;
            sprite = hues[Math.max(0, Math.min(HUES - 1, Math.round(u * (HUES - 1))))];
          } else {
            sprite = lit[i] >= 0.5 ? inkBright : inkDim;
          }
          g.drawImage(sprite, px[i] - r, py[i] - r, r * 2, r * 2);
        }
      }
      g.globalAlpha = 1;
    };

    const tick = () => {
      raf = requestAnimationFrame(tick);
      if (frame % 30 === 0) readColors();
      if (frame % 60 === 0) findSlots();
      frame++;
      // An in-page link lands the reader on another section in a single frame. Snapping the
      // dots there keeps the old figure from dragging a scrambled blob across the new text;
      // ordinary scrolling (a wheel, a drag) moves too little per frame to qualify.
      const jumped = Math.abs(window.scrollY - lastScrollY) > height * 0.6;
      lastScrollY = window.scrollY;
      if (!slots.length) {
        g.clearRect(0, 0, width, height);
        return;
      }
      if (jumped) {
        // The section that landed at the top of the viewport owns the figure. Holding it
        // whole keeps the jump from freezing whatever mid-blend it happened to hit.
        const landingLine = 140;
        let best = -1;
        let bestTop = -Infinity;
        for (let k = 0; k < slots.length; k++) {
          const section = slots[k].closest('section');
          const top = section
            ? section.getBoundingClientRect().top
            : slots[k].getBoundingClientRect().top;
          if (top <= landingLine && top > bestTop) {
            bestTop = top;
            best = k;
          }
        }
        if (best < 0) {
          let bestDistance = Infinity;
          for (let k = 0; k < slots.length; k++) {
            const rect = slots[k].getBoundingClientRect();
            const distance = Math.abs(rect.top + rect.height / 2 - height * 0.5);
            if (distance < bestDistance) {
              bestDistance = distance;
              best = k;
            }
          }
        }
        // The end of the page closes on the footer logo, which has no section of its own.
        if (window.scrollY + height >= document.documentElement.scrollHeight - 2) {
          best = slots.length - 1;
        }
        heldFrom = best;
        heldY = window.scrollY;
      } else if (heldFrom >= 0 && Math.abs(window.scrollY - heldY) > 2) {
        heldFrom = -1;
      }
      time = frame / 60;
      const hasPointer = pointerX > -1e3;
      leanX += ((hasPointer ? (pointerX / width) * 2 - 1 : 0) - leanX) * 0.04;
      leanY += ((hasPointer ? (pointerY / height) * 2 - 1 : 0) - leanY) * 0.04;
      const yaw = still ? 0.1 : Math.sin(time * 0.45) * 0.1 + leanX * 0.14;
      const pitch = still ? -0.05 : Math.sin(time * 0.31) * 0.04 - leanY * 0.08;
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
        lit[i] = a[5] + (b[5] - a[5]) * t;
        hue[i] = t < 0.5 ? a[6] : b[6];
        scale[i] = a[3] + (b[3] - a[3]) * t + 0.35 * flight * lane[i];
        const z = a[4] + (b[4] - a[4]) * t + flight * lane[i];
        layer[i] = Math.max(
          0,
          Math.min(LAYERS.length - 1, Math.floor(((z + 1) / 2) * LAYERS.length)),
        );
        if (!seeded || still || jumped) {
          px[i] = tx;
          py[i] = ty;
          vx[i] = 0;
          vy[i] = 0;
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

    // The pointer only matters while the dots move: under reduced motion they stand still,
    // so the listeners follow the preference, not just its initial value.
    const syncPointerListeners = () => {
      if (still) {
        window.removeEventListener('pointermove', onPointer);
        document.documentElement.removeEventListener('pointerleave', onLeave);
      } else {
        window.addEventListener('pointermove', onPointer, { passive: true });
        document.documentElement.addEventListener('pointerleave', onLeave);
      }
    };
    const onMotionChange = (event: MediaQueryListEvent) => {
      still = event.matches;
      if (still) {
        pointerX = -1e4;
        pointerY = -1e4;
      }
      syncPointerListeners();
    };

    layout();
    readColors();
    window.addEventListener('resize', onResize, { passive: true });
    syncPointerListeners();
    motion.addEventListener('change', onMotionChange);
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onPointer);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      motion.removeEventListener('change', onMotionChange);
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

/** Size, in px, of a grain's sprite before it is scaled down. */
const SPRITE = 24;

/** A small lit sphere: a highlight up-left, the colour, and a shade at the rim. */
function sphere(highlight: string, colour: string, shade: string): HTMLCanvasElement {
  const sprite = document.createElement('canvas');
  sprite.width = SPRITE;
  sprite.height = SPRITE;
  const c = sprite.getContext('2d');
  if (!c) return sprite;
  const r = SPRITE / 2;
  const light = c.createRadialGradient(r * 0.7, r * 0.65, r * 0.1, r, r, r);
  light.addColorStop(0, highlight);
  light.addColorStop(0.5, colour);
  light.addColorStop(1, shade);
  c.fillStyle = light;
  c.beginPath();
  c.arc(r, r, r - 0.5, 0, Math.PI * 2);
  c.fill();
  return sprite;
}

/** Parses `#rrggbb` or `rgb(r, g, b)` into its three channels. */
function channels(colour: string): [number, number, number] {
  const hex = /^#([0-9a-f]{6})$/i.exec(colour.trim());
  if (hex) {
    const n = parseInt(hex[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const parts = colour.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0];
  return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
}

/** Whether a colour is light, by its perceived brightness. */
function isLight(colour: string): boolean {
  const [r, g, b] = channels(colour);
  return r * 0.299 + g * 0.587 + b * 0.114 > 140;
}

/** Mixes two colours, `t` of the way from `from` to `to`, as `#rrggbb`. */
function mix(from: string, to: string, t: number): string {
  const a = channels(from);
  const b = channels(to);
  return (
    '#' +
    a
      .map((v, k) =>
        Math.round(v + (b[k] - v) * t)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
}

/** Clamps a channel to 0–255. */
function clamp255(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}

/** Three channels as `#rrggbb`. */
function hex(r: number, g: number, b: number): string {
  return '#' + [r, g, b].map((v) => clamp255(v).toString(16).padStart(2, '0')).join('');
}

/** Raster size the brand's artwork is sampled at. */
const MARK_RASTER = 200;

/**
 * Samples the brand's artwork: every pixel of the mark becomes a point with its own colour;
 * the transparent ground and any dark shadow or gap are left out. Bright faces are marked
 * as the ridge and the coloured check as brand, which sets their depth.
 */
function sampleImage(image: HTMLImageElement): Sample | null {
  const raster = document.createElement('canvas');
  raster.width = MARK_RASTER;
  raster.height = MARK_RASTER;
  const c = raster.getContext('2d', { willReadFrequently: true });
  if (!c) return null;
  c.drawImage(image, 0, 0, MARK_RASTER, MARK_RASTER);
  let data: Uint8ClampedArray;
  try {
    data = c.getImageData(0, 0, MARK_RASTER, MARK_RASTER).data;
  } catch {
    return null;
  }
  const points: number[] = [];
  const brand: number[] = [];
  const core: number[] = [];
  const colour: number[] = [];
  for (let y = 0; y < MARK_RASTER; y++) {
    for (let x = 0; x < MARK_RASTER; x++) {
      const at = (y * MARK_RASTER + x) * 4;
      const r = data[at];
      const g = data[at + 1];
      const b = data[at + 2];
      if (data[at + 3] < 128) continue;
      const light = r * 0.299 + g * 0.587 + b * 0.114;
      const saturation = Math.max(r, g, b) - Math.min(r, g, b);
      const isBrand = saturation > 60;
      if (!isBrand && light < 120) continue;
      points.push(x / MARK_RASTER, y / MARK_RASTER);
      brand.push(isBrand ? 1 : 0);
      core.push(!isBrand && light > 225 ? 1 : 0);
      colour.push(((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3));
    }
  }
  if (!points.length) return null;
  let seed = 42;
  const n = brand.length;
  for (let i = n - 1; i > 0; i--) {
    seed = (seed * 16807) % 2147483647;
    const j = seed % (i + 1);
    [points[i * 2], points[j * 2]] = [points[j * 2], points[i * 2]];
    [points[i * 2 + 1], points[j * 2 + 1]] = [points[j * 2 + 1], points[i * 2 + 1]];
    [brand[i], brand[j]] = [brand[j], brand[i]];
    [core[i], core[j]] = [core[j], core[i]];
    [colour[i], colour[j]] = [colour[j], colour[i]];
  }
  return {
    points: Float32Array.from(points),
    brand: Uint8Array.from(brand),
    core: Uint8Array.from(core),
    colour: Uint16Array.from(colour),
  };
}
