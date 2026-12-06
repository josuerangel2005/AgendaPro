import { ChangeDetectionStrategy, Component } from '@angular/core';

/** One block of the argument: a heading and either prose or the feature rows. */
interface LandingSection {
  readonly id: string;
  readonly number: string;
  readonly title: string;
  readonly body?: string;
  readonly soft?: string;
  readonly features?: readonly { readonly name: string; readonly body: string }[];
}

/**
 * The product's own site (the SaaS, not a clinic). It runs on a host that names no clinic
 * and speaks in the project's neutral palette —white ground, ink, no accent colour— so it
 * never borrows the brand of a tenant.
 *
 * The copy is the one the team validated: what the service is, who it is for, what it
 * includes and what changes in the business. The demonstration is a mail link because the
 * product has no public form yet; when it has one, only this anchor changes.
 */
@Component({
  selector: 'app-product-landing-page',
  imports: [],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-1 flex-col bg-background text-foreground' },
  template: `
    <a
      href="#contenido"
      class="sr-only rounded-sm border border-border bg-background px-3 py-2 focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-20 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      >Saltar al contenido</a
    >

    <header class="sticky top-0 z-10 border-b border-border bg-background">
      <div
        class="mx-auto flex min-h-[72px] w-full max-w-[1200px] flex-wrap items-center justify-between gap-x-3 px-5 sm:px-6 lg:flex-nowrap"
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
            class="h-[26px] w-auto shrink-0"
          />
          <span>AgendaPro</span>
        </a>
        <nav
          class="order-last flex w-full flex-wrap items-center gap-x-4 gap-y-1 pb-3 lg:order-none lg:w-auto lg:gap-x-6 lg:pb-0 [&_a]:inline-flex [&_a]:min-h-6 [&_a]:items-center"
          aria-label="Navegación principal"
        >
          <a href="#que-es" class="text-sm text-muted-foreground hover:text-foreground">Qué es</a>
          <a href="#para-quien" class="text-sm text-muted-foreground hover:text-foreground"
            >Para quién</a
          >
          <a href="#funciones" class="text-sm text-muted-foreground hover:text-foreground"
            >Funciones</a
          >
          <a href="#impacto" class="text-sm text-muted-foreground hover:text-foreground">Impacto</a>
          <a href="#planes" class="text-sm text-muted-foreground hover:text-foreground">Planes</a>
        </nav>
        <div class="flex items-center gap-1">
          <a
            [href]="demoHref"
            class="inline-flex min-h-11 items-center justify-center rounded-sm border border-foreground bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >Pedir una demostración</a
          >
        </div>
      </div>
    </header>

    <main id="contenido" class="flex flex-1 flex-col">
      <section
        id="inicio"
        aria-labelledby="hero-title"
        class="mx-auto grid w-full max-w-[1200px] grid-cols-1 gap-8 px-5 py-13 sm:px-6 lg:grid-cols-[1.25fr_.75fr] lg:gap-0 lg:py-22"
      >
        <div class="lg:pr-16">
          <p class="mb-5 text-xs font-medium tracking-[0.12em] text-muted-foreground">
            SOFTWARE DE AGENDA PARA CLÍNICAS ODONTOLÓGICAS
          </p>
          <h1
            id="hero-title"
            class="mb-6 max-w-[760px] text-5xl leading-[1.08] font-medium tracking-tight text-balance"
          >
            La agenda de tu clínica deja de depender de una libreta y un teléfono ocupado
          </h1>
          <p class="mb-7 max-w-[660px] text-muted-foreground">
            Tus pacientes reservan solos, con los horarios reales de cada odontólogo, y reciben el
            recordatorio por WhatsApp. Tu equipo ve el día completo en una pantalla y deja de
            reagendar por teléfono.
          </p>
          <div class="flex flex-wrap gap-3">
            <a
              [href]="demoHref"
              class="inline-flex min-h-11 items-center justify-center rounded-sm border border-foreground bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              >Pedir una demostración</a
            >
            <a
              href="#funciones"
              class="inline-flex min-h-11 items-center justify-center rounded-sm border border-foreground px-4 py-2.5 text-sm font-medium hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              >Ver las funciones</a
            >
          </div>
        </div>
        <div
          class="flex flex-row justify-between gap-3 border-t border-border pt-6 lg:flex-col lg:justify-center lg:gap-7 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-12"
          aria-label="Resumen de la agenda"
        >
          @for (stat of stats; track stat.value) {
            <p class="m-0 flex-1 lg:flex-none">
              <span class="mb-1 block text-3xl font-medium tracking-tight tabular-nums">{{
                stat.value
              }}</span>
              <span class="block max-w-[245px] text-xs leading-normal text-muted-foreground">{{
                stat.label
              }}</span>
            </p>
          }
        </div>
      </section>

      @for (section of sections; track section.id; let last = $last) {
        <section
          [id]="section.id"
          [attr.aria-labelledby]="section.id + '-title'"
          class="mx-auto w-full max-w-[1200px] scroll-mt-40 border-t border-border px-5 py-12 sm:px-6 sm:py-16"
        >
          <div class="mb-8 grid grid-cols-1 items-start gap-2 md:grid-cols-[88px_1fr]">
            <span class="text-xs text-muted-foreground tabular-nums md:pt-1.5">{{
              section.number
            }}</span>
            <h2
              [id]="section.id + '-title'"
              class="max-w-[880px] text-4xl leading-[1.14] font-medium tracking-tight text-balance"
            >
              {{ section.title }}
            </h2>
          </div>

          @if (section.features) {
            <ul class="m-0 list-none p-0 md:pl-22">
              @for (feature of section.features; track feature.name) {
                <li
                  class="grid grid-cols-1 gap-1 border-t border-border py-4 last:border-b sm:grid-cols-[200px_1fr] sm:gap-8 sm:py-5"
                >
                  <h3 class="m-0 text-xl leading-normal font-medium">{{ feature.name }}</h3>
                  <p class="m-0 text-sm text-muted-foreground">{{ feature.body }}</p>
                </li>
              }
            </ul>
            <div class="mt-10 grid min-w-0 gap-6 md:pl-22 lg:grid-cols-2">
              @for (screenshot of screenshots; track screenshot.src; let first = $first) {
                <figure class="m-0 min-w-0" [class]="first ? 'lg:col-span-2' : ''">
                  <img
                    [src]="screenshot.src"
                    [alt]="screenshot.alt"
                    [width]="screenshot.width"
                    [height]="screenshot.height"
                    loading="lazy"
                    class="h-auto w-full rounded-lg border border-border"
                  />
                  <figcaption class="mt-2 text-sm text-muted-foreground">
                    {{ screenshot.caption }}
                  </figcaption>
                </figure>
              }
            </div>
          } @else {
            <div class="grid grid-cols-1 gap-5 md:grid-cols-2 md:gap-12 md:pl-22">
              <p class="m-0 max-w-[500px]">{{ section.body }}</p>
              <p class="m-0 max-w-[500px] text-muted-foreground">{{ section.soft }}</p>
            </div>
          }
        </section>

        @if (last) {
          <section
            id="planes"
            aria-labelledby="plans-title"
            class="mx-auto w-full max-w-[1200px] scroll-mt-40 border-t border-border px-5 py-12 sm:px-6 sm:py-16"
          >
            <h2 id="plans-title" class="mb-3 text-4xl leading-tight font-medium tracking-tight">
              Planes
            </h2>
            <p class="mb-8 max-w-prose text-muted-foreground">
              Las mismas funciones para todos los equipos. Elige según cuántos odontólogos atienden.
            </p>
            <ul role="list" class="m-0 grid list-none gap-4 p-0 lg:grid-cols-3">
              @for (plan of plans; track plan.name) {
                <li class="flex min-w-0 flex-col gap-4 rounded-xl border border-border p-5 sm:p-6">
                  <div>
                    <h3 class="mb-1 text-2xl font-medium tracking-tight">{{ plan.name }}</h3>
                    <p class="text-sm text-muted-foreground">{{ plan.size }}</p>
                  </div>
                  <p class="flex-1 border-t border-border pt-4 text-sm leading-relaxed">
                    Sitio de reservas con nombre, logo, colores y dominio propio; panel del equipo y
                    agenda sin cruces; confirmaciones y recordatorios por WhatsApp desde el número
                    de la clínica; verificación del teléfono del paciente, reportes PDF y perfiles
                    públicos del equipo.
                  </p>
                  <a
                    [href]="plan.demoHref"
                    class="inline-flex min-h-11 items-center justify-center self-start rounded-sm border border-foreground px-4 py-2.5 text-sm font-medium hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                    >Solicitar demostración</a
                  >
                </li>
              }
            </ul>
            <p class="mt-5 max-w-prose text-sm text-muted-foreground">
              Meta cobra los mensajes de WhatsApp directamente a la cuenta de WhatsApp Business de
              la clínica.
            </p>
          </section>

          <section
            id="demostracion"
            aria-labelledby="demo-title"
            class="mx-auto w-full max-w-[1200px] px-5 sm:px-6"
          >
            <div class="my-12 rounded-xl bg-foreground p-8 text-background sm:p-14">
              <h2
                id="demo-title"
                class="mb-4 max-w-[700px] text-4xl leading-[1.14] font-medium tracking-tight text-background"
              >
                Veámoslo con los horarios de tu clínica
              </h2>
              <p class="mb-6 max-w-[620px] text-background/70">
                Una demostración de 20 minutos con los procedimientos y los odontólogos de tu sede.
                Sin instalar nada y sin compromiso.
              </p>
              <a
                [href]="demoHref"
                class="inline-flex min-h-11 items-center justify-center rounded-sm border border-background bg-background px-4 py-2.5 text-sm font-medium text-foreground hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-background focus-visible:ring-offset-2 focus-visible:ring-offset-foreground"
                >Pedir una demostración</a
              >
            </div>
          </section>
        }
      }
    </main>

    <footer
      class="mx-auto flex w-full max-w-[1200px] flex-col gap-1 border-t border-border px-5 py-5 text-xs text-muted-foreground sm:flex-row sm:justify-between sm:gap-6 sm:px-6"
    >
      <p class="m-0">AgendaPro · software de agenda para clínicas odontológicas</p>
      <p class="m-0">Datos de ejemplo ficticios</p>
    </footer>
  `,
})
export class ProductLandingPage {
  /** No public form yet: the demonstration is a mail to the product's own address. */
  protected readonly demoHref = 'mailto:hola@agendapro.co?subject=Demostraci%C3%B3n%20AgendaPro';

