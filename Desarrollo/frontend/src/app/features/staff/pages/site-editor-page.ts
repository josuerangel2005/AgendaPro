import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnInit,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { ApiError } from '../../../core/api/api-error';
import { SiteApi, SiteDocumentDto, SiteVersionDto } from '../../../core/api/site-api';
import {
  SiteBlock,
  SiteBlockType,
  SiteContent,
  SiteHeaderContent,
  SiteImage,
  SiteSeo,
} from '../../../core/clinic/site-content';
import { ClinicConfigService } from '../../../core/clinic/clinic-config.service';
import { SiteBlocks } from '../../public/blocks/site-blocks';
import { PublicFooter, PublicHeader } from '../../../shared/ui/public-header';
import {
  AlertMessage,
  BigButton,
  Icon,
  Modal,
  TextField,
  ToastService,
} from '../../../shared/ui';
import { SiteBlockCatalog } from '../components/site-editor/site-block-catalog';
import { SiteBlockForm, SiteImageUpload } from '../components/site-editor/site-block-form';
import { SiteBlockList } from '../components/site-editor/site-block-list';
import { SiteHeaderEditor } from '../components/site-editor/site-header-editor';
import { SiteImageField } from '../components/site-editor/site-image-field';
import {
  BLOCK_TYPE_LABELS,
  createBlock,
  duplicateBlock as cloneBlock,
  fitScale,
  moveItem,
} from '../components/site-editor/site-editor-model';
import { CanLeaveSiteEditor } from '../site-editor.guard';

type EditorTab = 'contenido' | 'encabezado' | 'seo' | 'versiones';
type PreviewDevice = 'mobile' | 'tablet' | 'desktop';
type ZoomLevel = 'fit' | 50 | 75 | 100;

