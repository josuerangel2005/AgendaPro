import {
  clinicLoginUrl,
  isPlatformHost,
  isProductSiteHost,
  setPlatformHosts,
} from './platform-host';

/**
 * The rule mirrors `TenantResolutionFilter#isPlatformHost` of the API:
 * `app.platform.domain` and `app.platform.admin-domain` (S8). These are the hosts the
 * backend refuses to serve a clinic on, so the client must not look for one there.
 *
 * The domain is no longer hardcoded: it comes from `GET /api/v1/public/platform` at
 * bootstrap, so a deployment that changes `app.platform.domain` keeps the panel
 * reachable. Until that answer arrives — and whenever it does not arrive — the
 * hardcoded values of the shipped deployments stay in use.
 */
describe('isPlatformHost', () => {
  // Every case starts from the fallback, like a page load whose request failed.
  afterEach(() => setPlatformHosts(null));

  it('recognises the admin host of the local stack', () => {
    expect(isPlatformHost('admin.localhost')).toBe(true);
  });

  it('recognises the admin host of the platform domain, not the domain itself', () => {
    expect(isPlatformHost('admin.agendapro.co')).toBe(true);
    // The bare platform domain is the product site (CP-RF14-38), not the panel.
    expect(isPlatformHost('agendapro.co')).toBe(false);
  });

  it('normalizes the way ReservedHosts does: case, port and blanks', () => {
    expect(isPlatformHost('ADMIN.LocalHost:4200')).toBe(true);
    expect(isPlatformHost('  admin.agendapro.co  ')).toBe(true);
    expect(isPlatformHost('Admin.AgendaPro.Co:443')).toBe(true);
    expect(isPlatformHost('')).toBe(false);
    expect(isPlatformHost('   ')).toBe(false);
  });

  it('does not treat a clinic host as the platform', () => {
    expect(isPlatformHost('villadent.localhost')).toBe(false);
    expect(isPlatformHost('villadent.agendapro.co')).toBe(false);
    expect(isPlatformHost('www.villadent.co')).toBe(false);
  });

  it('does not treat the bare development host as the platform: it serves the default clinic', () => {
    expect(isPlatformHost('localhost')).toBe(false);
    expect(isPlatformHost('localhost:4200')).toBe(false);
    expect(isPlatformHost('127.0.0.1')).toBe(false);
  });

  it('does not treat a custom domain whose first label is «admin» as the platform', () => {
    expect(isPlatformHost('admin.villadent.co')).toBe(false);
    expect(isPlatformHost('admin.odontologia-sonrisas.com')).toBe(false);
  });

  // The defect: a deployment that moves the platform to another domain answers on the
  // new one and the client, comparing against the hardcoded name, kept looking for a
  // clinic there, so the panel stopped opening. The value the API publishes wins.
  it('recognises a domain the hardcoded list does not name once the API publishes it', () => {
    setPlatformHosts({ domain: 'clinica.example.com', adminDomain: 'admin.clinica.example.com' });

    expect(isPlatformHost('admin.clinica.example.com')).toBe(true);
    expect(isPlatformHost('clinica.example.com')).toBe(false);
    expect(isPlatformHost('Admin.Clinica.Example.com:443')).toBe(true);

    // The hosts of the previous deployment stop being the platform on the new one.
    expect(isPlatformHost('agendapro.co')).toBe(false);
    expect(isPlatformHost('admin.agendapro.co')).toBe(false);
  });

  it('keeps treating the clinics of the published domain as clinics', () => {
    setPlatformHosts({ domain: 'clinica.example.com', adminDomain: 'admin.clinica.example.com' });

    expect(isPlatformHost('villadent.clinica.example.com')).toBe(false);
    expect(isPlatformHost('villadent.example.com')).toBe(false);
    expect(isPlatformHost('www.villadent.co')).toBe(false);
  });

  it('falls back to the hardcoded hosts while the API answer is unknown', () => {
    setPlatformHosts(null);

    expect(isPlatformHost('agendapro.co')).toBe(false);
    expect(isPlatformHost('admin.agendapro.co')).toBe(true);
    expect(isPlatformHost('admin.localhost')).toBe(true);
    expect(isPlatformHost('localhost')).toBe(false);
    expect(isPlatformHost('clinica.example.com')).toBe(false);
  });

  it('ignores a published value that names no domain: the fallback still applies', () => {
    setPlatformHosts({ domain: '   ', adminDomain: '' });

    expect(isProductSiteHost('agendapro.co')).toBe(true);
    expect(isPlatformHost('admin.agendapro.co')).toBe(true);
  });

  it('keeps the bare development host a clinic even when the API names it as the platform domain', () => {
    setPlatformHosts({ domain: 'localhost', adminDomain: 'admin.localhost' });

    expect(isPlatformHost('admin.localhost')).toBe(true);
    expect(isPlatformHost('localhost')).toBe(false);
    expect(isPlatformHost('localhost:4200')).toBe(false);
  });
});

describe('isProductSiteHost', () => {
  afterEach(() => setPlatformHosts(null));

  it('CP-RF14-38: the platform domain and its www serve the product site', () => {
    setPlatformHosts({ domain: 'agendapro-app.me', adminDomain: 'admin.agendapro-app.me' });

    expect(isProductSiteHost('agendapro-app.me')).toBe(true);
    expect(isProductSiteHost('WWW.AgendaPro-App.me:443')).toBe(true);
    expect(isProductSiteHost('admin.agendapro-app.me')).toBe(false);
    expect(isProductSiteHost('villadent.agendapro-app.me')).toBe(false);
    expect(isProductSiteHost('www.villadent.co')).toBe(false);
  });

  it('uses the fallback domain while the API answer is unknown', () => {
    expect(isProductSiteHost('agendapro.co')).toBe(true);
    expect(isProductSiteHost('www.agendapro.co')).toBe(true);
    expect(isProductSiteHost('localhost')).toBe(false);
  });
});

describe('clinicLoginUrl', () => {
  afterEach(() => setPlatformHosts(null));

  // The defect this covers: the confirmation page lives on the product site, which names
  // no clinic, so its link to `/ingreso` kept the visitor on the fallback clinic. The login
  // of a clinic has to be the login of that clinic's own host (CP-RF18-02, CP-RF18-05).
  it('builds the login of the clinic on the published platform domain', () => {
    setPlatformHosts({ domain: 'clinica.example.com', adminDomain: 'admin.clinica.example.com' });

    expect(clinicLoginUrl('nueva', 'https://clinica.example.com')).toBe(
      'https://nueva.clinica.example.com/ingreso',
    );
  });

  it('keeps the protocol and port of the local stack', () => {
    setPlatformHosts({ domain: 'localhost', adminDomain: 'admin.localhost' });

    expect(clinicLoginUrl('nueva', 'http://localhost:4200')).toBe(
      'http://nueva.localhost:4200/ingreso',
    );
  });

  it('falls back to the shipped domain while the API answer is unknown', () => {
    setPlatformHosts(null);

    expect(clinicLoginUrl('nueva', 'https://agendapro.co')).toBe(
      'https://nueva.agendapro.co/ingreso',
    );
  });
});
