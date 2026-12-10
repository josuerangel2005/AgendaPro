import { ChangeDetectionStrategy, Component, OnInit, computed, inject } from '@angular/core';
import { ClinicConfigService } from '../../../core/clinic/clinic-config.service';
import { DEFAULT_SITE } from '../../../core/clinic/site-content';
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
  host: { class: 'flex flex-1 flex-col' },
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

  /** The saved document, or the default copy when the clinic (or the backend) has none. */
  protected readonly site = computed(() => this.clinicConfig.clinic()?.site ?? DEFAULT_SITE);

  ngOnInit(): void {
    void this.store.ensureCatalogs();
  }
}
