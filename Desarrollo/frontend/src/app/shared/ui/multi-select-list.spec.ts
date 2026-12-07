import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MultiSelectList, MultiSelectOption } from './multi-select-list';

const OPTIONS: MultiSelectOption[] = [
  { value: 'AUX', label: 'Auxiliar administrativa' },
  { value: 'ADMIN', label: 'Administrador' },
  { value: 'DENT', label: 'Odontólogo' },
  { value: 'PLATFORM', label: 'Plataforma', disabled: true },
  { value: 'LAB', label: 'Laboratorio' },
  { value: 'SUPER', label: 'Supervisor' },
  { value: 'AUDIT', label: 'Auditor' },
];

describe('MultiSelectList', () => {
  let fixture: ComponentFixture<MultiSelectList>;
  let element: HTMLElement;

  beforeEach(() => {
    fixture = TestBed.createComponent(MultiSelectList);
    fixture.componentRef.setInput('fieldId', 'roles');
    fixture.componentRef.setInput('label', 'Roles');
    fixture.componentRef.setInput('options', OPTIONS);
    fixture.componentRef.setInput('value', ['AUX']);
    fixture.detectChanges();
    element = fixture.nativeElement as HTMLElement;
  });

  function option(label: string): HTMLButtonElement | undefined {
    return Array.from(element.querySelectorAll<HTMLButtonElement>('[role="option"]')).find(candidate =>
      candidate.textContent?.includes(label),
    );
  }

  it('renders a listbox and the selected chips', () => {
    expect(element.querySelector('[role="listbox"]')?.getAttribute('aria-multiselectable')).toBe('true');
    expect(element.textContent).toContain('Auxiliar administrativa');
    expect(option('Auxiliar administrativa')?.getAttribute('aria-selected')).toBe('true');
  });

  it('filters the list when the catalogue is larger than the threshold', () => {
    const search = element.querySelector('input[type="search"]') as HTMLInputElement;
    search.value = 'odont';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();

    expect(option('Odontólogo')).toBeDefined();
    expect(option('Auxiliar administrativa')).toBeUndefined();
  });

  it('emits the selection without losing the previous values', () => {
    const emitted: string[][] = [];
    fixture.componentInstance.valueChange.subscribe(value => emitted.push(value));

    option('Administrador')?.click();
    fixture.detectChanges();

    expect(emitted).toContainEqual(['AUX', 'ADMIN']);
  });

  it('does not remove the last role', () => {
    const emitted: string[][] = [];
    fixture.componentInstance.valueChange.subscribe(value => emitted.push(value));

    (element.querySelector('[aria-label="Quitar Auxiliar administrativa"]') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(emitted).toEqual([]);
  });

  it('does not select a disabled option', () => {
    const emitted: string[][] = [];
    fixture.componentInstance.valueChange.subscribe(value => emitted.push(value));

    option('Plataforma')?.click();
    fixture.detectChanges();

    expect(emitted).toEqual([]);
  });

  it('moves with the keyboard and toggles with Enter', () => {
    const emitted: string[][] = [];
    fixture.componentInstance.valueChange.subscribe(value => emitted.push(value));
    const listbox = element.querySelector('[role="listbox"]') as HTMLElement;

    listbox.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    listbox.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    fixture.detectChanges();

    expect(emitted).toContainEqual(['AUX', 'ADMIN']);
  });
});
