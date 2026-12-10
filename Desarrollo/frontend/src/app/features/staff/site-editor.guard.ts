import { CanDeactivateFn } from '@angular/router';

export interface CanLeaveSiteEditor {
  hasUnsavedChanges(): boolean;
}

export const unsavedSiteChangesGuard: CanDeactivateFn<CanLeaveSiteEditor> = (component) => {
  if (!component || !component.hasUnsavedChanges()) {
    return true;
  }
  if (typeof window === 'undefined' || typeof window.confirm !== 'function') {
    return true;
  }
  return window.confirm('Tienes cambios sin publicar. ¿Salir de todos modos?');
};