  protected readonly plans = [
    { name: 'Consultorio', size: '1 odontólogo' },
    { name: 'Clínica', size: '2 a 5 odontólogos' },
    { name: 'Clínica plus', size: '6 o más odontólogos' },
  ].map((plan) => ({
    ...plan,
    demoHref: this.demoHref + encodeURIComponent(' — ' + plan.name),
  }));

  protected readonly screenshots = [
    {
      src: '/marketing/booking-site.webp',
      alt: 'Inicio del sitio de reservas con acceso para agendar una cita',
      caption: 'Un sitio de reservas con la identidad de tu consultorio.',
      width: 1280,
      height: 800,
    },
    {
      src: '/marketing/appointment-slots.webp',
      alt: 'Selección de procedimiento, odontólogo, fecha y hora de la cita',
      caption: 'Cada paciente elige un horario disponible.',
      width: 1280,
      height: 1400,
    },
    {
      src: '/marketing/staff-agenda.webp',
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

  protected readonly sections: readonly LandingSection[] = [
    {
      id: 'que-es',
      number: '01 · Qué es AgendaPro',
      title: 'Una agenda en línea, hecha para el día a día de la clínica',
      body: 'Un servicio en la nube que le da a cada clínica su propio sitio de reservas, su panel para el equipo y sus recordatorios automáticos. La clínica no instala nada ni compra servidores: entra desde el navegador.',
      soft: 'Cada clínica ve solo lo suyo, con su nombre, su logo y su color. Detrás, una sola plataforma que se actualiza sin que nadie tenga que bajar una versión.',
    },
    {
      id: 'para-quien',
      number: '02 · Para quién es',
      title: 'Para clínicas que coordinan citas por WhatsApp y teléfono',
      body: 'Clínicas odontológicas de una a tres sedes que hoy agendan por WhatsApp y por teléfono, y que pierden citas porque dos personas contestan a la vez la misma hora.',
      soft: 'No está pensado para hospitales ni para consultorios que solo atienden por orden de llegada. Tampoco para quien no quiere que el paciente reserve sin hablar con alguien: ese filtro se puede cerrar, pero el producto está hecho para lo contrario.',
    },
    {
      id: 'funciones',
      number: '03 · Qué incluye',
      title: 'Las funciones para organizar las citas y el trabajo diario',
      features: [
        {
          name: 'Reserva pública',
          body: 'El paciente elige procedimiento, odontólogo y hora en el sitio de la clínica, sin crear cuenta.',
        },
        {
          name: 'Recordatorios por WhatsApp',
          body: 'Sale el mensaje el día anterior y el mismo día, con el enlace para confirmar o cambiar la cita.',
        },
        {
          name: 'Agenda por odontólogo',
          body: 'Turnos, descansos y bloqueos por fecha. El sistema no ofrece una hora que ya está ocupada.',
        },
        {
          name: 'Reportes de ocupación',
          body: 'Cuántas citas hubo, cuántas se cumplieron y cuáles canceló el paciente.',
        },
        {
          name: 'Varias clínicas',
          body: 'Una misma cuenta administra las sedes que tenga, cada una con su identidad y sus horarios.',
        },
      ],
    },
    {
      id: 'impacto',
      number: '04 · Qué cambia en el negocio',
      title: 'Menos coordinación por teléfono, más claridad en cada horario',
      body: 'El teléfono deja de ser la única entrada: las citas entran mientras la auxiliar atiende en recepción. Menos llamadas, menos reagendamientos y menos huecos en la agenda del odontólogo.',
      soft: 'Y el paciente que no puede asistir tiene cómo avisar sin llamar, así que la hora se libera para otro en vez de perderse.',
    },
  ];
}
