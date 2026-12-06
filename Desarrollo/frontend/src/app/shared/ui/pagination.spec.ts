import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { text } from '../testing/dom';
import { Pagination } from './pagination';

describe('Pagination', () => {
  function render(page = 1) {
    const fixture = TestBed.createComponent(Pagination);
    fixture.componentRef.setInput('page', page);
    fixture.componentRef.setInput('pageCount', 3);
    fixture.componentRef.setInput('total', 25);
    fixture.componentRef.setInput('pageSize', 10);
    fixture.detectChanges();

    const changes: number[] = [];
    fixture.componentInstance.pageChange.subscribe((value) => changes.push(value));

    return { fixture, el: fixture.nativeElement as HTMLElement, changes };
  }

  function buttons(el: HTMLElement) {
    return {
      previous: el.querySelector<HTMLButtonElement>('button[aria-label="Página anterior"]')!,
      next: el.querySelector<HTMLButtonElement>('button[aria-label="Página siguiente"]')!,
    };
  }

  it('announces the visible range and disables the first boundary', () => {
    const { el } = render();
    const status = el.querySelector<HTMLElement>('[role="status"]')!;

    expect(text(status)).toContain('Mostrando 1 a 10 de 25');
    expect(text(status)).toContain('Página 1 de 3');
    expect(status.getAttribute('aria-live')).toBe('polite');

    const { previous, next } = buttons(el);
    expect(previous.disabled).toBe(true);
    expect(next.disabled).toBe(false);
  });

  it('closes the range on the last page and disables the next action', () => {
    const { el } = render(3);
    const status = el.querySelector<HTMLElement>('[role="status"]')!;

    expect(text(status)).toContain('Mostrando 21 a 25 de 25');
    expect(text(status)).toContain('Página 3 de 3');

    const { previous, next } = buttons(el);
    expect(previous.disabled).toBe(false);
    expect(next.disabled).toBe(true);
  });

  it('emits the previous and next pages from a page in the middle', () => {
    const { el, changes } = render(2);
    const { previous, next } = buttons(el);

    expect(previous.disabled).toBe(false);
    expect(next.disabled).toBe(false);

    next.click();
    previous.click();

    expect(changes).toEqual([3, 1]);
  });
});