@Component({
  selector: 'app-site-editor-page',
  imports: [
    SiteBlocks,
    SiteHeaderEditor,
    SiteBlockCatalog,
    SiteBlockList,
    SiteBlockForm,
    SiteImageField,
    AlertMessage,
    BigButton,
    Icon,
    Modal,
    TextField,
    PublicHeader,
    PublicFooter,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'flex flex-col gap-6',
    '(document:keydown)': 'onDocumentKeydown($event)',
  },
  styles: [
    `
      :host ::ng-deep .preview-canvas section[id] {
        scroll-margin-top: 1rem;
      }
      :host ::ng-deep .preview-canvas.hl section[id]:hover {
        outline: 2px dashed var(--color-primary);
        outline-offset: 2px;
        cursor: pointer;
      }
      :host ::ng-deep .preview-canvas section[id].is-active {
        outline: 2px solid var(--color-primary);
        outline-offset: 2px;
      }
      .preview-aside {
        display: flex;
        width: 100%;
        min-width: 0;
        flex-direction: column;
        gap: 0.75rem;
      }
      @media (min-width: 1024px) {
        .preview-aside {
          width: 560px;
          flex-shrink: 0;
        }
      }
      .preview-aside.is-fullscreen {
        position: fixed;
        inset: 0;
        z-index: 50;
        width: 100vw;
        max-width: none;
        background: var(--color-background);
        padding: 1rem;
        overflow: auto;
      }
      .preview-frame {
        border-radius: 0.75rem;
        border: 1px solid color-mix(in oklab, var(--color-ink) 12%, transparent);
        box-shadow: 0 20px 50px -20px color-mix(in oklab, var(--color-deep) 35%, transparent);
        background: var(--color-background);
      }
      .preview-frame.is-tablet {
        border-radius: 20px;
        box-shadow:
          0 0 0 6px color-mix(in oklab, var(--color-deep) 90%, transparent),
          0 24px 60px -24px color-mix(in oklab, var(--color-deep) 40%, transparent);
      }
      .preview-frame.is-mobile {
        border-radius: 28px;
        box-shadow:
          0 0 0 8px var(--color-deep),
          0 24px 60px -24px color-mix(in oklab, var(--color-deep) 40%, transparent);
      }
    `,
  ],
  template: `
    <nav aria-label="Ruta de navegación" class="text-sm text-muted-foreground">
      <ol class="flex flex-wrap items-center gap-1">
        <li>Clínica</li>
        <li aria-hidden="true">›</li>
        <li>Sitio web</li>
        <li aria-hidden="true">›</li>
        <li aria-current="page" class="font-medium text-foreground">Página de inicio</li>
      </ol>
    </nav>

    <div class="flex flex-wrap items-start justify-between gap-3">
      <div class="flex flex-col gap-2">
        <div class="flex flex-wrap items-center gap-2">
          <h1 class="page-title">Página de inicio</h1>
          @if (hasUnpublishedChanges()) {
            <span class="rounded-full border border-warning/50 bg-warning/15 px-3 py-1 text-sm font-medium text-foreground">
              Cambios sin publicar
            </span>
          } @else {
            <span class="rounded-full border border-success/50 bg-success/15 px-3 py-1 text-sm font-medium text-foreground">
              Publicado
            </span>
          }
        </div>
        @if (publishedLabel(); as label) {
          <p class="page-subtitle">Publicado el {{ label }}</p>
        }
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <button
          type="button"
          appBigButton
          variant="link"
          size="md"
          [disabled]="!hasUnpublishedChanges() || discarding()"
          (click)="openDiscard()"
        >
          Descartar
        </button>
        <button
          type="button"
          appBigButton
          variant="secondary"
          size="md"
          [disabled]="saving()"
          (click)="saveDraft()"
        >
          Guardar borrador
        </button>
        <button
          type="button"
          appBigButton
          variant="primary"
          size="md"
          [disabled]="publishing() || !hasUnpublishedChanges()"
          (click)="openPublish()"
        >
          Publicar
        </button>
        <button
          type="button"
          class="rounded-md border border-border bg-card px-3 py-2 text-sm font-medium text-foreground"
          [attr.aria-pressed]="previewVisible()"
          aria-label="Mostrar u ocultar vista previa"
          (click)="togglePreview()"
        >
          Vista previa
        </button>
      </div>
    </div>

    <p role="status" aria-live="polite" class="text-sm text-muted-foreground">
      @switch (autoState()) {
        @case ('saving') {
          Guardando borrador…
        }
        @case ('saved') {
          Borrador guardado automáticamente
        }
      }
    </p>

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

    <div class="flex rounded-md border border-border bg-card p-1 lg:hidden" role="group" aria-label="Editor o vista previa">
      <button
        type="button"
        class="flex-1 rounded-md px-3 py-2 text-sm font-medium"
        [class.bg-secondary]="mobilePane() === 'edit'"
        [class.text-primary]="mobilePane() === 'edit'"
        [attr.aria-pressed]="mobilePane() === 'edit'"
        (click)="mobilePane.set('edit')"
      >
        Editar
      </button>
      <button
        type="button"
        class="flex-1 rounded-md px-3 py-2 text-sm font-medium"
        [class.bg-secondary]="mobilePane() === 'preview'"
        [class.text-primary]="mobilePane() === 'preview'"
        [attr.aria-pressed]="mobilePane() === 'preview'"
        (click)="mobilePane.set('preview')"
      >
        Vista previa
      </button>
    </div>

    @if (form(); as site) {
      <div class="flex flex-col gap-6 lg:flex-row">
        <div
          class="flex min-w-0 flex-1 flex-col gap-6 lg:flex"
          [class.hidden]="mobilePane() === 'preview'"
        >
          <div role="tablist" aria-label="Secciones del editor" class="flex flex-wrap gap-1 border-b border-border">
            @for (tab of tabs; track tab.id) {
              <button
                type="button"
                role="tab"
                [attr.aria-selected]="activeTab() === tab.id"
                [class.border-primary]="activeTab() === tab.id"
                [class.text-primary]="activeTab() === tab.id"
                class="border-b-2 border-border px-3 py-2 text-sm font-medium text-muted-foreground"
                (click)="setTab(tab.id)"
              >
                {{ tab.label }}
                @if (tab.id === 'contenido') {
                  <span class="ml-1 rounded-full bg-secondary px-2 py-0.5 text-xs">{{ blocks().length }}</span>
                }
              </button>
            }
          </div>

          @switch (activeTab()) {
            @case ('contenido') {
              <section class="card flex flex-col gap-4">
                <div class="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 class="card-title">Bloques de la página</h2>
                    <p class="page-subtitle">
                      Arrastra para cambiar el orden. Los bloques ocultos no se muestran en el sitio.
                    </p>
                  </div>
                  <div class="flex items-center gap-2">
                    <button type="button" class="text-sm font-medium text-primary" (click)="expandAll()">Expandir</button>
                    <button type="button" class="text-sm font-medium text-primary" (click)="collapseAll()">Contraer</button>
                  </div>
                </div>
                <app-site-block-list
                  [blocks]="site.blocks"
                  [selectedId]="selectedId()"
                  [clinicName]="clinicName()"
                  (select)="selectBlock($event)"
                  (moveUp)="moveBlock($event, -1)"
                  (moveDown)="moveBlock($event, 1)"
                  (duplicate)="duplicateBlock($event)"
                  (toggleHidden)="toggleBlockVisibility($event)"
                  (remove)="removeBlock($event)"
                  (insertBelow)="openAddDialog($event)"
                  (reorder)="reorderBlock($event.id, $event.toIndex)"
                />
                <button type="button" appBigButton variant="outline" size="md" (click)="openAddDialog(null)">
                  Agregar bloque
                </button>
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
            }
            @case ('encabezado') {
              <section class="card flex flex-col gap-4">
                <app-site-header-editor
                  [header]="site.header"
                  [blocks]="visibleBlocks()"
                  (headerChange)="updateHeader($event)"
                />
              </section>
            }
            @case ('seo') {
              <section class="card flex flex-col gap-4">
                <div>
                  <h2 class="card-title">SEO y redes</h2>
                  <p class="page-subtitle">Controla cómo se ve la página en Google y al compartirla.</p>
                </div>

                <div class="flex flex-col gap-1">
                  <app-text-field
                    fieldId="seo-title"
                    label="Título de la página"
                    hint="Aparece en la pestaña del navegador y en Google."
                    [maxLength]="70"
                    [value]="seo().title ?? ''"
                    (valueChange)="updateSeo({ title: $event })"
                  />
                  <p class="text-right font-mono text-xs" [class.text-destructive]="seoTitleLength() > 70">
                    {{ seoTitleLength() }}/70
                  </p>
                </div>

                <div class="flex flex-col gap-1">
                  <label for="seo-description" class="field-label">Descripción</label>
                  <textarea
                    id="seo-description"
                    class="field min-h-24"
                    [attr.maxlength]="160"
                    [value]="seo().description ?? ''"
                    (input)="updateSeo({ description: $any($event.target).value })"
                  ></textarea>
                  <p class="text-right font-mono text-xs" [class.text-destructive]="seoDescriptionLength() > 160">
                    {{ seoDescriptionLength() }}/160
                  </p>
                  <p class="field-help">Entre 120 y 160 caracteres funciona mejor.</p>
                </div>

                <app-site-image-field
                  fieldId="seo-image"
                  label="Imagen al compartir"
                  [image]="seoImage()"
                  [uploading]="uploadingImage()"
                  (file)="uploadSeoImage($event)"
                  (imageChange)="updateSeo({ image: $event })"
                />

                <div class="rounded-2xl border border-border bg-card p-4">
                  <h3 class="card-subtitle">Así se verá en Google</h3>
                  <p class="mt-2 text-sm text-muted-foreground">{{ previewDomain() }}</p>
                  <p class="text-lg text-primary">{{ seo().title || 'Título de la página' }}</p>
                  <p class="text-sm text-muted-foreground">
                    {{ seo().description || 'Añade una descripción para verla aquí.' }}
                  </p>
                </div>
              </section>
            }
            @case ('versiones') {
              <section class="card flex flex-col gap-4">
                <div>
                  <h2 class="card-title">Versiones</h2>
                  <p class="page-subtitle">
                    Cada publicación guarda una copia. Puedes restaurar cualquiera como borrador.
                  </p>
                </div>

                @if (versionsLoading()) {
                  <p role="status" aria-live="polite" class="text-sm text-muted-foreground">Cargando versiones…</p>
                }

                @if (!versionsLoading() && versions().length === 0) {
                  <p class="text-sm text-muted-foreground">Todavía no hay versiones publicadas.</p>
                }

                <ol class="flex flex-col gap-2">
                  @for (version of versions(); track version.id; let first = $first) {
                    <li class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3">
                      <div class="flex flex-col gap-1">
                        <div class="flex items-center gap-2">
                          <span class="font-medium text-foreground">{{ version.note || 'Actualización del sitio' }}</span>
                          @if (first) {
                            <span class="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-primary">En línea</span>
                          }
                        </div>
                        <span class="text-sm text-muted-foreground">
                          {{ formatDate(version.publishedAt) }} · {{ version.publishedBy }}
                        </span>
                      </div>
                      <button
                        type="button"
                        appBigButton
                        variant="outline"
                        size="md"
                        (click)="askRestore(version)"
                      >
                        Restaurar
                      </button>
                    </li>
                  }
                </ol>
              </section>
            }
          }
        </div>

        @if (previewVisible()) {
          <aside
            class="preview-aside"
            [class.is-fullscreen]="previewFullscreen()"
            [class.hidden]="mobilePane() === 'edit' && !previewFullscreen()"
            aria-label="Vista previa"
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div
                class="flex flex-1 items-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-sm text-muted-foreground"
              >
                <span class="h-2 w-2 rounded-full bg-success" aria-hidden="true"></span>
                <app-icon name="lock-keyhole" />
                <span class="truncate font-mono">{{ previewDomain() }}/#{{ selectedAnchor() }}</span>
                <span class="ml-auto rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-primary">Borrador</span>
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <div role="group" aria-label="Tamaño de pantalla" class="flex gap-1">
                @for (device of devices; track device.id) {
                  <button
                    type="button"
                    class="rounded-md border border-border px-2 py-1 text-sm"
                    [class.bg-secondary]="previewDevice() === device.id"
                    [class.text-primary]="previewDevice() === device.id"
                    [attr.aria-pressed]="previewDevice() === device.id"
                    (click)="previewDevice.set(device.id)"
                  >
                    {{ device.label }}
                  </button>
                }
              </div>

              <label class="flex items-center gap-1 text-sm">
                <span class="sr-only">Zoom</span>
                <select class="rounded-md border border-border bg-card px-2 py-1" [value]="zoom()" (change)="setZoom($event)">
                  <option value="fit">Ajustar</option>
                  <option value="100">100 %</option>
                  <option value="75">75 %</option>
                  <option value="50">50 %</option>
                </select>
              </label>

              <button
                type="button"
                class="rounded-md border border-border px-2 py-1 text-sm"
                [attr.aria-pressed]="highlightHover()"
                (click)="highlightHover.set(!highlightHover())"
              >
                Resaltar bloques
              </button>

              <button
                type="button"
                class="ml-auto rounded-md border border-border px-2 py-1 text-sm"
                [attr.aria-pressed]="previewFullscreen()"
                (click)="previewFullscreen.set(!previewFullscreen())"
              >
                {{ previewFullscreen() ? 'Salir de pantalla completa' : 'Pantalla completa' }}
              </button>
            </div>

            @if (hoveredId(); as hovered) {
              <span class="self-start rounded-full bg-primary px-2 py-0.5 text-xs font-medium text-primary-foreground">
                {{ blockTypeLabel(hovered) }} · Editar
              </span>
            }

            <div
              #previewCanvas
              class="canvas-bg relative min-h-0 flex-1 overflow-auto rounded-xl border border-border p-4"
            >
              <div class="flex min-h-full flex-col items-center">
                <p class="mb-3 text-xs font-medium text-muted-foreground">
                  {{ deviceLabel() }} · {{ deviceWidth() }} px · {{ Math.round(scale() * 100) }}%
                </p>
                <div
                  class="relative"
                  [style.width.px]="deviceWidth() * scale()"
                  [style.height.px]="scaledHeight()"
                >
                  <div
                    #previewFrame
                    data-testid="preview-frame"
                    class="preview-canvas preview-frame absolute left-0 top-0 origin-top-left"
                    [class.is-mobile]="previewDevice() === 'mobile'"
                    [class.is-tablet]="previewDevice() === 'tablet'"
                    [class.hl]="highlightHover()"
                    [style.width.px]="deviceWidth()"
                    [style.transform]="'scale(' + scale() + ')'"
                    (click)="onPreviewClick($event)"
                    (mouseover)="onPreviewHover($event)"
                    (mouseleave)="hoveredId.set(null)"
                  >
                    <div class="@container flex min-h-full flex-col bg-background text-foreground">
                      <header appPublicHeader [siteOverride]="site"></header>
                      <main class="canvas flex-1">
                        <app-site-blocks [site]="site" />
                      </main>
                      <footer appPublicFooter [siteOverride]="site"></footer>
                    </div>
                  </div>
                </div>
                <p class="mt-4 text-center text-xs text-muted-foreground">
                  Haz clic en una sección para editarla.
                </p>
              </div>
            </div>
          </aside>
        }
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

    <app-modal
      [open]="addDialogOpen()"
      title="Agregar bloque"
      [description]="addDialogDescription()"
      layout="side"
      (closed)="closeAddDialog()"
    >
      @if (form(); as site) {
        <app-site-block-catalog [blocks]="site.blocks" (add)="addBlock($event)" />
      }
    </app-modal>

    <app-modal
      [open]="publishOpen()"
      title="Publicar cambios"
      description="La página pública se actualizará con el borrador actual."
      (closed)="publishOpen.set(false)"
    >
      <div class="flex flex-col gap-3">
        <div class="flex flex-col gap-1">
          <app-text-field
            fieldId="publish-note"
            label="Nota de la versión"
            hint="Opcional. Escribe un recordatorio de lo que cambia; máximo 120 caracteres."
            placeholder="Ej. Actualizamos precios de diciembre"
            [maxLength]="120"
            [value]="publishNote()"
            (valueChange)="publishNote.set($event)"
          />
          <p class="text-right font-mono text-xs" [class.text-destructive]="publishNoteLength() > 120">
            {{ publishNoteLength() }}/120
          </p>
        </div>
        <div class="flex justify-end gap-2">
          <button type="button" appBigButton variant="outline" size="md" (click)="publishOpen.set(false)">
            Cancelar
          </button>
          <button type="button" appBigButton variant="primary" size="md" [disabled]="publishing()" (click)="confirmPublish()">
            Publicar ahora
          </button>
        </div>
      </div>
    </app-modal>

    <app-modal
      [open]="restoreTarget() !== null"
      title="¿Restaurar esta versión?"
      description="Se cargará como borrador. Lo que está en línea no cambia hasta que publiques."
      (closed)="restoreTarget.set(null)"
    >
      <div class="flex justify-end gap-2">
        <button type="button" appBigButton variant="outline" size="md" (click)="restoreTarget.set(null)">Cancelar</button>
        <button type="button" appBigButton variant="primary" size="md" (click)="confirmRestore()">Restaurar</button>
      </div>
    </app-modal>
  `,
})
export class SiteEditorPage implements CanLeaveSiteEditor, OnInit {
  private readonly api = inject(SiteApi);
  private readonly toast = inject(ToastService);
  private readonly clinicConfig = inject(ClinicConfigService);
  private readonly blockList = viewChild(SiteBlockList);
  private readonly previewCanvas = viewChild<ElementRef<HTMLElement>>('previewCanvas');
  private readonly previewFrame = viewChild<ElementRef<HTMLElement>>('previewFrame');
  private paneObserver: ResizeObserver | null = null;

