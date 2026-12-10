import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { LucideLockKeyhole, LucideMenu, LucideMessageCircle, LucideX } from '@lucide/angular';
import { ClinicConfigService } from '../../core/clinic/clinic-config.service';
import {
  DEFAULT_SITE,
  SiteContent,
  fillClinic,
  headerCta,
  headerNavItems,
} from '../../core/clinic/site-content';
import { scheduleLines, whatsappLink } from '../../core/config/clinic';
import { NEUTRAL_LOGO } from './logo';

/** Digits of a phone number, so the same number written two ways is still one number. */
function digitsOnly(value: string): string {
  return value.replace(/\D/g, '');
}

@Component({
  selector: 'header[appPublicHeader]',
  imports: [RouterLink, RouterLinkActive, LucideLockKeyhole, LucideMenu, LucideMessageCircle, LucideX],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'z-40 border-b border-border bg-background/90 backdrop-blur',
    '[class.sticky]': 'stickyHeader()',
    '[class.top-0]': 'stickyHeader()',
    '(document:keydown.escape)': 'onEscape()',
  },
  template: `
    <div class="public-container flex h-16 items-center justify-between gap-3">
      <!-- The clinic of this host: its mark, its name and its own tagline. -->
      <a
        routerLink="/"
        [attr.aria-label]="brandLabel()"
        class="flex min-w-0 items-center gap-2.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      >
        <img
          [src]="logo()"
          alt=""
          class="h-9 w-auto max-w-[9rem] shrink-0 object-contain"
        />
        <span class="hidden min-w-0 flex-col leading-tight @min-[40rem]:flex">
          <span class="truncate text-base font-semibold tracking-tight text-foreground">{{
            clinicName()
          }}</span>
          <!-- A real space between name and tagline: axe joins the visible text of both spans
               without a separator, and the accessible name must contain the visible words. -->
          {{ ' ' }}
          <span class="truncate text-xs text-muted-foreground">{{ tagline() }}</span>
        </span>
      </a>

      <!-- The sections of the landing. On another route the plain href loads the landing at
           the fragment; on the landing jump only scrolls. -->
      <nav aria-label="Principal" class="hidden items-center gap-1 @min-[64rem]:flex">
        @for (link of links(); track $index) {
          <a
            [href]="link.href"
            (click)="jump($event, link.anchor)"
            class="rounded-full px-3 py-2 text-sm font-medium text-muted-foreground outline-none transition-colors hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            {{ link.label }}
          </a>
        }
      </nav>

      <div class="flex shrink-0 items-center gap-2">
        <!-- Hidden on /ingreso: the login page already states it in its h1. -->
        <span class="hidden @min-[48rem]:block">
          <a
            routerLink="/ingreso"
            routerLinkActive
            #staffLink="routerLinkActive"
            [class.hidden]="staffLink.isActive"
            class="flex min-h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-input bg-background px-3 text-sm font-medium text-foreground outline-none transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background @min-[40rem]:px-4"
          >
            <svg lucideLockKeyhole class="size-4 shrink-0" aria-hidden="true"></svg>
            <span>Personal</span>
          </a>
        </span>

        @if (cta(); as call) {
          <a
            [href]="call.href"
            (click)="jump($event, call.anchor)"
            class="inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground outline-none transition-colors hover:bg-brand-deep focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            {{ call.label }}
          </a>
        }

        <button
          #menuButton
          type="button"
          class="flex size-11 items-center justify-center rounded-full border border-input bg-background text-foreground outline-none transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background @min-[64rem]:hidden"
          aria-controls="public-mobile-nav"
          [attr.aria-expanded]="menuOpen()"
          [attr.aria-label]="menuOpen() ? 'Cerrar menú' : 'Abrir menú'"
          (click)="toggleMenu()"
        >
          @if (menuOpen()) {
            <svg lucideX class="size-5" aria-hidden="true"></svg>
          } @else {
            <svg lucideMenu class="size-5" aria-hidden="true"></svg>
          }
        </button>
      </div>
    </div>

    @if (whatsappShortcut()) {
      <a
        [href]="waShortcutUrl()"
        target="_blank"
        rel="noopener"
        aria-label="Escríbenos por WhatsApp"
        class="fixed bottom-5 right-5 z-50 flex size-12 items-center justify-center rounded-full bg-success text-white shadow-lg outline-none transition-transform hover:scale-105 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      >
        <svg lucideMessageCircle class="size-6" aria-hidden="true"></svg>
      </a>
    }

    @if (menuOpen()) {
      <nav
        id="public-mobile-nav"
        aria-label="Menú"
        class="border-t border-border bg-background @min-[64rem]:hidden"
      >
        <ul class="public-container flex flex-col py-2 text-sm">
          @for (link of links(); track $index) {
            <li>
              <a
                #firstMenuLink
                [href]="link.href"
                (click)="onMobileLink($event, link.anchor)"
                class="block rounded-md px-2 py-3 font-medium text-foreground outline-none transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring"
              >
                {{ link.label }}
              </a>
            </li>
          }
          <li>
            <a
              routerLink="/ingreso"
              (click)="closeMenu()"
              class="block rounded-md px-2 py-3 text-muted-foreground outline-none transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring"
            >
              Ingreso del personal
            </a>
          </li>
        </ul>
      </nav>
    }
  `,
})
export class PublicHeader {
  private readonly clinicConfig = inject(ClinicConfigService);

