import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveFloatingNavVisibility } from './navigation';

test('keeps floating nav visible near top of page', () => {
  const res = resolveFloatingNavVisibility({ scrollY: 25, anchorY: 120, currentlyHidden: true });
  assert.deepEqual(res, { hidden: false, nextAnchorY: 25 });
});

test('hides floating nav when scrolling down past threshold even in small increments', () => {
  let hidden = false;
  let anchorY = 0;
  for (const y of [20, 45, 50, 56, 65, 76]) {
    const step = resolveFloatingNavVisibility({ scrollY: y, anchorY, currentlyHidden: hidden });
    hidden = step.hidden;
    anchorY = step.nextAnchorY;
  }
  assert.equal(hidden, true);
  assert.equal(anchorY, 76);
});

test('keeps floating nav hidden on continued downward scroll and updates anchor', () => {
  const step1 = resolveFloatingNavVisibility({ scrollY: 240, anchorY: 180, currentlyHidden: true });
  assert.deepEqual(step1, { hidden: true, nextAnchorY: 240 });
});

test('shows floating nav immediately when scrolling up more than 6px from deepest anchor', () => {
  const step1 = resolveFloatingNavVisibility({ scrollY: 320, anchorY: 240, currentlyHidden: true });
  assert.equal(step1.hidden, true);
  const step2 = resolveFloatingNavVisibility({
    scrollY: 312,
    anchorY: step1.nextAnchorY,
    currentlyHidden: step1.hidden,
  });
  assert.deepEqual(step2, { hidden: false, nextAnchorY: 312 });
});

test('ignores tiny scroll jitter without flipping visibility', () => {
  const hiddenJitter = resolveFloatingNavVisibility({
    scrollY: 197,
    anchorY: 200,
    currentlyHidden: true,
  });
  assert.deepEqual(hiddenJitter, { hidden: true, nextAnchorY: 200 });
});
