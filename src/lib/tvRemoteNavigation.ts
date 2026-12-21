import { useEffect } from 'react';

type Direction = 'up' | 'down' | 'left' | 'right';

export const TV_SELECT_OPEN_EVENT = 'alpinova-tv-select-open';

export interface TvSelectOpenDetail {
  selectEl: HTMLSelectElement;
}

function openTvSelectPicker(selectEl: HTMLSelectElement): void {
  if (typeof window === 'undefined' || selectEl.disabled) return;
  window.dispatchEvent(
    new CustomEvent<TvSelectOpenDetail>(TV_SELECT_OPEN_EVENT, {
      detail: { selectEl },
    })
  );
}

const FOCUSABLE_SELECTOR = [
  'button:not(:disabled)',
  'a[href]',
  'input:not(:disabled):not([type="hidden"])',
  'select:not(:disabled)',
  'textarea:not(:disabled)',
  '[role="button"]:not([aria-disabled="true"])',
  '[data-tv-focusable="true"]',
].join(',');

function isElementVisible(el: HTMLElement): boolean {
  if (!el.isConnected) return false;
  if (el.closest('[aria-hidden="true"]')) return false;
  if (el.classList.contains('tv-hide') || el.closest('.tv-hide')) return false;
  if (el.classList.contains('tv-skip')) return false;

  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
    return false;
  }
  if (style.pointerEvents === 'none') return false;

  const rect = el.getBoundingClientRect();
  return rect.width > 2 && rect.height > 2;
}

/**
 * Returns the topmost visible modal/fullscreen overlay container if one is open,
 * so TV remote D-pad navigation stays trapped cleanly inside active dialogs,
 * lesson players, or Mountain Climb views.
 */
function getActiveFocusRoot(): HTMLElement {
  if (typeof document === 'undefined') {
    return {} as HTMLElement;
  }
  const fixedOverlays = Array.from(
    document.querySelectorAll<HTMLElement>(
      '[role="dialog"], [aria-modal="true"], .fixed.inset-0'
    )
  ).filter((el) => {
    if (!el.isConnected) return false;
    if (el.getAttribute('aria-hidden') === 'true') return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
      return false;
    }
    const rect = el.getBoundingClientRect();
    return rect.width > 40 && rect.height > 40;
  });

  if (fixedOverlays.length > 0) {
    return fixedOverlays[fixedOverlays.length - 1];
  }
  return document.body;
}

function getFocusableElements(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter((el) => {
    if ((el as HTMLButtonElement).disabled) return false;
    if (el.getAttribute('aria-disabled') === 'true') return false;
    if (el.tabIndex < 0 && !el.hasAttribute('data-tv-focusable')) return false;
    return isElementVisible(el);
  });
}

function getDirectionFromEvent(e: KeyboardEvent): Direction | null {
  const key = e.key;
  const code = e.code;
  const kc = e.keyCode || e.which;

  if (key === 'ArrowUp' || key === 'Up' || key === 'DPadUp' || code === 'ArrowUp' || kc === 38 || kc === 19) {
    return 'up';
  }
  if (key === 'ArrowDown' || key === 'Down' || key === 'DPadDown' || code === 'ArrowDown' || kc === 40 || kc === 20) {
    return 'down';
  }
  if (key === 'ArrowLeft' || key === 'Left' || key === 'DPadLeft' || code === 'ArrowLeft' || kc === 37 || kc === 21) {
    return 'left';
  }
  if (key === 'ArrowRight' || key === 'Right' || key === 'DPadRight' || code === 'ArrowRight' || kc === 39 || kc === 22) {
    return 'right';
  }
  return null;
}

function isAndroidTvDpadCenterEvent(e: KeyboardEvent): boolean {
  const kc = e.keyCode || e.which;
  return e.key === 'Select' || e.key === 'DPadCenter' || kc === 23 || kc === 66;
}

