import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import {
  LucideArrowRight,
  LucideBuilding2,
  LucideCalendarCheck,
  LucideChartColumn,
  LucideCheck,
  LucideLayoutDashboard,
  LucideMaximize2,
  LucideMessageCircle,
  LucideX,
} from '@lucide/angular';
import { applyTheme, storedTheme } from '../../../shared/browser/theme';
import { ThemeToggle } from '../../../shared/ui/theme-toggle';
import { DotField } from '../components/dot-field';

/** Icon keys the template knows how to draw (Lucide directives are static selectors). */
type LandingIcon = 'calendar' | 'whatsapp' | 'agenda' | 'chart' | 'building';

/**
 * The product's own site (the SaaS, not a clinic). It runs on a host that names no clinic
 * and wears AgendaPro's own brand: a palette tinted with the logo's violet (`.brand-surface`)
 * and the blue-to-violet of its check on the actions and accents. It never borrows the colour
 * of a tenant. It starts dark, like the brand, unless the visitor chose a theme; the switch
 * stays, and leaving the page without choosing gives the app back its light default.
 *
 * It reads as a landing page: a hero with the logo drawn in dots, then one short block per
 * question a clinic owner asks (what it is, is it for me, what it does, what changes, what it
 * costs to start), each a headline with scannable cards instead of paragraphs. Every block
 * keeps an empty place (`data-dot-slot`) where the dots of `app-dot-field` draw its figure.
 * The copy is the one the team validated, split into points. The demonstration is a mail
 * link because the product has no public form yet; when it has one, only `demoHref` changes.
 */
