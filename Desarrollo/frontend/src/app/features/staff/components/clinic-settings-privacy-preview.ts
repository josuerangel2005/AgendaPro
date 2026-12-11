import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

interface InlineSegment {
  text: string;
  bold: boolean;
}

type BlockKind = 'h1' | 'h2' | 'p' | 'ul';

interface MarkdownBlock {
  kind: BlockKind;
  /** Lines of a paragraph or heading, already split into escapes-safe segments. */
  lines?: InlineSegment[][];
  /** Items of a list; each item has its own inline segments. */
  items?: InlineSegment[][];
}

/**
 * Minimal markdown preview of the privacy policy: headings, paragraphs, lists and bold.
 * It renders through Angular bindings only, so the text is always escaped and no HTML
 * of the stored policy is ever injected into the page.
 */
@Component({
  selector: 'app-clinic-settings-privacy-preview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div class="min-h-32 rounded-md border border-input bg-muted/60 p-4 text-sm leading-relaxed text-foreground">
      @if (blocks().length === 0) {
        <p class="text-muted-foreground">Aún no hay texto de privacidad.</p>
      } @else {
        @for (block of blocks(); track $index) {
          @switch (block.kind) {
            @case ('h1') {
              <h1 class="mt-2 text-lg font-semibold text-foreground first:mt-0">
                @for (line of block.lines; track $index) {
                  @for (segment of line; track $index) {
                    @if (segment.bold) {
                      <strong>{{ segment.text }}</strong>
                    } @else {
                      {{ segment.text }}
                    }
                  }
                }
              </h1>
            }
            @case ('h2') {
              <h2 class="mt-2 text-base font-semibold text-foreground first:mt-0">
                @for (line of block.lines; track $index) {
                  @for (segment of line; track $index) {
                    @if (segment.bold) {
                      <strong>{{ segment.text }}</strong>
                    } @else {
                      {{ segment.text }}
                    }
                  }
                }
              </h2>
            }
            @case ('ul') {
              <ul class="list-disc space-y-1 pl-5">
                @for (item of block.items; track $index) {
                  <li>
                    @for (segment of item; track $index) {
                      @if (segment.bold) {
                        <strong>{{ segment.text }}</strong>
                      } @else {
                        {{ segment.text }}
                      }
                    }
                  </li>
                }
              </ul>
            }
            @default {
              <p class="mt-2 first:mt-0">
                @for (line of block.lines; track $index; let lineIndex = $index) {
                  @for (segment of line; track $index) {
                    @if (segment.bold) {
                      <strong>{{ segment.text }}</strong>
                    } @else {
                      {{ segment.text }}
                    }
                  }
                  @if (lineIndex < (block.lines?.length ?? 0) - 1) {
                    <br />
                  }
                }
              </p>
            }
          }
        }
      }
    </div>
  `,
})
export class ClinicSettingsPrivacyPreview {
  readonly markdown = input('');

  protected readonly blocks = computed(() => parseMarkdown(this.markdown()));
}

function parseMarkdown(markdown: string): MarkdownBlock[] {
  const normalized = markdown.replace(/\r\n?/g, '\n').trim();
  if (!normalized) return [];

  return normalized
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph.length > 0)
    .map(toBlock)
    .filter((block): block is MarkdownBlock => block !== null);
}

function toBlock(paragraph: string): MarkdownBlock | null {
  const lines = paragraph.split('\n');
  const first = lines[0] ?? '';

  if (first.startsWith('## ')) {
    return { kind: 'h2', lines: [parseInline(first.slice(3))] };
  }
  if (first.startsWith('# ')) {
    return { kind: 'h1', lines: [parseInline(first.slice(2))] };
  }
  if (lines.every((line) => line.startsWith('- '))) {
    return { kind: 'ul', items: lines.map((line) => parseInline(line.slice(2))) };
  }
  return { kind: 'p', lines: lines.map((line) => parseInline(line)) };
}

/** Splits `**bold**` markers; every other character stays literal text. */
function parseInline(text: string): InlineSegment[] {
  const segments: InlineSegment[] = [];
  const parts = text.split('**');
  for (let index = 0; index < parts.length; index++) {
    const value = parts[index];
    if (value.length === 0) continue;
    segments.push({ text: value, bold: index % 2 === 1 });
  }
  return segments.length > 0 ? segments : [{ text: '', bold: false }];
}
