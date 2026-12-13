import test from 'node:test';
import assert from 'node:assert/strict';
import {
  startForceSWUpdate,
  type ForceSWUpdateDeps,
  type SWUpdateRegistration,
} from './swUpdate';

interface FakeWorld {
  deps: ForceSWUpdateDeps;
  counts: { update: number; getRegistration: number };
  runBootDelay(): void;
  runInterval(): void;
  goVisible(): void;
  goOnline(): void;
  cleared: { timeouts: unknown[]; intervals: unknown[] };
  visibilityOffs: number;
  onlineOffs: number;
}

function makeWorld(registration: SWUpdateRegistration | null): FakeWorld {
  let bootCb: (() => void) | null = null;
  let intervalCb: (() => void) | null = null;
  const visibilityCbs: Array<() => void> = [];
  const onlineCbs: Array<() => void> = [];
  const counts = { update: 0, getRegistration: 0 };

  const countedRegistration: SWUpdateRegistration | null = registration
    ? {
        update: async () => {
          counts.update += 1;
          await registration.update();
        },
      }
    : null;

  const world: FakeWorld = {
    deps: {
      async getRegistration() {
        counts.getRegistration += 1;
        return countedRegistration;
      },
      setInterval(cb) {
        intervalCb = cb;
        return 42;
      },
      clearInterval() {
        world.cleared.intervals.push(42);
      },
      addVisibilityListener(cb) {
        visibilityCbs.push(cb);
        return () => {
          world.visibilityOffs += 1;
        };
      },
      addOnlineListener(cb) {
        onlineCbs.push(cb);
        return () => {
          world.onlineOffs += 1;
        };
      },
      delay(cb) {
        bootCb = cb;
        return 7;
      },
      clearTimeout() {
        world.cleared.timeouts.push(7);
      },
    },
    counts,
    runBootDelay() {
      bootCb?.();
    },
    runInterval() {
      intervalCb?.();
    },
    goVisible() {
      for (const cb of [...visibilityCbs]) cb();
    },
    goOnline() {
      for (const cb of [...onlineCbs]) cb();
    },
    cleared: { timeouts: [], intervals: [] },
    visibilityOffs: 0,
    onlineOffs: 0,
  };
  return world;
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

test('boot delay triggers the first update check', async () => {
  const world = makeWorld({ update: async () => {} });
  const stop = startForceSWUpdate(world.deps, { minGapMs: 0 });

  assert.equal(world.counts.getRegistration, 0, 'no check before the boot delay');
  world.runBootDelay();
  await sleep(5);
  assert.equal(world.counts.getRegistration, 1);
  assert.equal(world.counts.update, 1);
  stop();
});

test('interval, visibility and online all trigger checks (with throttle)', async () => {
  const world = makeWorld({ update: async () => {} });
  const stop = startForceSWUpdate(world.deps, { minGapMs: 60_000 });

  world.runBootDelay();
  await sleep(5);
  assert.equal(world.counts.update, 1);

  // Within the min-gap: throttled.
  world.runInterval();
  await sleep(5);
  assert.equal(world.counts.update, 1, 'burst inside min-gap is throttled');

  // Past the gap: allowed.
  const realNow = Date.now;
  try {
    Date.now = () => realNow() + 61_000;
    world.goVisible();
    await sleep(5);
    assert.equal(world.counts.update, 2, 'focus after the gap checks for updates');

    Date.now = () => realNow() + 122_000;
    world.goOnline();
    await sleep(5);
    assert.equal(world.counts.update, 3, 'reconnect checks for updates');
  } finally {
    Date.now = realNow;
  }
  stop();
});

test('missing registration and update failures are swallowed', async () => {
  const noneWorld = makeWorld(null);
  const stopNone = startForceSWUpdate(noneWorld.deps, { minGapMs: 0 });
  noneWorld.runBootDelay();
  await sleep(5);
  assert.equal(noneWorld.counts.update, 0, 'no registration → no update call');
  stopNone();

  const failWorld = makeWorld({
    update: async () => {
      throw new Error('offline');
    },
  });
  const stopFail = startForceSWUpdate(failWorld.deps, { minGapMs: 0 });
  failWorld.runBootDelay();
  await sleep(5);
  assert.equal(failWorld.counts.update, 1, 'the attempt was made');
  // Reaching this line without the test rejecting proves the failure was swallowed.
  stopFail();
});

test('stop() clears timers and listeners; no further checks run', async () => {
  const world = makeWorld({ update: async () => {} });
  const stop = startForceSWUpdate(world.deps, { minGapMs: 0 });

  world.runBootDelay();
  await sleep(5);
  assert.equal(world.counts.update, 1);

  stop();
  assert.deepEqual(world.cleared.timeouts, [7], 'boot timer cleared');
  assert.deepEqual(world.cleared.intervals, [42], 'interval cleared');
  assert.equal(world.visibilityOffs, 1, 'visibility listener removed');
  assert.equal(world.onlineOffs, 1, 'online listener removed');

  world.runInterval();
  world.goVisible();
  await sleep(5);
  assert.equal(world.counts.update, 1, 'no checks after stop()');
});
