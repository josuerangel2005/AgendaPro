import { TestBed } from '@angular/core/testing';
import { ClinicGalleryImageDto, ClinicSettingsDto } from '../../../core/api/api.types';
import { chooseFile, text, typeInto } from '../../../shared/testing/dom';
import {
  ClinicSettingsErrors,
  ClinicSettingsForm,
  ClinicSettingsFormValue,
  clinicSettingsToForm,
  validateClinicSettings,
  formToClinicSettingsPayload,
} from './clinic-settings-form';

/** The settings endpoint as the backend answers it (S8), Monday to Friday plus Sunday. */
const SETTINGS: ClinicSettingsDto = {
  slug: 'villadent',
  name: 'Centro Odontológico Villadent',
  shortName: 'Villadent',
  address: 'Cra. 10 #21-14, Villa Del Rosario',
  phone: '+57 314 4223133',
  whatsapp: '+57 314 4223133',
  timeZone: 'America/Bogota',
  countryCode: 'CO',
  schedule: [
    { dayOfWeek: 1, shifts: [{ name: 'Mañana', start: '08:00', end: '12:00' }] },
    { dayOfWeek: 2, shifts: [{ name: 'Mañana', start: '08:00', end: '12:00' }] },
    { dayOfWeek: 3, shifts: [] },
    { dayOfWeek: 4, shifts: [] },
    { dayOfWeek: 5, shifts: [] },
    { dayOfWeek: 6, shifts: [] },
    { dayOfWeek: 7, shifts: [{ name: 'Mañana', start: '08:00', end: '13:00' }] },
  ],
  branding: {
    logoUrl: 'https://res.cloudinary.com/agendapro/villadent.png',
    logoDarkUrl: null,
    primaryColor: '#0f766e',
    accentColor: null,
    siteDescription: 'Odontología familiar en Villa del Rosario.',
  },
  privacyPolicy: 'Tus datos se usan solo para gestionar la cita.',
  gallery: [],
  reminderTimes: { dayBefore: '18:00', sameDay: '08:00' },
};

