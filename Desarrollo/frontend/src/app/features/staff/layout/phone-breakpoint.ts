/**
 * The staff panel switches to its phone chrome below `lg` (Tailwind's 1024px): the header
 * bar of sections gives way to the bar that tucks away on scroll. Both live here so the
 * layout and the account menu cannot disagree about which side of the breakpoint a
 * viewport is on.
 */
export const PHONE_QUERY = '(max-width: 1023px)';
export const PHONE_MAX_WIDTH = 1023;

/** jsdom implements no `matchMedia`; the width is the fallback both callers share. */
export function isPhoneViewport(win: Window): boolean {
  const query = typeof win.matchMedia === 'function' ? win.matchMedia(PHONE_QUERY) : null;
  return query ? query.matches : win.innerWidth <= PHONE_MAX_WIDTH;
}