function isStandardSelectKey(e: KeyboardEvent): boolean {
  const kc = e.keyCode || e.which;
  return (
    e.key === 'Enter' ||
    e.key === 'NumpadEnter' ||
    e.key === ' ' ||
    e.key === 'Spacebar' ||
    e.code === 'Enter' ||
    e.code === 'NumpadEnter' ||
    kc === 13 ||
    kc === 32
  );
}

function isBackKey(e: KeyboardEvent): boolean {
  const kc = e.keyCode || e.which;
  if (
    e.key === 'Escape' ||
    e.key === 'Esc' ||
    e.key === 'GoBack' ||
    e.key === 'BrowserBack' ||
    e.key === 'XF86Back' ||
    e.key === 'Back'
  ) {
    return true;
  }
  if (kc === 10009 || kc === 461 || kc === 27 || kc === 4 || kc === 166) return true;
  if (e.key === 'Backspace' || kc === 8) {
    const active = document.activeElement;
    if (
      active instanceof HTMLInputElement ||
      active instanceof HTMLTextAreaElement ||
      (active instanceof HTMLElement && active.isContentEditable)
    ) {
      return false;
    }
    return true;
  }
  return false;
}

function shouldYieldArrowToTextControl(el: Element | null, dir: Direction): boolean {
  if (!el) return false;
  if (el instanceof HTMLSelectElement) {
    // Never trap D-pad arrows inside <select> or allow arrows to mutate its value silently;
    // users press OK/Enter/Click to open the dedicated TV dropdown picker.
    return false;
  }
  if (el instanceof HTMLInputElement) {
    const type = (el.type || 'text').toLowerCase();
    if (type === 'checkbox' || type === 'radio' || type === 'button' || type === 'submit') {
      return false;
    }
    if (dir === 'up' || dir === 'down') return false;
    const valLen = el.value.length;
    if (valLen === 0) return false;
    try {
      const start = el.selectionStart ?? 0;
      const end = el.selectionEnd ?? 0;
      if (dir === 'left' && start === 0 && end === 0) return false;
      if (dir === 'right' && start === valLen && end === valLen) return false;
    } catch {
      return false;
    }
    return true;
  }
  if (el instanceof HTMLTextAreaElement) {
    const val = el.value;
    if (!val) return false;
    try {
      const start = el.selectionStart ?? 0;
      const end = el.selectionEnd ?? 0;
      if (dir === 'left' && start === 0 && end === 0) return false;
      if (dir === 'right' && start === val.length && end === val.length) return false;
      if (dir === 'up' && !val.slice(0, start).includes('\n')) return false;
      if (dir === 'down' && !val.slice(end).includes('\n')) return false;
    } catch {
      return false;
    }
    return true;
  }
  return false;
}

function pickSpatialNeighbor(
  current: HTMLElement,
  candidates: HTMLElement[],
  dir: Direction
): HTMLElement | null {
  const currRect = current.getBoundingClientRect();
  const cx = currRect.left + currRect.width / 2;
  const cy = currRect.top + currRect.height / 2;

  let best: HTMLElement | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  for (const cand of candidates) {
    if (cand === current) continue;
    const r = cand.getBoundingClientRect();
    const tx = r.left + r.width / 2;
    const ty = r.top + r.height / 2;

    const dx = tx - cx;
    const dy = ty - cy;

    let primary = 0;
    let secondary = 0;
    let overlapsOrtho = false;

    if (dir === 'right') {
      if (dx <= 4 && r.right <= currRect.right + 4) continue;
      if (tx <= cx + 2) continue;
      primary = Math.max(1, r.left - currRect.right);
      if (primary <= 0) primary = dx;
      secondary = Math.abs(dy);
      overlapsOrtho = r.bottom > currRect.top + 2 && r.top < currRect.bottom - 2;
    } else if (dir === 'left') {
      if (dx >= -4 && r.left >= currRect.left - 4) continue;
      if (tx >= cx - 2) continue;
      primary = Math.max(1, currRect.left - r.right);
      if (primary <= 0) primary = Math.abs(dx);
      secondary = Math.abs(dy);
      overlapsOrtho = r.bottom > currRect.top + 2 && r.top < currRect.bottom - 2;
    } else if (dir === 'down') {
      if (ty <= cy + 2) continue;
      primary = Math.max(1, r.top - currRect.bottom);
      if (primary <= 0) primary = dy;
      secondary = Math.abs(dx);
      overlapsOrtho = r.right > currRect.left + 2 && r.left < currRect.right - 2;
    } else {
      if (ty >= cy - 2) continue;
      primary = Math.max(1, currRect.top - r.bottom);
      if (primary <= 0) primary = Math.abs(dy);
      secondary = Math.abs(dx);
      overlapsOrtho = r.right > currRect.left + 2 && r.left < currRect.right - 2;
    }

    // Strongly favor elements aligned in the same row/column so grid and list moves stay predictable
    const orthoWeight = overlapsOrtho ? 0.65 : 2.6;
    const score = primary + secondary * orthoWeight;

    if (score < bestScore) {
      bestScore = score;
      best = cand;
    }
  }

  return best;
}

