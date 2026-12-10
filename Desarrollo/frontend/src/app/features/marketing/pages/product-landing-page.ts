import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import {
  LucideArrowRight,
  LucideBarChart3,
  LucideBuilding2,
  LucideCalendarPlus,
  LucideCalendarRange,
  LucideCheck,
  LucideGlobe,
  LucideMessageCircle,
  LucideMonitor,
  LucideMoon,
  LucideSun,
  LucideTimer,
  LucideX,
} from '@lucide/angular';
import { DotField } from '../components/dot-field';

/** The product surface's two looks; light is the default. */
type LandingTheme = 'light' | 'dark';

/** Social networks the footer can draw without a brand-icon dependency. */
type SocialIcon = 'instagram' | 'facebook' | 'linkedin';

/** Namespaced so the clinic app's own theme storage, if one exists, is never touched. */
const THEME_STORAGE = 'agendapro.product.theme';

/** Missing or unreadable storage falls back to the default surface, not to an error. */
function readStoredTheme(): LandingTheme {
  try {
    return localStorage.getItem(THEME_STORAGE) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

function storeTheme(theme: LandingTheme): void {
  try {
    localStorage.setItem(THEME_STORAGE, theme);
  } catch {
    // Storage disabled: the choice still holds for this visit.
  }
}

/**
 * The product's own site (the SaaS, not a clinic). It runs on a host that names no clinic
 * and wears AgendaPro's own brand on its own surface (`.brand-surface`), light by default
 * with the logo's violet on the actions; a header switch turns it dark. It never touches
 * the theme of the rest of the app, and it never borrows the colour of a tenant.
 *
 * It reads as a landing page: a hero with the logo drawn in dots, then one short block per
 * question a clinic owner asks (what it is, is it for me, what it does, what changes, what it
 * costs to start), each a headline followed by a point or a short list instead of cards.
 * Every block keeps an empty place (`data-dot-slot`) where the dots of `app-dot-field` draw
 * its figure. The copy is the one the team validated, split into points. The demonstration
 * is a mail link because the product has no public form yet; when it has one, only
 * `demoHref` changes.
 */
@Component({
  selector: 'app-product-landing-page',
  imports: [
    DotField,
    LucideArrowRight,
    LucideBarChart3,
    LucideBuilding2,
    LucideCalendarPlus,
    LucideCalendarRange,
    LucideCheck,
    LucideGlobe,
    LucideMessageCircle,
    LucideMonitor,
    LucideMoon,
    LucideSun,
    LucideTimer,
    LucideX,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'brand-surface isolate flex flex-1 flex-col bg-background text-foreground',
    '[attr.data-theme]': 'theme()',
  },
  template: `
    <a
      href="#contenido"
      class="sr-only rounded-sm border border-border bg-background px-3 py-2 focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-20 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      >Saltar al contenido</a
    >

    <app-dot-field />

    <header class="sticky top-0 z-20 bg-background">
      <div
        class="mx-auto flex min-h-16 w-full max-w-[1200px] flex-wrap items-center justify-between gap-x-3 px-5 sm:px-6 lg:flex-nowrap"
      >
        <a
          href="#inicio"
          class="inline-flex items-center gap-2.5 text-xl font-semibold whitespace-nowrap"
        >
          <img
            src="brand/agendapro-mark.png"
            alt=""
            width="36"
            height="36"
            class="size-9 shrink-0 brand-mark"
          />
          <span class="brand-wordmark">Agenda<span class="text-brand">Pro</span></span>
        </a>
        <nav
          class="order-last -mx-5 flex w-[calc(100%+2.5rem)] flex-wrap items-center gap-x-5 gap-y-1 px-5 pb-3 whitespace-nowrap sm:-mx-6 sm:w-[calc(100%+3rem)] sm:px-6 lg:order-none lg:mx-0 lg:w-auto lg:flex-nowrap lg:gap-x-7 lg:gap-y-0 lg:px-0 lg:pb-0 [&_a]:inline-flex [&_a]:min-h-11 [&_a]:items-center [&_a]:text-sm [&_a]:text-muted-foreground [&_a:hover]:text-foreground"
          aria-label="Navegación principal"
        >
          <a href="#que-es">Qué es</a>
          <a href="#para-quien">Para quién</a>
          <a href="#funciones">Funciones</a>
          <a href="#impacto">Impacto</a>
          <a href="#planes">Planes</a>
        </nav>
        <div class="flex items-center gap-1">
          <button
            type="button"
            data-theme-toggle
            (click)="toggleTheme()"
            [attr.aria-label]="theme() === 'light' ? 'Activar tema oscuro' : 'Activar tema claro'"
            [attr.aria-pressed]="theme() === 'dark'"
            class="inline-flex size-11 items-center justify-center rounded-sm text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none"
          >
            @if (theme() === 'light') {
              <svg lucideMoon class="size-5" aria-hidden="true"></svg>
            } @else {
              <svg lucideSun class="size-5" aria-hidden="true"></svg>
            }
          </button>
          <!-- On phones the hero's own button sits right below, so the header keeps one row. -->
          <span class="hidden sm:block">
            <a href="/registro" [class]="secondaryButton">Registrar mi clínica</a>
          </span>
          <span class="hidden sm:block">
            <a [href]="demoHref" [class]="primaryButton">Pedir una demostración</a>
          </span>
        </div>
      </div>
    </header>

    <main id="contenido" class="flex flex-1 flex-col">
      <!-- Hero: the promise and the two actions; the logo forms in dots beside them. -->
      <section id="inicio" aria-labelledby="hero-title" class="w-full">
        <div
          class="relative z-10 mx-auto grid w-full max-w-[1200px] grid-cols-1 items-center gap-8 px-5 pt-12 pb-10 sm:px-6 lg:grid-cols-[1.15fr_1fr] lg:gap-12 lg:pt-20 lg:pb-16"
        >
          <div>
            <p class="mb-6 text-sm text-muted-foreground">
              Software de agenda para clínicas odontológicas
            </p>
            <h1
              id="hero-title"
              class="mb-6 text-[2rem] leading-[1.05] font-medium tracking-tight text-balance sm:text-[3rem] lg:text-[3.25rem]"
            >
              Gestiona tu clínica sin llamadas ni cruces.
            </h1>
            <p class="mb-8 max-w-[560px] text-base leading-relaxed text-foreground">
              Administra tus citas, organiza tus horarios y facilita las reservas de tus clientes
              desde un solo lugar. Optimiza tu tiempo, simplifica tus tareas y mantén tu negocio
              siempre organizado.
            </p>
            <div class="flex flex-wrap items-center gap-3">
              <a [href]="demoHref" [class]="primaryButton + ' gap-2'">
                Pedir una demostración
                <svg lucideArrowRight class="size-4" aria-hidden="true"></svg>
              </a>
              <a href="/registro" [class]="secondaryButton">Registrar mi clínica</a>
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

        <div class="relative z-10 mx-auto w-full max-w-[1200px] px-5 pb-4 sm:px-6 lg:pb-6">
          <ul
            role="list"
            aria-label="Resumen de la agenda"
            class="m-0 grid list-none grid-cols-1 gap-8 rounded-xl bg-card p-8 sm:grid-cols-3 sm:p-10"
          >
            @for (stat of stats; track stat.value) {
              <li class="px-2 text-center">
                <span class="mb-2 flex items-center justify-center gap-2">
                  @switch (stat.icon) {
                    @case ('timer') {
                      <svg
                        data-stat-icon
                        lucideTimer
                        class="size-5 shrink-0 text-brand"
                        aria-hidden="true"
                      ></svg>
                    }
                    @case ('calendar') {
                      <svg
                        data-stat-icon
                        lucideCalendarRange
                        class="size-5 shrink-0 text-brand"
                        aria-hidden="true"
                      ></svg>
                    }
                    @case ('globe') {
                      <svg
                        data-stat-icon
                        lucideGlobe
                        class="size-5 shrink-0 text-brand"
                        aria-hidden="true"
                      ></svg>
                    }
                  }
                  <span class="text-[2rem] font-medium tracking-tight text-foreground tabular-nums">{{
                    stat.value
                  }}</span>
                </span>
                <span class="block text-sm text-muted-foreground">{{ stat.label }}</span>
              </li>
            }
          </ul>
        </div>
      </section>

      <!-- 01 · What it is: three steps, the whole product in one glance. -->
      <section id="que-es" aria-labelledby="que-es-title" [class]="sectionClass + ' bg-card'">
        <div [class]="containerClass">
          <div [class]="headingRowClass">
            <div [class]="headingTextClass">
              <h2 id="que-es-title" [class]="h2Class">
                Una agenda en línea para la clínica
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

          <ol role="list" class="m-0 grid list-none gap-8 p-0 md:grid-cols-3 md:gap-8">
            @for (step of steps; track step.title) {
              <li class="flex flex-col gap-2">
                <h3 class="m-0 flex items-center gap-2.5 text-xl font-medium">
                  @switch (step.icon) {
                    @case ('calendar-plus') {
                      <svg
                        data-step-icon
                        lucideCalendarPlus
                        class="size-5 shrink-0 text-brand"
                        aria-hidden="true"
                      ></svg>
                    }
                    @case ('message') {
                      <svg
                        data-step-icon
                        lucideMessageCircle
                        class="size-5 shrink-0 text-brand"
                        aria-hidden="true"
                      ></svg>
                    }
                    @case ('monitor') {
                      <svg
                        data-step-icon
                        lucideMonitor
                        class="size-5 shrink-0 text-brand"
                        aria-hidden="true"
                      ></svg>
                    }
                  }
                  {{ step.title }}
                </h3>
                <p class="m-0 text-base leading-relaxed text-foreground">{{ step.body }}</p>
              </li>
            }
          </ol>
          <p class="mt-6 mb-0 max-w-[640px] text-sm text-muted-foreground">
            Cada clínica ve solo lo suyo, con su nombre, su logo y su color. La plataforma se
            actualiza sola, sin que nadie tenga que bajar una versión.
          </p>
        </div>
      </section>

      <!-- 02 · Who it is for: a yes list and a no list, so the reader places itself fast. -->
      <section
        id="para-quien"
        aria-labelledby="para-quien-title"
        [class]="sectionClass"
      >
        <div [class]="containerClass">
          <div [class]="headingRowFlipClass">
            <div [class]="headingTextLeadClass">
              <h2 id="para-quien-title" [class]="h2Class">
                Para clínicas que coordinan citas
              </h2>
            </div>
            <div
              data-dot-slot
              data-dot-figure="check"
              aria-hidden="true"
              [class]="slotLeadClass"
            ></div>
          </div>

          <div class="grid gap-4 md:grid-cols-2 lg:gap-6">
            <div data-fit-panel="yes" class="rounded-xl bg-brand/10 p-6 sm:p-8">
              <h3 class="mb-5 text-xl font-medium text-brand">Es para tu clínica si…</h3>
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
            <div data-fit-panel="no" class="rounded-xl bg-card p-6 sm:p-8">
              <h3 class="mb-5 text-xl font-medium text-muted-foreground">No está pensado para…</h3>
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
      <section id="funciones" aria-labelledby="funciones-title" [class]="sectionClass + ' bg-card'">
        <div [class]="containerClass">
          <div [class]="headingRowClass">
            <div [class]="headingTextClass">
              <h2 id="funciones-title" [class]="h2Class">
                Las funciones para organizar el día
              </h2>
            </div>
            <div data-dot-slot data-dot-figure="panel" aria-hidden="true" [class]="slotClass"></div>
          </div>

          <ul role="list" class="m-0 grid list-none gap-6 p-0 sm:grid-cols-2 sm:gap-x-10">
            @for (feature of features; track feature.name) {
              <li class="flex flex-col gap-2">
                <h3 class="m-0 flex items-center gap-2.5 text-xl font-medium">
                  @switch (feature.icon) {
                    @case ('calendar-plus') {
                      <svg
                        data-feature-icon
                        lucideCalendarPlus
                        class="size-5 shrink-0 text-brand"
                        aria-hidden="true"
                      ></svg>
                    }
                    @case ('message') {
                      <svg
                        data-feature-icon
                        lucideMessageCircle
                        class="size-5 shrink-0 text-brand"
                        aria-hidden="true"
                      ></svg>
                    }
                    @case ('calendar') {
                      <svg
                        data-feature-icon
                        lucideCalendarRange
                        class="size-5 shrink-0 text-brand"
                        aria-hidden="true"
                      ></svg>
                    }
                    @case ('chart') {
                      <svg
                        data-feature-icon
                        lucideBarChart3
                        class="size-5 shrink-0 text-brand"
                        aria-hidden="true"
                      ></svg>
                    }
                    @case ('building') {
                      <svg
                        data-feature-icon
                        lucideBuilding2
                        class="size-5 shrink-0 text-brand"
                        aria-hidden="true"
                      ></svg>
                    }
                  }
                  {{ feature.name }}
                </h3>
                <p class="m-0 text-base leading-relaxed text-foreground">{{ feature.body }}</p>
              </li>
            }
          </ul>

          <!-- The product in use: four shots, one ratio, so every screen is seen at once. -->
          <div class="mt-10 grid gap-4 sm:grid-cols-2">
            @for (screenshot of screenshots; track screenshot.src; let i = $index) {
              <figure data-screenshot class="m-0 min-w-0">
                <button
                  type="button"
                  data-screenshot-open
                  (click)="openZoom(i)"
                  [attr.aria-label]="'Ver en grande: ' + screenshot.label"
                  class="block w-full cursor-zoom-in overflow-hidden rounded-xl bg-card p-0 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <img
                    [src]="screenshot.src"
                    [alt]="screenshot.alt"
                    [width]="screenshot.width"
                    [height]="screenshot.height"
                    loading="lazy"
                    class="block aspect-[4/3] w-full object-cover object-left-top"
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
        [class]="sectionClass"
      >
        <div [class]="containerClass">
          <div [class]="headingRowFlipClass">
            <div [class]="headingTextLeadClass">
              <h2 id="impacto-title" [class]="h2Class">
                Menos coordinación por teléfono
              </h2>
            </div>
            <div
              data-dot-slot
              data-dot-figure="growth"
              aria-hidden="true"
              [class]="slotLeadClass"
            ></div>
          </div>

          <div class="grid gap-8 md:grid-cols-2 lg:gap-12">
            <div>
              <h3 class="mb-5 text-xl font-medium text-muted-foreground">Hoy</h3>
              <ul role="list" class="m-0 flex list-none flex-col gap-4 p-0 text-muted-foreground">
                @for (item of impactBefore; track item) {
                  <li class="flex gap-3">
                    <svg lucideX class="mt-0.5 size-5 shrink-0" aria-hidden="true"></svg>
                    <span>{{ item }}</span>
                  </li>
                }
              </ul>
            </div>
            <div>
              <h3 class="mb-5 text-xl font-medium">Con AgendaPro</h3>
              <ul role="list" class="m-0 flex list-none flex-col gap-4 p-0">
                @for (item of impactAfter; track item) {
                  <li class="flex gap-3">
                    <svg
                      lucideCheck
                      class="mt-0.5 size-5 shrink-0 text-foreground"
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
      <section id="planes" aria-labelledby="plans-title" [class]="sectionClass + ' bg-card'">
        <div [class]="containerClass">
          <div [class]="headingRowClass">
            <div [class]="headingTextClass">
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
                [class]="
                  'flex min-w-0 flex-col gap-4 rounded-xl p-6 sm:p-8 ' +
                  (plan.featured ? 'bg-brand text-background' : 'bg-background')
                "
              >
                <div>
                  <h3 class="mb-1 text-xl font-medium tracking-tight">{{ plan.name }}</h3>
                  <p
                    [class]="
                      'm-0 text-sm ' +
                      (plan.featured ? 'text-background/80' : 'text-muted-foreground')
                    "
                  >
                    {{ plan.size }}
                  </p>
                  @if (plan.note) {
                    <p
                      [class]="
                        'mt-2 mb-0 text-sm font-medium ' +
                        (plan.featured ? 'text-background' : 'text-brand')
                      "
                    >
                      {{ plan.note }}
                    </p>
                  }
                </div>
                <p class="m-0 flex-1 text-base leading-relaxed">
                  Sitio de reservas y todas las funciones incluidas.
                </p>
                <a
                  [href]="plan.demoHref"
                  [class]="plan.featured ? featuredPlanButton : secondaryButton + ' w-full'"
                  >Solicitar demostración</a
                >
              </li>
            }
          </ul>

          <div class="mt-5 rounded-xl bg-background p-6 sm:p-8">
            <h3 class="mb-5 text-xl font-medium">Todos los planes incluyen</h3>
            <div class="grid gap-x-8 gap-y-3 text-base sm:grid-cols-2 lg:grid-cols-3">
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

      <!-- Closing call to action: a full-bleed band tinted with the brand, so the chat bubble forms in it. -->
      <section
        id="demostracion"
        aria-labelledby="demo-title"
        [class]="sectionClass + ' bg-brand/10'"
      >
        <div [class]="containerClass">
          <div class="grid items-center gap-8 lg:grid-cols-[1fr_auto_auto] lg:gap-12">
            <div>
              <h2 id="demo-title" [class]="ctaH2Class">
                Veámoslo con los horarios de tu clínica
              </h2>
              <p class="mt-4 mb-0 max-w-[560px] text-base text-foreground">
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

    <footer class="bg-card">
      <div class="relative z-10 mx-auto w-full max-w-[1200px] px-5 py-12 sm:px-6">
        <div class="flex flex-col gap-10 lg:flex-row lg:items-start lg:justify-between lg:gap-16">
          <div class="max-w-[420px]">
            <a
              href="#inicio"
              class="inline-flex items-center gap-2.5 text-xl font-semibold whitespace-nowrap"
            >
              <img
                src="brand/agendapro-mark.png"
                alt=""
                width="36"
                height="36"
                class="size-9 shrink-0 brand-mark"
              />
              <span class="brand-wordmark">Agenda<span class="text-brand">Pro</span></span>
            </a>
            <p class="mt-4 mb-0 text-sm leading-relaxed text-muted-foreground">
              Software de agenda para clínicas odontológicas. Citas, recordatorios y agenda del
              equipo en un solo lugar.
            </p>
            <ul role="list" aria-label="Redes sociales" class="mt-6 flex list-none items-center gap-1 p-0">
              @for (social of socialLinks; track social.label) {
                <li>
                  <a
                    [href]="social.href"
                    target="_blank"
                    rel="noopener noreferrer"
                    [attr.aria-label]="'AgendaPro en ' + social.label"
                    class="inline-flex size-11 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card focus-visible:outline-none"
                  >
                    <svg
                      class="size-5"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      aria-hidden="true"
                    >
                      @switch (social.icon) {
                        @case ('instagram') {
                          <rect x="2" y="2" width="20" height="20" rx="5"></rect>
                          <circle cx="12" cy="12" r="4"></circle>
                          <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"></circle>
                        }
                        @case ('facebook') {
                          <path
                            d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"
                          ></path>
                        }
                        @case ('linkedin') {
                          <path
                            d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-4 0v7h-4v-7a6 6 0 0 1 6-6z"
                          ></path>
                          <rect x="2" y="9" width="4" height="12"></rect>
                          <circle cx="4" cy="4" r="2"></circle>
                        }
                      }
                    </svg>
                  </a>
                </li>
              }
            </ul>
          </div>

          <div class="flex flex-col gap-8 sm:flex-row sm:gap-16">
            <nav aria-label="Enlaces del pie" class="flex flex-col gap-3 text-sm">
              <a href="#que-es" class="text-muted-foreground hover:text-foreground">Qué es</a>
              <a href="#funciones" class="text-muted-foreground hover:text-foreground">Funciones</a>
              <a href="#planes" class="text-muted-foreground hover:text-foreground">Planes</a>
              <a [href]="demoHref" class="text-muted-foreground hover:text-foreground"
                >Solicitar una demostración</a
              >
            </nav>
            <div class="flex flex-col gap-3 text-sm">
              <p class="m-0 text-muted-foreground">Escríbenos</p>
              <a href="mailto:hola@agendapro.co" class="text-foreground hover:text-brand"
                >hola@agendapro.co</a
              >
            </div>
          </div>

          <div
            data-dot-slot
            data-dot-figure="logo"
            aria-hidden="true"
            class="mx-auto size-16 shrink-0 sm:size-20 lg:mx-0"
          ></div>
        </div>

        <p class="mt-10 mb-0 text-sm text-muted-foreground">
          © {{ year }} AgendaPro · Datos de ejemplo ficticios
        </p>
      </div>
    </footer>
  `,
})
export class ProductLandingPage {
  private readonly document = inject(DOCUMENT);
  private readonly zoom = viewChild.required<ElementRef<HTMLDialogElement>>('zoom');
  /** The screenshot on show, by index. */
  protected readonly shown = signal(0);
  /** Light by default; the header switch persists the reader's choice for the next visit. */
  protected readonly theme = signal<LandingTheme>(readStoredTheme());

  constructor() {
    this.paintThemeColor(this.theme());
  }

  protected toggleTheme(): void {
    const next: LandingTheme = this.theme() === 'light' ? 'dark' : 'light';
    this.theme.set(next);
    storeTheme(next);
    this.paintThemeColor(next);
  }

  /** Keeps the mobile browser chrome in step with the surface. */
  private paintThemeColor(theme: LandingTheme): void {
    this.document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', theme === 'light' ? '#ffffff' : '#121214');
  }

  protected openZoom(index = 0): void {
    this.shown.set(index);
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
  protected readonly year = new Date().getFullYear();
  /**
   * Placeholder platform links: replace the `href`s with AgendaPro's own profiles when the
   * handles are confirmed. The footer test only checks that they are real https URLs.
   */
  protected readonly socialLinks: readonly {
    readonly label: string;
    readonly href: string;
    readonly icon: SocialIcon;
  }[] = [
    { label: 'Instagram', icon: 'instagram', href: 'https://www.instagram.com/' },
    { label: 'Facebook', icon: 'facebook', href: 'https://www.facebook.com/' },
    { label: 'LinkedIn', icon: 'linkedin', href: 'https://www.linkedin.com/' },
  ];

  // Shared class lists, so every section and button keeps the same rhythm.
  private readonly buttonBase =
    'inline-flex min-h-11 items-center justify-center rounded-sm px-5 py-2.5 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background';
  /** The logo's violet, flat: white text measures 4.59:1 on it. */
  protected readonly primaryButton = `${this.buttonBase} bg-brand-to text-white hover:bg-brand-to/90`;
  protected readonly secondaryButton = `${this.buttonBase} bg-secondary text-secondary-foreground hover:bg-secondary/80`;
  /** On the featured plan the card is the brand field, so its action inverts to the page ground. */
  protected readonly featuredPlanButton = `${this.buttonBase} w-full bg-background text-foreground hover:bg-background/90`;
  protected readonly sectionClass = 'w-full scroll-mt-28 py-14 sm:py-16 lg:py-20 lg:scroll-mt-16';
  protected readonly containerClass = 'relative z-10 mx-auto w-full max-w-[1200px] px-5 sm:px-6';
  /** Heading on the left, the empty place where the dots draw the figure on the right. */
  protected readonly headingRowClass =
    'mb-6 grid grid-cols-1 items-center gap-12 sm:mb-8 lg:grid-cols-[1fr_auto] lg:gap-16';
  /** Same row with the figure first, so these two sections do not repeat the others. */
  protected readonly headingRowFlipClass =
    'mb-6 grid grid-cols-1 items-center gap-12 sm:mb-8 lg:grid-cols-[auto_1fr] lg:gap-16';
  protected readonly headingTextClass = 'max-w-[700px]';
  protected readonly headingTextLeadClass = 'max-w-[700px] lg:order-last';
  protected readonly slotClass = 'order-first mx-auto size-36 sm:size-44 lg:order-none lg:size-60';
  protected readonly slotLeadClass = 'order-first mx-auto size-36 sm:size-44 lg:size-60';
  protected readonly h2Class =
    'm-0 text-[2rem] leading-[1.1] font-medium tracking-tight text-balance';
  /** The closing block's line is longer, so it takes one step down on phones to keep two lines. */
  protected readonly ctaH2Class =
    'm-0 text-[1.5rem] leading-[1.15] font-medium tracking-tight text-balance sm:text-[2rem]';
  protected readonly leadClass = 'mt-4 mb-0 max-w-[620px] text-base text-foreground';

  protected readonly plans = [
    { name: 'Consultorio', size: '1 odontólogo', note: '', featured: false },
    {
      name: 'Clínica',
      size: '2 a 5 odontólogos',
      note: 'Para la mayoría de las clínicas',
      featured: true,
    },
    { name: 'Clínica plus', size: '6 o más odontólogos', note: '', featured: false },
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
      height: 960,
    },
    {
      src: '/marketing/booking-detail.webp',
      label: 'Horarios disponibles',
      alt: 'Horarios disponibles del día con los cupos que el paciente puede elegir',
      caption: 'El paciente ve los cupos reales, sin llamar.',
      width: 960,
      height: 720,
    },
  ];

  protected readonly stats = [
    {
      value: '2 min',
      icon: 'timer',
      label: 'toma reservar una cita en el sitio de la clínica',
    },
    {
      value: '1 sola',
      icon: 'calendar',
      label: 'agenda para todos los odontólogos, sin cruces de horario',
    },
    {
      value: '24/7',
      icon: 'globe',
      label: 'el sitio reserva aunque la clínica esté cerrada',
    },
  ];

  protected readonly steps = [
    {
      title: 'El paciente reserva',
      icon: 'calendar-plus',
      body: 'Elige procedimiento, odontólogo y hora en el sitio de la clínica, sin llamar y sin crear cuenta.',
    },
    {
      title: 'WhatsApp le recuerda',
      icon: 'message',
      body: 'Recibe el recordatorio el día anterior y el mismo día, con un enlace para confirmar o cambiar la cita.',
    },
    {
      title: 'Tu equipo ve el día',
      icon: 'monitor',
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
    readonly icon: string;
    readonly body: string;
  }[] = [
    {
      name: 'Reserva pública',
      icon: 'calendar-plus',
      body: 'El paciente elige procedimiento, odontólogo y hora en el sitio de la clínica, sin crear cuenta.',
    },
    {
      name: 'Recordatorios por WhatsApp',
      icon: 'message',
      body: 'Sale el mensaje el día anterior y el mismo día, con el enlace para confirmar o cambiar la cita.',
    },
    {
      name: 'Agenda por odontólogo',
      icon: 'calendar',
      body: 'Turnos, descansos y bloqueos por fecha. El sistema no ofrece una hora que ya está ocupada.',
    },
    {
      name: 'Reportes de ocupación',
      icon: 'chart',
      body: 'Cuántas citas hubo, cuántas se cumplieron y cuáles canceló el paciente.',
    },
    {
      name: 'Varias clínicas',
      icon: 'building',
      body: 'Una misma cuenta administra las sedes que tenga, cada una con su identidad y sus horarios.',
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
