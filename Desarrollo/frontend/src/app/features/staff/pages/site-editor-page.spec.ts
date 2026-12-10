import { CdkDragDrop } from '@angular/cdk/drag-drop';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { ApiError } from '../../../core/api/api-error';
import { SiteApi, SiteDocumentDto } from '../../../core/api/site-api';
import { DEFAULT_SITE, SiteBlock, SiteContent, SiteNavItem } from '../../../core/clinic/site-content';
import { provideFakeClinicConfig } from '../../../shared/testing/clinic-config.fixture';
import { clickButton, chooseFile, settle, text, typeInto } from '../../../shared/testing/dom';
import { createFakeStore, provideFakeStore } from '../../../shared/testing/fake-store';
import { ToastService } from '../../../shared/ui';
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
  discard = vi.fn(() => Promise.resolve(documentOf()));
  uploadImage = vi.fn(() => Promise.resolve({ url: 'https://res.cloudinary.com/demo/image/upload/hero.png' }));
}

function blockOf(content: SiteContent, id: string): SiteBlock {
  const block = content.blocks.find((candidate) => candidate.id === id);
  if (!block) throw new Error(`Missing block ${id}`);
  return block;
}

describe('SiteEditorPage', () => {
  let api: FakeSiteApi;
  let fixture: ComponentFixture<SiteEditorPage>;
  let root: HTMLElement;

  function row(id: string): HTMLElement {
    const element = root.querySelector<HTMLElement>(`li[data-block-id="${id}"]`);
    if (!element) throw new Error(`Missing block row ${id}`);
    return element;
  }

  function rowButton(id: string, label: string): HTMLButtonElement {
    const button = Array.from(row(id).querySelectorAll('button')).find(
      (candidate) => text(candidate) === label,
    );
    if (!button) throw new Error(`Missing button ${label} in row ${id}`);
    return button;
  }

  function blockOrder(): string[] {
    return Array.from(root.querySelectorAll<HTMLElement>('li[data-block-id]')).map(
      (element) => element.dataset['blockId'] ?? '',
    );
  }

  function previewIds(): string[] {
    return Array.from(root.querySelectorAll<HTMLElement>('aside section[id]')).map((section) => section.id);
  }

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
  });

  it('CP-RF20-04: adds a block from the searchable catalog and the preview follows', () => {
    const search = root.querySelector<HTMLInputElement>('input[aria-label="Buscar bloque"]');
    expect(search).toBeTruthy();
    typeInto(search!, 'Galería');
    fixture.detectChanges();

    const option = Array.from(root.querySelectorAll<HTMLElement>('[role="option"]')).find((candidate) =>
      text(candidate).includes('Galería'),
    );
    expect(option).toBeTruthy();
    option!.click();
    fixture.detectChanges();

    expect(root.querySelectorAll('li[data-block-id]').length).toBe(DEFAULT_SITE.blocks.length + 1);
    expect(previewIds()).toContain('galeria');
  });

  it('CP-RF20-04: duplicates a block with a fresh id and unique anchor', () => {
    rowButton('b-hero', 'Duplicar').click();
    fixture.detectChanges();

    const rows = Array.from(root.querySelectorAll<HTMLElement>('li[data-block-id]'));
    expect(rows.length).toBe(DEFAULT_SITE.blocks.length + 1);
    expect(rows[1].dataset['blockId']).not.toBe('b-hero');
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

  it('CP-RF20-04: hides and shows a block, and the preview follows', () => {
    rowButton('b-hero', 'Ocultar').click();
    fixture.detectChanges();
    expect(previewIds()).not.toContain('inicio');

    rowButton('b-hero', 'Mostrar').click();
    fixture.detectChanges();
    expect(previewIds()).toContain('inicio');
  });

  it('CP-RF20-04: deletes a block, and the preview follows', () => {
    rowButton('b-services', 'Eliminar').click();
    fixture.detectChanges();

    expect(root.querySelector('li[data-block-id="b-services"]')).toBeNull();
    expect(previewIds()).not.toContain('servicios');
  });

  it('CP-RF20-04: the booking block cannot be hidden or deleted', () => {
    const labels = Array.from(row('b-booking').querySelectorAll('button')).map((button) => text(button));
    expect(labels).not.toContain('Ocultar');
    expect(labels).not.toContain('Eliminar');
  });

  it('CP-RF20-04: reorders blocks with the move buttons, and the preview follows', () => {
    rowButton('b-team', 'Subir').click();
    fixture.detectChanges();

    expect(blockOrder().indexOf('b-team')).toBeLessThan(blockOrder().indexOf('b-services'));
    expect(previewIds().indexOf('equipo')).toBeLessThan(previewIds().indexOf('servicios'));
  });

  it('CP-RF20-04: reorders blocks with the keyboard, and the preview follows', () => {
    const button = row('b-team').querySelector('button');
    expect(button).toBeTruthy();
    button!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', altKey: true, bubbles: true }));
    fixture.detectChanges();

    expect(blockOrder().indexOf('b-team')).toBeLessThan(blockOrder().indexOf('b-services'));
    expect(previewIds().indexOf('equipo')).toBeLessThan(previewIds().indexOf('servicios'));
  });

  it('CP-RF20-04: reorders blocks by drag and drop, and the preview follows', () => {
    const list = fixture.debugElement.query(By.directive(SiteBlockList))
      .componentInstance as SiteBlockList;
    const from = DEFAULT_SITE.blocks.findIndex((block) => block.id === 'b-team');
    const to = DEFAULT_SITE.blocks.findIndex((block) => block.id === 'b-services');
    expect(from).toBeGreaterThan(-1);
    expect(to).toBeGreaterThan(-1);

    list.onDrop({
      previousIndex: from,
      currentIndex: to,
      item: { data: DEFAULT_SITE.blocks[from] },
    } as unknown as CdkDragDrop<readonly SiteBlock[]>);
    fixture.detectChanges();

    expect(blockOrder().indexOf('b-team')).toBeLessThan(blockOrder().indexOf('b-services'));
    expect(previewIds().indexOf('equipo')).toBeLessThan(previewIds().indexOf('servicios'));
  });

  it('CP-RF20-05: reorders header nav items by drag and drop', () => {
    const editor = fixture.debugElement.query(By.directive(SiteHeaderEditor))
      .componentInstance as SiteHeaderEditor;
    const items = DEFAULT_SITE.header.navItems;

    editor.onNavDrop({
      previousIndex: 0,
      currentIndex: 2,
      item: { data: items[0] },
    } as unknown as CdkDragDrop<readonly SiteNavItem[]>);
    fixture.detectChanges();

    const labels = Array.from(
      root.querySelectorAll<HTMLInputElement>('input[id^="site-nav-"][id$="-label"]'),
    ).map((input) => input.value);
    expect(labels).toEqual([items[1].label, items[2].label, items[0].label, items[3].label, items[4].label]);
  });

  it('CP-RF20-05: edits the header and saves it in the draft', async () => {
    typeInto(root.querySelector<HTMLInputElement>('input#site-header-cta-label')!, 'Reservar ahora');
    typeInto(root.querySelector<HTMLInputElement>('input#site-nav-0-label')!, 'Tratamientos');
    fixture.detectChanges();

    clickButton(root, 'Guardar borrador');
    await settle();
    fixture.detectChanges();

    const [content, version] = api.saveDraft.mock.calls[0] as unknown as [SiteContent, number];
    expect(version).toBe(3);
    expect(content.header.ctaLabel).toBe('Reservar ahora');
    expect(content.header.navItems[0].label).toBe('Tratamientos');
  });

  it('CP-RF20-05: hidden blocks are not offered as link targets', () => {
    const before = Array.from(
      root.querySelector<HTMLSelectElement>('select#site-nav-0-target')!.options,
    ).map((option) => option.textContent ?? '');
    expect(before.some((label) => label.includes('Servicios'))).toBe(true);

    rowButton('b-services', 'Ocultar').click();
    fixture.detectChanges();

    const after = Array.from(
      root.querySelector<HTMLSelectElement>('select#site-nav-0-target')!.options,
    ).map((option) => option.textContent ?? '');
    expect(after.some((label) => label.includes('Servicios'))).toBe(false);
    expect(after.some((label) => label.includes('Portada'))).toBe(true);
  });

  it('CP-RF20-02: edits the hero, uploads its image, saves the draft and publishes', async () => {
    const file = new File(['image-bytes'], 'hero.png', { type: 'image/png' });
    const fileInput = root.querySelector<HTMLInputElement>('input#site-block-image-file');
    expect(fileInput).toBeTruthy();
    chooseFile(fileInput!, file);
    await settle();
    fixture.detectChanges();

    typeInto(root.querySelector<HTMLInputElement>('input#site-block-title')!, 'Tu cita en Villadent, en un minuto.');
    fixture.detectChanges();

    clickButton(root, 'Guardar borrador');
    await settle();
    fixture.detectChanges();

    expect(api.uploadImage).toHaveBeenCalledWith(file);
    const [content, version] = api.saveDraft.mock.calls[0] as unknown as [SiteContent, number];
    const hero = blockOf(content, 'b-hero');
    expect((hero.data as { title: string }).title).toBe('Tu cita en Villadent, en un minuto.');
    expect((hero.data as { image: { url: string } }).image.url).toBe(
      'https://res.cloudinary.com/demo/image/upload/hero.png',
    );
    expect(version).toBe(3);
    expect(text(root)).toContain('Cambios sin publicar');

    clickButton(root, 'Publicar');
    await settle();
    fixture.detectChanges();

    expect(api.publish).toHaveBeenCalledTimes(1);
    expect(TestBed.inject(ToastService).message()).toBe('Cambios publicados.');
  });

  it('CP-RF20-08: shows the backend conflict message verbatim', async () => {
    api.saveDraft.mockRejectedValueOnce(
      new ApiError(409, 'DRAFT_CONFLICT', 'Otra persona modificó el borrador. Recarga para ver la última versión.'),
    );

    clickButton(root, 'Guardar borrador');
    await settle();
    fixture.detectChanges();

    expect(text(root)).toContain('Otra persona modificó el borrador. Recarga para ver la última versión.');
  });
});