  protected readonly Math = Math;

  /** Name the `{clinica}` token of a block summary resolves to (S4). */
  protected readonly clinicName = computed(() => {
    const clinic = this.clinicConfig.clinic();
    return clinic?.shortName || clinic?.name || 'tu clínica';
  });

  protected readonly tabs: readonly { id: EditorTab; label: string }[] = [
    { id: 'contenido', label: 'Contenido' },
    { id: 'encabezado', label: 'Encabezado' },
    { id: 'seo', label: 'SEO' },
    { id: 'versiones', label: 'Versiones' },
  ];

  protected readonly devices: readonly { id: PreviewDevice; label: string }[] = [
    { id: 'mobile', label: 'Celular' },
    { id: 'tablet', label: 'Tableta' },
    { id: 'desktop', label: 'Escritorio' },
  ];

  protected readonly loading = signal(true);
  protected readonly loadError = signal(false);
  protected readonly saving = signal(false);
  protected readonly publishing = signal(false);
  protected readonly discarding = signal(false);
  protected readonly uploadingImage = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly imageError = signal<string | null>(null);
  protected readonly discardOpen = signal(false);

  protected readonly activeTab = signal<EditorTab>('contenido');
  protected readonly previewVisible = signal(true);
  protected readonly mobilePane = signal<'edit' | 'preview'>('edit');
  protected readonly previewDevice = signal<PreviewDevice>('desktop');
  protected readonly zoom = signal<ZoomLevel>('fit');
  protected readonly highlightHover = signal(true);
  protected readonly hoveredId = signal<string | null>(null);
  protected readonly previewFullscreen = signal(false);
  private readonly paneWidth = signal(0);
  private readonly frameHeight = signal(0);