function findNearestCandidateToPoint(
  candidates: HTMLElement[],
  x: number,
  y: number,
  maxDistancePx = 36
): HTMLElement | null {
  let best: HTMLElement | null = null;
  let bestDist = maxDistancePx;
  for (const el of candidates) {
    const r = el.getBoundingClientRect();
    const dx = x < r.left ? r.left - x : x > r.right ? x - r.right : 0;
    const dy = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;
    const dist = Math.hypot(dx, dy);
    if (dist <= bestDist) {
      bestDist = dist;
      best = el;
    }
  }
  return best;
}

function focusElement(el: HTMLElement) {
  el.focus({ preventScroll: true });
  try {
    el.scrollIntoView({
      behavior: 'smooth',
      block: 'nearest',
      inline: 'nearest',
    });
  } catch {
    el.scrollIntoView();
  }
}

function findPreferredAutofocus(root: HTMLElement, candidates: HTMLElement[]): HTMLElement | null {
  const tagged = candidates.find((el) => el.dataset.tvAutofocus === 'true');
  if (tagged) return tagged;
  const mainArea = root.querySelector('main');
  if (mainArea) {
    const insideMain = candidates.find((el) => mainArea.contains(el));
    if (insideMain) return insideMain;
  }
  return candidates[0] || null;
}

function triggerBackAction(root: HTMLElement): boolean {
  const candidates = getFocusableElements(root);
  const explicitBack = candidates.find((el) => el.dataset.tvBack === 'true');
  if (explicitBack) {
    explicitBack.click();
    return true;
  }
  const heuristicBack = candidates.find((el) => {
    const aria = (el.getAttribute('aria-label') || '').toLowerCase();
    const txt = (el.textContent || '').trim().toLowerCase();
    return (
      aria === 'close' ||
      aria === 'back' ||
      aria.includes('exit lesson') ||
      txt === 'back' ||
      txt === 'cancel' ||
      txt === 'close' ||
      txt.startsWith('back to') ||
      txt.startsWith('return to') ||
      txt === 'all folders' ||
      txt === 'up one folder'
    );
  });
  if (heuristicBack) {
    heuristicBack.click();
    return true;
  }
  return false;
}

/**
 * Enables global D-pad spatial focus navigation, OK/Enter activation, Smart TV
 * cursor override + magnetic hover-to-focus snapping, and remote Back handling
 * across the entire application whenever TV Mode is active.
 */
