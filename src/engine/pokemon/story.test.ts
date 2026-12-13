import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyStoryVictory,
  buildStoryParty,
  chooseStarter,
  defaultStoryProgress,
  formatStoryLine,
  foeForNode,
  isNodeUnlocked,
  isStoryComplete,
  nextNode,
  parseStoryProgress,
  rivalStarterFor,
  serializeStoryProgress,
  STORY_NODES,
  STORY_STARTERS,
} from './story';

test('story nodes form a well-formed journey', () => {
  assert.ok(STORY_NODES.length >= 9);
  const ids = new Set(STORY_NODES.map((n) => n.id));
  assert.equal(ids.size, STORY_NODES.length, 'node ids are unique');

  let lastChapter = 0;
  for (const node of STORY_NODES) {
    assert.ok(node.x >= 0 && node.x <= 100, `${node.id} x in range`);
    assert.ok(node.y >= 0 && node.y <= 100, `${node.id} y in range`);
    assert.ok(node.lines.length > 0, `${node.id} has dialogue`);
    assert.ok(node.chapter >= lastChapter, `${node.id} chapters ascend`);
    lastChapter = node.chapter;
    if (node.kind === 'battle') assert.ok(node.foe, `${node.id} battle has a foe`);
    if (node.foe) assert.ok(node.foe.moves.length > 0, `${node.id} foe has moves`);
  }
  assert.equal(STORY_NODES.filter((n) => n.badge).length, 4, 'three gyms + the League');
});

test('progression unlocks linearly and never before a starter is chosen', () => {
  let progress = defaultStoryProgress();
  assert.equal(progress.starterChosen, false);
  assert.equal(isNodeUnlocked(STORY_NODES[0], progress), false, 'starter gate');
  assert.equal(nextNode(progress)?.id, 'twinleaf');

  progress = chooseStarter(STORY_STARTERS[1], progress);
  assert.equal(isNodeUnlocked(STORY_NODES[0], progress), true);
  assert.equal(isNodeUnlocked(STORY_NODES[1], progress), false, 'route locked until node 1 clears');
  assert.equal(nextNode(progress)?.id, 'twinleaf');

  progress = applyStoryVictory(STORY_NODES[0], progress);
  assert.equal(isNodeUnlocked(STORY_NODES[1], progress), true);
  assert.equal(isNodeUnlocked(STORY_NODES[2], progress), false);
});

test('victory grows the starter, banks badges, and completion caps the story', () => {
  let progress = chooseStarter(STORY_STARTERS[0], defaultStoryProgress());
  assert.equal(progress.starter?.level, 7);

  const gym1 = STORY_NODES.find((n) => n.id === 'gym1')!;
  progress = applyStoryVictory(gym1, progress);
  assert.equal(progress.starter?.level, 9, '+2 levels per win');
  assert.deepEqual(progress.badges, ['coal']);
  assert.ok(progress.completed.includes('gym1'));

  // Winning twice does not double-count.
  const again = applyStoryVictory(gym1, progress);
  assert.equal(again.completed.filter((id) => id === 'gym1').length, 1);
  assert.equal(again.starter?.level, 9);

  for (const node of STORY_NODES) progress = applyStoryVictory(node, progress);
  assert.equal(isStoryComplete(progress), true);
  assert.equal(nextNode(progress), null);
  assert.ok(progress.starter!.level <= 30, 'level cap respected');
});

test('the rival always picks the type advantage starter', () => {
  assert.equal(rivalStarterFor('Turtwig').name, 'Piplup');
  assert.equal(rivalStarterFor('Chimchar').name, 'Turtwig');
  assert.equal(rivalStarterFor('Piplup').name, 'Chimchar');
});

test('rival foe mirrors the player starter with real stats and moves', () => {
  let progress = chooseStarter(STORY_STARTERS[2], defaultStoryProgress()); // Piplup
  progress = applyStoryVictory(STORY_NODES[0], progress);
  progress = applyStoryVictory(STORY_NODES[1], progress);
  progress = applyStoryVictory(STORY_NODES[2], progress);

  const rivalNode = STORY_NODES.find((n) => n.id === 'rival1')!;
  const foe = foeForNode(rivalNode, progress)!;
  assert.equal(foe.name, 'Chimchar');
  assert.deepEqual(foe.types, ['fire']);
  assert.equal(foe.level, 7);
  assert.ok(foe.maxHp > 0);
  assert.ok(foe.moves.length >= 2);
  assert.ok(foe.moves.every((m) => m.pp > 0));
});

test('party builds from progress, including the Floaroma gift', () => {
  let progress = chooseStarter(STORY_STARTERS[1], defaultStoryProgress()); // Chimchar
  const solo = buildStoryParty(progress);
  assert.equal(solo.length, 1);
  assert.equal(solo[0].name, 'Chimchar');
  assert.equal(solo[0].hp, solo[0].maxHp);

  const floaroma = STORY_NODES.find((n) => n.id === 'floaroma')!;
  progress = applyStoryVictory(floaroma, progress);
  const duo = buildStoryParty(progress);
  assert.equal(duo.length, 2);
  assert.equal(duo[1].name, 'Buizel');
  assert.equal(duo[0].uid, 'story-party-0', 'active member leads');
});

test('progress round-trips through storage and rejects junk', () => {
  const progress = chooseStarter(STORY_STARTERS[0], defaultStoryProgress());
  const restored = parseStoryProgress(serializeStoryProgress(progress));
  assert.ok(restored);
  assert.equal(restored.starterChosen, true);
  assert.equal(restored.starter?.name, 'Turtwig');
  assert.deepEqual(restored.completed, []);

  assert.equal(parseStoryProgress(null), null);
  assert.equal(parseStoryProgress('not json'), null);
  assert.equal(parseStoryProgress('[1,2,3]'), null);
  const tampered = parseStoryProgress(
    JSON.stringify({ starterChosen: true, completed: ['nope', 'gym1'], badges: [1, 'coal'] })
  );
  assert.ok(tampered);
  assert.deepEqual(tampered.completed, ['gym1'], 'unknown node ids dropped');
  assert.deepEqual(tampered.badges, ['coal'], 'non-string badges dropped');
});

test('dialogue tokens fill in the player, starter and rival', () => {
  const progress = chooseStarter(STORY_STARTERS[2], defaultStoryProgress()); // Piplup
  const line = formatStoryLine(
    '{player} heads out with {starter}; Barry brings {rivalStarter}.',
    progress,
    'Ash'
  );
  assert.equal(line, 'Ash heads out with Piplup; Barry brings Chimchar.');
});