  protected readonly addDialogOpen = signal(false);
  private readonly insertAfterId = signal<string | null>(null);

  protected readonly publishOpen = signal(false);
  protected readonly publishNote = signal('');
  protected readonly publishNoteLength = computed(() => this.publishNote().length);

  protected readonly versions = signal<readonly SiteVersionDto[]>([]);
  protected readonly versionsLoading = signal(false);
  protected readonly restoreTarget = signal<SiteVersionDto | null>(null);

  protected readonly autoState = signal<'idle' | 'saving' | 'saved'>('idle');
  private readonly autosaveStopped = signal(false);
  private autosaveTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly undoSnapshot = signal<SiteContent | null>(null);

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
  protected readonly selectedAnchor = computed(() => this.selectedBlock()?.anchor ?? '');
  protected readonly seo = computed<SiteSeo>(() => this.form()?.seo ?? {});
  protected readonly seoTitleLength = computed(() => this.seo().title?.length ?? 0);
  protected readonly seoDescriptionLength = computed(() => this.seo().description?.length ?? 0);
  protected readonly seoImage = computed<SiteImage>(() => this.seo().image ?? { url: '', alt: '' });
  protected readonly previewDomain = computed(() => {
    const host = typeof location !== 'undefined' ? location.hostname : '';
    return host && host !== 'localhost' ? host : 'villadent.co';
  });
  protected readonly previewSite = computed<SiteContent | null>(() => this.form());
  protected readonly dirty = computed(() => {
    const site = this.form();
    return site !== null && JSON.stringify(site) !== this.baseline();
  });
  protected readonly hasUnpublishedChanges = computed(
    () => this.dirty() || this.serverHasChanges(),
  );
  protected readonly deviceWidth = computed(() => {
    switch (this.previewDevice()) {
      case 'mobile':
        return 390;
      case 'tablet':
        return 768;
      default:
        return 1280;
    }
  });
  protected readonly deviceLabel = computed(
    () => this.devices.find((device) => device.id === this.previewDevice())?.label ?? 'Escritorio',
  );
  protected readonly scale = computed(() => {
    const zoom = this.zoom();
    return zoom === 'fit' ? fitScale(this.paneWidth(), this.deviceWidth(), 48) : zoom / 100;
  });
  protected readonly scaledHeight = computed(() =>
    Math.round(this.frameHeight() * this.scale()),
  );

