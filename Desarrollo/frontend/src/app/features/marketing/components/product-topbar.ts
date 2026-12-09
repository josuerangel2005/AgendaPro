import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * Compact product chrome for the public signup pages: the AgendaPro brand and the way
 * into the staff login. The product landing owns the full marketing header; these pages
 * just need the same surface so the flow never looks like a clinic's site.
 */
@Component({
  selector: 'app-product-topbar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="sticky top-0 z-20 bg-background">
      <div
        class="mx-auto flex min-h-16 w-full max-w-[1200px] items-center justify-between gap-3 px-5 sm:px-6"
      >
        <a
          href="/"
          class="inline-flex items-center gap-2.5 text-xl font-semibold whitespace-nowrap"
        >
          <img
            src="brand/agendapro-mark.png"
            alt=""
            width="36"
            height="36"
            class="size-9 shrink-0 brand-mark"
          />
          <span class="brand-wordmark">Agenda<span class="text-brand">Pro</span></span>
        </a>
        <a href="/ingreso" class="btn-quiet min-h-11">Personal</a>
      </div>
    </header>
  `,
})
export class ProductTopbar {}