  protected readonly clinic = this.clinicConfig.clinic;
  protected readonly clinicName = computed(
    () => this.clinic()?.shortName || this.clinic()?.name || '',
  );
  protected readonly tagline = computed(() => this.clinic()?.branding.siteDescription ?? '');
  protected readonly logo = computed(() => this.clinic()?.branding.logoUrl || NEUTRAL_LOGO.src);
  /**
   * Accessible name of the logo link. It repeats the visible name and tagline so that
   * `label-content-name-mismatch` holds: axe requires every visible word of the link to
   * be part of its name, and the tagline prints next to the clinic name on desktop.
   */
  protected readonly brandLabel = computed(() => {
    const name = this.clinicName();
    if (!name) return 'Ir al inicio';
    const tagline = this.tagline().trim();
    return `${tagline ? `${name} ${tagline}` : name}, ir al inicio`;
  });

  /** Sections of the landing, resolved from the saved document (S2). */
  protected readonly links = computed(() =>
    headerNavItems(this.site()).map((link) => ({
      ...link,
      label: fillClinic(link.label, this.clinicName()),
    })),
  );

  /** Draft document supplied by the site editor preview (S4). */
  readonly siteOverride = input<SiteContent | null>(null);

  /** The document of this host, or the default copy when an older backend sends none. */
  protected readonly site = computed(
    () => this.siteOverride() ?? this.clinic()?.site ?? DEFAULT_SITE,
  );

  /** Whether the header stays fixed while scrolling (S6, default true). */
  protected readonly stickyHeader = computed(() => this.site().header.sticky ?? true);

  /** Floating WhatsApp shortcut (S6, default false) shown only when the clinic has a number. */
  protected readonly whatsappShortcut = computed(
    () => this.site().header.whatsappShortcut === true && (this.clinic()?.whatsapp ?? '').length > 0,
  );
  protected readonly waShortcutUrl = computed(() => {
    const whatsapp = this.clinic()?.whatsapp ?? '';
    return whatsapp ? whatsappLink(whatsapp) : '';
  });

  /** Header call to action, or nothing when its target is a hidden or missing block. */
  protected readonly cta = computed(() => {
    const call = headerCta(this.site());
    return call ? { ...call, label: fillClinic(call.label, this.clinicName()) } : null;
  });

  protected readonly menuOpen = signal(false);
  private readonly menuButton = viewChild<ElementRef<HTMLButtonElement>>('menuButton');
  private readonly firstMenuLink = viewChild<ElementRef<HTMLAnchorElement>>('firstMenuLink');

  protected toggleMenu(): void {
    if (this.menuOpen()) {
      this.closeMenu();
      return;
    }
    this.menuOpen.set(true);
    // The panel is in the DOM only after change detection, so focus lands on the next tick.
    setTimeout(() => this.firstMenuLink()?.nativeElement.focus(), 0);
  }

  /** Closes the panel; `restoreFocus` returns the focus to the trigger (Escape). */
  protected closeMenu(restoreFocus = false): void {
    if (!this.menuOpen()) return;
    this.menuOpen.set(false);
    if (restoreFocus) setTimeout(() => this.menuButton()?.nativeElement.focus(), 0);
  }

  protected onEscape(): void {
    this.closeMenu(true);
  }

  /** A section link closes the panel before the page scrolls to its target. */
  protected onMobileLink(event: Event, anchor: string | null): void {
    this.closeMenu();
    this.jump(event, anchor);
  }

