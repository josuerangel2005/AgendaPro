import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PRODUCT_NAME } from '../../core/clinic/clinic-branding';
import { ClinicConfigService } from '../../core/clinic/clinic-config.service';
import { cn } from './class-names';

/**
 * Image the header paints: its source plus the box the browser reserves before it loads.
 * The packaged mark is ours, so its box is known; a clinic logo travels from Cloudinary at
 * whatever size it was uploaded, so its box is left to the image itself.
 */
interface LogoImage {
  readonly src: string;
  readonly width: number | null;
  readonly height: number | null;
}

/** Neutral mark packaged with the app (S7), used when the clinic sets no logo of its own. */
export const NEUTRAL_LOGO: LogoImage = { src: 'brand/agendapro-logo.svg', width: 40, height: 40 };

/** `branding.logoUrl` when the clinic has one, the packaged mark otherwise. */
function logoImage(logoUrl: string | null | undefined, fallback: LogoImage): LogoImage {
  return logoUrl ? { src: logoUrl, width: null, height: null } : fallback;
}

/**
 * Clinic logo linking home. The images are decorative (`alt=""`) because the link's
 * aria-label already names it. Both come from the loaded clinic (S7); the app ships only
 * the neutral mark, so a host with a clinic of its own never shows another clinic's brand.
 */
@Component({
  selector: 'app-logo',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // `min-w-0` lets the host shrink below its content width; without it the
  // product name's `truncate` never takes effect and a narrow header overflows.
  host: { class: 'min-w-0' },
  template: `
    <a [routerLink]="href()" [class]="linkClass()" [attr.aria-label]="ariaLabel()">
      @if (compact()) {
        <img
          src="brand/agendapro-icon-192.png"
          alt=""
          width="192"
          height="192"
          class="size-10 shrink-0 rounded-full"
        />
      } @else {
        <!-- The clinic's own mark, or the packaged one when it has none. -->
        <img
          [src]="light().src"
          [attr.width]="light().width"
          [attr.height]="light().height"
          alt=""
          class="h-10 w-auto max-w-[9rem] shrink-0 object-contain sm:max-w-[12rem] lg:max-w-none"
        />
        <!-- Hidden on phones: the logo already identifies the site and the controls need the room. -->
        <span
          class="hidden min-w-0 truncate border-l border-border pl-2 text-xs font-medium text-muted-foreground sm:block"
          >{{ productName }}</span
        >
      }
    </a>
  `,
})
export class Logo {
  readonly href = input('/');
  readonly compact = input(false);
  /**
   * Keep the product's own mark even when the host resolves a clinic: the platform panel
   * administers every clinic and must not wear the brand of whichever one the host names.
   */
  readonly neutral = input(false);
  /** Extra classes for the link (prototype `className`). */
  readonly extraClass = input('');

  /** Clinic of this host (S1); `null` on a host whose clinic has not answered yet. */
  private readonly clinic = inject(ClinicConfigService).clinic;

  protected readonly productName = PRODUCT_NAME;
  protected readonly light = computed(() =>
    this.neutral() ? NEUTRAL_LOGO : logoImage(this.clinic()?.branding.logoUrl, NEUTRAL_LOGO),
  );
  /**
   * The clinic short name when there is one, so the link says where it goes; the product
   * name always stays, because it is the text the visitor can see (axe
   * label-content-name-mismatch).
   */
  protected readonly ariaLabel = computed(() => {
    const clinicName = this.neutral() ? null : this.clinic()?.shortName;
    return clinicName
      ? `${clinicName} ${PRODUCT_NAME}, ir al inicio`
      : `${PRODUCT_NAME}, ir al inicio`;
  });

  protected linkClass(): string {
    return cn(
      'flex min-w-0 items-center gap-2 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card',
      this.extraClass(),
    );
  }
}
