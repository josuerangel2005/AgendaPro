import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { Router } from '@angular/router';
import {
  LucideArrowRight,
  LucideBadgeCheck,
  LucideCalendarCheck,
  LucideChevronLeft,
  LucideChevronRight,
  LucideClock,
  LucideClock3,
  LucideCreditCard,
  LucideInfo,
  LucideMapPin,
  LucideMessageCircle,
  LucideNavigation,
  LucidePhone,
  LucideSend,
  LucideShieldCheck,
  LucideSmile,
  LucideSparkles,
  LucideStethoscope,
} from '@lucide/angular';
import { ClinicConfigService } from '../../../core/clinic/clinic-config.service';
import { shiftsForDate, weekSchedule, whatsappLink } from '../../../core/config/clinic';
import { formatTimeFromMinutes, toDateKey } from '../../../core/domain';
import { Assistant, Dentist } from '../../../core/models';
import { AppStore } from '../../../core/services/app-store.service';
import { SlotSelection } from '../../../shared/booking/slot-picker';
import { PublicFooter, PublicHeader } from '../../../shared/ui/public-header';
import { AssistantDetailDialog } from '../components/assistant-detail-dialog';
import { DentistDetailDialog } from '../components/dentist-detail-dialog';
import { BookingTicket } from '../components/booking-ticket';
import {
  BOOKING_INCOMPLETE_MESSAGE,
  BookingStepOne,
} from '../components/booking-step-one';

const EMPTY_SELECTION: SlotSelection = { dentistId: '', procedureId: '', date: '', time: '' };

/** Prices are reference values: a whole number of Colombian pesos, never a hardcoded one. */
const COP = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
});

/** One 20rem card plus the 1rem gap of the team row. */
const TEAM_CARD_STEP = 336;
/** Wait for the scroll to settle before snapping the loop back to the middle copy. */
const TEAM_RECENTER_MS = 120;

/** One person of the team grid, whatever the kind; the dialog keeps the original object. */
type TeamMember = {
  key: string;
  kind: 'dentist' | 'assistant';
  id: string;
  name: string;
  role: string;
  description: string;
  initials: string;
  photoUrl: string | null;
  person: Dentist | Assistant;
};

/**
 * The home page of one clinic: a static hero, today's information, the first step of the
 * booking, the catalog with its reference prices, the team, the week and the address, and
 * a WhatsApp contact form. Every number and name comes from the loaded clinic.
 */
