import { DOCUMENT } from '@angular/common';
import { Component, effect, inject } from '@angular/core';
import { Meta } from '@angular/platform-browser';
import { RouterOutlet } from '@angular/router';
import {
  applyClinicAccentColor,
  applyClinicChartColors,
  applyClinicPrimaryColor,
  NEUTRAL_DESCRIPTION,
} from './core/clinic/clinic-branding';
import { ClinicConfigService } from './core/clinic/clinic-config.service';

/**
 * Root shell. Besides the outlet it carries the brand of the clinic this host serves
 * (S7): the primary colour on `:root` and the description from the loaded configuration.
 * `index.html` keeps the neutral «AgendaPro» and neutral description, so a crawler that
 * does not run JS sees the product and never another clinic's name.
 *
 * The title of the tab is not written here: `ClinicTitleStrategy` owns it, because the router
 * re-applies it on every navigation and two writers would take turns on it.
 */
@Component({
  imports: [RouterOutlet],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
  // Pages are flex columns that fill the body (`min-h-dvh flex flex-col` in index.html).
  host: { class: 'flex flex-1 flex-col' },
})
export class App {
  private readonly document = inject(DOCUMENT);
  private readonly meta = inject(Meta);
  private readonly clinicConfig = inject(ClinicConfigService);
  private readonly clinic = this.clinicConfig.clinic;
  private readonly status = this.clinicConfig.status;

  constructor() {
    effect(() => {
      const status = this.status();
      const clinic = this.clinic();
      // A colour the clinic did not send, or one that misses AA against white, removes
      // the property again: the palette of `styles.css` paints the primary then.
      applyClinicPrimaryColor(
        this.document.documentElement,
        clinic?.branding.primaryColor ?? null,
      );
      applyClinicAccentColor(
        this.document.documentElement,
        clinic?.branding.accentColor ?? null,
      );
      // The report chart is a ramp of the primary hue: same colour decision, same bar.
      applyClinicChartColors(
        this.document.documentElement,
        clinic?.branding.primaryColor ?? null,
      );
      this.meta.updateTag({
        name: 'description',
        content: clinic?.branding.siteDescription ?? NEUTRAL_DESCRIPTION,
      });
      if (status === 'product') {
        // The product's own site reuses the mark of its header as the tab icon. A clinic
        // host never reaches `product`, so its own favicon or the neutral one stays put.
        this.applyFavicon(PRODUCT_FAVICON);
        this.setFaviconLinks('link[rel="apple-touch-icon"]', PRODUCT_FAVICON);
      } else {
        this.applyFavicon(clinic?.branding.faviconUrl ?? null);
      }
    });
  }

  /**
   * Paints the clinic tab icon when it has one. `index.html` ships the neutral icons; the
   * clinic's own favicon lives in Cloudinary, so it replaces the icon links once the
   * configuration is loaded. A clinic without a favicon keeps the neutral one.
   */
  private applyFavicon(url: string | null): void {
    if (!url) return;
    this.setFaviconLinks('link[rel="icon"]', url, faviconType(url));
  }

  private setFaviconLinks(selector: string, url: string, type?: string): void {
    this.document.head.querySelectorAll<HTMLLinkElement>(selector).forEach((link) => {
      link.href = url;
      if (type) link.type = type;
    });
  }
}

/** Mark of the product landing header, reused as its tab icon. */
const PRODUCT_FAVICON = 'brand/agendapro-mark.png';

/** Content type of the tab icon from its URL, so the browser does not have to sniff it. */
function faviconType(url: string): string {
  const path = url.split('?')[0].toLowerCase();
  if (path.endsWith('.ico')) return 'image/x-icon';
  if (path.endsWith('.jpg') || path.endsWith('.jpeg')) return 'image/jpeg';
  if (path.endsWith('.webp')) return 'image/webp';
  return 'image/png';
}