  constructor() {
    effect(() => {
      // Re-measure when the pane appears, the device changes, the zoom changes,
      // or the draft re-renders (the frame height depends on its content).
      this.previewVisible();
      this.mobilePane();
      this.previewDevice();
      this.zoom();
      this.form();
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => this.measurePreview());
      }
    });
  }

  ngOnInit(): void {
    void this.load();
  }

  private measurePreview(): void {
    const canvas = this.previewCanvas()?.nativeElement;
    if (canvas) {
      this.paneWidth.set(canvas.clientWidth);
      if (!this.paneObserver && typeof ResizeObserver !== 'undefined') {
        this.paneObserver = new ResizeObserver(() => this.paneWidth.set(canvas.clientWidth));
        this.paneObserver.observe(canvas);
      }
    }
    const frame = this.previewFrame()?.nativeElement;
    if (frame) {
      this.frameHeight.set(frame.offsetHeight);
    }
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

  protected blockTypeLabel(id: string): string {
    const block = this.blocks().find((item) => item.id === id);
    return block ? BLOCK_TYPE_LABELS[block.type] : '';
  }

  protected formatDate(value: string): string {
    return new Intl.DateTimeFormat('es-CR', { dateStyle: 'medium', timeStyle: 'short' }).format(
      new Date(value),
    );
  }

  protected publishedLabel(): string {
    const at = this.siteDocument()?.publishedAt;
    return at ? this.formatDate(at) : '';
  }

  protected setTab(tab: EditorTab): void {
    this.activeTab.set(tab);
    if (tab === 'versiones') {
      void this.loadVersions();
    }
  }

  protected togglePreview(): void {
    this.previewVisible.set(!this.previewVisible());
  }

  protected setZoom(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.zoom.set(value === 'fit' ? 'fit' : (Number(value) as ZoomLevel));
  }

  protected selectBlock(id: string): void {
    this.selectedId.set(id);
  }

  protected expandAll(): void {
    this.blockList()?.expandAll();
  }

  protected collapseAll(): void {
    this.blockList()?.collapseAll();
  }

  protected updateHeader(patch: Partial<SiteHeaderContent>): void {
    this.updateForm((site) => ({ ...site, header: { ...site.header, ...patch } }));
  }

  protected updateSeo(patch: Partial<SiteSeo>): void {
    this.updateForm((site) => ({ ...site, seo: { ...site.seo, ...patch } }));
  }

  protected updateBlock(block: SiteBlock): void {
    this.updateForm((site) => ({
      ...site,
      blocks: site.blocks.map((item) => (item.id === block.id ? block : item)),
    }));
  }

  protected openAddDialog(insertAfterId: string | null): void {
    this.insertAfterId.set(insertAfterId);
    this.addDialogOpen.set(true);
  }

  protected closeAddDialog(): void {
    this.addDialogOpen.set(false);
    this.insertAfterId.set(null);
  }

  protected addDialogDescription(): string {
    const after = this.insertAfterId();
    if (!after) {
      return 'Se agregará al final de la página.';
    }
    const block = this.blocks().find((item) => item.id === after);
    return block ? `Se insertará debajo de «${BLOCK_TYPE_LABELS[block.type]}».` : 'Se agregará al final de la página.';
  }

  protected addBlock(type: SiteBlockType): void {
    const site = this.form();
    if (!site) {
      return;
    }
    this.remember();
    const block = createBlock(type, site);
    const after = this.insertAfterId();
    this.updateForm((current) => {
      if (!after) {
        return { ...current, blocks: [...current.blocks, block] };
      }
      const index = current.blocks.findIndex((item) => item.id === after);
      if (index < 0) {
        return { ...current, blocks: [...current.blocks, block] };
      }
      const blocks = [...current.blocks];
      blocks.splice(index + 1, 0, block);
      return { ...current, blocks };
    });
    this.selectedId.set(block.id);
    this.activeTab.set('contenido');
    this.closeAddDialog();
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
    this.remember();
    const copy = cloneBlock(site.blocks[index], site);
    this.updateForm((current) => {
      const blocks = [...current.blocks];
      blocks.splice(index + 1, 0, copy);
      return { ...current, blocks };
    });
    this.selectedId.set(copy.id);
    this.showUndo('Bloque duplicado');
  }

  protected moveBlock(id: string, delta: number): void {
    const index = this.blocks().findIndex((block) => block.id === id);
    if (index < 0) {
      return;
    }
    this.reorderBlock(id, index + delta);
  }

  protected reorderBlock(id: string, toIndex: number): void {
    const fromIndex = this.blocks().findIndex((block) => block.id === id);
    if (fromIndex === toIndex || toIndex < 0 || toIndex >= this.blocks().length) {
      return;
    }
    this.remember();
    this.updateForm((site) => ({ ...site, blocks: moveItem(site.blocks, fromIndex, toIndex) }));
    this.showUndo('Reordenado');
  }

  protected toggleBlockVisibility(id: string): void {
    this.remember();
    let hidden = false;
    this.updateForm((site) => ({
      ...site,
      blocks: site.blocks.map((block) => {
        if (block.id === id && block.type !== 'booking') {
          hidden = !block.hidden;
          return { ...block, hidden };
        }
        return block;
      }),
    }));
    this.showUndo(hidden ? 'Bloque oculto' : 'Bloque visible');
  }

  protected removeBlock(id: string): void {
    const block = this.blocks().find((item) => item.id === id);
    if (!block || block.type === 'booking') {
      return;
    }
    this.remember();
    this.updateForm((site) => ({ ...site, blocks: site.blocks.filter((item) => item.id !== id) }));
    if (this.selectedId() === id) {
      this.selectedId.set(this.blocks()[0]?.id ?? null);
    }
    this.showUndo('Elemento eliminado');
  }

  protected onDocumentKeydown(event: KeyboardEvent): void {
    if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'z') {
      return;
    }
    if (this.isTextTarget(event.target)) {
      return;
    }
    event.preventDefault();
    this.undo();
  }

  protected onPreviewClick(event: Event): void {
    // The preview never navigates: every link and button inside the frame is
    // inert; a click only selects the block it lands on (S4).
    event.preventDefault();
    const block = this.blockFromEvent(event);
    if (!block) {
      return;
    }
    this.activeTab.set('contenido');
    this.selectedId.set(block.id);
  }

  protected onPreviewHover(event: Event): void {
    if (!this.highlightHover()) {
      return;
    }
    const block = this.blockFromEvent(event);
    this.hoveredId.set(block?.id ?? null);
  }

  protected openPublish(): void {
    this.publishNote.set('');
    this.publishOpen.set(true);
  }

  protected async confirmPublish(): Promise<void> {
    await this.publish(this.publishNote());
    if (!this.errorMessage()) {
      this.publishOpen.set(false);
    }
  }

  protected askRestore(version: SiteVersionDto): void {
    this.restoreTarget.set(version);
  }

  protected async confirmRestore(): Promise<void> {
    const version = this.restoreTarget();
    if (!version) {
      return;
    }
    this.errorMessage.set(null);
    try {
      const document = await this.api.restoreVersion(version.id);
      this.applyDocument(document);
      this.restoreTarget.set(null);
      this.toast.show('Se cargó la versión como borrador.');
    } catch (error) {
      this.errorMessage.set(this.messageOf(error));
    }
  }

  protected async saveDraft(): Promise<void> {
    const content = this.form();
    if (!content || this.saving()) {
      return;
    }
    this.cancelAutosave();
    this.saving.set(true);
    this.errorMessage.set(null);
    try {
      const document = await this.api.saveDraft(content, this.draftVersion());
      this.applyDocument(document);
      this.autoState.set('idle');
      this.toast.show('Borrador guardado.');
    } catch (error) {
      this.errorMessage.set(this.messageOf(error));
    } finally {
      this.saving.set(false);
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

  protected async uploadSeoImage(file: File): Promise<void> {
    this.uploadingImage.set(true);
    this.errorMessage.set(null);
    try {
      const uploaded = await this.api.uploadImage(file);
      this.updateSeo({ image: { url: uploaded.url, alt: this.seo().image?.alt ?? '' } });
    } catch (error) {
      this.errorMessage.set(this.messageOf(error));
    } finally {
      this.uploadingImage.set(false);
    }
  }

  private async publish(note: string): Promise<void> {
    if (this.publishing()) {
      return;
    }
    this.cancelAutosave();
    this.publishing.set(true);
    this.errorMessage.set(null);
    try {
      const draft = this.form();
      if (draft && this.dirty()) {
        const saved = await this.api.saveDraft(draft, this.draftVersion());
        this.applyDocument(saved);
      }
      const document = await this.api.publish(note);
      this.applyDocument(document);
      this.toast.show('Cambios publicados.');
    } catch (error) {
      this.errorMessage.set(this.messageOf(error));
    } finally {
      this.publishing.set(false);
    }
  }

  private async loadVersions(): Promise<void> {
    this.versionsLoading.set(true);
    try {
      this.versions.set(await this.api.versions());
    } catch (error) {
      this.errorMessage.set(this.messageOf(error));
    } finally {
      this.versionsLoading.set(false);
    }
  }

  private blockFromEvent(event: Event): SiteBlock | null {
    const target = event.target as HTMLElement | null;
    const section = target?.closest?.('section[id]') as HTMLElement | null;
    const anchor = section?.id;
    if (!anchor) {
      return null;
    }
    return this.blocks().find((block) => block.anchor === anchor) ?? null;
  }

  private remember(): void {
    const site = this.form();
    if (site) {
      this.undoSnapshot.set(structuredClone(site));
    }
  }

  private undo(): void {
    const snapshot = this.undoSnapshot();
    if (!snapshot) {
      return;
    }
    this.form.set(structuredClone(snapshot));
    this.undoSnapshot.set(null);
  }

  private showUndo(message: string): void {
    if (!this.undoSnapshot()) {
      return;
    }
    this.toast.show(message, { label: 'Deshacer', callback: () => this.undo() });
  }

  private isTextTarget(target: EventTarget | null): boolean {
    const element = target as HTMLElement | null;
    if (!element) {
      return false;
    }
    const tag = element.tagName?.toLowerCase();
    return tag === 'input' || tag === 'textarea' || tag === 'select' || element.isContentEditable === true;
  }

  private scheduleAutosave(): void {
    if (this.autosaveStopped()) {
      return;
    }
    this.cancelAutosave();
    this.autosaveTimer = setTimeout(() => {
      this.autosaveTimer = null;
      void this.autosave();
    }, 2000);
  }

  private cancelAutosave(): void {
    if (this.autosaveTimer !== null) {
      clearTimeout(this.autosaveTimer);
      this.autosaveTimer = null;
    }
  }

  private async autosave(): Promise<void> {
    const content = this.form();
    if (!content || !this.dirty() || this.saving() || this.autosaveStopped()) {
      return;
    }
    this.autoState.set('saving');
    try {
      const document = await this.api.saveDraft(content, this.draftVersion());
      this.applyDocument(document);
      this.autoState.set('saved');
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        this.autosaveStopped.set(true);
      }
      this.errorMessage.set(this.messageOf(error));
      this.autoState.set('idle');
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
    this.scheduleAutosave();
  }

  private messageOf(error: unknown): string {
    if (error instanceof ApiError) {
      return error.message;
    }
    return 'No pudimos completar la solicitud. Intenta de nuevo.';
  }
}
