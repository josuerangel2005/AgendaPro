/**
 * The two hosts the API treats as the platform, published by
 * `GET /api/v1/public/platform` (`app.platform.domain` and
 * `app.platform.admin-domain`).
 */
export interface PlatformHosts {
  /** `app.platform.domain`: the platform domain itself. */
  domain: string;
  /** `app.platform.admin-domain`: where the platform admin signs in. */
  adminDomain: string;
}

/**
 * Domain of the shipped deployments, used until the API publishes the real one and
 * kept as the fallback when that answer never arrives, so a failed bootstrap cannot
 * make the panel unreachable.
 */
const FALLBACK_DOMAIN = 'agendapro.co';

/** Label the API reserves for the platform panel: `app.platform.admin-domain` = `admin.<platform domain>`. */
const PLATFORM_ADMIN_LABEL = 'admin';

/**
 * Domain of the local stack. Only its `admin` subdomain is the platform panel: the API
 * normalizes a bare `localhost` to no host at all, so `localhost:4200` serves the default
 * clinic — the site of the development machine — and must keep loading a clinic.
 */
const LOCAL_DOMAIN = 'localhost';

/** Hosts published by the API, or `null` while they are unknown (fallback in use). */
let published: PlatformHosts | null = null;

/**
 * Records the hosts the API publishes. `null`, a missing field or a blank value keeps
 * the fallback: a half-read answer must never leave the app without a platform host.
 */
export function setPlatformHosts(hosts: Partial<PlatformHosts> | null | undefined): void {
  const domain = normalizeHost(typeof hosts?.domain === 'string' ? hosts.domain : '');
  if (!domain) {
    published = null;
    return;
  }
  const adminDomain =
    normalizeHost(typeof hosts?.adminDomain === 'string' ? hosts.adminDomain : '') ??
    `${PLATFORM_ADMIN_LABEL}.${domain}`;
  published = { domain, adminDomain };
}

/**
 * Whether `hostname` serves the platform panel instead of a clinic site (S8): the admin
 * host only. The bare platform domain is the product site (CP-RF14-38, see
 * `isProductSiteHost`).
 *
 * A platform host has no clinic by design: the API answers `404` with
 * `{"code":"clinic_not_found"}` for `GET /api/v1/public/clinic` there, on purpose, so that
 * 404 must never turn into «Clínica no encontrada.» and the panel and the login must stay
 * reachable. The platform administrator signs in only on this host.
 *
 * The API also treats `app.platform.domain` as a platform host, but the browser never
 * calls it with that Host: the frontend proxies `/api` to the API's own domain. In the
 * browser the panel is `app.platform.admin-domain` alone. The spellings come from
 * `GET /api/v1/public/platform`, loaded once at bootstrap, so a deployment that changes
 * the domain is recognised without a rebuild; `FALLBACK_DOMAIN` and `admin.localhost`
 * answer until that request returns and whenever it fails. The spelling normalization is
 * the one `ReservedHosts#normalize` applies — trim, lower case, cut at the port, drop
 * blanks.
 */
export function isPlatformHost(hostname: string): boolean {
  const host = normalizeHost(hostname);
  if (!host) return false;
  // The bare development host is a clinic site, never the platform panel — even when
  // the API of that stack names `localhost` as its platform domain.
  if (host === LOCAL_DOMAIN) return false;
  const adminDomain = published?.adminDomain ?? `${PLATFORM_ADMIN_LABEL}.${FALLBACK_DOMAIN}`;
  return host === adminDomain || host === `${PLATFORM_ADMIN_LABEL}.${LOCAL_DOMAIN}`;
}

/**
 * Whether `hostname` serves the product's own site (CP-RF14-38): the platform domain
 * itself and its `www`. Neither names a clinic, so the site never asks the API for one.
 */
export function isProductSiteHost(hostname: string): boolean {
  const host = normalizeHost(hostname);
  if (!host) return false;
  const domain = published?.domain ?? FALLBACK_DOMAIN;
  return host === domain || host === `www.${domain}`;
}

/** A single clinic label under the current platform domain or the local stack. */
export function isPlatformClinicSubdomain(hostname: string): boolean {
  return [published?.domain ?? FALLBACK_DOMAIN, LOCAL_DOMAIN].some((base) => {
    const suffix = `.${base}`;
    return hostname.endsWith(suffix) && !hostname.slice(0, -suffix.length).includes('.');
  });
}

/**
 * Login of the site of clinic `slug` (S4, CP-RF18-02, CP-RF18-05): the platform domain
 * with the slug as its first label, keeping the protocol and port of `baseOrigin`.
 *
 * The confirmation page lives on the product site, which names no clinic: a link or
 * redirect that stays there reaches the fallback clinic (`app.tenancy.default-slug`),
 * never the clinic that was just created. The page therefore links to
 * `{slug}.{domain}/ingreso` — `http://{slug}.localhost:4200` on the local stack,
 * `https://{slug}.{domain}` on a deployment.
 */
export function clinicLoginUrl(slug: string, baseOrigin: string): string {
  const url = new URL(baseOrigin);
  url.hostname = `${slug}.${published?.domain ?? FALLBACK_DOMAIN}`;
  return `${url.origin}/ingreso`;
}

/** Same normalization as `ReservedHosts#normalize`: trim, lower case, no port, no blanks. */
function normalizeHost(hostname: string): string | null {
  if (!hostname) return null;
  const trimmed = hostname.trim().toLowerCase();
  const portSeparator = trimmed.indexOf(':');
  const withoutPort = portSeparator >= 0 ? trimmed.slice(0, portSeparator) : trimmed;
  return withoutPort || null;
}