describe('ClinicSettingsForm', () => {
  /** Buttons carry their label in `aria-label`, so the icon-only ones are found this way. */
  function click(root: HTMLElement, label: string): void {
    const button = root.querySelector(`button[aria-label="${label}"]`) as HTMLButtonElement;
    button.click();
  }

  function tab(root: HTMLElement, label: string): HTMLElement {
    const tabs = Array.from(root.querySelectorAll<HTMLElement>('[role="tab"]'));
    // A tab that holds a rejected value also carries its marker text, so match the label.
    const found = tabs.find((entry) => text(entry).startsWith(label));
    if (!found) throw new Error(`No tab named ${label}`);
    return found;
  }

  function clickTab(root: HTMLElement, label: string): void {
    tab(root, label).click();
  }

  function submit(root: HTMLElement): void {
    (root.querySelector('button[type="submit"]') as HTMLButtonElement).click();
  }

  function render(
    value: ClinicSettingsFormValue = clinicSettingsToForm(SETTINGS),
    errors: ClinicSettingsErrors = {},
  ) {
    const fixture = TestBed.createComponent(ClinicSettingsForm);
    fixture.componentRef.setInput('value', value);
    fixture.componentRef.setInput('errors', errors);
    fixture.detectChanges();
    return fixture;
  }

  function field(fixture: ReturnType<typeof render>, id: string): HTMLInputElement {
    return (fixture.nativeElement as HTMLElement).querySelector(`#${id}`) as HTMLInputElement;
  }

  /** Interactive colour picker that sits next to the hexadecimal field of the brand. */
  function picker(fixture: ReturnType<typeof render>): HTMLInputElement {
    return field(fixture, 'config-color-primario-selector');
  }

  it('shows the identity, contact, hours, reminders, brand and privacy of the clinic', () => {
    const fixture = render();
    const el = fixture.nativeElement as HTMLElement;

    expect(field(fixture, 'config-nombre').value).toBe('Centro Odontológico Villadent');
    expect(field(fixture, 'config-nombre-corto').value).toBe('Villadent');

    clickTab(el, 'Contacto');
    fixture.detectChanges();
    expect(field(fixture, 'config-direccion').value).toBe('Cra. 10 #21-14, Villa Del Rosario');
    expect(field(fixture, 'config-telefono').value).toBe('+57 314 4223133');

    clickTab(el, 'Horarios');
    fixture.detectChanges();
    expect(text(el)).toContain('Lunes');
    expect(text(el)).toContain('Domingo');
    expect(field(fixture, 'config-turno-1-0-nombre').value).toBe('Mañana');
    expect(field(fixture, 'config-turno-1-0-inicio').value).toBe('08:00');
    expect(field(fixture, 'config-turno-1-0-fin').value).toBe('12:00');

    clickTab(el, 'Recordatorios');
    fixture.detectChanges();
    expect(field(fixture, 'config-recordatorio-dia-anterior').value).toBe('18:00');
    expect(field(fixture, 'config-recordatorio-mismo-dia').value).toBe('08:00');

    clickTab(el, 'Marca');
    fixture.detectChanges();
    // The logo is an image upload now: the stored one shows as a preview, never as text.
    expect(el.querySelector('#config-logo-vista-previa')?.getAttribute('src')).toBe(
      'https://res.cloudinary.com/agendapro/villadent.png',
    );
    expect(field(fixture, 'config-color-primario').value).toBe('#0f766e');
    expect(field(fixture, 'config-descripcion-sitio').value).toBe(
      'Odontología familiar en Villa del Rosario.',
    );

    clickTab(el, 'Privacidad');
    fixture.detectChanges();
    expect((el.querySelector('#config-privacidad') as HTMLTextAreaElement).value).toBe(
      'Tus datos se usan solo para gestionar la cita.',
    );
  });

  // The hours are a structure, never free text: a new boundary keeps `dayOfWeek` and the shift.
  it('edits one opening window as the schedule structure the public contract exposes', () => {
    const fixture = render();
    const emitted: ClinicSettingsFormValue[] = [];
    fixture.componentInstance.valueChange.subscribe((value) => emitted.push(value));

    clickTab(fixture.nativeElement as HTMLElement, 'Horarios');
    fixture.detectChanges();
    typeInto(field(fixture, 'config-turno-1-0-inicio'), '09:00');

    expect(emitted).toHaveLength(1);
    expect(emitted[0].schedule[0]).toEqual({
      dayOfWeek: 1,
      shifts: [{ name: 'Mañana', start: '09:00', end: '12:00' }],
    });
    expect(emitted[0].schedule[1]).toEqual(SETTINGS.schedule[1]);
  });

  it('adds and removes a window of a day', () => {
    const fixture = render();
    const el = fixture.nativeElement as HTMLElement;
    const emitted: ClinicSettingsFormValue[] = [];
    fixture.componentInstance.valueChange.subscribe((value) => emitted.push(value));

    clickTab(el, 'Horarios');
    fixture.detectChanges();
    click(el, 'Agregar turno el lunes');
    expect(emitted[0].schedule[0].shifts).toEqual([
      { name: 'Mañana', start: '08:00', end: '12:00' },
      { name: '', start: '', end: '' },
    ]);

    // The form has no state of its own: the page feeds the value it emitted back in.
    fixture.componentRef.setInput('value', emitted[0]);
    fixture.detectChanges();

    click(el, 'Quitar el turno 2 del lunes');
    expect(emitted[1].schedule[0].shifts).toEqual([{ name: 'Mañana', start: '08:00', end: '12:00' }]);
  });

  // E3/#3: the hexadecimal text stays the value the form sends; the native swatch is a
  // second way to write the same value, not a second source of truth.
  it('#3: keeps the hexadecimal text and the native swatch in step, in both directions', () => {
    const fixture = render();
    const el = fixture.nativeElement as HTMLElement;
    const emitted: ClinicSettingsFormValue[] = [];
    fixture.componentInstance.valueChange.subscribe((value) => emitted.push(value));

    clickTab(el, 'Marca');
    fixture.detectChanges();
    const swatch = el.querySelector('#config-color-primario-selector') as HTMLInputElement;
    expect(swatch).not.toBeNull();
    expect(swatch.type).toBe('color');
    // A colour input always paints a colour, so it opens on the one the clinic stored.
    expect(swatch.value).toBe('#0f766e');
    expect(swatch.getAttribute('aria-label')).toBe('Elegir color primario');

    typeInto(swatch, '#0e7490');
    expect(emitted).toHaveLength(1);
    expect(emitted[0].primaryColor).toBe('#0e7490');

    // The other direction: typing a valid hexadecimal moves the swatch with it.
    fixture.componentRef.setInput('value', { ...clinicSettingsToForm(SETTINGS), primaryColor: '#1D4ED8' });
    fixture.detectChanges();
    expect((el.querySelector('#config-color-primario-selector') as HTMLInputElement).value).toBe(
      '#1d4ed8',
    );
  });

  // The text may be empty or half-typed while the auxiliary edits it. The swatch cannot
  // paint an invalid colour, so it shows no colour of its own instead of inventing one,
  // and it never writes that back into the field the form sends.
  it('#3: nunca muestra un color inválido ni lo escribe en el campo, mientras se edita el texto', () => {
    for (const primaryColor of ['', 'azul', '#0f76']) {
      const fixture = render({ ...clinicSettingsToForm(SETTINGS), primaryColor });
      const el = fixture.nativeElement as HTMLElement;
      const emitted: ClinicSettingsFormValue[] = [];
      fixture.componentInstance.valueChange.subscribe((value) => emitted.push(value));
      clickTab(el, 'Marca');
      fixture.detectChanges();
      const swatch = el.querySelector('#config-color-primario-selector') as HTMLInputElement;

      // The text keeps exactly what was typed or stored, error included.
      expect(field(fixture, 'config-color-primario').value).toBe(primaryColor);
      // No invalid value reaches the control, and the form is not edited by rendering it.
      expect(swatch.value).toMatch(/^#[0-9a-f]{6}$/);
      expect(swatch.value).not.toBe(primaryColor);
      expect(emitted).toHaveLength(0);
    }
  });

  it('CP-RNF02-03: sends the accent colour with the branding', () => {
    const form = { ...clinicSettingsToForm(SETTINGS), accentColor: '#ABCDEF' };
    const payload = formToClinicSettingsPayload(form, SETTINGS);
    expect(payload.branding?.accentColor).toBe('#ABCDEF');
  });

  it('CP-RNF02-03: shows the message of a rejected accent on its own field', () => {
    const fixture = render(clinicSettingsToForm(SETTINGS), {
      accentColor: 'El color de acento debe tener el formato #RRGGBB.',
    });
    const el = fixture.nativeElement as HTMLElement;

    const alert = el.querySelector('#config-color-acento-error') as HTMLElement;
    expect(text(alert)).toBe('El color de acento debe tener el formato #RRGGBB.');
    expect(field(fixture, 'config-color-acento').getAttribute('aria-invalid')).toBe('true');
  });

  it('shows the message of a rejected value on its own field', () => {
    const fixture = render(clinicSettingsToForm(SETTINGS), {
      primaryColor: 'El color primario debe tener el formato #RRGGBB.',
    });
    const el = fixture.nativeElement as HTMLElement;

    const alert = el.querySelector('#config-color-primario-error') as HTMLElement;
    expect(text(alert)).toBe('El color primario debe tener el formato #RRGGBB.');
    expect(field(fixture, 'config-color-primario').getAttribute('aria-invalid')).toBe('true');
    // The rejected value opened its own tab; the other one keeps its fields unmarked.
    clickTab(el, 'Identidad');
    fixture.detectChanges();
    expect(field(fixture, 'config-nombre').getAttribute('aria-invalid')).toBe('false');
  });

  it('writes the colour chosen in the picker into the hexadecimal field', () => {
    const fixture = render(clinicSettingsToForm(SETTINGS), {
      primaryColor: 'El color primario debe tener el formato #RRGGBB.',
    });
    const emitted: ClinicSettingsFormValue[] = [];
    fixture.componentInstance.valueChange.subscribe((value) => emitted.push(value));

    typeInto(picker(fixture), '#ff8800');

    expect(emitted).toHaveLength(1);
    expect(emitted[0].primaryColor).toBe('#ff8800');

    // The page feeds the emitted value back and validates it again.
    fixture.componentRef.setInput('value', emitted[0]);
    fixture.componentRef.setInput('errors', validateClinicSettings(emitted[0]));
    fixture.detectChanges();

    expect(field(fixture, 'config-color-primario').value).toBe('#ff8800');
    expect(fixture.nativeElement.querySelector('#config-color-primario-error')).toBeNull();
    expect(field(fixture, 'config-color-primario').getAttribute('aria-invalid')).toBe('false');
  });

  it('marks a closed day and reports it in Spanish', () => {
    const fixture = render();
    clickTab(fixture.nativeElement as HTMLElement, 'Horarios');
    fixture.detectChanges();
    const monday = (fixture.nativeElement as HTMLElement).querySelector(
      '#config-panel-horarios',
    ) as HTMLElement;
    expect(text(monday)).toContain('Cerrado');
  });

  it('asks to save and reports the changes that are not stored yet', () => {
    const fixture = TestBed.createComponent(ClinicSettingsForm);
    fixture.componentRef.setInput('value', clinicSettingsToForm(SETTINGS));
    fixture.componentRef.setInput('dirty', true);
    fixture.detectChanges();
    const submitted = vi.fn();
    fixture.componentInstance.submitForm.subscribe(submitted);

    expect(text(fixture.nativeElement as HTMLElement)).toContain('Tienes cambios sin guardar.');
    submit(fixture.nativeElement as HTMLElement);
    expect(submitted).toHaveBeenCalledOnce();
  });

  it('says it is saving and cannot be sent twice meanwhile', () => {    const fixture = TestBed.createComponent(ClinicSettingsForm);
    fixture.componentRef.setInput('value', clinicSettingsToForm(SETTINGS));
    fixture.componentRef.setInput('saving', true);
    fixture.detectChanges();
    const submitted = vi.fn();
    fixture.componentInstance.submitForm.subscribe(submitted);
    const button = (fixture.nativeElement as HTMLElement).querySelector(
      'button[type="submit"]',
    ) as HTMLButtonElement;

    expect(text(button)).toBe('Guardando…');
    expect(button.disabled).toBe(true);
    button.click();
    expect(submitted).not.toHaveBeenCalled();
  });

  /*
   * E1/#2: the six sections of the screen are read one tab at a time, but they are still one
   * form with one save. The form holds no draft of its own: every field renders the value it
   * is given and every edit goes back out through `valueChange`, so leaving a tab may never
   * take an edit with it. That is the classic failure of this refactor, and the only test
   * that would notice it.
   */
  it('#2: keeps what was edited when the auxiliary changes tab and comes back', () => {
    const fixture = render();
    const el = fixture.nativeElement as HTMLElement;
    const emitted: ClinicSettingsFormValue[] = [];
    fixture.componentInstance.valueChange.subscribe((value) => emitted.push(value));

    typeInto(field(fixture, 'config-nombre'), 'Clínica Nueva');
    // The page feeds every emitted value back in, exactly as it does in production.
    fixture.componentRef.setInput('value', emitted[0]);
    fixture.detectChanges();

    clickTab(el, 'Marca');
    fixture.detectChanges();
    // Only the open tab is rendered, so the identity field is no longer in the document.
    expect(el.querySelector('#config-nombre')).toBeNull();
    typeInto(field(fixture, 'config-color-primario'), '#123456');
    fixture.componentRef.setInput('value', emitted[1]);
    fixture.detectChanges();

    clickTab(el, 'Identidad');
    fixture.detectChanges();
    expect(field(fixture, 'config-nombre').value).toBe('Clínica Nueva');
    expect(el.querySelector('#config-color-primario')).toBeNull();

    // One form, one value: the second edit still carries the first one.
    expect(emitted[1].name).toBe('Clínica Nueva');
    expect(emitted[1].primaryColor).toBe('#123456');
    // And one save, reachable from every tab.
    expect(el.querySelectorAll('button[type="submit"]')).toHaveLength(1);
  });

  it('#2: shows one tab per section and one panel at a time', () => {
    const fixture = render();
    const el = fixture.nativeElement as HTMLElement;
    const tabs = Array.from(el.querySelectorAll<HTMLElement>('[role="tab"]'));

    expect(tabs.map((entry) => text(entry))).toEqual([
      'Identidad',
      'Contacto',
      'Horarios',
      'Recordatorios',
      'Marca',
      'Privacidad',
    ]);
    // The tablist names the six sections of the screen, and the form keeps its own name.
    expect(el.querySelector('[role="tablist"]')?.getAttribute('aria-label')).toBe(
      'Secciones de la configuración',
    );
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');
    expect(tabs.slice(1).map((entry) => entry.getAttribute('aria-selected'))).toEqual([
      'false',
      'false',
      'false',
      'false',
      'false',
    ]);
    // Only the selected tab is in the page and its own panel is the one rendered.
    const panels = Array.from(el.querySelectorAll<HTMLElement>('[role="tabpanel"]'));
    expect(panels).toHaveLength(1);
    expect(panels[0].getAttribute('aria-labelledby')).toBe(tabs[0].id);
    expect(panels[0].querySelector('#config-nombre')).not.toBeNull();
    expect(panels[0].querySelector('#config-privacidad')).toBeNull();
  });

  it('#2: moves between tabs with the arrow, Home and End keys', () => {
    const fixture = render();
    const el = fixture.nativeElement as HTMLElement;
    // `focus()` only names an active element while the tree is in the document, which is
    // also how the browser sees it: the panel is read with the keyboard, not clicked.
    document.body.appendChild(el);
    try {
      tab(el, 'Identidad').dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }),
      );
      fixture.detectChanges();
      expect(tab(el, 'Contacto').getAttribute('aria-selected')).toBe('true');
      expect(document.activeElement).toBe(tab(el, 'Contacto'));

      tab(el, 'Contacto').dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
      fixture.detectChanges();
      expect(tab(el, 'Privacidad').getAttribute('aria-selected')).toBe('true');

      tab(el, 'Privacidad').dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }),
      );
      fixture.detectChanges();
      // The row turns around instead of leaving the tablist.
      expect(tab(el, 'Identidad').getAttribute('aria-selected')).toBe('true');

      tab(el, 'Identidad').dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }),
      );
      fixture.detectChanges();
      expect(tab(el, 'Privacidad').getAttribute('aria-selected')).toBe('true');
    } finally {
      el.remove();
    }
  });

  it('#2: opens the tab that holds a rejected field, so its message is visible', () => {    const fixture = render(clinicSettingsToForm(SETTINGS));
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('#config-descripcion-sitio')).toBeNull();

    fixture.componentRef.setInput('errors', {
      siteDescription: 'La descripción del sitio no puede superar 300 caracteres.',
    });
    fixture.detectChanges();

    expect(tab(el, 'Marca').getAttribute('aria-selected')).toBe('true');
    expect(text(el.querySelector('#config-descripcion-sitio-error') as HTMLElement)).toBe(
      'La descripción del sitio no puede superar 300 caracteres.',
    );
    expect(field(fixture, 'config-descripcion-sitio').getAttribute('aria-invalid')).toBe('true');
  });

  /*
   * E2/#1: the logo is uploaded as a file next to the URL field, which stays: the clinic can
   * still point at a URL of its own. The client rules are the ones the backend enforces, with
   * the same Spanish wording, so a rejected file never leaves the browser.
   */
  it('#1: offers a file input that admits exactly the formats of the backend', () => {
    const fixture = render();
    clickTab(fixture.nativeElement as HTMLElement, 'Marca');
    fixture.detectChanges();
    const input = (fixture.nativeElement as HTMLElement).querySelector(
      '#config-logo-archivo',
    ) as HTMLInputElement;

    expect(input).not.toBeNull();
    expect(input.type).toBe('file');
    expect(input.getAttribute('accept')).toBe('image/jpeg,image/png,image/webp');
    // The URL field is gone: the logo is only an image upload now.
    expect(field(fixture, 'config-logo')).toBeNull();
  });

  it('#1: offers file inputs for the dark logo and the favicon', () => {
    const fixture = render();
    clickTab(fixture.nativeElement as HTMLElement, 'Marca');
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const dark = el.querySelector('#config-logo-oscuro-archivo') as HTMLInputElement;
    const favicon = el.querySelector('#config-favicon-archivo') as HTMLInputElement;

    expect(dark.type).toBe('file');
    expect(dark.getAttribute('accept')).toBe('image/jpeg,image/png,image/webp');
    expect(favicon.type).toBe('file');
    expect(favicon.getAttribute('accept')).toBe('image/jpeg,image/png,image/webp,image/x-icon');
  });

  it('#1: emits the chosen dark logo and favicon files', () => {
    const fixture = render();
    const el = fixture.nativeElement as HTMLElement;
    const darkFiles: File[] = [];
    const faviconFiles: File[] = [];
    fixture.componentInstance.logoDarkFile.subscribe((file) => darkFiles.push(file));
    fixture.componentInstance.faviconFile.subscribe((file) => faviconFiles.push(file));

    clickTab(el, 'Marca');
    fixture.detectChanges();
    const dark = new File(['x'], 'logo-dark.png', { type: 'image/png' });
    const favicon = new File(['x'], 'favicon.ico', { type: 'image/x-icon' });
    chooseFile(el.querySelector('#config-logo-oscuro-archivo') as HTMLInputElement, dark);
    chooseFile(el.querySelector('#config-favicon-archivo') as HTMLInputElement, favicon);
    fixture.detectChanges();

    expect(darkFiles).toEqual([dark]);
    expect(faviconFiles).toEqual([favicon]);
  });

  it('#1: offers a remove button only for a stored image and emits the removal', () => {
    const fixture = render();
    const el = fixture.nativeElement as HTMLElement;
    const removedLogo = vi.fn();
    const removedDark = vi.fn();
    const removedFavicon = vi.fn();
    fixture.componentInstance.logoRemove.subscribe(removedLogo);
    fixture.componentInstance.logoDarkRemove.subscribe(removedDark);
    fixture.componentInstance.faviconRemove.subscribe(removedFavicon);

    clickTab(el, 'Marca');
    fixture.detectChanges();

    // Only the light logo is stored in the fixture; the other two have no image to remove.
    const removeButtons = Array.from(
      el.querySelectorAll<HTMLButtonElement>('button[aria-label^="Quitar"]'),
    );
    expect(removeButtons.map((button) => button.getAttribute('aria-label'))).toEqual([
      'Quitar el logo',
    ]);

    removeButtons[0].click();
    expect(removedLogo).toHaveBeenCalledOnce();
    expect(removedDark).not.toHaveBeenCalled();
    expect(removedFavicon).not.toHaveBeenCalled();
  });

  it('#1: emits the chosen file when it is an admitted image of 5 MB or less', () => {
    const fixture = render();
    const el = fixture.nativeElement as HTMLElement;
    const chosen: File[] = [];
    fixture.componentInstance.logoFile.subscribe((file) => chosen.push(file));

    clickTab(el, 'Marca');
    fixture.detectChanges();
    const file = new File(['x'], 'logo.png', { type: 'image/png' });
    chooseFile(el.querySelector('#config-logo-archivo') as HTMLInputElement, file);
    fixture.detectChanges();

    expect(chosen).toHaveLength(1);
    expect(chosen[0]).toBe(file);
    expect(el.querySelector('#config-logo-archivo-error')).toBeNull();
  });

  it('#1: rejects a file of another type or over 5 MB with the wording of the backend', () => {
    const cases: readonly { file: File; message: string }[] = [
      {
        file: new File(['x'], 'logo.svg', { type: 'image/svg+xml' }),
        message: 'La imagen debe ser JPG, PNG o WebP.',
      },
      {
        file: (() => {
          const big = new File(['x'], 'logo.png', { type: 'image/png' });
          Object.defineProperty(big, 'size', { value: 5 * 1024 * 1024 + 1 });
          return big;
        })(),
        message: 'La imagen no puede superar 5 MB.',
      },
    ];

    for (const { file, message } of cases) {
      const fixture = render();
      const el = fixture.nativeElement as HTMLElement;
      const chosen: File[] = [];
      fixture.componentInstance.logoFile.subscribe((entry) => chosen.push(entry));

      clickTab(el, 'Marca');
      fixture.detectChanges();
      chooseFile(el.querySelector('#config-logo-archivo') as HTMLInputElement, file);
      fixture.detectChanges();

      expect(chosen).toHaveLength(0);
      expect(text(el.querySelector('#config-logo-archivo-error') as HTMLElement)).toBe(message);
    }
  });

  it('#1: previews the logo the clinic has and reports an upload in progress', () => {
    const fixture = render(clinicSettingsToForm(SETTINGS));
    fixture.componentRef.setInput('logoUploading', true);
    fixture.componentRef.setInput('logoError', 'No pudimos subir la imagen. Intenta de nuevo.');
    clickTab(fixture.nativeElement as HTMLElement, 'Marca');
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('#config-logo-vista-previa')?.getAttribute('src')).toBe(
      'https://res.cloudinary.com/agendapro/villadent.png',
    );
    expect(text(el.querySelector('#config-logo-archivo-estado') as HTMLElement)).toBe(
      'Subiendo el logo…',
    );
    expect((el.querySelector('#config-logo-archivo') as HTMLInputElement).disabled).toBe(true);
    expect(text(el.querySelector('#config-logo-archivo-error') as HTMLElement)).toBe(
      'No pudimos subir la imagen. Intenta de nuevo.',
    );
  });
});

