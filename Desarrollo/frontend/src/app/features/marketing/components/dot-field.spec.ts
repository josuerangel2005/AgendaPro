import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DotField } from './dot-field';

/**
 * The dot field is decoration: it must never reach a screen reader, never take a click
 * from the page above it, and never break the page where the browser cannot draw it
 * (jsdom has neither `matchMedia` nor a 2D canvas).
 */
describe('dot field', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  function fixtureOf(): ComponentFixture<DotField> {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ imports: [DotField] });
    const fixture = TestBed.createComponent(DotField);
    fixture.detectChanges();
    return fixture;
  }

  function render(): HTMLElement {
    return fixtureOf().nativeElement as HTMLElement;
  }

  it('is hidden from assistive technology and lets clicks through', () => {
    const el = render();
    expect(el.getAttribute('aria-hidden')).toBe('true');
    expect(el.classList).toContain('pointer-events-none');
    expect(el.querySelector('canvas')).not.toBeNull();
  });

  it('renders without errors where the browser cannot animate it', () => {
    expect(() => render()).not.toThrow();
  });

  it('follows the reduced-motion preference while the page is open', () => {
    const context = new Proxy(
      {
        createRadialGradient: () => ({ addColorStop: () => undefined }),
        getImageData: () => ({ data: new Uint8ClampedArray(4) }),
      },
      {
        get: (target, property) =>
          property in target ? target[property as keyof typeof target] : () => undefined,
        set: (target, property, value) => {
          (target as Record<string | symbol, unknown>)[property] = value;
          return true;
        },
      },
    ) as unknown as CanvasRenderingContext2D;
    let changed: ((event: MediaQueryListEvent) => void) | null = null;
    const motion = {
      matches: false,
      addEventListener: vi.fn((_: string, listener: (event: MediaQueryListEvent) => void) => {
        changed = listener;
      }),
      removeEventListener: vi.fn(),
    };
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => motion),
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context);
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 0);
    const add = vi.spyOn(window, 'addEventListener');
    const remove = vi.spyOn(window, 'removeEventListener');
    const pointerMoves = () => add.mock.calls.filter(([type]) => type === 'pointermove').length;

    const fixture = fixtureOf();

    expect(pointerMoves()).toBe(1);
    expect(changed).not.toBeNull();

    changed!({ matches: true } as MediaQueryListEvent);
    expect(remove).toHaveBeenCalledWith('pointermove', expect.any(Function));

    changed!({ matches: false } as MediaQueryListEvent);
    expect(pointerMoves()).toBe(2);

    fixture.destroy();
    expect(motion.removeEventListener).toHaveBeenCalledWith('change', expect.any(Function));
  });
});