@Component({
  selector: 'app-product-landing-page',
  imports: [
    ThemeToggle,
    DotField,
    LucideArrowRight,
    LucideBuilding2,
    LucideCalendarCheck,
    LucideChartColumn,
    LucideCheck,
    LucideLayoutDashboard,
    LucideMaximize2,
    LucideMessageCircle,
    LucideX,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'brand-surface flex flex-1 flex-col bg-background text-foreground' },
  template: `
    <a
      href="#contenido"
      class="sr-only rounded-sm border border-border bg-background px-3 py-2 focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-20 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      >Saltar al contenido</a
    >

    <app-dot-field />

    <header class="sticky top-0 z-10 border-b border-border bg-background">
      <div
        class="mx-auto flex min-h-16 w-full max-w-[1200px] flex-wrap items-center justify-between gap-x-3 px-5 sm:px-6 lg:flex-nowrap"
      >
        <a
          href="#inicio"
          class="inline-flex items-center gap-2.5 text-lg font-semibold whitespace-nowrap"
        >
          <img
            src="brand/agendapro-logo.svg"
            alt=""
            width="18"
            height="26"
            class="h-[26px] w-auto shrink-0 dark:hidden"
          />
          <img
            src="brand/agendapro-logo-dark.svg"
            alt=""
            width="18"
            height="26"
            class="hidden h-[26px] w-auto shrink-0 dark:block"
          />
          <span>Agenda<span class="text-brand">Pro</span></span>
        </a>
        <nav
          class="order-last -mx-5 flex w-[calc(100%+2.5rem)] items-center gap-x-5 overflow-x-auto px-5 pb-3 whitespace-nowrap sm:-mx-6 sm:w-[calc(100%+3rem)] sm:px-6 lg:order-none lg:mx-0 lg:w-auto lg:gap-x-7 lg:overflow-visible lg:px-0 lg:pb-0 [&_a]:inline-flex [&_a]:min-h-6 [&_a]:items-center [&_a]:text-sm [&_a]:text-muted-foreground [&_a:hover]:text-foreground"
          aria-label="Navegación principal"
        >
          <a href="#que-es">Qué es</a>
          <a href="#para-quien">Para quién</a>
          <a href="#funciones">Funciones</a>
          <a href="#impacto">Impacto</a>
          <a href="#planes">Planes</a>
        </nav>
        <div class="flex items-center gap-1">
          <app-theme-toggle />
          <!-- On phones the hero's own button sits right below, so the header keeps one row. -->
          <span class="hidden sm:block">
            <a [href]="demoHref" [class]="primaryButton">Pedir una demostración</a>
          </span>
        </div>
      </div>
    </header>

    <main id="contenido" class="relative z-[1] flex flex-1 flex-col">
      <!-- Hero: the promise and the two actions; the logo forms in dots beside them. -->
      <section id="inicio" aria-labelledby="hero-title" class="w-full">
        <div
          class="mx-auto grid w-full max-w-[1200px] grid-cols-1 items-center gap-8 px-5 pt-12 pb-10 sm:px-6 lg:grid-cols-[1.15fr_1fr] lg:gap-12 lg:pt-20 lg:pb-16"
        >
          <div>
            <p
              class="mb-5 inline-flex items-center gap-2 rounded-full border border-border px-3 py-1 text-xs font-medium text-muted-foreground"
            >
              <svg lucideCalendarCheck class="size-3.5 text-brand" aria-hidden="true"></svg>
              Software de agenda para clínicas odontológicas
            </p>
            <h1
              id="hero-title"
              class="mb-5 text-4xl leading-[1.08] font-medium tracking-tight text-balance sm:text-5xl lg:text-[2.75rem] xl:text-[3.1rem]"
            >
              La agenda de tu clínica deja de depender de una libreta y un teléfono ocupado
            </h1>
            <p class="mb-8 max-w-[560px] text-lg leading-relaxed text-muted-foreground">
              Tus pacientes reservan solos, con los horarios reales de cada odontólogo, y reciben el
              recordatorio por WhatsApp. Tu equipo ve el día completo en una pantalla.
            </p>
            <div class="flex flex-wrap items-center gap-3">
              <a [href]="demoHref" [class]="primaryButton + ' gap-2'">
                Pedir una demostración
                <svg lucideArrowRight class="size-4" aria-hidden="true"></svg>
              </a>
              <a href="#funciones" [class]="secondaryButton">Ver las funciones</a>
            </div>
            <p class="mt-5 text-sm text-muted-foreground">
              Demostración de 20 minutos · Sin instalar nada · Sin compromiso
            </p>
          </div>

          <div
            data-dot-slot
            data-dot-figure="logo"
            aria-hidden="true"
            class="mx-auto aspect-square w-full max-w-[280px] sm:max-w-[380px] lg:max-w-[500px]"
          ></div>
        </div>

        <div class="mx-auto w-full max-w-[1200px] px-5 pb-4 sm:px-6 lg:pb-6">
          <ul
            role="list"
            aria-label="Resumen de la agenda"
            class="m-0 grid list-none grid-cols-1 divide-y divide-border rounded-xl border border-border bg-background p-0 sm:grid-cols-3 sm:divide-x sm:divide-y-0"
          >
            @for (stat of stats; track stat.value) {
              <li class="px-6 py-5 text-center">
                <span
                  class="mb-1 block text-3xl font-medium tracking-tight text-brand tabular-nums"
                  >{{ stat.value }}</span
                >
                <span class="block text-sm text-muted-foreground">{{ stat.label }}</span>
              </li>
            }
          </ul>
        </div>
      </section>

      <!-- 01 · What it is: three steps, the whole product in one glance. -->
      <section id="que-es" aria-labelledby="que-es-title" [class]="sectionClass">
        <div [class]="containerClass">
          <div [class]="headingRowClass">
            <div [class]="headingTextClass">
              <p [class]="eyebrowClass">Qué es AgendaPro</p>
              <h2 id="que-es-title" [class]="h2Class">
                Una agenda en línea, hecha para el día a día de la clínica
              </h2>
              <p [class]="leadClass">
                Cada clínica tiene su sitio de reservas, su panel para el equipo y sus recordatorios
                automáticos. No instala nada: entra desde el navegador.
              </p>
            </div>
            <div
              data-dot-slot
              data-dot-figure="calendar"
              aria-hidden="true"
              [class]="slotClass"
            ></div>
          </div>

          <ol role="list" class="m-0 grid list-none gap-4 p-0 md:grid-cols-3">
            @for (step of steps; track step.title; let i = $index) {
              <li class="flex flex-col gap-3 rounded-xl border border-border bg-card p-6">
                <div class="flex items-center gap-3">
                  <span
                    class="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-linear-to-br from-brand-from to-brand-to text-sm font-medium text-white tabular-nums"
                    aria-hidden="true"
                    >{{ i + 1 }}</span
                  >
                  <h3 class="m-0 text-lg font-medium">{{ step.title }}</h3>
                </div>
                <p class="m-0 text-sm leading-relaxed text-muted-foreground">{{ step.body }}</p>
              </li>
            }
          </ol>
          <p class="mt-6 max-w-[640px] text-sm text-muted-foreground">
            Cada clínica ve solo lo suyo, con su nombre, su logo y su color. La plataforma se
            actualiza sola, sin que nadie tenga que bajar una versión.
          </p>
        </div>
      </section>

      <!-- 02 · Who it is for: a yes list and a no list, so the reader places itself fast. -->
      <section
        id="para-quien"
        aria-labelledby="para-quien-title"
        [class]="sectionClass + ' border-y border-border'"
      >
        <div [class]="containerClass">
          <div [class]="headingRowClass">
            <div [class]="headingTextClass">
              <p [class]="eyebrowClass">Para quién es</p>
              <h2 id="para-quien-title" [class]="h2Class">
                Para clínicas que coordinan citas por WhatsApp y teléfono
              </h2>
            </div>
            <div data-dot-slot data-dot-figure="check" aria-hidden="true" [class]="slotClass"></div>
          </div>

          <div class="grid gap-4 md:grid-cols-2">
            <div class="rounded-xl border border-brand bg-background p-6 sm:p-8">
              <h3 class="mb-5 text-lg font-medium">Es para tu clínica si…</h3>
              <ul role="list" class="m-0 flex list-none flex-col gap-4 p-0">
                @for (item of fitsYes; track item) {
                  <li class="flex gap-3">
                    <svg
                      lucideCheck
                      class="mt-0.5 size-5 shrink-0 text-brand"
                      aria-hidden="true"
                    ></svg>
                    <span>{{ item }}</span>
                  </li>
                }
              </ul>
            </div>
            <div class="rounded-xl border border-border bg-background p-6 sm:p-8">
              <h3 class="mb-5 text-lg font-medium text-muted-foreground">No está pensado para…</h3>
              <ul role="list" class="m-0 flex list-none flex-col gap-4 p-0 text-muted-foreground">
                @for (item of fitsNo; track item) {
                  <li class="flex gap-3">
                    <svg lucideX class="mt-0.5 size-5 shrink-0" aria-hidden="true"></svg>
                    <span>{{ item }}</span>
                  </li>
                }
              </ul>
            </div>
          </div>
        </div>
      </section>

      <!-- 03 · Features: one card each, then the product in use. -->
      <section id="funciones" aria-labelledby="funciones-title" [class]="sectionClass">
        <div [class]="containerClass">
          <div [class]="headingRowClass">
            <div [class]="headingTextClass">
              <p [class]="eyebrowClass">Qué incluye</p>
              <h2 id="funciones-title" [class]="h2Class">
                Las funciones para organizar las citas y el trabajo diario
              </h2>
            </div>
            <div data-dot-slot data-dot-figure="panel" aria-hidden="true" [class]="slotClass"></div>
          </div>

          <ul role="list" class="m-0 grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-6">
            @for (feature of features; track feature.name; let i = $index) {
              <li
                class="flex flex-col gap-3 rounded-xl border border-border bg-background p-6"
                [class]="i < 3 ? 'lg:col-span-2' : 'lg:col-span-3'"
              >
                <span
                  class="inline-flex size-10 items-center justify-center rounded-lg bg-brand/10 text-brand"
                  aria-hidden="true"
                >
                  @switch (feature.icon) {
                    @case ('calendar') {
                      <svg lucideCalendarCheck class="size-5"></svg>
                    }
                    @case ('whatsapp') {
                      <svg lucideMessageCircle class="size-5"></svg>
                    }
                    @case ('agenda') {
                      <svg lucideLayoutDashboard class="size-5"></svg>
                    }
                    @case ('chart') {
                      <svg lucideChartColumn class="size-5"></svg>
                    }
                    @case ('building') {
                      <svg lucideBuilding2 class="size-5"></svg>
                    }
                  }
                </span>
                <h3 class="m-0 text-lg font-medium">{{ feature.name }}</h3>
                <p class="m-0 text-sm leading-relaxed text-muted-foreground">{{ feature.body }}</p>
              </li>
            }
          </ul>

          <!-- One screenshot at a time, as wide as the page, so its text can be read. -->
          <div class="mt-12 min-w-0">
            <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div
                role="group"
                aria-label="Capturas del producto"
                class="inline-flex flex-wrap gap-1 rounded-lg border border-border bg-card p-1"
              >
                @for (screenshot of screenshots; track screenshot.src; let i = $index) {
                  <button
                    type="button"
                    data-screenshot-choice
                    [attr.aria-pressed]="shown() === i"
                    (click)="shown.set(i)"
                    class="min-h-10 rounded-md px-4 text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none aria-pressed:bg-linear-to-r aria-pressed:from-brand-from aria-pressed:to-brand-to aria-pressed:text-white"
                  >
                    {{ screenshot.label }}
                  </button>
                }
              </div>
              <button
                type="button"
                data-screenshot-zoom
                (click)="openZoom()"
                [class]="secondaryButton + ' gap-2'"
              >
                <svg lucideMaximize2 class="size-4" aria-hidden="true"></svg>
                Ver en grande
              </button>
            </div>
            @for (screenshot of screenshots; track screenshot.src; let i = $index) {
              <figure data-screenshot [hidden]="shown() !== i" class="m-0 min-w-0">
                <button
                  type="button"
                  (click)="openZoom()"
                  [attr.aria-label]="'Ver en grande: ' + screenshot.label"
                  class="block max-h-[680px] w-full cursor-zoom-in overflow-hidden rounded-xl border border-border bg-card p-0 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <img
                    [src]="screenshot.src"
                    [alt]="screenshot.alt"
                    [width]="screenshot.width"
                    [height]="screenshot.height"
                    loading="lazy"
                    class="block h-auto w-full"
                  />
                </button>
                <figcaption class="mt-3 text-sm text-muted-foreground">
                  {{ screenshot.caption }}
                </figcaption>
              </figure>
            }
          </div>
        </div>
      </section>

      <!-- 04 · Impact: today against with AgendaPro, point by point. -->
      <section
        id="impacto"
        aria-labelledby="impacto-title"
        [class]="sectionClass + ' border-y border-border'"
      >
        <div [class]="containerClass">
          <div [class]="headingRowClass">
            <div [class]="headingTextClass">
              <p [class]="eyebrowClass">Qué cambia en el negocio</p>
              <h2 id="impacto-title" [class]="h2Class">
                Menos coordinación por teléfono, más claridad en cada horario
              </h2>
            </div>
            <div
              data-dot-slot
              data-dot-figure="growth"
              aria-hidden="true"
              [class]="slotClass"
            ></div>
          </div>

          <div class="grid gap-4 md:grid-cols-2">
            <div class="rounded-xl border border-border bg-background p-6 sm:p-8">
              <h3 class="mb-5 text-lg font-medium text-muted-foreground">Hoy</h3>
              <ul role="list" class="m-0 flex list-none flex-col gap-4 p-0 text-muted-foreground">
                @for (item of impactBefore; track item) {
                  <li class="flex gap-3">
                    <svg lucideX class="mt-0.5 size-5 shrink-0" aria-hidden="true"></svg>
                    <span>{{ item }}</span>
                  </li>
                }
              </ul>
            </div>
            <div class="rounded-xl border border-brand bg-background p-6 sm:p-8">
              <h3 class="mb-5 text-lg font-medium">Con AgendaPro</h3>
              <ul role="list" class="m-0 flex list-none flex-col gap-4 p-0">
                @for (item of impactAfter; track item) {
                  <li class="flex gap-3">
                    <svg
                      lucideCheck
                      class="mt-0.5 size-5 shrink-0 text-brand"
                      aria-hidden="true"
                    ></svg>
                    <span>{{ item }}</span>
                  </li>
                }
              </ul>
            </div>
          </div>
        </div>
      </section>

      <!-- Plans: same features for everyone, chosen by team size; no prices on the page. -->
      <section id="planes" aria-labelledby="plans-title" [class]="sectionClass">
        <div [class]="containerClass">
          <div [class]="headingRowClass">
            <div [class]="headingTextClass">
              <p [class]="eyebrowClass">Elige tu plan</p>
              <h2 id="plans-title" [class]="h2Class">Planes</h2>
              <p [class]="leadClass">
                Las mismas funciones para todos los equipos. Elige según cuántos odontólogos
                atienden.
              </p>
            </div>
            <div data-dot-slot data-dot-figure="plans" aria-hidden="true" [class]="slotClass"></div>
          </div>

          <ul role="list" class="m-0 grid list-none gap-4 p-0 md:grid-cols-3">
            @for (plan of plans; track plan.name) {
              <li
                class="flex min-w-0 flex-col gap-5 rounded-xl border border-border bg-background p-6 sm:p-8"
              >
                <div>
                  <h3 class="mb-1 text-2xl font-medium tracking-tight">{{ plan.name }}</h3>
                  <p class="m-0 text-sm text-muted-foreground">{{ plan.size }}</p>
                </div>
                <p class="m-0 flex-1 border-t border-border pt-5 text-sm leading-relaxed">
                  Sitio de reservas y todas las funciones incluidas.
                </p>
                <a [href]="plan.demoHref" [class]="secondaryButton + ' w-full'"
                  >Solicitar demostración</a
                >
              </li>
            }
          </ul>

          <div class="mt-6 rounded-xl bg-card p-6 sm:p-8">
            <h3 class="mb-5 text-base font-medium">Todos los planes incluyen</h3>
            <div class="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
              @for (item of included; track item) {
                <p class="m-0 flex gap-2.5">
                  <svg
                    lucideCheck
                    class="mt-0.5 size-4 shrink-0 text-brand"
                    aria-hidden="true"
                  ></svg>
                  <span>{{ item }}</span>
                </p>
              }
            </div>
          </div>
          <p class="mt-4 text-sm text-muted-foreground">
            Meta cobra los mensajes de WhatsApp directamente a la cuenta de WhatsApp Business de la
            clínica.
          </p>
        </div>
      </section>

      <!-- Closing call to action: a see-through card tinted with the brand, so the chat bubble forms in it. -->
      <section
        id="demostracion"
        aria-labelledby="demo-title"
        class="mx-auto w-full max-w-[1200px] px-5 pb-16 sm:px-6 sm:pb-24"
      >
        <div
          class="grid items-center gap-8 rounded-2xl border border-brand/40 bg-linear-to-br from-brand-from/10 to-brand-to/10 p-8 sm:p-14 lg:grid-cols-[1fr_auto_auto] lg:gap-12"
        >
          <div>
            <h2
              id="demo-title"
              class="mb-4 max-w-[640px] text-3xl leading-[1.14] font-medium tracking-tight text-balance sm:text-4xl"
            >
              Veámoslo con los horarios de tu clínica
            </h2>
            <p class="m-0 max-w-[560px] text-muted-foreground">
              Una demostración de 20 minutos con los procedimientos y los odontólogos de tu sede.
              Sin instalar nada y sin compromiso.
            </p>
          </div>
          <div
            data-dot-slot
            data-dot-figure="chat"
            aria-hidden="true"
            class="hidden size-44 lg:block"
          ></div>
          <a [href]="demoHref" [class]="primaryButton + ' min-h-12 gap-2 justify-self-start px-6'">
            Pedir una demostración
            <svg lucideArrowRight class="size-4" aria-hidden="true"></svg>
          </a>
        </div>
      </section>
    </main>

    <!-- The shown screenshot at its full size; Escape or a click outside closes it. -->
    <dialog
      #zoom
      aria-label="Captura del producto en grande"
      (click)="closeOnBackdrop($event)"
      class="m-auto max-h-[92vh] w-[min(1280px,94vw)] max-w-none overflow-auto rounded-xl border border-border bg-background p-0 text-foreground backdrop:bg-black/75"
    >
      <button
        type="button"
        aria-label="Cerrar imagen"
        (click)="closeZoom()"
        class="sticky top-3 float-right mr-3 flex size-11 items-center justify-center rounded-full border border-border bg-background text-foreground hover:border-brand focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <svg lucideX class="size-5" aria-hidden="true"></svg>
      </button>
      <img
        [src]="screenshots[shown()].src"
        [alt]="screenshots[shown()].alt"
        [width]="screenshots[shown()].width"
        [height]="screenshots[shown()].height"
        loading="lazy"
        class="block h-auto w-full"
      />
    </dialog>

    <footer class="relative z-[1] border-t border-border bg-background">
      <div
        class="mx-auto flex w-full max-w-[1200px] flex-col gap-2 px-5 py-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:px-6"
      >
        <p class="m-0">AgendaPro · software de agenda para clínicas odontológicas</p>
        <p class="m-0">Datos de ejemplo ficticios</p>
      </div>
    </footer>
  `,
})
export class ProductLandingPage {
  private readonly zoom = viewChild.required<ElementRef<HTMLDialogElement>>('zoom');
  /** The screenshot on show, by index. */
  protected readonly shown = signal(0);