export function useTvRemoteController(enabled: boolean): void {
  useEffect(() => {
    if (!enabled || typeof window === 'undefined' || typeof document === 'undefined') {
      return;
    }

    const handledKeyEvents = new WeakSet<Event>();

    const isValidActive = (el: HTMLElement | null, root: HTMLElement) => {
      if (!el || el === document.body || el === document.documentElement || !el.isConnected || !root.contains(el)) {
        return false;
      }
      if ((el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true') return false;
      return isElementVisible(el);
    };

    const ensureInitialFocus = () => {
      const root = getActiveFocusRoot();
      const active = document.activeElement as HTMLElement | null;
      if (isValidActive(active, root)) {
        return;
      }
      const candidates = getFocusableElements(root);
      const target = findPreferredAutofocus(root, candidates);
      if (target) {
        target.focus({ preventScroll: true });
      }
    };

    const initialTimer = window.setTimeout(ensureInitialFocus, 100);

    let rafFocusId = 0;
    const scheduleFocusCheck = () => {
      if (rafFocusId) window.cancelAnimationFrame(rafFocusId);
      rafFocusId = window.requestAnimationFrame(() => {
        rafFocusId = 0;
        ensureInitialFocus();
      });
    };

    const observer = new MutationObserver(() => {
      const root = getActiveFocusRoot();
      const active = document.activeElement as HTMLElement | null;
      if (!isValidActive(active, root)) {
        scheduleFocusCheck();
      }
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['disabled', 'aria-disabled', 'data-tv-autofocus'],
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (handledKeyEvents.has(e)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const root = getActiveFocusRoot();
      const candidates = getFocusableElements(root);
      if (candidates.length === 0) return;

      if (isBackKey(e)) {
        if (triggerBackAction(root)) {
          handledKeyEvents.add(e);
          e.preventDefault();
          e.stopPropagation();
        }
        return;
      }

      const active = document.activeElement as HTMLElement | null;

      // Android TV DPAD_CENTER / Select triggers click cleanly on any active interactive element
      if (isAndroidTvDpadCenterEvent(e)) {
        if (isValidActive(active, root) && active) {
          handledKeyEvents.add(e);
          e.preventDefault();
          e.stopPropagation();
          if (active instanceof HTMLSelectElement) {
            openTvSelectPicker(active);
          } else {
            active.click();
          }
          return;
        }
      }

      // OK / Enter / Space on <select> or custom focusable cards/controls
      if (isStandardSelectKey(e)) {
        if (active instanceof HTMLSelectElement) {
          handledKeyEvents.add(e);
          e.preventDefault();
          e.stopPropagation();
          openTvSelectPicker(active);
          return;
        }
        if (
          active &&
          active !== document.body &&
          !(active instanceof HTMLButtonElement) &&
          !(active instanceof HTMLAnchorElement) &&
          !(active instanceof HTMLInputElement) &&
          !(active instanceof HTMLTextAreaElement) &&
          (active.getAttribute('role') === 'button' || active.dataset.tvFocusable === 'true')
        ) {
          handledKeyEvents.add(e);
          e.preventDefault();
          e.stopPropagation();
          active.click();
          return;
        }
      }

      const dir = getDirectionFromEvent(e);
      if (!dir) return;

      if (shouldYieldArrowToTextControl(active, dir)) {
        return;
      }

      // Block browser default arrow scroll / spatial cursor drift immediately
      handledKeyEvents.add(e);
      e.preventDefault();
      e.stopPropagation();

      if (!isValidActive(active, root) || !active) {
        const starter = findPreferredAutofocus(root, candidates);
        if (starter) focusElement(starter);
        return;
      }

      const neighbor = pickSpatialNeighbor(active, candidates, dir);
      if (neighbor) {
        focusElement(neighbor);
        return;
      }

      // Linear fallback when at edge of horizontal/vertical navigation
      const currIdx = candidates.indexOf(active);
      if (currIdx !== -1) {
        if (dir === 'down' || dir === 'right') {
          const next = candidates[Math.min(candidates.length - 1, currIdx + 1)];
          if (next && next !== active) focusElement(next);
        } else {
          const prev = candidates[Math.max(0, currIdx - 1)];
          if (prev && prev !== active) focusElement(prev);
        }
      }
    };

    // For TV browsers whose virtual cursor still moves via pointermove/mouseover,
    // snap real DOM focus cleanly onto whichever button/control is under or nearest the pointer.
    let lastPtrX = -1;
    let lastPtrY = -1;
    let ptrRafId = 0;
    const onPointerMove = (e: MouseEvent | PointerEvent) => {
      const x = e.clientX;
      const y = e.clientY;
      if (Math.abs(x - lastPtrX) < 3 && Math.abs(y - lastPtrY) < 3) return;
      lastPtrX = x;
      lastPtrY = y;

      if (ptrRafId) return;
      ptrRafId = window.requestAnimationFrame(() => {
        ptrRafId = 0;
        const root = getActiveFocusRoot();
        const hit = document.elementFromPoint(lastPtrX, lastPtrY) as HTMLElement | null;
        const directMatch = hit?.closest(FOCUSABLE_SELECTOR) as HTMLElement | null;
        if (directMatch && root.contains(directMatch) && isElementVisible(directMatch)) {
          if (
            !(directMatch as HTMLButtonElement).disabled &&
            directMatch.getAttribute('aria-disabled') !== 'true' &&
            document.activeElement !== directMatch
          ) {
            directMatch.focus({ preventScroll: true });
          }
          return;
        }

        const active = document.activeElement as HTMLElement | null;
        if (
          active instanceof HTMLInputElement ||
          active instanceof HTMLTextAreaElement ||
          active instanceof HTMLSelectElement
        ) {
          return;
        }

        const candidates = getFocusableElements(root);
        const nearby = findNearestCandidateToPoint(candidates, lastPtrX, lastPtrY, 32);
        if (nearby && document.activeElement !== nearby) {
          nearby.focus({ preventScroll: true });
        }
      });
    };

    const onFocusOut = () => {
      window.setTimeout(() => {
        const root = getActiveFocusRoot();
        const active = document.activeElement as HTMLElement | null;
        if (!isValidActive(active, root)) {
          ensureInitialFocus();
        }
      }, 20);
    };

    const onWindowRestore = () => {
      scheduleFocusCheck();
    };

    const onSelectMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      const selectEl = target?.closest('select') as HTMLSelectElement | null;
      if (!selectEl || selectEl.disabled) return;
      // Block native OS dropdown popup so it never steals focus or gets stuck on TV browsers
      e.preventDefault();
      e.stopPropagation();
      selectEl.focus({ preventScroll: true });
    };

    const onSelectClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      const selectEl = target?.closest('select') as HTMLSelectElement | null;
      if (!selectEl || selectEl.disabled) return;
      e.preventDefault();
      e.stopPropagation();
      openTvSelectPicker(selectEl);
    };

    // Capture on window first (passive: false) to beat default TV browser cursor/scroll/select handlers
    window.addEventListener('keydown', onKeyDown, { capture: true, passive: false });
    document.addEventListener('keydown', onKeyDown, { capture: true, passive: false });
    window.addEventListener('mousedown', onSelectMouseDown, { capture: true, passive: false });
    window.addEventListener('click', onSelectClick, { capture: true, passive: false });
    document.addEventListener('pointermove', onPointerMove, { capture: true, passive: true });
    document.addEventListener('mousemove', onPointerMove, { capture: true, passive: true });
    document.addEventListener('focusout', onFocusOut, true);
    window.addEventListener('focus', onWindowRestore);

    return () => {
      window.clearTimeout(initialTimer);
      if (rafFocusId) window.cancelAnimationFrame(rafFocusId);
      if (ptrRafId) window.cancelAnimationFrame(ptrRafId);
      observer.disconnect();
      window.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('mousedown', onSelectMouseDown, true);
      window.removeEventListener('click', onSelectClick, true);
      document.removeEventListener('pointermove', onPointerMove, true);
      document.removeEventListener('mousemove', onPointerMove, true);
      document.removeEventListener('focusout', onFocusOut, true);
      window.removeEventListener('focus', onWindowRestore);
    };
  }, [enabled]);
}