@Component({
  selector: 'app-landing-page',
  imports: [
    PublicHeader,
    PublicFooter,
    BookingStepOne,
    BookingTicket,
    DentistDetailDialog,
    AssistantDetailDialog,
    ReactiveFormsModule,
    LucideArrowRight,
    LucideBadgeCheck,
    LucideCalendarCheck,
    LucideChevronLeft,
    LucideChevronRight,
    LucideClock,
    LucideClock3,
    LucideCreditCard,
    LucideInfo,
    LucideMapPin,
    LucideMessageCircle,
    LucideNavigation,
    LucidePhone,
    LucideSend,
    LucideShieldCheck,
    LucideSmile,
    LucideSparkles,
    LucideStethoscope,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-1 flex-col' },
  template: `
    <header appPublicHeader></header>
    <!-- The body already paints the canvas; each page shell re-asserts it so a card is a card here. -->
    <main class="canvas flex-1">
      <!-- Static hero: the photo, the live status and the promise, never a carousel. -->
      <section
        id="inicio"
        class="public-container grid items-center gap-10 py-12 lg:grid-cols-2 lg:py-24"
        aria-labelledby="inicio-title"
      >
        <div class="flex flex-col gap-6">
          <p
            class="flex w-fit items-center gap-2 rounded-full bg-brand-soft px-3 py-1.5 text-xs font-medium text-brand-deep"
          >
            <span
              class="size-2 rounded-full"
              [class]="openState().open ? 'bg-success' : 'bg-muted-foreground'"
              aria-hidden="true"
            ></span>
            {{ openState().label }}
          </p>
          <h1
            id="inicio-title"
            class="max-w-[18ch] text-4xl font-semibold leading-[1.05] tracking-tight text-balance text-foreground sm:text-5xl"
          >
            Tu cita en {{ clinicName() }},
            <span class="text-primary">en menos de un minuto.</span>
          </h1>
          <p class="max-w-md text-lg leading-relaxed text-pretty text-muted-foreground">
            Sin llamadas ni esperas. Escoge procedimiento, profesional y hora; te confirmamos y
            recordamos por WhatsApp.
          </p>
          <div class="flex flex-wrap gap-3">
            <a
              href="#agendar"
              (click)="jump($event, 'agendar')"
              class="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 font-medium text-primary-foreground outline-none transition-colors hover:bg-brand-deep focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              Agendar cita <svg lucideArrowRight class="size-4" aria-hidden="true"></svg>
            </a>
            <a
              href="#servicios"
              (click)="jump($event, 'servicios')"
              class="inline-flex items-center gap-2 rounded-full border border-input px-6 py-3 font-medium text-foreground outline-none transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              Ver precios
            </a>
          </div>
          <ul class="flex flex-wrap gap-x-6 gap-y-2 pt-2 text-sm text-muted-foreground">
            <li class="flex items-center gap-2">
              <svg lucideClock class="size-4 shrink-0 text-primary" aria-hidden="true"></svg>
              Agenda en 4 pasos
            </li>
            <li class="flex items-center gap-2">
              <svg lucideMessageCircle class="size-4 shrink-0 text-primary" aria-hidden="true"></svg>
              Confirmación por WhatsApp
            </li>
            <li class="flex items-center gap-2">
              <svg lucideShieldCheck class="size-4 shrink-0 text-primary" aria-hidden="true"></svg>
              Atención de calidad
            </li>
          </ul>
        </div>

        <div class="relative">
          <img
            src="marketing/hero.webp"
            alt="Paciente sonriendo en el sillón odontológico"
            class="aspect-[4/5] w-full rounded-xl object-cover md:aspect-[5/6]"
          />
          <!-- Real data only: today's opening windows, or that the clinic is closed today. -->
          <div
            class="absolute inset-x-4 bottom-4 flex items-center gap-3 rounded-xl bg-background/95 p-4 shadow-lg sm:inset-x-auto sm:w-72"
          >
            <span
              class="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand-deep"
            >
              <svg lucideCalendarCheck class="size-5" aria-hidden="true"></svg>
            </span>
            <div class="min-w-0">
              <p class="text-xs text-muted-foreground">Horario de hoy</p>
              <p class="truncate font-semibold text-foreground">{{ todayHours() }}</p>
            </div>
          </div>
        </div>
      </section>

      <!-- Quick info: today's hours, the address and the clinic WhatsApp, all live. -->
      <section aria-label="Información rápida" class="border-y border-border bg-brand-soft">
        <div class="public-container grid gap-px sm:grid-cols-3">
          <a
            href="#horarios"
            (click)="jump($event, 'horarios')"
            class="flex items-center gap-3 py-5 text-foreground outline-none transition-colors hover:text-primary focus-visible:ring-2 focus-visible:ring-ring sm:pr-6"
          >
            <svg lucideClock3 class="size-5 shrink-0 text-primary" aria-hidden="true"></svg>
            <span class="flex min-w-0 flex-col">
              <span class="text-xs text-muted-foreground">Horario de hoy</span>
              <span class="text-sm font-medium">{{ todayHours() }}</span>
            </span>
          </a>
          <a
            href="#ubicacion"
            (click)="jump($event, 'ubicacion')"
            class="flex items-center gap-3 py-5 text-foreground outline-none transition-colors hover:text-primary focus-visible:ring-2 focus-visible:ring-ring sm:border-l sm:border-border sm:px-6"
          >
            <svg lucideMapPin class="size-5 shrink-0 text-primary" aria-hidden="true"></svg>
            <span class="flex min-w-0 flex-col">
              <span class="text-xs text-muted-foreground">Dirección</span>
              <span class="text-sm font-medium">{{ clinic()?.address }}</span>
            </span>
          </a>
          @if (whatsappUrl(); as url) {
            <a
              [href]="url"
              target="_blank"
              rel="noopener"
              class="flex items-center gap-3 py-5 text-foreground outline-none transition-colors hover:text-primary focus-visible:ring-2 focus-visible:ring-ring sm:border-l sm:border-border sm:pl-6"
            >
              <svg lucideMessageCircle class="size-5 shrink-0 text-primary" aria-hidden="true"></svg>
              <span class="flex min-w-0 flex-col">
                <span class="text-xs text-muted-foreground">WhatsApp</span>
                <span class="text-sm font-medium">{{ whatsappNumber() }}</span>
              </span>
            </a>
          }
        </div>
      </section>

      <!-- Booking: the existing first step, handed over to /agendar by continueBooking(). -->
      <section
        id="agendar"
        class="scroll-mt-24 bg-brand-soft/40 py-20 lg:py-24"
        aria-labelledby="agendar-title"
      >
        <div class="public-container flex flex-col gap-10">
          <div class="flex flex-col gap-2">
            <p class="text-xs font-semibold uppercase tracking-widest text-primary">Agendar</p>
            <h2
              id="agendar-title"
              class="text-3xl font-semibold tracking-tight text-balance text-foreground sm:text-4xl"
            >
              Reserva tu cita en pocos pasos
            </h2>
            <p class="max-w-xl leading-relaxed text-muted-foreground">
              Tu resumen se actualiza a medida que eliges. Puedes volver atrás cuando quieras.
            </p>
          </div>

          <div class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
            <div class="rounded-xl bg-background p-5 sm:p-8">
              <app-booking-step-one
                [value]="selection()"
                [dentists]="dentists()"
                [procedures]="store.procedures()"
                [now]="now"
                [message]="bookingNotice()"
                [incompleteMessage]="incompleteMessage"
                [showcase]="true"
                (valueChange)="onSelectionChange($event)"
                (continueStep)="continueBooking()"
              />
            </div>

            <aside
              appBookingTicket
              class="lg:sticky lg:top-24"
              [procedureName]="selectedProcedure()?.name ?? ''"
              [priceCop]="selectedProcedure()?.priceCop ?? null"
              [durationMinutes]="selectedProcedure()?.durationMinutes ?? null"
              [dentistName]="selectedDentistName()"
              [date]="selection().date"
              [time]="selection().time"
            ></aside>
          </div>
        </div>
      </section>

      <!-- Services and reference prices, straight from the catalog. -->
      <section id="servicios" class="scroll-mt-24 py-24" aria-labelledby="servicios-title">
        <div class="public-container">
          <div class="mb-10 flex flex-col gap-2">
            <p class="text-xs font-semibold uppercase tracking-widest text-primary">
              Servicios y precios
            </p>
            <h2
              id="servicios-title"
              class="text-3xl font-semibold tracking-tight text-balance text-foreground sm:text-4xl"
            >
              Precios claros desde el inicio
            </h2>
          </div>

          <ul class="divide-y divide-border border-y border-border">
            @for (procedure of store.procedures(); track procedure.id; let i = $index) {
              <li
                class="grid grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-2 py-5 sm:grid-cols-[auto_1fr_auto_auto] sm:gap-x-6"
              >
                <span
                  class="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"
                  aria-hidden="true"
                >
                  @switch (i % 4) {
                    @case (1) {
                      <svg lucideSmile class="size-5"></svg>
                    }
                    @case (2) {
                      <svg lucideStethoscope class="size-5"></svg>
                    }
                    @case (3) {
                      <svg lucideBadgeCheck class="size-5"></svg>
                    }
                    @default {
                      <svg lucideSparkles class="size-5"></svg>
                    }
                  }
                </span>
                <div class="min-w-0">
                  <p class="font-semibold text-foreground">{{ procedure.name }}</p>
                  <p class="text-sm text-muted-foreground">
                    {{ procedure.durationMinutes }} min
                  </p>
                </div>
                <p
                  class="w-fit rounded-xl bg-brand-soft px-3 py-1.5 text-base font-semibold tabular-nums text-primary"
                >
                  {{ priceLabel(procedure.priceCop) }}
                </p>
                <button
                  type="button"
                  (click)="bookProcedure(procedure.id)"
                  class="col-start-2 w-fit rounded-full border border-input px-4 py-2 text-sm font-medium text-foreground outline-none transition-colors hover:border-primary hover:text-primary focus-visible:ring-2 focus-visible:ring-ring sm:col-start-auto"
                >
                  Agendar
                </button>
              </li>
            }
          </ul>

          <div class="mt-6 grid gap-3 sm:grid-cols-2">
            <p
              class="flex items-start gap-3 rounded-xl bg-brand-soft/60 p-4 text-sm text-muted-foreground"
            >
              <svg lucideInfo class="size-4 shrink-0 text-primary" aria-hidden="true"></svg>
              Valores de referencia en pesos colombianos. El valor final se confirma en la
              valoración según tu caso.
            </p>
            <p
              class="flex items-start gap-3 rounded-xl bg-brand-soft/60 p-4 text-sm text-muted-foreground"
            >
              <svg lucideCreditCard class="size-4 shrink-0 text-primary" aria-hidden="true"></svg>
              Aceptamos efectivo, transferencia y tarjetas débito y crédito.
            </p>
          </div>
        </div>
      </section>

      @if (team().length > 0) {
        <!-- Team: a grid of the real people, never invented schedules. -->
        <section id="equipo" class="scroll-mt-24 bg-brand-soft py-24" aria-labelledby="equipo-title">
          <div class="public-container">
            <div class="mb-10 flex flex-col gap-2">
              <p class="text-xs font-semibold uppercase tracking-widest text-primary">
                Nuestro equipo
              </p>
              <h2
                id="equipo-title"
                class="text-3xl font-semibold tracking-tight text-balance text-foreground sm:text-4xl"
              >
                Las personas que te atienden
              </h2>
            </div>

            <div class="relative mt-8 sm:px-14 lg:mt-12">
              @if (team().length > 1) {
                <button
                  type="button"
                  (click)="scrollTeam(-1)"
                  aria-label="Ver el personal anterior"
                  class="absolute left-0 top-1/2 z-10 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-card shadow-sm outline-none transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring sm:flex"
                >
                  <svg lucideChevronLeft class="size-5" aria-hidden="true"></svg>
                </button>
                <button
                  type="button"
                  (click)="scrollTeam(1)"
                  aria-label="Ver más personal"
                  class="absolute right-0 top-1/2 z-10 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-card shadow-sm outline-none transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring sm:flex"
                >
                  <svg lucideChevronRight class="size-5" aria-hidden="true"></svg>
                </button>
              }

              <ul
                #teamScroller
                class="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                (scroll)="onTeamScroll()"
              >
                @for (member of teamSlides(); track $index; let i = $index) {
                  <li
                    class="flex w-80 shrink-0 snap-start flex-col gap-4 rounded-xl bg-background p-6"
                    [attr.aria-hidden]="isTeamClone(i) ? 'true' : null"
                    [attr.inert]="isTeamClone(i) ? '' : null"
                  >
                    @if (member.photoUrl) {
                      <img [src]="member.photoUrl" alt="" class="size-16 rounded-xl object-cover" />
                    } @else {
                      <span
                        class="flex size-16 items-center justify-center rounded-xl bg-brand-deep text-xl font-semibold text-white"
                        aria-hidden="true"
                      >
                        {{ member.initials }}
                      </span>
                    }
                    <div class="flex flex-col gap-1">
                      <p class="text-lg font-semibold leading-tight text-foreground">
                        {{ member.name }}
                      </p>
                      <p class="text-sm text-primary">{{ member.role }}</p>
                    </div>
                    <p class="text-sm leading-relaxed text-muted-foreground">
                      {{ member.description }}
                    </p>
                    <div class="mt-auto flex items-center justify-between gap-3 pt-1">
                      @if (member.kind === 'dentist') {
                        <button
                          type="button"
                          (click)="bookWithDentist(member.id)"
                          [attr.tabindex]="isTeamClone(i) ? -1 : null"
                          class="inline-flex items-center gap-1.5 text-sm font-medium text-primary outline-none transition-colors hover:text-brand-deep hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          Agendar con {{ firstName(member.name) }}
                          <svg lucideArrowRight class="size-4" aria-hidden="true"></svg>
                        </button>
                      } @else {
                        <p class="text-sm text-muted-foreground">Te ayuda con agenda y pagos</p>
                      }
                      <button
                        #memberTrigger
                        type="button"
                        [attr.aria-haspopup]="'dialog'"
                        [attr.tabindex]="isTeamClone(i) ? -1 : null"
                        (click)="openMember(member, memberTrigger)"
                        class="shrink-0 rounded-full border border-input px-4 py-2 text-xs font-medium whitespace-nowrap text-foreground outline-none transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        Ver perfil
                      </button>
                    </div>
                  </li>
                }
              </ul>
            </div>
          </div>
        </section>

        @if (selectedDentist(); as dentist) {
          <app-dentist-detail-dialog [dentist]="dentist" (closed)="closeDentist()" />
        }
        @if (selectedAssistant(); as assistant) {
          <app-assistant-detail-dialog [assistant]="assistant" (closed)="closeAssistant()" />
        }
      }

      <!-- Hours and location: the week from the loaded schedule and the clinic address. -->
      <section class="py-24" aria-label="Horarios y ubicación">
        <div class="public-container grid gap-6 lg:grid-cols-2">
          <div
            id="horarios"
            class="scroll-mt-24 flex flex-col gap-6 rounded-xl border border-border p-6 sm:p-8"
          >
            <div class="flex flex-col gap-2">
              <p class="text-xs font-semibold uppercase tracking-widest text-primary">Horarios</p>
              <h2 class="text-3xl font-semibold tracking-tight text-foreground">Cuándo atendemos</h2>
              <p class="flex items-center gap-2 text-sm font-medium text-foreground">
                <span
                  class="size-2 rounded-full"
                  [class]="openState().open ? 'bg-success' : 'bg-muted-foreground'"
                  aria-hidden="true"
                ></span>
                {{ openState().label }}
              </p>
            </div>

            <table class="w-full text-sm">
              <caption class="sr-only">
                Horario semanal de atención
              </caption>
              <tbody class="divide-y divide-border">
                @for (day of week(); track day.dayOfWeek) {
                  <tr [class.font-semibold]="isToday(day.dayOfWeek)" [class.text-primary]="isToday(day.dayOfWeek)">
                    <th scope="row" class="py-3 text-left font-[inherit]">
                      {{ day.label }}
                      @if (isToday(day.dayOfWeek)) {
                        <span class="ml-1 rounded-full bg-brand-soft px-2 py-0.5 text-xs">Hoy</span>
                      }
                    </th>
                    <td
                      class="py-3 text-right"
                      [class.text-muted-foreground]="day.windows === 'Cerrado'"
                    >
                      {{ day.windows }}
                    </td>
                  </tr>
                }
              </tbody>
            </table>

            <p class="text-xs leading-relaxed text-muted-foreground">
              Festivos: consulta disponibilidad por WhatsApp. Urgencias en horario de atención sin
              cita previa.
            </p>
          </div>

          <div
            id="ubicacion"
            class="scroll-mt-24 flex flex-col overflow-hidden rounded-xl border border-border"
          >
            <img
              src="marketing/clinica.webp"
              alt="Recepción de la clínica"
              class="aspect-[16/9] w-full object-cover"
            />
            <div class="flex flex-1 flex-col gap-5 p-6 sm:p-8">
              <div class="flex flex-col gap-2">
                <p class="text-xs font-semibold uppercase tracking-widest text-primary">Ubicación</p>
                <h2 class="text-3xl font-semibold tracking-tight text-foreground">Cómo llegar</h2>
              </div>
              <address class="flex flex-col gap-1 not-italic leading-relaxed">
                <span class="font-medium text-foreground">{{ clinic()?.address }}</span>
              </address>
              <div class="mt-auto flex flex-wrap gap-3">
                <a
                  [href]="mapsUrl()"
                  target="_blank"
                  rel="noopener"
                  class="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground outline-none transition-colors hover:bg-brand-deep focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                >
                  <svg lucideNavigation class="size-4" aria-hidden="true"></svg>
                  Abrir en Google Maps
                </a>
                <a
                  [href]="wazeUrl()"
                  target="_blank"
                  rel="noopener"
                  class="inline-flex items-center gap-2 rounded-full border border-input px-5 py-2.5 text-sm font-medium text-foreground outline-none transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                >
                  Waze
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Contact: a WhatsApp message with the visitor's own words, no backend. -->
      <section id="contacto" class="public-container scroll-mt-24 pb-24" aria-labelledby="contacto-title">
        <div
          class="grid gap-10 rounded-xl bg-brand-deep p-6 text-white sm:p-10 lg:grid-cols-2"
        >
          <div class="flex flex-col gap-6">
            <div class="flex flex-col gap-2">
              <p class="text-xs font-semibold uppercase tracking-widest text-white/60">Contacto</p>
              <h2
                id="contacto-title"
                class="text-3xl font-semibold tracking-tight text-balance text-white sm:text-4xl"
              >
                ¿Tienes una pregunta antes de agendar?
              </h2>
              <p class="leading-relaxed text-white/70">
                Escríbenos y te respondemos por WhatsApp dentro del horario de atención.
              </p>
            </div>
            <ul class="flex flex-col gap-4 text-sm">
              @if (whatsappUrl(); as url) {
                <li>
                  <a
                    [href]="url"
                    target="_blank"
                    rel="noopener"
                    class="flex items-center gap-3 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-white"
                  >
                    <span class="flex size-10 items-center justify-center rounded-full bg-white/10">
                      <svg lucideMessageCircle class="size-5" aria-hidden="true"></svg>
                    </span>
                    WhatsApp {{ whatsappNumber() }}
                  </a>
                </li>
              }
              @if (telUrl(); as tel) {
                <li>
                  <a
                    [href]="tel"
                    class="flex items-center gap-3 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-white"
                  >
                    <span class="flex size-10 items-center justify-center rounded-full bg-white/10">
                      <svg lucidePhone class="size-5" aria-hidden="true"></svg>
                    </span>
                    Llamar a la clínica
                  </a>
                </li>
              }
              <li class="flex items-center gap-3">
                <span class="flex size-10 items-center justify-center rounded-full bg-white/10">
                  <svg lucideMapPin class="size-5" aria-hidden="true"></svg>
                </span>
                {{ clinic()?.address }}
              </li>
            </ul>
          </div>

          <form
            class="flex flex-col gap-4 rounded-xl bg-background p-6 text-foreground"
            [formGroup]="contactForm"
            (ngSubmit)="sendMessage()"
            novalidate
          >
            <div class="flex flex-col gap-1.5">
              <label for="contact-name" class="text-sm font-medium text-foreground">Nombre</label>
              <input
                id="contact-name"
                type="text"
                formControlName="name"
                autocomplete="name"
                class="w-full rounded-md border border-input bg-background px-4 py-3 text-sm text-foreground outline-none transition-colors placeholder:text-placeholder-foreground focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring"
              />
              @if (contactSubmitted() && contactForm.controls.name.invalid) {
                <p class="text-xs text-destructive">Escribe tu nombre (mínimo 2 caracteres).</p>
              }
            </div>
            <div class="flex flex-col gap-1.5">
              <label for="contact-message" class="text-sm font-medium text-foreground">Mensaje</label>
              <textarea
                id="contact-message"
                rows="4"
                formControlName="message"
                class="w-full resize-none rounded-md border border-input bg-background px-4 py-3 text-sm text-foreground outline-none transition-colors placeholder:text-placeholder-foreground focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring"
                placeholder="Ej: ¿La valoración de brackets tiene costo?"
              ></textarea>
              @if (contactSubmitted() && contactForm.controls.message.invalid) {
                <p class="text-xs text-destructive">Cuéntanos un poco más (mínimo 10 caracteres).</p>
              }
            </div>
            <button
              type="submit"
              class="inline-flex items-center justify-center gap-2 rounded-full bg-primary px-6 py-3 font-medium text-primary-foreground outline-none transition-colors hover:bg-brand-deep focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              Enviar por WhatsApp <svg lucideSend class="size-4" aria-hidden="true"></svg>
            </button>
          </form>
        </div>
      </section>
    </main>
    <footer appPublicFooter></footer>
  `,
})
export class LandingPage implements OnInit, OnDestroy {
  protected readonly store = inject(AppStore);
  private readonly clinicConfig = inject(ClinicConfigService);
  private readonly router = inject(Router);

  protected readonly dentists = this.store.dentists;
  protected readonly assistants = this.store.assistants;
  protected readonly now = this.store.now();
  protected readonly incompleteMessage = BOOKING_INCOMPLETE_MESSAGE;

  protected readonly selection = signal<SlotSelection>(EMPTY_SELECTION);
  protected readonly bookingNotice = signal<string | null>(null);

  /** The chosen procedure, so the summary prints its real name, price and duration. */
  protected readonly selectedProcedure = computed(() =>
    this.store.procedureById(this.selection().procedureId),
  );

  /** The chosen professional's name for the summary. */
  protected readonly selectedDentistName = computed(
    () => this.store.dentistById(this.selection().dentistId)?.name ?? '',
  );

  /** The loaded clinic, so the page prints the name it answers for. */
  protected readonly clinic = this.clinicConfig.clinic;

  /** Name the page uses in the heading; neutral on a host with no clinic. */
  protected readonly clinicName = computed(
    () => this.clinicConfig.clinic()?.shortName || this.clinicConfig.clinic()?.name || 'tu clínica',
  );

  protected readonly whatsappNumber = computed(() => this.clinic()?.whatsapp ?? '');
  protected readonly whatsappDigits = computed(() => this.whatsappNumber().replace(/\D/g, ''));
  protected readonly whatsappUrl = computed(() => {
    const whatsapp = this.whatsappNumber();
    return whatsapp ? whatsappLink(whatsapp) : '';
  });
  protected readonly telUrl = computed(() => {
    const phone = this.clinic()?.phone ?? '';
    const digits = phone.replace(/[^\d+]/g, '');
    return digits ? 'tel:' + digits : '';
  });

  /** Today's opening windows, or that the clinic does not open today. */
  protected readonly todayHours = computed(() => {
    const shifts = shiftsForDate(this.clinic(), toDateKey(this.now));
    return shifts.length > 0
      ? shifts.map((shift) => this.windowText(shift.start, shift.end)).join(' y ')
      : 'Cerrado hoy';
  });

  /**
   * Live open/closed state, computed from the loaded schedule and the injected clock.
   * `ClinicConfigService` owns the schedule; the page never invents a next free slot.
   */
  protected readonly openState = computed(() => {
    const shifts = shiftsForDate(this.clinic(), toDateKey(this.now));
    const minutes = this.now.getHours() * 60 + this.now.getMinutes();
    if (shifts.length === 0) return { open: false, label: 'Cerrado hoy' };
    const current = shifts.find((shift) => minutes >= shift.start && minutes < shift.end);
    if (current) {
      return {
        open: true,
        label: `Abierto ahora · cierra a las ${formatTimeFromMinutes(current.end)}`,
      };
    }
    const later = shifts.find((shift) => shift.start > minutes);
    if (later) {
      return {
        open: false,
        label: `Cerrado · abre hoy a las ${formatTimeFromMinutes(later.start)}`,
      };
    }
    return { open: false, label: 'Cerrado por hoy' };
  });

  /** The whole week as the loaded schedule prints it, Monday first. */
  protected readonly week = computed(() => weekSchedule(this.clinic()));

  protected readonly mapsUrl = computed(
    () =>
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(this.clinic()?.address ?? '')}`,
  );
  protected readonly wazeUrl = computed(
    () => `https://waze.com/ul?q=${encodeURIComponent(this.clinic()?.address ?? '')}`,
  );

  /** The real people, dentists then assistants, in one shape the grid can render. */
  protected readonly team = computed<TeamMember[]>(() => [
    ...this.dentists().map((dentist) => ({
      key: `d-${dentist.id}`,
      kind: 'dentist' as const,
      id: dentist.id,
      name: dentist.name,
      role: dentist.specialty,
      description: dentist.description,
      initials: dentist.initials,
      photoUrl: dentist.photoUrl ?? null,
      person: dentist,
    })),
    ...this.assistants().map((assistant) => ({
      key: `a-${assistant.id}`,
      kind: 'assistant' as const,
      id: assistant.id,
      name: assistant.name,
      role: assistant.position,
      description: assistant.description,
      initials: assistant.initials,
      photoUrl: assistant.photoUrl ?? null,
      person: assistant,
    })),
  ]);

  /** The row repeats the team three times so the carousel can loop without a visible end. */
  protected readonly teamSlides = computed(() => {
    const people = this.team();
    return people.length < 2 ? people : [...people, ...people, ...people];
  });

  private readonly teamScroller = viewChild<ElementRef<HTMLElement>>('teamScroller');
  private teamPeriod = 0;
  private teamRecenterTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    // Start on the middle copy, so both directions have cards to show.
    effect(() => {
      const element = this.teamScroller()?.nativeElement;
      const count = this.team().length;
      if (!element || count < 2) return;
      const cards = element.querySelectorAll<HTMLElement>('li');
      if (cards.length < count * 2) return;
      const period = cards[count].offsetLeft - cards[0].offsetLeft;
      if (period <= 0) return;
      this.teamPeriod = period;
      element.scrollLeft = period;
    });
  }

  ngOnDestroy(): void {
    if (this.teamRecenterTimer !== null) clearTimeout(this.teamRecenterTimer);
  }

  protected readonly selectedDentist = signal<Dentist | null>(null);
  private dentistTrigger: HTMLButtonElement | null = null;
  protected readonly selectedAssistant = signal<Assistant | null>(null);
  private assistantTrigger: HTMLButtonElement | null = null;

  protected readonly contactSubmitted = signal(false);
  protected readonly contactForm = new FormGroup({
    name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(2)],
    }),
    message: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(10)],
    }),
  });

  ngOnInit(): void {
    void this.store.ensureCatalogs();
  }

  protected onSelectionChange(next: SlotSelection): void {
    this.selection.set(next);
    if (this.bookingNotice()) this.bookingNotice.set(null);
  }

  /** Hands the chosen slot over to the second step, or names what is still missing. */
  protected continueBooking(): void {
    const selection = this.selection();
    if (!selection.dentistId || !selection.procedureId || !selection.date || !selection.time) {
      this.bookingNotice.set(BOOKING_INCOMPLETE_MESSAGE);
      return;
    }
    this.bookingNotice.set(null);
    void this.router.navigate(['/agendar'], {
      queryParams: {
        paso: '2',
        odontologo: selection.dentistId,
        procedimiento: selection.procedureId,
        fecha: selection.date,
        hora: selection.time,
      },
    });
  }

  /** A service row preselects its procedure and takes the visitor to the booking. */
  protected bookProcedure(procedureId: string): void {
    this.selection.update((selection) => ({ ...selection, procedureId }));
    this.scrollTo('agendar');
  }

  /**
   * A dentist preselects himself only after a procedure exists; without one the page just
   * scrolls to the booking, where the catalog is the first step.
   */
  protected bookWithDentist(dentistId: string): void {
    if (this.selection().procedureId) {
      this.selection.update((selection) => ({ ...selection, dentistId }));
    }
    this.scrollTo('agendar');
  }

  /** Moves the row one card; the scroll handler wraps it back to the middle copy. */
  protected scrollTeam(direction: -1 | 1): void {
    const element = this.teamScroller()?.nativeElement;
    if (!element || typeof element.scrollBy !== 'function') return;
    element.scrollBy({ left: direction * TEAM_CARD_STEP, behavior: 'smooth' });
  }

  /** The two outer copies exist only to make the loop seamless. */
  protected isTeamClone(index: number): boolean {
    const count = this.team().length;
    return count >= 2 && Math.floor(index / count) !== 1;
  }

  protected onTeamScroll(): void {
    if (this.teamRecenterTimer !== null) clearTimeout(this.teamRecenterTimer);
    this.teamRecenterTimer = setTimeout(() => {
      const element = this.teamScroller()?.nativeElement;
      if (!element || this.teamPeriod <= 0) return;
      if (element.scrollLeft >= this.teamPeriod * 2) element.scrollLeft -= this.teamPeriod;
      else if (element.scrollLeft < this.teamPeriod) element.scrollLeft += this.teamPeriod;
    }, TEAM_RECENTER_MS);
  }

  /** Reference prices only: a zero means the visitor has to ask, never an invented value. */
  protected priceLabel(priceCop: number): string {
    return priceCop > 0 ? COP.format(priceCop) : 'Consultar';
  }

  protected firstName(name: string): string {
    const words = name.split(/\s+/).filter((word) => word && !word.endsWith('.'));
    return words[0] ?? name;
  }

  protected isToday(dayOfWeek: number): boolean {
    const today = this.now.getDay();
    return (today === 0 ? 7 : today) === dayOfWeek;
  }

  protected jump(event: Event, id: string): void {
    const target = document.getElementById(id);
    if (!target) return;
    event.preventDefault();
    if (typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  protected sendMessage(): void {
    this.contactSubmitted.set(true);
    if (this.contactForm.invalid) {
      this.contactForm.markAllAsTouched();
      return;
    }
    const digits = this.whatsappDigits();
    if (!digits) return;
    const { name, message } = this.contactForm.getRawValue();
    const text = `Hola, soy ${name.trim()}. ${message.trim()}`;
    window.open(`https://wa.me/${digits}?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
  }

  protected openMember(member: TeamMember, trigger: HTMLButtonElement): void {
    if (member.kind === 'dentist') this.openDentist(member.person as Dentist, trigger);
    else this.openAssistant(member.person as Assistant, trigger);
  }

  protected openAssistant(assistant: Assistant, trigger: HTMLButtonElement): void {
    this.assistantTrigger = trigger;
    this.selectedAssistant.set(assistant);
  }

  protected closeAssistant(): void {
    const trigger = this.assistantTrigger;
    this.assistantTrigger = null;
    this.selectedAssistant.set(null);
    // Return focus after the dialog leaves the DOM, so the trigger receives it.
    if (trigger) setTimeout(() => trigger.focus(), 0);
  }

  protected openDentist(dentist: Dentist, trigger: HTMLButtonElement): void {
    this.dentistTrigger = trigger;
    this.selectedDentist.set(dentist);
  }

  protected closeDentist(): void {
    const trigger = this.dentistTrigger;
    this.dentistTrigger = null;
    this.selectedDentist.set(null);
    // Return focus after the dialog leaves the DOM, so the trigger receives it.
    if (trigger) setTimeout(() => trigger.focus(), 0);
  }

  private scrollTo(id: string): void {
    const target = document.getElementById(id);
    if (target && typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  private windowText(start: number, end: number): string {
    return `${formatTimeFromMinutes(start)} - ${formatTimeFromMinutes(end)}`;
  }
}
