import { CdkDragDrop } from '@angular/cdk/drag-drop';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';

import { ApiError } from '../../../core/api/api-error';
import { SiteApi, SiteDocumentDto, SiteVersionDto } from '../../../core/api/site-api';
import { DEFAULT_SITE, SiteBlock, SiteContent, SiteNavItem } from '../../../core/clinic/site-content';
import { provideFakeClinicConfig } from '../../../shared/testing/clinic-config.fixture';
import { clickButton, chooseFile, settle, text, typeInto } from '../../../shared/testing/dom';
import { createFakeStore, provideFakeStore } from '../../../shared/testing/fake-store';
import { ToastService } from '../../../shared/ui/toast';
import { SiteBlockList } from '../components/site-editor/site-block-list';
import { SiteHeaderEditor } from '../components/site-editor/site-header-editor';
import { SiteEditorPage } from './site-editor-page';

function documentOf(): SiteDocumentDto {
  return {
    draft: structuredClone(DEFAULT_SITE),
    published: structuredClone(DEFAULT_SITE),
    draftVersion: 3,
    hasUnpublishedChanges: false,
    publishedAt: null,
  };
}

class FakeSiteApi {
  site = vi.fn(() => Promise.resolve(documentOf()));
  saveDraft = vi.fn((content: SiteContent, draftVersion: number) =>
    Promise.resolve({
      ...documentOf(),
      draft: structuredClone(content),
      draftVersion: draftVersion + 1,
      hasUnpublishedChanges: true,
    }),
  );
  publish = vi.fn(() =>
    Promise.resolve({
      ...documentOf(),
      draftVersion: 5,
      hasUnpublishedChanges: false,
      publishedAt: '2026-10-14T09:10:00Z',
    }),
  );
  versions = vi.fn((): Promise<SiteVersionDto[]> =>
    Promise.resolve([
      { id: 2, note: null, publishedAt: '2026-10-14T09:10:00Z', publishedBy: 'Ana' },
      { id: 1, note: 'Versión inicial', publishedAt: '2026-09-01T08:00:00Z', publishedBy: 'Luis' },
    ]),
  );
  restoreVersion = vi.fn((id: number) => Promise.resolve({ ...documentOf(), draftVersion: id + 10 }));
  discard = vi.fn(() => Promise.resolve(documentOf()));
  uploadImage = vi.fn(() =>
    Promise.resolve({ url: 'https://res.cloudinary.com/demo/image/upload/hero.png' }),
  );
}

function blockOf(content: SiteContent, id: string): SiteBlock {
  const block = content.blocks.find((candidate) => candidate.id === id);
  if (!block) {
    throw new Error(`Missing block ${id}`);
  }
  return block;
}

