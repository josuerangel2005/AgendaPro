import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { ApiError } from '../../../core/api/api-error';
import { SiteApi, SiteDocumentDto } from '../../../core/api/site-api';
import {
  SiteBlock,
  SiteBlockType,
  SiteContent,
  SiteHeaderContent,
  SiteImage,
} from '../../../core/clinic/site-content';
import { SiteBlocks } from '../../public/blocks/site-blocks';
import { AlertMessage, BigButton, Modal, ToastService } from '../../../shared/ui';
import { SiteBlockCatalog } from '../components/site-editor/site-block-catalog';
import { SiteBlockForm, SiteImageUpload } from '../components/site-editor/site-block-form';
import { SiteBlockList } from '../components/site-editor/site-block-list';
import { SiteHeaderEditor } from '../components/site-editor/site-header-editor';
import {
  BLOCK_TYPE_LABELS,
  createBlock,
  duplicateBlock as cloneBlock,
  moveItem,
} from '../components/site-editor/site-editor-model';
import { CanLeaveSiteEditor } from '../site-editor.guard';

@Component({
  selector: 'app-site-editor-page',
  imports: [
    SiteBlocks,
    SiteHeaderEditor,
    SiteBlockCatalog,
    SiteBlockList,
    SiteBlockForm,
    AlertMessage,
    BigButton,
    Modal,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-6' },
  template: `
    <div class="page-header flex flex-wrap items-end justify-between gap-3">
      <div class="flex flex-col gap-2">
        <h1 class="page-title">Sitio web</h1>
        <p class="page-subtitle text-pretty">
          Personaliza el encabezado, las secciones y las imágenes de la página pública de la clínica.
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        @if (hasUnpublishedChanges()) {
          <span class="rounded-full border border-warning/50 bg-warning/15 px-3 py-1 text-sm font-medium text-foreground">
            Cambios sin publicar
          </span>
        }
        <button type="button" appBigButton variant="outline" size="md" [disabled]="saving()" (click)="saveDraft()">
          Guardar borrador
        </button>
        <button type="button" appBigButton variant="primary" size="md" [disabled]="publishing()" (click)="publish()">
          Publicar
        </button>
        <button type="button" appBigButton variant="outline" size="md" [disabled]="discarding()" (click)="openDiscard()">
          Descartar cambios
        </button>
      </div>
    </div>

    @if (loading()) {
      <p role="status" aria-live="polite" class="text-sm text-muted-foreground">Cargando el sitio web…</p>
    }

    @if (loadError()) {
      <div class="card flex flex-col items-start gap-3">
        <p appAlertMessage>No pudimos cargar el sitio web.</p>
        <button type="button" appBigButton variant="outline" size="md" (click)="retry()">Reintentar</button>
      </div>
    }

    @if (errorMessage(); as message) {
      <p appAlertMessage>{{ message }}</p>
    }

    @if (form(); as site) {
      <div class="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div class="flex flex-col gap-6">
          <section class="card flex flex-col gap-4">
            <app-site-header-editor
              [header]="site.header"
              [blocks]="visibleBlocks()"
              (headerChange)="updateHeader($event)"
            />
          </section>

          <section class="card flex flex-col gap-4">
            <app-site-block-catalog [blocks]="site.blocks" (add)="addBlock($event)" />
            <app-site-block-list
              [blocks]="site.blocks"
              [selectedId]="selectedId()"
              (select)="selectBlock($event)"
              (moveUp)="moveBlock($event, -1)"
              (moveDown)="moveBlock($event, 1)"
              (duplicate)="duplicateBlock($event)"
              (toggleHidden)="toggleBlockVisibility($event)"
              (remove)="removeBlock($event)"
              (reorder)="reorderBlock($event.id, $event.toIndex)"
            />
          </section>

          @if (selectedBlock(); as block) {
            <section class="card flex flex-col gap-4">
              <h2 class="card-title">{{ typeLabel(block) }}</h2>
              <app-site-block-form
                [block]="block"
                [blocks]="visibleBlocks()"
                [uploadingImage]="uploadingImage()"
                (blockChange)="updateBlock($event)"
                (imageUpload)="uploadBlockImage($event)"
              />
              @if (imageError(); as message) {
                <p appAlertMessage>{{ message }}</p>
              }
            </section>
          }
        </div>

        <aside class="flex flex-col gap-3">
          <h2 class="card-title">Vista previa</h2>
          <div class="overflow-hidden rounded-md border border-border bg-background">
            <app-site-blocks [site]="site" />
          </div>
        </aside>
      </div>
    }

    <app-modal
      [open]="discardOpen()"
      title="¿Descartar los cambios?"
      description="Se perderán los cambios que no has publicado."
      (closed)="discardOpen.set(false)"
    >
      <div class="flex justify-end gap-2">
        <button type="button" appBigButton variant="outline" size="md" (click)="discardOpen.set(false)">Cancelar</button>
        <button type="button" appBigButton variant="danger" size="md" (click)="discardChanges()">
          Descartar cambios
        </button>
      </div>
    </app-modal>
  `,
})
export class SiteEditorPage implements CanLeaveSiteEditor, OnInit {
  private readonly api = inject(SiteApi);
  private readonly toast = inject(ToastService);

  protected readonly loading = signal(true);
  protected readonly loadError = signal(false);
  protected readonly saving = signal(false);
  protected readonly publishing = signal(false);
  protected readonly discarding = signal(false);
  protected readonly uploadingImage = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly imageError = signal<string | null>(null);
  protected readonly discardOpen = signal(false);

  private readonly siteDocument = signal<SiteDocumentDto | null>(null);
  protected readonly form = signal<SiteContent | null>(null);
  private readonly draftVersion = signal(0);
  private readonly serverHasChanges = signal(false);
  private readonly baseline = signal('');
  protected readonly selectedId = signal<string | null>(null);

  protected readonly blocks = computed<readonly SiteBlock[]>(() => this.form()?.blocks ?? []);
  protected readonly visibleBlocks = computed<readonly SiteBlock[]>(() =>
    this.blocks().filter((block) => !block.hidden),
  );
  protected readonly selectedBlock = computed<SiteBlock | null>(
    () => this.blocks().find((block) => block.id === this.selectedId()) ?? null,
  );
  protected readonly dirty = computed(() => {
    const site = this.form();
    return site !== null && JSON.stringify(site) !== this.baseline();
  });
  protected readonly hasUnpublishedChanges = computed(
    () => this.dirty() || this.serverHasChanges(),
  );

  ngOnInit(): void {
    void this.load();
  }

  hasUnsavedChanges(): boolean {
    return this.dirty();
  }

  protected retry(): void {
    void this.load();
  }

  protected typeLabel(block: SiteBlock): string {
    return BLOCK_TYPE_LABELS[block.type];
  }

  protected selectBlock(id: string): void {
    this.selectedId.set(id);
  }

  protected updateHeader(patch: Partial<SiteHeaderContent>): void {
    this.updateForm((site) => ({ ...site, header: { ...site.header, ...patch } }));
  }

  protected updateBlock(block: SiteBlock): void {
    this.updateForm((site) => ({
      ...site,
      blocks: site.blocks.map((item) => (item.id === block.id ? block : item)),
    }));
  }

  protected addBlock(type: SiteBlockType): void {
    const site = this.form();
    if (!site) {
      return;
    }
    const block = createBlock(type, site);
    this.updateForm((current) => ({ ...current, blocks: [...current.blocks, block] }));
    this.selectedId.set(block.id);
  }

  protected duplicateBlock(id: string): void {
    const site = this.form();
    if (!site) {
      return;
    }
    const index = site.blocks.findIndex((block) => block.id === id);
    if (index < 0) {
      return;
    }
    const copy = cloneBlock(site.blocks[index], site);
    this.updateForm((current) => {
      const blocks = [...current.blocks];
      blocks.splice(index + 1, 0, copy);
      return { ...current, blocks };
    });
    this.selectedId.set(copy.id);
  }

  protected moveBlock(id: string, delta: number): void {
    const index = this.blocks().findIndex((block) => block.id === id);
    if (index < 0) {
      return;
    }
    this.reorderBlock(id, index + delta);
  }

  protected reorderBlock(id: string, toIndex: number): void {
    this.updateForm((site) => {
      const fromIndex = site.blocks.findIndex((block) => block.id === id);
      if (fromIndex === toIndex || toIndex < 0 || toIndex >= site.blocks.length) {
        return site;
      }
      return { ...site, blocks: moveItem(site.blocks, fromIndex, toIndex) };
    });
  }

  protected toggleBlockVisibility(id: string): void {
    this.updateForm((site) => ({
      ...site,
      blocks: site.blocks.map((block) =>
        block.id === id && block.type !== 'booking' ? { ...block, hidden: !block.hidden } : block,
      ),
    }));
  }

  protected removeBlock(id: string): void {
    this.updateForm((site) => {
      const block = site.blocks.find((item) => item.id === id);
      if (!block || block.type === 'booking') {
        return site;
      }
      return { ...site, blocks: site.blocks.filter((item) => item.id !== id) };
    });
    if (this.selectedId() === id) {
      this.selectedId.set(this.blocks()[0]?.id ?? null);
    }
  }

  protected async saveDraft(): Promise<void> {
    const content = this.form();
    if (!content || this.saving()) {
      return;
    }
    this.saving.set(true);
    this.errorMessage.set(null);
    try {
      const document = await this.api.saveDraft(content, this.draftVersion());
      this.applyDocument(document);
      this.toast.show('Borrador guardado.');
    } catch (error) {
      this.errorMessage.set(this.messageOf(error));
    } finally {
      this.saving.set(false);
    }
  }

  protected async publish(): Promise<void> {
    if (this.publishing()) {
      return;
    }
    this.publishing.set(true);
    this.errorMessage.set(null);
    try {
      const draft = this.form();
      if (draft && this.dirty()) {
        const saved = await this.api.saveDraft(draft, this.draftVersion());
        this.applyDocument(saved);
      }
      const document = await this.api.publish();
      this.applyDocument(document);
      this.toast.show('Cambios publicados.');
    } catch (error) {
      this.errorMessage.set(this.messageOf(error));
    } finally {
      this.publishing.set(false);
    }
  }

  protected openDiscard(): void {
    this.discardOpen.set(true);
  }

  protected async discardChanges(): Promise<void> {
    if (this.discarding()) {
      return;
    }
    this.discarding.set(true);
    this.errorMessage.set(null);
    try {
      const document = await this.api.discard();
      this.applyDocument(document);
      this.discardOpen.set(false);
      this.toast.show('Cambios descartados.');
    } catch (error) {
      this.errorMessage.set(this.messageOf(error));
    } finally {
      this.discarding.set(false);
    }
  }

  protected async uploadBlockImage(event: SiteImageUpload): Promise<void> {
    const block = this.selectedBlock();
    if (!block) {
      return;
    }
    this.uploadingImage.set(true);
    this.imageError.set(null);
    try {
      const uploaded = await this.api.uploadImage(event.file);
      const url = uploaded.url;
      if (event.key === 'image') {
        const data = block.data as { image?: SiteImage };
        const current = data.image ?? { url: '', alt: '' };
        this.updateBlock({
          ...block,
          data: { ...block.data, image: { ...current, url } },
        } as SiteBlock);
      } else {
        const index = Number(event.key.replace('gallery-', ''));
        const data = block.data as { images: SiteImage[] };
        this.updateBlock({
          ...block,
          data: {
            ...block.data,
            images: data.images.map((image, itemIndex) =>
              itemIndex === index ? { ...image, url } : image,
            ),
          },
        } as SiteBlock);
      }
    } catch (error) {
      this.imageError.set(this.messageOf(error));
    } finally {
      this.uploadingImage.set(false);
    }
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(false);
    try {
      const document = await this.api.site();
      this.applyDocument(document);
    } catch {
      this.loadError.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  private applyDocument(document: SiteDocumentDto): void {
    this.siteDocument.set(document);
    const draft = structuredClone(document.draft);
    this.form.set(draft);
    this.draftVersion.set(document.draftVersion);
    this.serverHasChanges.set(document.hasUnpublishedChanges);
    this.baseline.set(JSON.stringify(draft));
    const selected = this.selectedId();
    if (!selected || !draft.blocks.some((block) => block.id === selected)) {
      this.selectedId.set(draft.blocks[0]?.id ?? null);
    }
  }

  private updateForm(mutator: (site: SiteContent) => SiteContent): void {
    const current = this.form();
    if (!current) {
      return;
    }
    this.form.set(mutator(current));
  }

  private messageOf(error: unknown): string {
    if (error instanceof ApiError) {
      return error.message;
    }
    return 'No pudimos completar la solicitud. Intenta de nuevo.';
  }
}