  constructor() {
    // Before the header's switch reads the painted theme, so the switch starts in step.
    if (storedTheme() === null) applyTheme('dark');
    inject(DestroyRef).onDestroy(() => {
      if (storedTheme() === null) applyTheme('light');
    });
  }

  protected openZoom(): void {
    const dialog = this.zoom().nativeElement;
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
  }

  protected closeZoom(): void {
    const dialog = this.zoom().nativeElement;
    if (typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
  }

  /** A click on the dialog itself, not on its image or button, lands on the backdrop. */
  protected closeOnBackdrop(event: MouseEvent): void {
    if (event.target === this.zoom().nativeElement) this.closeZoom();
  }

  /** No public form yet: the demonstration is a mail to the product's own address. */
  protected readonly demoHref = 'mailto:hola@agendapro.co?subject=Demostraci%C3%B3n%20AgendaPro';

  // Shared class lists, so every section and button keeps the same rhythm.
  private readonly buttonBase =
    'inline-flex min-h-11 items-center justify-center rounded-sm border px-5 py-2.5 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background';
  /** The logo's check, blue to violet: white text measures at least 4.59:1 on it. */
  protected readonly primaryButton = `${this.buttonBase} border-transparent bg-linear-to-r from-brand-from to-brand-to text-white hover:opacity-90`;
  protected readonly secondaryButton = `${this.buttonBase} border-border hover:border-brand hover:text-brand`;
  protected readonly sectionClass = 'w-full scroll-mt-28 py-16 sm:py-24 lg:scroll-mt-16';
  protected readonly containerClass = 'mx-auto w-full max-w-[1200px] px-5 sm:px-6';
  /** Heading on the left, the empty place where the dots draw the figure on the right. */
  protected readonly headingRowClass =
    'mb-10 grid grid-cols-1 items-center gap-6 sm:mb-12 lg:grid-cols-[1fr_auto] lg:gap-16';
  protected readonly headingTextClass = 'max-w-[700px]';
  protected readonly slotClass = 'order-first mx-auto size-36 sm:size-44 lg:order-none lg:size-60';
  protected readonly eyebrowClass =
    'mb-3 text-xs font-medium tracking-[0.12em] text-brand uppercase';
  protected readonly h2Class =
    'm-0 text-3xl leading-[1.14] font-medium tracking-tight text-balance sm:text-4xl';
  protected readonly leadClass = 'mt-4 mb-0 max-w-[620px] text-muted-foreground';

  protected readonly plans = [
    { name: 'Consultorio', size: '1 odontólogo' },
    { name: 'Clínica', size: '2 a 5 odontólogos' },
    { name: 'Clínica plus', size: '6 o más odontólogos' },
  ].map((plan) => ({
    ...plan,
    demoHref: this.demoHref + encodeURIComponent(' — ' + plan.name),
  }));

  protected readonly included = [
    'Sitio de reservas con nombre, logo, colores y dominio propio',
    'Panel del equipo y agenda sin cruces',
    'Confirmaciones y recordatorios por WhatsApp desde el número de la clínica',
    'Verificación del teléfono del paciente',
    'Reportes en PDF',
    'Perfiles públicos del equipo',
  ];

  protected readonly screenshots = [
    {
      src: '/marketing/booking-site.webp',
      label: 'Sitio de reservas',
      alt: 'Inicio del sitio de reservas con acceso para agendar una cita',
      caption: 'Un sitio de reservas con la identidad de tu consultorio.',
      width: 1280,
      height: 800,
    },
    {
      src: '/marketing/appointment-slots.webp',
      label: 'Elegir horario',
      alt: 'Selección de procedimiento, odontólogo, fecha y hora de la cita',
      caption: 'Cada paciente elige un horario disponible.',
      width: 1280,
      height: 1400,
    },
    {
      src: '/marketing/staff-agenda.webp',
      label: 'Agenda del equipo',
      alt: 'Agenda del equipo con el calendario de citas del día',
      caption: 'El equipo consulta las citas desde su panel.',
      width: 1280,
      height: 739,
    },
  ];

  protected readonly stats = [
    { value: '2 min', label: 'toma reservar una cita en el sitio de la clínica' },
    { value: '1 sola', label: 'agenda para todos los odontólogos, sin cruces de horario' },
    { value: '24/7', label: 'el sitio reserva aunque la clínica esté cerrada' },
  ];

  protected readonly steps = [
    {
      title: 'El paciente reserva',
      body: 'Elige procedimiento, odontólogo y hora en el sitio de la clínica, sin llamar y sin crear cuenta.',
    },
    {
      title: 'WhatsApp le recuerda',
      body: 'Recibe el recordatorio el día anterior y el mismo día, con un enlace para confirmar o cambiar la cita.',
    },
    {
      title: 'Tu equipo ve el día',
      body: 'Las citas de todos los odontólogos en una sola pantalla, sin cruces de horario.',
    },
  ];

  protected readonly fitsYes = [
    'Es una clínica odontológica de una a tres sedes.',
    'Hoy agenda por WhatsApp y por teléfono.',
    'Pierde citas porque dos personas contestan a la vez y dan la misma hora.',
  ];

  protected readonly fitsNo = [
    'Hospitales.',
    'Consultorios que solo atienden por orden de llegada.',
    'Quien prefiere que el paciente siempre hable con alguien antes de reservar.',
  ];

  protected readonly features: readonly {
    readonly name: string;
    readonly body: string;
    readonly icon: LandingIcon;
  }[] = [
    {
      name: 'Reserva pública',
      body: 'El paciente elige procedimiento, odontólogo y hora en el sitio de la clínica, sin crear cuenta.',
      icon: 'calendar',
    },
    {
      name: 'Recordatorios por WhatsApp',
      body: 'Sale el mensaje el día anterior y el mismo día, con el enlace para confirmar o cambiar la cita.',
      icon: 'whatsapp',
    },
    {
      name: 'Agenda por odontólogo',
      body: 'Turnos, descansos y bloqueos por fecha. El sistema no ofrece una hora que ya está ocupada.',
      icon: 'agenda',
    },
    {
      name: 'Reportes de ocupación',
      body: 'Cuántas citas hubo, cuántas se cumplieron y cuáles canceló el paciente.',
      icon: 'chart',
    },
    {
      name: 'Varias clínicas',
      body: 'Una misma cuenta administra las sedes que tenga, cada una con su identidad y sus horarios.',
      icon: 'building',
    },
  ];

  protected readonly impactBefore = [
    'El teléfono es la única entrada y las citas esperan a que alguien conteste.',
    'Se reagenda por llamada y quedan huecos en la agenda del odontólogo.',
    'El paciente que no puede asistir no avisa y la hora se pierde.',
  ];

  protected readonly impactAfter = [
    'Las citas entran solas mientras la auxiliar atiende en recepción.',
    'Menos llamadas, menos reagendamientos y menos huecos en la agenda.',
    'El paciente avisa desde su enlace y la hora se libera para otro.',
  ];
}