describe('SiteEditorPage', () => {
  let api: FakeSiteApi;
  let fixture: ComponentFixture<SiteEditorPage>;
  let root: HTMLElement;
  let toast: ToastService;

  const row = (id: string): HTMLElement | null => root.querySelector(`li[data-block-id="${id}"]`);

  const openMenu = (id: string): HTMLElement => {
    const element = row(id);
    if (!element) {
      throw new Error(`Missing row ${id}`);
    }
    const trigger = element.querySelector<HTMLButtonElement>('button[aria-label="Más acciones"]');
    trigger?.click();
    fixture.detectChanges();
    const menu = element.querySelector<HTMLElement>('[role="menu"]');
    if (!menu) {
      throw new Error(`Menu did not open for ${id}`);
    }
    return menu;
  };

  const menuButton = (id: string, label: string): HTMLButtonElement => {
    const menu = openMenu(id);
    const button = Array.from(menu.querySelectorAll('button')).find(
      (candidate) => text(candidate) === label,
    );
    if (!button) {
      throw new Error(`Missing menu item ${label}`);
    }
    return button;
  };

  const blockOrder = (): string[] =>
    Array.from(root.querySelectorAll<HTMLElement>('li[data-block-id]')).map(
      (item) => item.dataset['blockId'] ?? '',
    );

  const previewIds = (): string[] =>
    Array.from(root.querySelectorAll<HTMLElement>('aside section[id]')).map(
      (section) => section.id,
    );

  const tab = (label: string): HTMLButtonElement => {
    const button = Array.from(root.querySelectorAll<HTMLButtonElement>('[role="tab"]')).find(
      (candidate) => text(candidate).startsWith(label),
    );
    if (!button) {
      throw new Error(`Missing tab ${label}`);
    }
    return button;
  };

  const openTab = (label: string): void => {
    tab(label).click();
    fixture.detectChanges();
  };

  beforeEach(async () => {
    api = new FakeSiteApi();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideFakeStore(createFakeStore()),
        provideFakeClinicConfig(),
        { provide: SiteApi, useValue: api },
      ],
    });
    fixture = TestBed.createComponent(SiteEditorPage);
    fixture.detectChanges();
    await settle();
    fixture.detectChanges();
    root = fixture.nativeElement as HTMLElement;
    toast = TestBed.inject(ToastService);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('CP-RF20-04: adds a block from the searchable catalog', () => {
    const before = root.querySelectorAll('li[data-block-id]').length;
    clickButton(root, 'Agregar bloque');
    fixture.detectChanges();

    const search = root.querySelector<HTMLInputElement>('input[aria-label="Buscar bloque"]');
    expect(search).not.toBeNull();
    typeInto(search as HTMLInputElement, 'Galería');
    fixture.detectChanges();

    const option = Array.from(root.querySelectorAll<HTMLElement>('[role="option"]')).find(
      (candidate) => text(candidate).includes('Galería'),
    );
    expect(option).toBeDefined();
    option?.click();
    fixture.detectChanges();

    expect(root.querySelectorAll('li[data-block-id]').length).toBe(before + 1);
    expect(previewIds()).toContain('galeria');
  });

  it('CP-RF20-04: inserts a block below the selected one', () => {
    menuButton('b-services', 'Insertar bloque debajo').click();
    fixture.detectChanges();

    const search = root.querySelector<HTMLInputElement>('input[aria-label="Buscar bloque"]');
    typeInto(search as HTMLInputElement, 'Testimonios');
    fixture.detectChanges();

    const option = Array.from(root.querySelectorAll<HTMLElement>('[role="option"]')).find(
      (candidate) => text(candidate).includes('Testimonios'),
    );
    option?.click();
    fixture.detectChanges();

    const anchors = previewIds();
    expect(anchors.indexOf('testimonios')).toBeGreaterThan(-1);
    expect(anchors.indexOf('testimonios')).toBe(anchors.indexOf('servicios') + 1);
  });

  it('CP-RF20-04: duplicates a block with a fresh anchor', () => {
    menuButton('b-hero', 'Duplicar').click();
    fixture.detectChanges();
    const rows = Array.from(root.querySelectorAll<HTMLElement>('li[data-block-id]'));
    expect(rows.length).toBe(8);
    expect(text(rows[1])).toContain('inicio-2');
    expect(previewIds()).toEqual([
      'inicio',
      'inicio-2',
      'informacion',
      'agendar',
      'servicios',
      'equipo',
      'horarios',
      'contacto',
    ]);
  });

  it('CP-RF20-04: hides and shows a block from the list', () => {
    menuButton('b-hero', 'Ocultar').click();
    fixture.detectChanges();
    expect(previewIds()).not.toContain('inicio');

    menuButton('b-hero', 'Mostrar').click();
    fixture.detectChanges();
    expect(previewIds()).toContain('inicio');
  });

  it('CP-RF20-04: deletes a block', () => {
    menuButton('b-services', 'Eliminar').click();
    fixture.detectChanges();
    expect(row('b-services')).toBeNull();
    expect(previewIds()).not.toContain('servicios');
  });

  it('CP-RF20-04: keeps the booking block mandatory', () => {
    const element = row('b-booking');
    expect(text(element as HTMLElement)).toContain('Obligatorio');
    const menu = openMenu('b-booking');
    const labels = Array.from(menu.querySelectorAll('button')).map((button) => text(button));
    expect(labels).not.toContain('Ocultar');
    expect(labels).not.toContain('Eliminar');
  });

  it('CP-RF20-04: reorders a block from the menu', () => {
    menuButton('b-team', 'Mover arriba').click();
    fixture.detectChanges();
    const order = blockOrder();
    expect(order.indexOf('b-team')).toBe(order.indexOf('b-services') - 1);
    expect(previewIds().indexOf('equipo')).toBeLessThan(previewIds().indexOf('servicios'));
  });

  it('CP-RF20-04: reorders with the keyboard', () => {
    const target = row('b-team');
    target?.querySelector('button[aria-expanded]')?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowUp', altKey: true, bubbles: true }),
    );
    fixture.detectChanges();
    const order = blockOrder();
    expect(order.indexOf('b-team')).toBe(order.indexOf('b-services') - 1);
  });

  it('CP-RF20-04: reorders with drag and drop', () => {
    const list = fixture.debugElement.query(By.directive(SiteBlockList)).componentInstance as SiteBlockList;
    list.onDrop({
      previousIndex: 3,
      currentIndex: 5,
      item: { data: DEFAULT_SITE.blocks[3] },
    } as unknown as CdkDragDrop<readonly SiteBlock[]>);
    fixture.detectChanges();
    expect(blockOrder()).toEqual([
      'b-hero',
      'b-quick',
      'b-booking',
      'b-team',
      'b-hours',
      'b-services',
      'b-contact',
    ]);
  });

  it('CP-RF20-05: reorders header links with drag and drop', () => {
    openTab('Encabezado');
    const editor = fixture.debugElement.query(By.directive(SiteHeaderEditor))
      .componentInstance as SiteHeaderEditor;
    const items = DEFAULT_SITE.header.navItems;
    editor.onNavDrop({
      previousIndex: 0,
      currentIndex: 2,
      item: { data: items[0] },
    } as unknown as CdkDragDrop<readonly SiteNavItem[]>);
    fixture.detectChanges();
    const values = Array.from(root.querySelectorAll<HTMLInputElement>('input[id^="site-nav-"][id$="-label"]')).map(
      (input) => input.value,
    );
    expect(values).toEqual([items[1].label, items[2].label, items[0].label, items[3].label, items[4].label]);
  });

  it('CP-RF20-05: edits the header and saves it as a draft', async () => {
    openTab('Encabezado');
    typeInto(root.querySelector<HTMLInputElement>('#site-header-cta-label') as HTMLInputElement, 'Reservar ahora');
    typeInto(root.querySelector<HTMLInputElement>('#site-nav-0-label') as HTMLInputElement, 'Tratamientos');
    clickButton(root, 'Guardar borrador');
    await settle();
    const [content, version] = api.saveDraft.mock.calls[0];
    expect(content.header.ctaLabel).toBe('Reservar ahora');
    expect(content.header.navItems[0].label).toBe('Tratamientos');
    expect(version).toBe(3);
  });

  it('CP-RF20-05: excludes hidden blocks from link targets', () => {
    openTab('Encabezado');
    let options = Array.from(
      root.querySelectorAll<HTMLOptionElement>('select#site-nav-0-target option'),
    ).map((option) => text(option));
    expect(options).toContain('Servicios (#servicios)');

    openTab('Contenido');
    menuButton('b-services', 'Ocultar').click();
    fixture.detectChanges();
    openTab('Encabezado');
    options = Array.from(
      root.querySelectorAll<HTMLOptionElement>('select#site-nav-0-target option'),
    ).map((option) => text(option));
    expect(options.some((option) => option.startsWith('Servicios'))).toBe(false);
    expect(options.some((option) => option.startsWith('Portada'))).toBe(true);
  });

  it('CP-RF20-02: uploads a hero image, saves and publishes with a note', async () => {
    const file = new File(['image'], 'hero.png', { type: 'image/png' });
    chooseFile(root.querySelector<HTMLInputElement>('#site-block-image-file') as HTMLInputElement, file);
    await settle();
    expect(api.uploadImage).toHaveBeenCalledWith(file);

    typeInto(root.querySelector<HTMLInputElement>('#site-block-title') as HTMLInputElement, 'Nueva portada');
    clickButton(root, 'Guardar borrador');
    await settle();
    expect(api.saveDraft.mock.calls[0][0].blocks[0].data).toMatchObject({
      title: 'Nueva portada',
      image: { url: 'https://res.cloudinary.com/demo/image/upload/hero.png' },
    });
    expect(text(root)).toContain('Cambios sin publicar');

    clickButton(root, 'Publicar');
    fixture.detectChanges();
    typeInto(root.querySelector<HTMLInputElement>('#publish-note') as HTMLInputElement, 'Actualizamos precios');
    clickButton(root, 'Publicar ahora');
    await settle();
    expect(api.publish).toHaveBeenCalledWith('Actualizamos precios');
    expect(toast.message()).toBe('Cambios publicados.');
  });

  it('CP-RF20-08: shows the 409 conflict message', async () => {
    api.saveDraft.mockRejectedValueOnce(
      new ApiError(409, 'DRAFT_CONFLICT', 'Otra persona modificó el borrador. Recarga para ver la última versión.'),
    );
    clickButton(root, 'Guardar borrador');
    await settle();
    fixture.detectChanges();
    expect(text(root)).toContain('Otra persona modificó el borrador. Recarga para ver la última versión.');
  });

  it('CP-RF20-12: counts SEO characters and saves the SEO fields', async () => {
    openTab('SEO');
    typeInto(root.querySelector<HTMLInputElement>('#seo-title') as HTMLInputElement, 'Clínica dental');
    fixture.detectChanges();
    expect(text(root)).toContain('14/70');

    const description = root.querySelector<HTMLTextAreaElement>('#seo-description') as HTMLTextAreaElement;
    typeInto(description as unknown as HTMLInputElement, 'Atención dental cercana.');
    fixture.detectChanges();
    expect(text(root)).toContain('24/160');

    clickButton(root, 'Guardar borrador');
    await settle();
    expect(api.saveDraft.mock.calls[0][0].seo).toMatchObject({
      title: 'Clínica dental',
      description: 'Atención dental cercana.',
    });
  });

  it('CP-RF20-17: autosaves two seconds after the last edit', async () => {
    vi.useFakeTimers();
    typeInto(root.querySelector<HTMLInputElement>('#site-block-title') as HTMLInputElement, 'Título autosave');
    fixture.detectChanges();
    expect(api.saveDraft).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1999);
    expect(api.saveDraft).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    fixture.detectChanges();
    expect(api.saveDraft).toHaveBeenCalledTimes(1);
    expect(api.saveDraft.mock.calls[0][0].blocks[0].data).toMatchObject({ title: 'Título autosave' });
  });

  it('CP-RF20-17: stops autosaving after a 409 conflict', async () => {
    vi.useFakeTimers();
    api.saveDraft.mockRejectedValueOnce(
      new ApiError(409, 'DRAFT_CONFLICT', 'Otra persona modificó el borrador. Recarga para ver la última versión.'),
    );
    typeInto(root.querySelector<HTMLInputElement>('#site-block-title') as HTMLInputElement, 'Primer cambio');
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(2000);
    expect(api.saveDraft).toHaveBeenCalledTimes(1);

    typeInto(root.querySelector<HTMLInputElement>('#site-block-title') as HTMLInputElement, 'Segundo cambio');
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(2000);
    expect(api.saveDraft).toHaveBeenCalledTimes(1);
  });

  it('CP-RF20-17: undoes a delete from the toast', () => {
    menuButton('b-services', 'Eliminar').click();
    fixture.detectChanges();
    expect(row('b-services')).toBeNull();
    expect(toast.message()).toBe('Elemento eliminado');

    toast.runAction();
    fixture.detectChanges();
    expect(row('b-services')).not.toBeNull();
  });

  it('CP-RF20-17: undoes a hide from the toast', () => {
    menuButton('b-hero', 'Ocultar').click();
    fixture.detectChanges();
    expect(previewIds()).not.toContain('inicio');

    toast.runAction();
    fixture.detectChanges();
    expect(previewIds()).toContain('inicio');
  });

  it('CP-RF20-17: undoes a duplicate from the toast', () => {
    menuButton('b-hero', 'Duplicar').click();
    fixture.detectChanges();
    expect(root.querySelectorAll('li[data-block-id]').length).toBe(8);

    toast.runAction();
    fixture.detectChanges();
    expect(root.querySelectorAll('li[data-block-id]').length).toBe(7);
  });

  it('CP-RF20-17: undoes a reorder and supports Ctrl+Z', () => {
    menuButton('b-team', 'Mover arriba').click();
    fixture.detectChanges();
    expect(blockOrder()[3]).toBe('b-team');

    toast.runAction();
    fixture.detectChanges();
    expect(blockOrder()[4]).toBe('b-team');

    menuButton('b-team', 'Mover arriba').click();
    fixture.detectChanges();
    expect(blockOrder()[3]).toBe('b-team');

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true }));
    fixture.detectChanges();
    expect(blockOrder()[4]).toBe('b-team');
  });

  it('CP-RF20-19: switches preview device widths', () => {
    const frame = root.querySelector<HTMLElement>('[data-testid="preview-frame"]');
    expect(frame?.style.width).toBe('1280px');

    clickButton(root, 'Celular');
    fixture.detectChanges();
    expect(frame?.style.width).toBe('390px');
    expect(text(root)).toContain('Celular · 390 px');

    clickButton(root, 'Tableta');
    fixture.detectChanges();
    expect(frame?.style.width).toBe('768px');

    clickButton(root, 'Escritorio');
    fixture.detectChanges();
    expect(frame?.style.width).toBe('1280px');
  });

  it('CP-RF20-19: applies the zoom level', () => {
    const frame = root.querySelector<HTMLElement>('[data-testid="preview-frame"]');
    const select = root.querySelector<HTMLSelectElement>('aside select') as HTMLSelectElement;
    select.value = '50';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(frame?.style.transform).toContain('scale(0.5)');
  });

  it('CP-RF20-19: clicking a preview block selects its card', () => {
    const section = root.querySelector<HTMLElement>('aside section#servicios');
    section?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    fixture.detectChanges();
    expect(row('b-services')?.classList.contains('border-primary')).toBe(true);
  });

  it('CP-RF20-19: renders the public header and footer in the preview', () => {
    expect(root.querySelector('aside header[appPublicHeader]')).not.toBeNull();
    expect(root.querySelector('aside footer[appPublicFooter]')).not.toBeNull();
  });

  it('CP-RF20-19: fills the clinic token in block summaries', () => {
    const list = root.querySelector('app-site-block-list') as HTMLElement;
    expect(list.textContent).toContain('Villadent');
    expect(list.textContent).not.toContain('{clinica}');
  });

  it('CP-RF20-15: toggles the sticky header and WhatsApp shortcut', async () => {
    openTab('Encabezado');
    const sticky = root.querySelector<HTMLInputElement>(
      'label:has(> input) input[type="checkbox"]',
    ) as HTMLInputElement;
    const checkboxes = Array.from(root.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'));
    const stickyBox = checkboxes.find((box) => box.closest('label')?.textContent?.includes('Fijar el encabezado'));
    const whatsappBox = checkboxes.find((box) => box.closest('label')?.textContent?.includes('acceso directo a WhatsApp'));
    expect(sticky ?? stickyBox).not.toBeNull();

    stickyBox?.click();
    whatsappBox?.click();
    fixture.detectChanges();
    clickButton(root, 'Guardar borrador');
    await settle();
    expect(api.saveDraft.mock.calls[0][0].header).toMatchObject({ sticky: false, whatsappShortcut: true });
  });

  it('CP-RF20-18: edits testimonials with add and reorder', async () => {
    clickButton(root, 'Agregar bloque');
    fixture.detectChanges();
    const option = root.querySelector<HTMLElement>('#site-catalog-option-testimonials');
    option?.click();
    fixture.detectChanges();

    typeInto(
      root.querySelector<HTMLTextAreaElement>('#site-testimonial-0-quote') as unknown as HTMLInputElement,
      'Excelente atención',
    );
    fixture.detectChanges();
    typeInto(root.querySelector<HTMLInputElement>('#site-testimonial-0-author') as HTMLInputElement, 'Ana');
    fixture.detectChanges();
    clickButton(root, 'Agregar testimonio');
    fixture.detectChanges();
    expect(text(root)).toContain('2/12');

    typeInto(
      root.querySelector<HTMLTextAreaElement>('#site-testimonial-1-quote') as unknown as HTMLInputElement,
      'Muy amables',
    );
    fixture.detectChanges();
    typeInto(root.querySelector<HTMLInputElement>('#site-testimonial-1-author') as HTMLInputElement, 'Luis');
    fixture.detectChanges();
    const secondItem = root.querySelectorAll('#site-testimonial-1-quote')[0].closest('li');
    const up = Array.from(secondItem?.querySelectorAll('button') ?? []).find(
      (button) => text(button) === 'Subir',
    );
    up?.click();
    fixture.detectChanges();

    clickButton(root, 'Guardar borrador');
    await settle();
    const testimonials = api.saveDraft.mock.calls[0][0].blocks.find(
      (block) => block.type === 'testimonials',
    );
    expect(testimonials).toBeDefined();
    expect(testimonials?.data).toMatchObject({
      items: [
        { quote: 'Muy amables', author: 'Luis' },
        { quote: 'Excelente atención', author: 'Ana' },
      ],
    });
  });

  it('CP-RF20-15: renders the new optional toggles for contact, hours and team', () => {
    openTab('Contenido');
    clickButton(root, 'Agregar bloque');
    fixture.detectChanges();
    root.querySelector<HTMLElement>('#site-catalog-option-contact')?.click();
    fixture.detectChanges();
    expect(text(root)).toContain('Mostrar formulario de mensaje');

    clickButton(root, 'Agregar bloque');
    fixture.detectChanges();
    root.querySelector<HTMLElement>('#site-catalog-option-hoursLocation')?.click();
    fixture.detectChanges();
    expect(text(root)).toContain('Abrir en Google Maps y Waze');
    expect(text(root)).toContain('Llamar a la clínica');
  });

  it('CP-RF20-13: lists versions and restores one as a draft', async () => {
    openTab('Versiones');
    await settle();
    fixture.detectChanges();
    expect(api.versions).toHaveBeenCalled();
    expect(text(root)).toContain('Actualización del sitio');
    expect(text(root)).toContain('Versión inicial');
    expect(text(root)).toContain('En línea');

    const restoreButtons = Array.from(root.querySelectorAll<HTMLButtonElement>('button')).filter(
      (button) => text(button) === 'Restaurar',
    );
    restoreButtons[1]?.click();
    fixture.detectChanges();
    expect(text(root)).toContain('Se cargará como borrador.');
    const confirm = Array.from(root.querySelectorAll<HTMLButtonElement>('button'))
      .filter((button) => text(button) === 'Restaurar')
      .at(-1);
    confirm?.click();
    await settle();
    expect(api.restoreVersion).toHaveBeenCalledWith(1);
    expect(toast.message()).toBe('Se cargó la versión como borrador.');
  });

  it('CP-RF20-14: publishes with an optional note', async () => {
    typeInto(root.querySelector<HTMLInputElement>('#site-block-title') as HTMLInputElement, 'Cambio');
    fixture.detectChanges();
    clickButton(root, 'Publicar');
    fixture.detectChanges();
    const note = root.querySelector<HTMLInputElement>('#publish-note');
    expect(note).not.toBeNull();
    // S8: the label is «Nota de la versión» and the note matches the backend's 0..120 limit.
    expect(text(root)).toContain('Nota de la versión');
    expect((note as HTMLInputElement).maxLength).toBe(120);
    expect(text(root)).toContain('0/120');
    typeInto(note as HTMLInputElement, 'Nota de diciembre');
    fixture.detectChanges();
    expect(text(root)).toContain('17/120');
    clickButton(root, 'Publicar ahora');
    await settle();
    expect(api.publish).toHaveBeenCalledWith('Nota de diciembre');
  });
});
