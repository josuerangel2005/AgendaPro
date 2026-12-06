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
import { Router } from '@angular/router';
import { LucideChevronLeft, LucideChevronRight, LucideShieldCheck } from '@lucide/angular';
import { ClinicConfigService } from '../../../core/clinic/clinic-config.service';
import { Assistant, Dentist } from '../../../core/models';
import { AppStore } from '../../../core/services/app-store.service';
import { SlotSelection } from '../../../shared/booking/slot-picker';
import { NEUTRAL_LOGO, NEUTRAL_LOGO_DARK } from '../../../shared/ui/logo';
import { PublicFooter, PublicHeader } from '../../../shared/ui/public-header';
import { AssistantDetailDialog } from '../components/assistant-detail-dialog';
import { ClinicGallery } from '../components/clinic-gallery';
import { DentistDetailDialog } from '../components/dentist-detail-dialog';
import { NextSlots } from '../components/next-slots';
import {
  BOOKING_INCOMPLETE_MESSAGE,
  BookingStepOne,
} from '../components/booking-step-one';

const EMPTY_SELECTION: SlotSelection = { dentistId: '', procedureId: '', date: '', time: '' };

/** Distance one arrow click moves the team row: a 14rem card plus the 1rem gap. */
const TEAM_CARD_STEP = 240;
/** Quiet time after the last scroll event before the row recentres on the middle copy. */
const TEAM_RECENTER_MS = 120;

/** One person of «Nuestro equipo», whatever the kind; the dialog keeps the original object. */
type TeamMember =
  | {
      key: string;
      kind: 'dentist';
      person: Dentist;
      name: string;
      role: string;
      photoUrl: string | null;
      initials: string;
    }
  | {
      key: string;
      kind: 'assistant';
      person: Assistant;
      name: string;
      role: string;
      photoUrl: string | null;
      initials: string;
    };

/**
 * S1-S4: the home page of one clinic. The carousel of its own photos comes first, with the
 * address and today's opening windows on it; then the first step of the booking, which hands
 * the chosen slot over to `/agendar`; then the team; then the unchanged footer.
 */
