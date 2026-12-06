import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { LucideLockKeyhole } from '@lucide/angular';
import { ClinicConfigService } from '../../core/clinic/clinic-config.service';
import { scheduleLines, whatsappLink } from '../../core/config/clinic';
import { Logo, NEUTRAL_LOGO, NEUTRAL_LOGO_DARK } from './logo';
import { ThemeToggle } from './theme-toggle';

/** Digits of a phone number, so the same number written two ways is still one number. */
function digitsOnly(value: string): string {
  return value.replace(/\D/g, '');
}

@Component({
  selector: 'header[appPublicHeader]',
  imports: [Logo, LucideLockKeyhole, RouterLink, RouterLinkActive, ThemeToggle],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // A band of card on the canvas, divided by the same hairline every other block uses.
  host: { class: 'border-b border-border bg-card' },
  template: `
    <div class="public-container flex items-center justify-between gap-2 py-2.5 sm:gap-4">
      <app-logo class="shrink-0" />
      <div class="flex min-w-0 items-center gap-1">
        <app-theme-toggle />
        <!-- Hidden on /ingreso: the login page already states it in its h1 (one label per screen). -->
        <a
          routerLink="/ingreso"
          routerLinkActive
          #staffLink="routerLinkActive"
          [class.hidden]="staffLink.isActive"
          class="flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-transparent bg-secondary px-3 text-sm font-medium text-secondary-foreground outline-none hover:bg-secondary/80 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card sm:justify-start sm:bg-transparent sm:text-muted-foreground sm:hover:bg-secondary sm:hover:text-foreground"
        >
          <!-- On a phone the link is the lock alone; from 640 up it adds the full label,
               which keeps the client's copy and the room the three controls need. -->
          <svg lucideLockKeyhole class="size-4 shrink-0" aria-hidden="true"></svg>
          <span class="sr-only sm:not-sr-only">Ingreso del personal</span>
        </a>
      </div>
    </div>
  `,
})
export class PublicHeader {}

@Component({
  selector: 'footer[appPublicFooter]',
  imports: [],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // The same card band as the header, so canvas, content and footer read as one page.
  host: { class: 'mt-auto border-t border-border bg-card' },
  template: `
    <div
      class="public-container flex flex-col gap-8 py-8 text-sm text-muted-foreground md:flex-row md:items-start md:justify-between md:gap-12"
    >
      <!-- Left: who the clinic is, then the invitation that closes the page. -->
      <div class="md:max-w-sm">
        <!-- The same mark the header paints, so both ends of the page identify the clinic
             the same way; the packaged one only fills the gap of a clinic without a logo.
             Decorative: the clinic name is printed right below. -->
        <img [src]="logoLight()" alt="" class="h-10 w-auto dark:hidden" />
        <img [src]="logoDark()" alt="" class="hidden h-10 w-auto dark:block" />
        <p class="mt-2 text-base font-semibold text-foreground">{{ clinic()?.name }}</p>
        <p class="mt-2 leading-relaxed text-pretty">
          ¡No dejes pasar la oportunidad de cuidar tu sonrisa!
        </p>
      </div>

      <!-- Right: the two groups a visitor needs to reach the clinic or know when it opens. -->
      <div class="flex flex-col gap-8 sm:flex-row md:justify-end md:gap-16">
        <div>
          <p class="font-semibold text-foreground">Contacto</p>
          <ul class="mt-3 flex flex-col gap-2">
            @if (whatsappUrl()) {
              <li>
                <a
                  [href]="whatsappUrl()"
                  target="_blank"
                  rel="noopener"
                  class="rounded-sm underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
                >
                  WhatsApp {{ whatsappNumber() }}
                </a>
              </li>
            }
            <!-- The phone the clinic publishes, unless it is the WhatsApp number above.
                 Always a tel: link, so it dials with or without a WhatsApp account. -->
            @if (phone(); as published) {
              <li>
                <a
                  [href]="telUrl()"
                  class="rounded-sm underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
                >
                  Teléfono {{ published }}
                </a>
              </li>
            }
            <li>{{ clinic()?.address }}</li>
          </ul>
        </div>
        <div>
          <p class="font-semibold text-foreground">Horarios de atención</p>
          <ul class="mt-3 flex flex-col gap-2">
            @for (line of openingHours(); track line) {
              <li>{{ line }}</li>
            }
          </ul>
        </div>
      </div>
    </div>
  `,
})
export class PublicFooter {
  /** Contact data of the clinic this host serves (S1), never a hardcoded one. */
  protected readonly clinic = inject(ClinicConfigService).clinic;
  /**
   * The clinic mark, read from the loaded clinic (S7) instead of a bundled image: a host
   * spans several clinics, so the footer can never print another clinic's brand. A clinic
   * that uploaded no logo gets the packaged mark, the same one the header falls back to.
   */
  protected readonly logoLight = computed(
    () => this.clinic()?.branding.logoUrl || NEUTRAL_LOGO.src,
  );
  protected readonly logoDark = computed(
    () =>
      this.clinic()?.branding.logoDarkUrl ||
      this.clinic()?.branding.logoUrl ||
      NEUTRAL_LOGO_DARK.src,
  );
  protected readonly whatsappNumber = computed(() => this.clinic()?.whatsapp ?? '');
  /**
   * Phone the footer publishes, next to the contact data it already prints. Empty when the
   * clinic has none, and when it is the WhatsApp number already printed above it: the same
   * number is never printed twice, and the two are compared by their digits.
   */
  protected readonly phone = computed(() => {
    const phone = (this.clinic()?.phone ?? '').trim();
    if (!phone) return '';
    return digitsOnly(phone) === digitsOnly(this.whatsappNumber()) ? '' : phone;
  });
  /** Opening hours of this clinic as the loaded schedule prints them (S2), never a bundled list. */
  protected readonly openingHours = computed(() => scheduleLines(this.clinic()));
  /** No number, no link: the footer never points `wa.me` at nothing while loading. */
  protected readonly whatsappUrl = computed(() => {
    const whatsapp = this.whatsappNumber();
    return whatsapp ? whatsappLink(whatsapp) : '';
  });
  /**
   * `tel:` link of the published phone, so the number dials instead of having to be
   * copied by hand. The `+` of the country code stays, the punctuation goes.
   */
  protected readonly telUrl = computed(() => {
    const phone = this.phone();
    return phone ? 'tel:' + phone.replace(/[^\d+]/g, '') : '';
  });
}
