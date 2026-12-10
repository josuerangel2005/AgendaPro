import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  effect,
  inject,
} from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { ClinicConfigService } from '../../../core/clinic/clinic-config.service';
import { DEFAULT_SITE, SiteSeo, resolveImageUrl } from '../../../core/clinic/site-content';
import { AppStore } from '../../../core/services/app-store.service';
import { PublicFooter, PublicHeader } from '../../../shared/ui/public-header';
import { SiteBlocks } from '../blocks/site-blocks';

/**
 * The home page of one clinic: the header, the ordered blocks of the site document and
 * the footer. The blocks own their markup; this page only loads the catalogs and falls
 * back to the default document when an older backend sends no `site`.
 */
@Component({
  selector: 'app-landing-page',
  imports: [PublicHeader, PublicFooter, SiteBlocks],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-1 flex-col @container' },
  template: `
    <header appPublicHeader></header>
    <!-- The body already paints the canvas; each page shell re-asserts it so a card is a card here. -->
    <main class="canvas flex-1">
      <app-site-blocks [site]="site()" />
    </main>
    <footer appPublicFooter></footer>
  `,
})
export class LandingPage implements OnInit {
  private readonly store = inject(AppStore);
  private readonly clinicConfig = inject(ClinicConfigService);
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);

  /** The description before this document touched it, for the fallback. */
  private readonly defaultDescription = this.meta.getTag('name="description"')?.content ?? null;

  /** The saved document, or the default copy when the clinic (or the backend) has none. */
  protected readonly site = computed(() => this.clinicConfig.clinic()?.site ?? DEFAULT_SITE);

  constructor() {
    // S7: apply the published SEO metadata client-side; without it, keep the defaults.
    effect(() => this.applySeo(this.site().seo));
  }

  ngOnInit(): void {
    void this.store.ensureCatalogs();
  }

  private applySeo(seo: SiteSeo | undefined): void {
    const pageTitle = seo?.title?.trim();
    if (pageTitle) {
      this.title.setTitle(pageTitle);
      this.meta.updateTag({ property: 'og:title', content: pageTitle });
    } else {
      // The clinic title strategy stays the single writer of the tab title (S7).
      this.meta.removeTag('property="og:title"');
    }

    const description = seo?.description?.trim();
    if (description) {
      this.meta.updateTag({ name: 'description', content: description });
      this.meta.updateTag({ property: 'og:description', content: description });
    } else {
      if (this.defaultDescription) {
        this.meta.updateTag({ name: 'description', content: this.defaultDescription });
      } else {
        this.meta.removeTag('name="description"');
      }
      this.meta.removeTag('property="og:description"');
    }

    if (seo?.image) {
      this.meta.updateTag({
        property: 'og:image',
        content: resolveImageUrl(seo.image.url),
      });
    } else {
      this.meta.removeTag('property="og:image"');
    }
  }
}