@Component({
  selector: 'app-landing-page',
  imports: [
    PublicHeader,
    PublicFooter,
    ClinicGallery,
    BookingStepOne,
    NextSlots,
    DentistDetailDialog,
    AssistantDetailDialog,
    LucideChevronLeft,
    LucideChevronRight,
    LucideShieldCheck,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-1 flex-col' },
  template: `
    <header appPublicHeader></header>
    <!-- The body already paints the canvas; each page shell re-asserts it so a card is a card here. -->
    <main class="canvas flex-1">
      <!-- S15: the carousel is full-bleed and sits right under the header, with no container
           padding and no rounded frame; the rest of the page keeps its container. -->
      <section class="w-full">
        @if (gallery().length > 0) {
          <!-- S12: the frame keeps one ratio per breakpoint instead of a fixed ratio capped
               by max-height, so the photo is never stretched into a letterbox on a laptop. -->
          <div
            class="relative aspect-[3/2] min-h-[12.6rem] max-h-[min(63vh,30.6rem)] w-full overflow-hidden sm:aspect-[16/9] lg:aspect-[13/5]"
          >
            <app-clinic-gallery
              class="absolute inset-0"
              [images]="gallery()"
              [clinicName]="clinicName()"
            />
          </div>
        } @else {
          <!-- A clinic with no photos still shows its mark, never an empty frame. -->
          <div
            class="relative flex aspect-[3/2] min-h-[12.6rem] max-h-[min(63vh,30.6rem)] w-full items-center justify-center bg-muted sm:aspect-[16/9] lg:aspect-[13/5]"
          >
            <img [src]="logoLight()" alt="" class="h-14 w-auto dark:hidden sm:h-16" />
            <img [src]="logoDark()" alt="" class="hidden h-14 w-auto dark:block sm:h-16" />
          </div>
        }
      </section>

      <!-- S3: the same first step of /agendar, with the button that hands the selected
           procedure, dentist, day and hour over to the second step of the flow. S9: the
           step keeps a reduced width and the «Próximos horarios» card sits to its right. -->
      <section class="public-container pt-8 pb-16 sm:pt-10" aria-labelledby="agendar">
        <div class="flex max-w-3xl flex-col gap-3">
          <h1
            id="agendar"
            class="max-w-3xl text-4xl font-normal tracking-tight text-balance text-foreground sm:text-5xl"
          >
            {{ heroTitle() }}
          </h1>
          <p class="max-w-2xl text-base leading-relaxed text-muted-foreground text-pretty sm:text-lg">
            {{ heroPitch() }}
          </p>
        </div>
        <div class="mt-8 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-10">
          <div class="min-w-0 lg:col-start-1 lg:row-start-1">
            <div class="card">
              <app-booking-step-one
                [value]="selection()"
                [dentists]="dentists()"
                [procedures]="store.procedures()"
                [now]="now"
                [message]="bookingNotice()"
                [incompleteMessage]="incompleteMessage"
                (valueChange)="onSelectionChange($event)"
                (continueStep)="continueBooking()"
              />
            </div>
          </div>
          <app-next-slots class="lg:col-start-2 lg:row-start-1" />
        </div>
      </section>

      @if (dentists().length > 0 || assistants().length > 0) {
        <!-- S21: the team loops like the carousel. The row repeats the people three times and
             starts on the middle copy; after the last card the next one is the first of the
             following copy, and the row recentres once it settles, so neither end stops it. -->
        <section class="public-container pb-16 sm:pb-20 lg:pb-24" aria-labelledby="equipo">
          <div class="flex flex-col gap-2">
            <h2 id="equipo" class="text-4xl font-normal tracking-tight text-balance text-foreground">
              Nuestro equipo
            </h2>
            <p class="text-lg text-muted-foreground text-pretty">
              Las personas que te atienden en la clínica.
            </p>
          </div>

          <div class="relative mt-8 lg:mt-12">
            @if (team().length > 1) {
              <button
                type="button"
                class="absolute -left-3 top-1/2 z-10 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-sm outline-none transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card sm:flex"
                aria-label="Ver el personal anterior"
                (click)="scrollTeam(-1)"
              >
                <svg lucideChevronLeft class="size-5" aria-hidden="true"></svg>
              </button>
              <button
                type="button"
                class="absolute -right-3 top-1/2 z-10 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-sm outline-none transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card sm:flex"
                aria-label="Ver más personal"
                (click)="scrollTeam(1)"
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
                <li class="w-56 shrink-0 snap-start" [attr.aria-hidden]="isTeamClone(i) ? 'true' : null">
                  <!-- The whole card is the control: one tab stop per person in the real copy. -->
                  <button
                    #memberTrigger
                    type="button"
                    class="card flex w-full flex-col items-center gap-3 text-center transition-colors hover:bg-secondary/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
                    [attr.tabindex]="isTeamClone(i) ? -1 : null"
                    [attr.aria-haspopup]="'dialog'"
                    (click)="openMember(member, memberTrigger)"
                  >
                    @if (member.photoUrl) {
                      <img
                        [src]="member.photoUrl"
                        alt=""
                        class="size-24 shrink-0 rounded-full object-cover ring-2 ring-primary/60 ring-offset-2 ring-offset-card"
                      />
                    } @else {
                      <!-- The ink plate, not the 6% accent tint: a tint of the card is invisible on the card. -->
                      <span
                        class="flex size-24 shrink-0 items-center justify-center rounded-full bg-primary text-2xl font-semibold text-primary-foreground ring-2 ring-primary/60 ring-offset-2 ring-offset-card"
                        aria-hidden="true"
                      >
                        {{ member.initials }}
                      </span>
                    }
                    <span class="flex min-w-0 flex-col gap-1">
                      <span class="text-base font-semibold leading-tight text-foreground">{{ member.name }}</span>
                      <span class="text-sm text-muted-foreground">{{ member.role }}</span>
                    </span>
                  </button>
                </li>
              }
            </ul>
          </div>

          <div class="mt-6 flex items-center gap-2 text-xs text-muted-foreground">
            <svg lucideShieldCheck class="size-4 shrink-0 text-primary" aria-hidden="true"></svg>
            <span>Tus datos solo se usan para gestionar tu cita.</span>
          </div>
        </section>

        @if (selectedDentist(); as dentist) {
          <app-dentist-detail-dialog [dentist]="dentist" (closed)="closeDentist()" />
        }
        @if (selectedAssistant(); as assistant) {
          <app-assistant-detail-dialog [assistant]="assistant" (closed)="closeAssistant()" />
        }
      }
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
  private readonly teamScroller = viewChild<ElementRef<HTMLElement>>('teamScroller');
  protected readonly now = this.store.now();
  protected readonly incompleteMessage = BOOKING_INCOMPLETE_MESSAGE;

  protected readonly selection = signal<SlotSelection>(EMPTY_SELECTION);
  protected readonly bookingNotice = signal<string | null>(null);

  /** Photos of the carousel, already in the order the auxiliary chose (S1). */
  protected readonly gallery = computed(() => this.clinicConfig.clinic()?.gallery ?? []);

  /** Short name the page uses for the heading and the alternate texts. */
  protected readonly clinicName = computed(
    () => this.clinicConfig.clinic()?.shortName ?? 'la clínica',
  );

  protected readonly heroTitle = computed(() => {
    const name = this.clinicConfig.clinic()?.shortName;
    return name ? `Agenda tu cita en ${name}` : 'Agenda tu cita';
  });

  /**
   * Subtext of the hero. It names the clinic that answered this host, and stays neutral on a
   * host with no clinic (S7): no clinic's name is baked into the page (L10).
   */
  protected readonly heroPitch = computed(() => {
    const shortName = this.clinicConfig.clinic()?.shortName;
    const opening = shortName ? `escoge tu horario en ${shortName}` : 'escoge tu horario';
    return `Sin llamadas ni esperas: ${opening}, déjanos tu celular y te recordamos por WhatsApp.`;
  });

  /** The clinic mark, used only by the fallback band of a clinic with no photos. */
  protected readonly logoLight = computed(
    () => this.clinicConfig.clinic()?.branding.logoUrl || NEUTRAL_LOGO.src,
  );
  protected readonly logoDark = computed(
    () =>
      this.clinicConfig.clinic()?.branding.logoDarkUrl ||
      this.clinicConfig.clinic()?.branding.logoUrl ||
      NEUTRAL_LOGO_DARK.src,
  );

  /** S21: the real people, in one shape so the repeated row can render them. */
  protected readonly team = computed<TeamMember[]>(() => [
    ...this.dentists().map((dentist) => ({
      key: `d-${dentist.id}`,
      kind: 'dentist' as const,
      person: dentist,
      name: dentist.name,
      role: dentist.specialty,
      photoUrl: dentist.photoUrl ?? null,
      initials: dentist.initials,
    })),
    ...this.assistants().map((assistant) => ({
      key: `a-${assistant.id}`,
      kind: 'assistant' as const,
      person: assistant,
      name: assistant.name,
      role: assistant.position,
      photoUrl: assistant.photoUrl ?? null,
      initials: assistant.initials,
    })),
  ]);

  /** The row is the people three times; the middle copy is the real one for assistive tech. */
  protected readonly teamSlides = computed(() => {
    const team = this.team();
    return team.length < 2 ? team : [...team, ...team, ...team];
  });

  private teamPeriod = 0;
  private teamRecenterTimer: ReturnType<typeof setTimeout> | null = null;

  protected readonly selectedDentist = signal<Dentist | null>(null);
  private dentistTrigger: HTMLButtonElement | null = null;

  protected readonly selectedAssistant = signal<Assistant | null>(null);
  private assistantTrigger: HTMLButtonElement | null = null;

  ngOnInit(): void {
    void this.store.ensureCatalogs();
  }

  constructor() {
    // The team arrives after the first render, so the row is centred on its middle copy as
    // soon as it exists: the visitor never starts on a decorative copy.
    effect(() => {
      const el = this.teamScroller()?.nativeElement;
      const count = this.team().length;
      if (!el || count < 2) return;
      const cards = el.querySelectorAll<HTMLElement>('li');
      if (cards.length < count * 2) return;
      const period = cards[count].offsetLeft - cards[0].offsetLeft;
      if (period <= 0) return;
      this.teamPeriod = period;
      el.scrollLeft = period;
    });
  }

  ngOnDestroy(): void {
    if (this.teamRecenterTimer !== null) clearTimeout(this.teamRecenterTimer);
  }

  protected onSelectionChange(next: SlotSelection): void {
    this.selection.set(next);
    if (this.bookingNotice()) this.bookingNotice.set(null);
  }

  /** S3: hand the chosen slot over to the second step, or name what is still missing. */
  protected continueBooking(): void {
    const selection = this.selection();
    if (
      !selection.dentistId ||
      !selection.procedureId ||
      !selection.date ||
      !selection.time
    ) {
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

  /** S20/S21: moves the team row by one card; the copies make the movement endless. */
  protected scrollTeam(direction: 1 | -1): void {
    const el = this.teamScroller()?.nativeElement;
    if (!el || typeof el.scrollBy !== 'function') return;
    el.scrollBy({ left: direction * TEAM_CARD_STEP, behavior: 'smooth' });
  }

  /** The first and third copies are decorative: out of the tab order and of the a11y tree. */
  protected isTeamClone(index: number): boolean {
    const count = this.team().length;
    return count >= 2 && Math.floor(index / count) !== 1;
  }

  /** Recentres the row on the middle copy after the movement settles, without a visible jump. */
  protected onTeamScroll(): void {
    if (this.teamRecenterTimer !== null) clearTimeout(this.teamRecenterTimer);
    this.teamRecenterTimer = setTimeout(() => {
      this.teamRecenterTimer = null;
      const el = this.teamScroller()?.nativeElement;
      const period = this.teamPeriod;
      if (!el || period <= 0) return;
      // Keep the visible region inside the middle copy, so the cards on screen are always
      // the real ones and never a decorative clone.
      if (el.scrollLeft >= period * 2) el.scrollLeft -= period;
      else if (el.scrollLeft < period) el.scrollLeft += period;
    }, TEAM_RECENTER_MS);
  }

  protected openMember(member: TeamMember, trigger: HTMLButtonElement): void {
    if (member.kind === 'dentist') this.openDentist(member.person, trigger);
    else this.openAssistant(member.person, trigger);
  }

  protected openAssistant(assistant: Assistant, trigger: HTMLButtonElement): void {
    this.assistantTrigger = trigger;
    this.selectedAssistant.set(assistant);
  }

  protected closeAssistant(): void {
    const trigger = this.assistantTrigger;
    this.assistantTrigger = null;
    this.selectedAssistant.set(null);
    // Return focus after the dialog leaves the DOM, so the card receives it.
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
    // Return focus after the dialog leaves the DOM, so the card receives it.
    if (trigger) setTimeout(() => trigger.focus(), 0);
  }
}