/** S5: photos of the home carousel, edited from the «Marca» tab. */
describe('ClinicSettingsForm gallery', () => {
  const GALLERY: ClinicGalleryImageDto[] = [
    { id: 4, url: 'https://res.example.test/fachada.png', alt: 'Fachada', position: 0 },
    { id: 5, url: 'https://res.example.test/sala.png', alt: null, position: 1 },
  ];

  function renderGallery(images: ClinicGalleryImageDto[] = GALLERY, uploading = false) {
    const fixture = TestBed.createComponent(ClinicSettingsForm);
    fixture.componentRef.setInput('value', clinicSettingsToForm(SETTINGS));
    fixture.componentRef.setInput('gallery', images);
    fixture.componentRef.setInput('galleryUploading', uploading);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const marca = Array.from(el.querySelectorAll<HTMLElement>('[role="tab"]')).find((tab) =>
      text(tab).startsWith('Marca'),
    ) as HTMLElement;
    marca.click();
    fixture.detectChanges();
    return fixture;
  }

  function input(fixture: ReturnType<typeof renderGallery>, id: string): HTMLInputElement {
    return (fixture.nativeElement as HTMLElement).querySelector(`#${id}`) as HTMLInputElement;
  }

  it('shows the photos of the carousel with their descriptions and the upload tile', () => {
    const fixture = renderGallery();
    const el = fixture.nativeElement as HTMLElement;

    expect(text(el)).toContain('Fotos del carrusel');
    expect(el.querySelectorAll('img[src^="https://res.example.test"]')).toHaveLength(2);
    expect(input(fixture, 'config-galeria-alt-4').value).toBe('Fachada');
    expect(input(fixture, 'config-galeria-alt-5').value).toBe('');
    expect(el.querySelector('#config-galeria-archivo')).not.toBeNull();
  });

  it('hides the upload tile when the carousel already holds eight photos', () => {
    const eight = Array.from({ length: 8 }, (_, index) => ({
      id: index + 1,
      url: `https://res.example.test/${index}.png`,
      alt: null,
      position: index,
    }));
    const fixture = renderGallery(eight);
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('#config-galeria-archivo')).toBeNull();
    expect(text(el)).toContain('Hasta 8 fotos');
  });

  it('emits the photo to remove and the move the auxiliary asked for', () => {
    const fixture = renderGallery();
    const removed: number[] = [];
    const moved: { id: number; direction: 'up' | 'down' }[] = [];
    fixture.componentInstance.galleryRemove.subscribe((id) => removed.push(id));
    fixture.componentInstance.galleryMove.subscribe((event) => moved.push(event));
    const el = fixture.nativeElement as HTMLElement;

    (el.querySelector('button[aria-label="Quitar la foto 1"]') as HTMLButtonElement).click();
    (el.querySelector('button[aria-label="Mover la foto 1 después"]') as HTMLButtonElement).click();
    (el.querySelector('button[aria-label="Mover la foto 2 antes"]') as HTMLButtonElement).click();

    expect(removed).toEqual([4]);
    expect(moved).toEqual([
      { id: 4, direction: 'down' },
      { id: 5, direction: 'up' },
    ]);
  });

  it('emits the description only when it changed', () => {
    const fixture = renderGallery();
    const saved: { id: number; alt: string }[] = [];
    fixture.componentInstance.galleryAltSave.subscribe((event) => saved.push(event));

    const untouched = input(fixture, 'config-galeria-alt-4');
    untouched.dispatchEvent(new Event('blur'));

    const edited = input(fixture, 'config-galeria-alt-5');
    edited.value = '  Sala de espera  ';
    edited.dispatchEvent(new Event('blur'));

    expect(saved).toEqual([{ id: 5, alt: 'Sala de espera' }]);
  });

  it('emits the chosen file and shows the upload state', () => {
    const uploading = renderGallery(GALLERY, true);
    expect(text(uploading.nativeElement)).toContain('Subiendo la foto…');
    expect(input(uploading, 'config-galeria-archivo').disabled).toBe(true);

    const fixture = renderGallery();
    const files: File[] = [];
    fixture.componentInstance.galleryFile.subscribe((file) => files.push(file));
    const file = new File([new Uint8Array(16)], 'foto.png', { type: 'image/png' });
    chooseFile(input(fixture, 'config-galeria-archivo'), file);

    expect(files).toEqual([file]);
  });
});
