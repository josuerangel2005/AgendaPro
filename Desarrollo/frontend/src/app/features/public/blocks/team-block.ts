import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { LucideArrowRight, LucideChevronLeft, LucideChevronRight } from '@lucide/angular';
import { HighlightedText } from './highlighted-text';
import { Assistant, Dentist } from '../../../core/models';
import { SiteBlock, TeamData, fillClinic } from '../../../core/clinic/site-content';
import { AssistantDetailDialog } from '../components/assistant-detail-dialog';
import { DentistDetailDialog } from '../components/dentist-detail-dialog';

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
 * Team block (S3): the real people of the clinic, in a looping row, with the profile
 * dialog of each one. Nobody is invented and no schedule is printed here.
 */
@Component({
  selector: 'app-team-block',
  imports: [
    AssistantDetailDialog,
    DentistDetailDialog,
    HighlightedText,
    LucideArrowRight,
    LucideChevronLeft,
    LucideChevronRight,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (team().length > 0) {
      <section
        [id]="block().anchor"
        class="scroll-mt-24 bg-brand-soft py-24"
        [attr.aria-labelledby]="block().anchor + '-title'"
      >
        <div class="public-container">
          <div class="mb-10 flex flex-col gap-2">
            <p class="text-xs font-semibold uppercase tracking-widest text-primary">
              Nuestro equipo
            </p>
            <h2
              [id]="block().anchor + '-title'"
              class="text-3xl font-semibold tracking-tight text-balance text-foreground @min-[40rem]:text-4xl"
            >
              <app-highlighted-text [text]="text(data().title)" />
            </h2>
            @if (data().subtitle) {
              <p class="max-w-xl leading-relaxed text-muted-foreground">
                {{ text(data().subtitle) }}
              </p>
            }
          </div>

          <div class="relative mt-8 @min-[40rem]:px-14 @min-[64rem]:mt-12">
            @if (team().length > 1) {
              <button
                type="button"
                (click)="scrollTeam(-1)"
                aria-label="Ver el personal anterior"
                class="absolute left-0 top-1/2 z-10 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-card shadow-sm outline-none transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring @min-[40rem]:flex"
              >
                <svg lucideChevronLeft class="size-5" aria-hidden="true"></svg>
              </button>
              <button
                type="button"
                (click)="scrollTeam(1)"
                aria-label="Ver más personal"
                class="absolute right-0 top-1/2 z-10 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-card shadow-sm outline-none transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring @min-[40rem]:flex"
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
                    @if (data().showSpecialty ?? true) {
                      <p class="text-sm text-primary">{{ member.role }}</p>
                    }
                  </div>
                  <p class="text-sm leading-relaxed text-muted-foreground">
                    {{ member.description }}
                  </p>
                  <div class="mt-auto flex items-center justify-between gap-3 pt-1">
                    @if (member.kind === 'dentist') {
                      <button
                        type="button"
                        (click)="bookDentist.emit(member.id)"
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
  `,
})
export class TeamBlock implements OnDestroy {
  readonly block = input.required<SiteBlock>();
  readonly clinicName = input.required<string>();
  readonly dentists = input.required<Dentist[]>();
  readonly assistants = input.required<Assistant[]>();

  readonly bookDentist = output<string>();

  readonly data = computed(() => this.block().data as TeamData);

  /** The real people, dentists then assistants, in one shape the grid can render. */
  readonly team = computed<TeamMember[]>(() => [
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
  readonly teamSlides = computed(() => {
    const people = this.team();
    return people.length < 2 ? people : [...people, ...people, ...people];
  });

  private readonly teamScroller = viewChild<ElementRef<HTMLElement>>('teamScroller');
  private teamPeriod = 0;
  private teamRecenterTimer: ReturnType<typeof setTimeout> | null = null;

  readonly selectedDentist = signal<Dentist | null>(null);
  private dentistTrigger: HTMLButtonElement | null = null;
  readonly selectedAssistant = signal<Assistant | null>(null);
  private assistantTrigger: HTMLButtonElement | null = null;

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

  protected text(value: string): string {
    return fillClinic(value, this.clinicName());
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

  protected firstName(name: string): string {
    const words = name.split(/\s+/).filter((word) => word && !word.endsWith('.'));
    return words[0] ?? name;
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
}
