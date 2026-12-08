import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeViewportKeyboardState,
  shouldHideMobileBottomNav,
} from './viewportSync';

test('computeViewportKeyboardState detects Android adjustResize (resizes-content) keyboard accurately', () => {
  const resting = computeViewportKeyboardState({
    layoutHeight: 844,
    visualHeight: 844,
    viewportWidth: 390,
    prevWidth: 390,
    baselineHeight: 844,
    visualOffsetTop: 0,
    isTextInputFocused: false,
    wasKeyboardOpen: false,
  });
  assert.equal(resting.keyboardOpen, false);
  assert.equal(resting.effectiveHeight, 844);
  assert.equal(resting.keyboardInset, 0);

  const opened = computeViewportKeyboardState({
    layoutHeight: 520,
    visualHeight: 520,
    viewportWidth: 390,
    prevWidth: 390,
    baselineHeight: resting.baselineHeight,
    visualOffsetTop: 0,
    isTextInputFocused: true,
    wasKeyboardOpen: false,
  });
  assert.equal(opened.keyboardOpen, true);
  assert.equal(opened.effectiveHeight, 520);
  assert.equal(opened.baselineHeight, 844);
  assert.equal(opened.keyboardInset, 324);

  const closed = computeViewportKeyboardState({
    layoutHeight: 844,
    visualHeight: 844,
    viewportWidth: 390,
    prevWidth: 390,
    baselineHeight: opened.baselineHeight,
    visualOffsetTop: 0,
    isTextInputFocused: false,
    wasKeyboardOpen: true,
  });
  assert.equal(closed.keyboardOpen, false);
  assert.equal(closed.effectiveHeight, 844);
  assert.equal(closed.keyboardInset, 0);
});

test('computeViewportKeyboardState detects iOS visualViewport shrink (resizes-visual) and preserves offsetTop', () => {
  const opened = computeViewportKeyboardState({
    layoutHeight: 844,
    visualHeight: 510,
    viewportWidth: 390,
    prevWidth: 390,
    baselineHeight: 844,
    visualOffsetTop: 24,
    isTextInputFocused: true,
    wasKeyboardOpen: false,
  });
  assert.equal(opened.keyboardOpen, true);
  assert.equal(opened.effectiveHeight, 510);
  assert.equal(opened.offsetTop, 24);
  assert.equal(opened.keyboardInset, 334);
});

test('computeViewportKeyboardState ignores small browser address bar height shifts', () => {
  const shifted = computeViewportKeyboardState({
    layoutHeight: 790,
    visualHeight: 790,
    viewportWidth: 390,
    prevWidth: 390,
    baselineHeight: 844,
    visualOffsetTop: 0,
    isTextInputFocused: false,
    wasKeyboardOpen: false,
  });
  assert.equal(shifted.keyboardOpen, false);
  assert.equal(shifted.baselineHeight, 790);
});

test('computeViewportKeyboardState resets baseline on orientation change instead of false keyboard detection', () => {
  const rotated = computeViewportKeyboardState({
    layoutHeight: 390,
    visualHeight: 390,
    viewportWidth: 844,
    prevWidth: 390,
    baselineHeight: 844,
    visualOffsetTop: 0,
    isTextInputFocused: false,
    wasKeyboardOpen: false,
  });
  assert.equal(rotated.keyboardOpen, false);
  assert.equal(rotated.baselineHeight, 390);
  assert.equal(rotated.effectiveHeight, 390);
});

test('shouldHideMobileBottomNav hides floating nav inside active DMs and whenever keyboard is open', () => {
  assert.equal(
    shouldHideMobileBottomNav({
      tab: 'chat',
      chatChannel: 'dm',
      inActiveDmThread: true,
      keyboardOpen: false,
    }),
    true
  );
  assert.equal(
    shouldHideMobileBottomNav({
      tab: 'chat',
      chatChannel: 'global',
      inActiveDmThread: false,
      keyboardOpen: true,
    }),
    true
  );
  assert.equal(
    shouldHideMobileBottomNav({
      tab: 'chat',
      chatChannel: 'global',
      inActiveDmThread: false,
      keyboardOpen: false,
    }),
    false
  );
  assert.equal(
    shouldHideMobileBottomNav({
      tab: 'chat',
      chatChannel: 'dm',
      inActiveDmThread: false,
      keyboardOpen: false,
    }),
    false
  );
  assert.equal(
    shouldHideMobileBottomNav({
      tab: 'home',
      inActiveDmThread: false,
      keyboardOpen: true,
    }),
    true
  );
  assert.equal(
    shouldHideMobileBottomNav({
      tab: 'home',
      inActiveDmThread: false,
      keyboardOpen: false,
    }),
    false
  );
});
