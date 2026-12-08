import type { ChatChannelTab } from '../components/ChatView';
import type { AppTab } from './navigation';

export interface ViewportKeyboardInput {
  layoutHeight: number;
  visualHeight: number;
  viewportWidth: number;
  prevWidth: number;
  baselineHeight: number;
  visualOffsetTop: number;
  isTextInputFocused: boolean;
  wasKeyboardOpen: boolean;
}

export interface ViewportKeyboardState {
  keyboardOpen: boolean;
  baselineHeight: number;
  effectiveHeight: number;
  offsetTop: number;
  keyboardInset: number;
}

const KEYBOARD_OPEN_THRESHOLD_PX = 120;
const KEYBOARD_CLOSE_THRESHOLD_PX = 72;
const VISUAL_GAP_THRESHOLD_PX = 110;
const ORIENTATION_WIDTH_DELTA_PX = 60;

function sanitizePositive(n: number, fallback = 0): number {
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

/**
 * Computes synchronized viewport height and soft-keyboard visibility across:
 * - Android WebView / Capacitor `adjustResize` (`resizes-content`, where both
 *   `window.innerHeight` and `visualViewport.height` shrink together).
 * - iOS Safari / Chrome `resizes-visual` (where `visualViewport.height` shrinks
 *   relative to `window.innerHeight` and may add a non-zero `offsetTop`).
 */
export function computeViewportKeyboardState(
  input: ViewportKeyboardInput
): ViewportKeyboardState {
  const layoutH = sanitizePositive(input.layoutHeight);
  const visualH = sanitizePositive(input.visualHeight, layoutH);
  const width = sanitizePositive(input.viewportWidth);
  const prevWidth = sanitizePositive(input.prevWidth, width);
  const offsetTop = Math.max(
    0,
    Number.isFinite(input.visualOffsetTop) ? Math.round(input.visualOffsetTop) : 0
  );

  const widthChangedSignificantly =
    prevWidth > 0 && Math.abs(width - prevWidth) >= ORIENTATION_WIDTH_DELTA_PX;

  let baselineHeight = sanitizePositive(input.baselineHeight, Math.max(layoutH, visualH));

  if (widthChangedSignificantly) {
    // Orientation change or window resize resets resting baseline cleanly
    baselineHeight = Math.max(layoutH, visualH);
  } else if (layoutH > baselineHeight) {
    // Browser chrome collapsed or larger resting viewport — raise baseline
    baselineHeight = layoutH;
  } else if (!input.isTextInputFocused && !input.wasKeyboardOpen) {
    // Small browser URL-bar height changes update resting baseline without false positives
    const shrink = baselineHeight - Math.max(layoutH, visualH);
    if (shrink > 0 && shrink < KEYBOARD_OPEN_THRESHOLD_PX) {
      baselineHeight = Math.max(layoutH, visualH);
    }
  }

  const visualGap = Math.max(0, layoutH - visualH);
  const baselineDrop = Math.max(0, baselineHeight - visualH);
  const maxInset = Math.max(visualGap, baselineDrop);

  let keyboardOpen = false;
  if (visualGap >= VISUAL_GAP_THRESHOLD_PX) {
    keyboardOpen = true;
  } else if (input.wasKeyboardOpen) {
    keyboardOpen = maxInset >= KEYBOARD_CLOSE_THRESHOLD_PX;
  } else if (input.isTextInputFocused) {
    keyboardOpen = baselineDrop >= KEYBOARD_OPEN_THRESHOLD_PX;
  } else {
    // Some Android keyboards trigger resize just before focusin settles
    keyboardOpen = !widthChangedSignificantly && baselineDrop >= 180;
  }

  if (!keyboardOpen && !input.isTextInputFocused && !widthChangedSignificantly) {
    // Keep baseline in sync when keyboard is definitely closed (e.g. split-screen exit)
    baselineHeight = Math.max(layoutH, visualH);
  }

  return {
    keyboardOpen,
    baselineHeight: Math.round(baselineHeight),
    effectiveHeight: Math.round(visualH),
    offsetTop: keyboardOpen ? offsetTop : 0,
    keyboardInset: keyboardOpen ? Math.round(maxInset) : 0,
  };
}

/**
 * Determines whether the mobile bottom navigation bar (floating pill or docked bar)
 * should be completely hidden so it never obstructs active DMs or rides above the keyboard.
 */
export function shouldHideMobileBottomNav(params: {
  tab: AppTab;
  chatChannel?: ChatChannelTab;
  inActiveDmThread: boolean;
  keyboardOpen: boolean;
}): boolean {
  if (params.keyboardOpen) return true;
  if (params.tab === 'chat' && params.inActiveDmThread) return true;
  return false;
}

/**
 * Checks whether the currently focused DOM element opens a virtual text keyboard.
 */
export function isTextEditableElement(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName.toLowerCase();
  if (tag === 'textarea') {
    return !(el as HTMLTextAreaElement).readOnly && !(el as HTMLTextAreaElement).disabled;
  }
  if (tag === 'input') {
    const input = el as HTMLInputElement;
    if (input.readOnly || input.disabled) return false;
    const nonKeyboardTypes = new Set([
      'button',
      'checkbox',
      'color',
      'file',
      'hidden',
      'image',
      'radio',
      'range',
      'reset',
      'submit',
    ]);
    return !nonKeyboardTypes.has((input.type || 'text').toLowerCase());
  }
  return (el as HTMLElement).isContentEditable === true;
}
