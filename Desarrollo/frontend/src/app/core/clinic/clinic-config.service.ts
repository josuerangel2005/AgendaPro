import { DOCUMENT } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { toApiError } from '../api/api-error';
import { Clinic } from '../models';
import { clinicRequestTarget, clinicSlugFromHostname } from './clinic-slug';
import { isPlatformHost } from './platform-host';
import type { SiteContent } from './site-content';

/**
 * State of the clinic configuration every screen depends on. Two hosts name no clinic and
 * must not paint another tenant's brand: `platform` is the operator's panel (S8) and
 * `product` is the SaaS site, the one a bare `localhost` or an address serves.
 */
export type ClinicStatus = 'loading' | 'ready' | 'notFound' | 'error' | 'platform' | 'product';

/** Exact message of the not-found page (S1: «Clínica no encontrada.»). */
export const CLINIC_NOT_FOUND_MESSAGE = 'Clínica no encontrada.';

/** One opening window; `start`/`end` are `HH:mm` strings, `end` exclusive. */
export interface ClinicShift {
  name: string;
  start: string;
  end: string;
}

/** Opening windows of one weekday, `dayOfWeek` 1 = Monday … 7 = Sunday. */
export interface ClinicScheduleDay {
  dayOfWeek: number;
  shifts: ClinicShift[];
}

/** Logo, tab icon and colour of the clinic; the logo is absent when it is not set. */
export interface ClinicBranding {
  logoUrl: string | null;
  primaryColor: string;
  accentColor: string;
  siteDescription: string;
  /** Tab icon stored in Cloudinary; absent on the fixtures that predate it. */
  faviconUrl?: string | null;
}

/** One photo of the home carousel, already in the order the auxiliary chose. */
export interface ClinicGalleryImage {
  id: number;
  url: string;
  /** Description written by the auxiliary; absent when she left it empty. */
  alt: string | null;
  position: number;
}

/** `GET /api/v1/public/clinic`: the `Clinic` contact data plus schedule, branding and policy. */
export interface ClinicConfig extends Clinic {
  slug: string;
  timeZone: string;
  countryCode: string;
  schedule: ClinicScheduleDay[];
  branding: ClinicBranding;
  gallery: ClinicGalleryImage[];
  privacyPolicy: string;
  /** Editable site document; absent only when an older backend sends no `site`. */
  site?: SiteContent;
}

/**
 * Fields the settings screen saves in place. `branding` is merged key by key, so an
 * omitted key keeps the value the clinic already had.
 */
export type ClinicPatch = Partial<Omit<ClinicConfig, 'branding'>> & {
  branding?: Partial<ClinicBranding>;
};

/**
 * Clinic configuration of the current host (S1). The app initializer awaits
 * `load()` before the first screen renders; the whole site then reads `clinic()`.
 * The schedule is for display only: which slots exist is still decided by the API (S3).
 */
@Injectable({ providedIn: 'root' })
export class ClinicConfigService {
  private readonly http = inject(HttpClient);
  private readonly document = inject(DOCUMENT);
  private readonly state = signal<ClinicStatus>('loading');
  private readonly config = signal<ClinicConfig | null>(null);
  private pending: Promise<ClinicConfig | null> | null = null;

  private readonly productLanding = signal(false);
  readonly status = computed(() => this.productLanding() ? 'product' : this.state());
  readonly clinic = computed(() => this.productLanding() ? null : this.config());
  /** Clinic requested by `location.hostname`; `null` on a bare host or an IP. */
  readonly slug = computed(() => clinicSlugFromHostname(this.document.location?.hostname ?? ''));
  /**
   * Host of the platform panel (S8): no clinic exists there, so its 404 is not
   * «Clínica no encontrada.» and there is nothing to request.
   */
  private readonly platformHost = computed(() =>
    isPlatformHost(this.document.location?.hostname ?? ''),
  );
  /**
   * Host of the product's own site: it names no clinic, so asking the API would answer
   * with the default clinic of the stack and paint its colour and its description on a
   * page that speaks for the SaaS. See `product-host.guard`.
   */
  readonly productHost = computed(() =>
    !this.platformHost() && clinicRequestTarget(this.document.location?.hostname ?? '') === null,
  );

  /**
   * Loads the clinic once and shares the result with every caller.
   * The promise never rejects: 404 means «Clínica no encontrada.» and any other
   * failure leaves the rest of the site usable instead of blocking startup.
   */
  load(pathname = this.document.location?.pathname ?? '/'): Promise<ClinicConfig | null> {
    this.productLanding.set(this.productHost() && pathname === '/');
    if (this.productLanding()) return Promise.resolve(null);
    this.pending ??= this.fetch();
    return this.pending;
  }

  /**
   * Updates the shared clinic with what the settings screen just saved, so the sidebar,
   * the header, the tab icon and the colours follow without a reload. It is a no-op
   * before the first `load()`: the public configuration is still the source of truth.
   */
  patch(changes: ClinicPatch): void {
    const current = this.config();
    if (!current) return;
    const { branding, ...rest } = changes;
    const changedBranding = Object.fromEntries(
      Object.entries(branding ?? {}).filter(([, value]) => value !== undefined),
    ) as Partial<ClinicBranding>;
    this.config.set({
      ...current,
      ...rest,
      branding: { ...current.branding, ...changedBranding },
    });
  }

  private async fetch(): Promise<ClinicConfig | null> {
    if (this.platformHost()) {
      // The platform host has no clinic by design: the API answers 404 clinic_not_found
      // there on purpose, and asking would only turn that answer into a false
      // «Clínica no encontrada.» on the panel and on the login.
      this.state.set('platform');
      return null;
    }
    try {
      const config = await firstValueFrom(this.http.get<ClinicConfig>('/api/v1/public/clinic'));
      this.config.set(config);
      this.state.set('ready');
      return config;
    } catch (error) {
      this.state.set(toApiError(error).status === 404 ? 'notFound' : 'error');
      return null;
    }
  }
}