  /**
   * Scrolls to a section of the landing when it is already on screen; on any other route
   * the plain href is left alone and the browser loads the landing at the anchor.
   */
  protected jump(event: Event, anchor: string | null): void {
    if (!anchor) return;
    const target = document.getElementById(anchor);
    if (!target) return;
    event.preventDefault();
    if (typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }
}

@Component({
  selector: 'footer[appPublicFooter]',
  imports: [],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // The page closes in the clinic's deep tone, the only full field of colour on the page.
  host: { class: 'mt-auto rounded-t-[var(--r-lg)] bg-brand-deep text-white/80' },
  template: `
    <div
      class="public-container flex flex-col gap-8 py-10 text-sm @min-[48rem]:flex-row @min-[48rem]:items-start @min-[48rem]:justify-between @min-[48rem]:gap-12"
    >
      <!-- Left: who the clinic is, then the invitation that closes the page. -->
      <div class="@min-[48rem]:max-w-sm">
        <!-- The mark sits on a white plate: the clinic uploads a dark wordmark that would
             disappear on this field. Decorative: the clinic name is printed right below. -->
        <span class="inline-flex rounded-lg bg-white px-2.5 py-2">
          <img [src]="logoLight()" alt="" class="h-8 w-auto" />
        </span>
        <p class="mt-3 text-base font-semibold text-white">{{ clinic()?.name }}</p>
        <p class="mt-2 leading-relaxed text-pretty">{{ footerText() }}</p>
      </div>

      <!-- Right: the two groups a visitor needs to reach the clinic or know when it opens. -->
      <div class="flex flex-col gap-8 @min-[40rem]:flex-row @min-[48rem]:justify-end @min-[48rem]:gap-16">
        <div>
          <p class="font-semibold text-white">Contacto</p>
          <ul class="mt-3 flex flex-col gap-2">
            @if (whatsappUrl()) {
              <li>
                <a
                  [href]="whatsappUrl()"
                  target="_blank"
                  rel="noopener"
                  class="rounded-sm underline underline-offset-4 hover:text-white focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-brand-deep"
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
                  class="rounded-sm underline underline-offset-4 hover:text-white focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-brand-deep"
                >
                  Teléfono {{ published }}
                </a>
              </li>
            }
            <li>{{ clinic()?.address }}</li>
          </ul>
        </div>
        <div>
          <p class="font-semibold text-white">Horarios de atención</p>
          <ul class="mt-3 flex flex-col gap-2">
            @for (line of openingHours(); track line) {
              <li>{{ line }}</li>
            }
          </ul>
        </div>
      </div>
    </div>

    <!-- Credits: the clinic closes its own footer above, and the product signs the page
         in the strip the reference site shows underneath. -->
    <div class="public-container">
      <div
        class="flex flex-col items-center gap-2 border-t border-white/15 py-5 text-xs @min-[40rem]:flex-row @min-[40rem]:justify-between"
      >
        <p class="flex items-center gap-2">
          Desarrollado por
          <!-- The packaged product mark, not the clinic's: the credit names AgendaPro. -->
          <img
            src="brand/agendapro-mark.png"
            alt=""
            width="24"
            height="24"
            class="size-6 shrink-0"
          />
          <span class="font-semibold text-white">AgendaPro</span>
        </p>
        <p class="text-center @min-[40rem]:text-right">© 2026 AgendaPro. Todos los derechos reservados.</p>
      </div>
    </div>
  `,
})
export class PublicFooter {
  /** Contact data of the clinic this host serves (S1), never a hardcoded one. */
  protected readonly clinic = inject(ClinicConfigService).clinic;
  /** Draft document supplied by the site editor preview (S4). */
  readonly siteOverride = input<SiteContent | null>(null);
  /** Site document of this clinic, with the packaged default when it publishes none yet. */
  private readonly footerSite = computed(
    () => this.siteOverride() ?? this.clinic()?.site ?? DEFAULT_SITE,
  );
  /** Name the `{clinica}` token of the closing invitation resolves to. */
  private readonly footerClinicName = computed(
    () => this.clinic()?.shortName || this.clinic()?.name || '',
  );
  /**
   * Closing invitation published with the site document (S2), never a hardcoded line, so
   * the site editor owns it like the rest of the public texts.
   */
  protected readonly footerText = computed(() =>
    fillClinic(this.footerSite().footer.text, this.footerClinicName()),
  );
  /**
   * The clinic mark, read from the loaded clinic (S7) instead of a bundled image: a host
   * spans several clinics, so the footer can never print another clinic's brand. A clinic
   * that uploaded no logo gets the packaged mark, the same one the header falls back to.
   */
  protected readonly logoLight = computed(
    () => this.clinic()?.branding.logoUrl || NEUTRAL_LOGO.src,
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
