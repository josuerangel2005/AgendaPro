import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AppStore } from '../../../core/services/app-store.service';
import { SESSION_STORAGE } from '../../../core/services/tokens';
import { clickButton, text } from '../../../shared/testing/dom';
import { memoryStorage, PLATFORM_SESSION, SESSION_KEY } from '../../../shared/testing/session';
import { PlatformShell } from './platform-shell';

@Component({ template: '' })
class BlankPage {}

describe('PlatformShell', () => {
  let storage: ReturnType<typeof memoryStorage>;

  async function open(): Promise<ComponentFixture<PlatformShell>> {
    storage = memoryStorage(PLATFORM_SESSION);
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [PlatformShell],
      providers: [
        provideRouter([{ path: '**', component: BlankPage }]),
        { provide: SESSION_STORAGE, useValue: storage },
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(PlatformShell);
    fixture.detectChanges();
    return fixture;
  }

  function el(fixture: ComponentFixture<PlatformShell>): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  it('names the product scope and the administrator', async () => {
    const fixture = await open();
    const header = el(fixture).querySelector('header') as HTMLElement;

    expect(text(header)).toContain('Plataforma');
    expect(header.querySelector('app-theme-toggle')).toBeNull();
    expect(
      header.querySelector('a[aria-label="AgendaPro, ir al inicio"]')?.getAttribute('href'),
    ).toBe('/plataforma');
    expect(header.querySelector('a[target="_blank"]')).toBeNull();
  });

  it('offers a skip link into the main content', async () => {
    const fixture = await open();
    const skip = el(fixture).querySelector('a[href="#contenido"]') as HTMLAnchorElement;

    expect(skip).not.toBeNull();
    expect(text(skip)).toBe('Saltar al contenido');
    expect(el(fixture).querySelector('main#contenido')).not.toBeNull();
  });

  it('shows the administrator initials on phones', async () => {
    const fixture = await open();

    expect(text(el(fixture).querySelector('span.rounded-full') as HTMLElement)).toBe('P');
  });

  it('logs out and goes to /ingreso', async () => {
    const fixture = await open();
    clickButton(el(fixture), 'Cerrar sesión');
    await fixture.whenStable();
    fixture.detectChanges();

    expect(TestBed.inject(AppStore).session()).toBeNull();
    expect(storage.data.has(SESSION_KEY)).toBe(false);
    expect(TestBed.inject(Router).url).toBe('/ingreso');
  });
});
