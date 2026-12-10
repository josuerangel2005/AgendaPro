import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ClinicConfigService } from '../../../core/clinic/clinic-config.service';
import { SiteContent, visibleBlocks } from '../../../core/clinic/site-content';
import { shiftsForDate, weekSchedule, whatsappLink } from '../../../core/config/clinic';
import { formatTimeFromMinutes, toDateKey } from '../../../core/domain';
import { AppStore } from '../../../core/services/app-store.service';
import { SlotSelection } from '../../../shared/booking/slot-picker';
import { BOOKING_INCOMPLETE_MESSAGE } from '../components/booking-step-one';
import { BookingBlock } from './booking-block';
import { ContactBlock } from './contact-block';
import { CtaBlock } from './cta-block';
import { FaqBlock } from './faq-block';
import { GalleryBlock } from './gallery-block';
import { HeroBlock } from './hero-block';
import { HoursLocationBlock } from './hours-location-block';
import { ImageTextBlock } from './image-text-block';
import { QuickInfoBlock } from './quick-info-block';
import { ServicesBlock } from './services-block';
import { TeamBlock } from './team-block';
import { TestimonialsBlock } from './testimonials-block';
import { TextBlock } from './text-block';

const EMPTY_SELECTION: SlotSelection = { dentistId: '', procedureId: '', date: '', time: '' };

/**
 * Renders the blocks of the site document in order (S7), skipping the hidden ones.
 * Every block keeps its own section and its own anchor; the store state the blocks
 * share (booking selection, catalogs) lives here so a block stays presentational.
 */
@Component({
  selector: 'app-site-blocks',
  imports: [
    BookingBlock,
    ContactBlock,
    CtaBlock,
    FaqBlock,
    GalleryBlock,
    HeroBlock,
    HoursLocationBlock,
    ImageTextBlock,
    QuickInfoBlock,
    ServicesBlock,
    TeamBlock,
    TestimonialsBlock,
    TextBlock,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (block of blocks(); track block.id) {
      @switch (block.type) {
        @case ('hero') {
          <app-hero-block
            [block]="block"
            [site]="site()"
            [clinicName]="clinicName()"
            [todayHours]="todayHours()"
            [open]="openState().open"
            [openLabel]="openState().label"
          />
        }
        @case ('quickInfo') {
          <app-quick-info-block
            [block]="block"
            [site]="site()"
            [todayHours]="todayHours()"
            [address]="address()"
            [whatsappNumber]="whatsappNumber()"
            [whatsappUrl]="whatsappUrl()"
          />
        }
        @case ('booking') {
          <app-booking-block
            [block]="block"
            [clinicName]="clinicName()"
            [selection]="selection()"
            [dentists]="store.dentists()"
            [procedures]="store.procedures()"
            [now]="now"
            [notice]="bookingNotice()"
            (valueChange)="onSelectionChange($event)"
            (continueStep)="continueBooking()"
          />
        }
        @case ('services') {
          <app-services-block
            [block]="block"
            [clinicName]="clinicName()"
            [procedures]="store.procedures()"
            (book)="bookProcedure($event)"
          />
        }
        @case ('team') {
          <app-team-block
            [block]="block"
            [clinicName]="clinicName()"
            [dentists]="store.dentists()"
            [assistants]="store.assistants()"
            (bookDentist)="bookWithDentist($event)"
          />
        }
        @case ('hoursLocation') {
          <app-hours-location-block
            [block]="block"
            [clinicName]="clinicName()"
            [address]="address()"
            [open]="openState().open"
            [openLabel]="openState().label"
            [week]="week()"
            [today]="todayNumber()"
            [mapsUrl]="mapsUrl()"
            [wazeUrl]="wazeUrl()"
            [telUrl]="telUrl()"
          />
        }
        @case ('contact') {
          <app-contact-block
            [block]="block"
            [clinicName]="clinicName()"
            [address]="address()"
            [whatsappNumber]="whatsappNumber()"
            [whatsappUrl]="whatsappUrl()"
            [telUrl]="telUrl()"
          />
        }
        @case ('text') {
          <app-text-block [block]="block" [clinicName]="clinicName()" />
        }
        @case ('imageText') {
          <app-image-text-block
            [block]="block"
            [site]="site()"
            [clinicName]="clinicName()"
          />
        }
        @case ('gallery') {
          <app-gallery-block [block]="block" [clinicName]="clinicName()" />
        }
        @case ('faq') {
          <app-faq-block [block]="block" [clinicName]="clinicName()" />
        }
        @case ('cta') {
          <app-cta-block [block]="block" [site]="site()" [clinicName]="clinicName()" />
        }
        @case ('testimonials') {
          <app-testimonials-block [block]="block" [clinicName]="clinicName()" />
        }
      }
    }
  `,
})
export class SiteBlocks {
  readonly site = input.required<SiteContent>();

  protected readonly store = inject(AppStore);
  private readonly clinicConfig = inject(ClinicConfigService);
  private readonly router = inject(Router);

  protected readonly blocks = computed(() => visibleBlocks(this.site()));
  protected readonly clinic = this.clinicConfig.clinic;
  protected readonly now = this.store.now();

  protected readonly selection = signal<SlotSelection>(EMPTY_SELECTION);
  protected readonly bookingNotice = signal<string | null>(null);

  protected readonly clinicName = computed(
    () => this.clinic()?.shortName || this.clinic()?.name || 'tu clínica',
  );
  protected readonly address = computed(() => this.clinic()?.address ?? '');
  protected readonly whatsappNumber = computed(() => this.clinic()?.whatsapp ?? '');
  protected readonly whatsappUrl = computed(() => {
    const whatsapp = this.whatsappNumber();
    return whatsapp ? whatsappLink(whatsapp) : '';
  });
  protected readonly telUrl = computed(() => {
    const phone = this.clinic()?.phone ?? '';
    const digits = phone.replace(/[^\d+]/g, '');
    return digits ? 'tel:' + digits : '';
  });
  protected readonly todayHours = computed(() => {
    const shifts = shiftsForDate(this.clinic(), toDateKey(this.now));
    return shifts.length > 0
      ? shifts.map((shift) => this.windowText(shift.start, shift.end)).join(' y ')
      : 'Cerrado hoy';
  });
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
  protected readonly week = computed(() => weekSchedule(this.clinic()));
  protected readonly todayNumber = computed(() => this.now.getDay());
  protected readonly mapsUrl = computed(
    () =>
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(this.address())}`,
  );
  protected readonly wazeUrl = computed(
    () => `https://waze.com/ul?q=${encodeURIComponent(this.address())}`,
  );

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
    this.scrollTo(this.bookingAnchor());
  }

  /**
   * A dentist preselects himself only after a procedure exists; without one the page just
   * scrolls to the booking, where the catalog is the first step.
   */
  protected bookWithDentist(dentistId: string): void {
    if (this.selection().procedureId) {
      this.selection.update((selection) => ({ ...selection, dentistId }));
    }
    this.scrollTo(this.bookingAnchor());
  }

  private bookingAnchor(): string {
    return this.blocks().find((block) => block.type === 'booking')?.anchor ?? 'agendar';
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
