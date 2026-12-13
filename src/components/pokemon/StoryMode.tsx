import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  serializeStoryProgress,
  STORY_NODES,
  STORY_STARTERS,
  type StoryNode,
  type StoryProgress,
  type StoryRole,
} from '../../engine/pokemon/story';
import { miniSpriteUrl } from '../../engine/pokemon/sprites';
import type { BattleMon } from '../../engine/pokemon/battleMath';
import { GoldIcon, PokemonArtwork } from '../Icons';
import { TypeChip } from './BattleHud';
import { PokemonBattleScreen } from './PokemonBattleScreen';

const STORAGE_KEY = 'astral_pokemon_story_v1';

interface StoryModeProps {
  playerName: string;
  onExit: () => void;
  onToast?: (msg: string) => void;
}

const ROLE_META: Record<StoryRole, { icon: Parameters<typeof GoldIcon>[0]['name']; color: string }> = {
  narrator: { icon: 'star', color: '#8a93a5' },
  professor: { icon: 'flask', color: '#9b7ede' },
  rival: { icon: 'swords', color: '#e0713f' },
  player: { icon: 'user', color: '#4fa3d1' },
  grunt: { icon: 'lock', color: '#7d5ba6' },
  leader: { icon: 'shield', color: '#d8b465' },
  champion: { icon: 'crown', color: '#f0b429' },
};

const NODE_ICON: Record<StoryNode['icon'], Parameters<typeof GoldIcon>[0]['name']> = {
  town: 'castle',
  route: 'map',
  rival: 'swords',
  gym: 'shield',
  league: 'trophy',
};

function loadProgress(): StoryProgress {
  try {
    return parseStoryProgress(localStorage.getItem(STORAGE_KEY)) ?? defaultStoryProgress();
  } catch {
    return defaultStoryProgress();
  }
}

/**
 * The Sinnoh story map: an overworld of towns, routes and gyms drawn as a
 * painted region with a glowing path between nodes. Opening a node plays its
 * dialogue scene, then (for battle nodes) hands off to the classic battle
 * screen with a fixed offline duel.
 */
export function StoryMode({ playerName, onExit, onToast }: StoryModeProps) {
  const [progress, setProgress] = useState<StoryProgress>(() => loadProgress());
  const [sceneNode, setSceneNode] = useState<StoryNode | null>(null);
  const [battleNode, setBattleNode] = useState<StoryNode | null>(null);
  const [result, setResult] = useState<{ node: StoryNode; outcome: 'won' | 'lost' } | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, serializeStoryProgress(progress));
    } catch {
      // Private mode / quota — the session copy still plays.
    }
  }, [progress]);

  const activeNode = nextNode(progress);
  const complete = isStoryComplete(progress);

  const handleNodeClick = (node: StoryNode) => {
    if (!isNodeUnlocked(node, progress)) {
      onToast?.(activeNode ? `First clear ${activeNode.title}.` : 'The path is closed.');
      return;
    }
    if (result) setResult(null);
    setBattleNode(null);
    setSceneNode(node);
  };

  /** Dialogue finished: run the battle, or bank the reward and move on. */
  const finishScene = useCallback(
    (node: StoryNode) => {
      setSceneNode(null);
      if (node.kind === 'battle' && node.foe) {
        setBattleNode(node);
        return;
      }
      const next = applyStoryVictory(node, progress);
      setProgress(next);
      onToast?.(node.reward?.text ?? `${node.title} cleared!`);
      setResult({ node, outcome: 'won' });
    },
    [onToast, progress]
  );

  const handleDuelEnd = useCallback(
    (outcome: 'won' | 'lost') => {
      const node = battleNode;
      setBattleNode(null);
      if (!node) return;
      if (outcome === 'won') {
        setProgress((prev) => applyStoryVictory(node, prev));
      }
      setResult({ node, outcome });
    },
    [battleNode]
  );

  const duel = useMemo(() => {
    if (!battleNode || !progress.starterChosen) return null;
    const foe = foeForNode(battleNode, progress);
    if (!foe) return null;
    const party = buildStoryParty(progress);
    const challenger = battleNode.lines.find(
      (l) => l.role === 'rival' || l.role === 'leader' || l.role === 'champion' || l.role === 'grunt'
    );
    return {
      party,
      foe,
      heading: challenger ? `${challenger.speaker} wants to battle!` : undefined,
      canCatch: false,
    } as {
      party: BattleMon[];
      foe: BattleMon;
      heading?: string;
      canCatch: boolean;
    };
  }, [battleNode, progress]);

  /* ── Battle hand-off ─────────────────────────────────────────────── */
  if (battleNode && duel) {
    return (
      <PokemonBattleScreen
        baseUrl=""
        duel={duel}
        onDuelEnd={handleDuelEnd}
        onExit={() => handleDuelEnd('lost')}
        onToast={onToast}
      />
    );
  }

  /* ── Starter picker ──────────────────────────────────────────────── */
  if (!progress.starterChosen) {
    return (
      <div className="story-root">
        <div className="story-map-bg" aria-hidden="true" />
        <div className="story-starter">
          <p className="story-eyebrow">Prof. Lavender's Laboratory</p>
          <h2 className="story-title">Choose your partner</h2>
          <p className="story-sub">
            Every champion starts with one choice. Your rival is waiting — pick well,
            {playerName ? ` ${playerName}.` : '.'}
          </p>
          <div className="story-starter-grid">
            {STORY_STARTERS.map((s) => (
              <button
                key={s.dexId}
                type="button"
                className="story-starter-card"
                onClick={() => {
                  setProgress((prev) => chooseStarter(s, prev));
                  onToast?.(`${s.name} joined your journey!`);
                }}
              >
                <PokemonArtwork dexId={s.dexId} name={s.name} className="w-24 h-24 sm:w-28 sm:h-28" eager />
                <span className="story-starter-name">{s.name}</span>
                <span className="story-starter-types">
                  {s.types.map((t) => (
                    <TypeChip key={t} type={t} />
                  ))}
                </span>
                <span className="story-starter-cta">Choose {s.name}</span>
              </button>
            ))}
          </div>
          <button type="button" className="story-back" onClick={onExit}>
            ← Leave story
          </button>
        </div>
      </div>
    );
  }

  /* ── Result card ─────────────────────────────────────────────────── */
  if (result) {
    const { node, outcome } = result;
    const won = outcome === 'won';
    return (
      <div className="story-root">
        <div className="story-map-bg" aria-hidden="true" />
        <div className={`story-result ${won ? 'story-result-win' : 'story-result-lose'}`}>
          <div className="story-result-badge">
            {won ? (
              node.badge ? (
                <span
                  className="story-badge-gem"
                  style={{ background: node.badge.color, boxShadow: `0 0 24px ${node.badge.color}88` }}
                  aria-hidden="true"
                />
              ) : (
                <GoldIcon name="trophy" className="w-10 h-10 text-[var(--gold-ink)]" />
              )
            ) : (
              <GoldIcon name="close" className="w-10 h-10 text-[#e0713f]" />
            )}
          </div>
          <p className="story-eyebrow">{node.title}</p>
          <h2 className="story-title">
            {won ? (node.badge ? node.badge.name : 'Victory!') : 'Your Pokémon fainted…'}
          </h2>
          <p className="story-sub">
            {won
              ? (node.reward?.text ?? 'The path ahead is open.')
              : 'Rest up and try again — the trainer will still be here.'}
          </p>
          {won && progress.starter && (
            <div className="story-result-party">
              {buildStoryParty(progress).map((m) => (
                <span key={m.uid} className="story-result-mon">
                  <img src={miniSpriteUrl(m.dexId)} alt="" aria-hidden="true" className="w-9 h-9" />
                  <span className="story-result-mon-lv">Lv{m.level}</span>
                </span>
              ))}
            </div>
          )}
          <div className="story-result-actions">
            {!won && (
              <button
                type="button"
                className="pk-cmd pk-cmd-fight"
                onClick={() => {
                  setResult(null);
                  setBattleNode(node);
                }}
              >
                Retry
              </button>
            )}
            <button
              type="button"
              className={`pk-cmd ${won ? 'pk-cmd-fight' : 'pk-cmd-back'} ${won ? 'pk-cmd-wide' : ''}`}
              onClick={() => setResult(null)}
            >
              {won ? 'Back to map' : 'Back to map'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  /* ── Overworld map ───────────────────────────────────────────────── */
  const pathPoints = STORY_NODES.map((n) => `${n.x},${n.y}`).join(' ');

  return (
    <div className="story-root">
      <header className="story-head">
        <button type="button" className="story-back" onClick={onExit} aria-label="Leave story mode">
          ← Leave
        </button>
        <div className="story-head-title">
          <h2>Sinnoh Journey</h2>
          <p>
            {complete
              ? 'League Champion'
              : `Chapter ${activeNode?.chapter ?? 7} · ${progress.completed.length}/${STORY_NODES.length} cleared`}
          </p>
        </div>
        <div className="story-badges" aria-label={`${progress.badges.length} badges`}>
          {['coal', 'cobble', 'fen', 'champion'].map((id) => {
            const meta = STORY_NODES.find((n) => n.badge?.id === id)?.badge;
            const earned = progress.badges.includes(id);
            return (
              <span
                key={id}
                title={meta?.name ?? id}
                className={`story-badge-dot ${earned ? '' : 'story-badge-dot-locked'}`}
                style={earned && meta ? { background: meta.color, boxShadow: `0 0 10px ${meta.color}77` } : undefined}
              />
            );
          })}
        </div>
      </header>

      <div className="story-map">
        <div className="story-map-bg" aria-hidden="true" />
        <svg className="story-map-path" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <polyline
            points={pathPoints}
            fill="none"
            stroke="rgba(248, 236, 190, 0.28)"
            strokeWidth="6"
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
          <polyline
            points={pathPoints}
            fill="none"
            stroke="rgba(248, 236, 190, 0.75)"
            strokeWidth="2"
            strokeDasharray="1 10"
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>

        {/* Decorative terrain */}
        <span className="story-deco story-deco-tree" style={{ left: '12%', top: '40%' }} aria-hidden="true" />
        <span className="story-deco story-deco-tree" style={{ left: '37%', top: '74%' }} aria-hidden="true" />
        <span className="story-deco story-deco-tree" style={{ left: '70%', top: '68%' }} aria-hidden="true" />
        <span className="story-deco story-deco-tree" style={{ left: '88%', top: '62%' }} aria-hidden="true" />
        <span className="story-deco story-deco-hill" style={{ left: '47%', top: '26%' }} aria-hidden="true" />
        <span className="story-deco story-deco-hill" style={{ left: '64%', top: '16%' }} aria-hidden="true" />

        {STORY_NODES.map((node) => {
          const unlocked = isNodeUnlocked(node, progress);
          const done = progress.completed.includes(node.id);
          const isActive = activeNode?.id === node.id;
          return (
            <button
              key={node.id}
              type="button"
              className={`story-node ${done ? 'story-node-done' : isActive ? 'story-node-active' : unlocked ? 'story-node-open' : 'story-node-locked'}`}
              style={{ left: `${node.x}%`, top: `${node.y}%` }}
              onClick={() => handleNodeClick(node)}
              aria-label={`${node.title}${done ? ' (cleared)' : isActive ? ' (next)' : unlocked ? '' : ' (locked)'}`}
            >
              <span className="story-node-ring" aria-hidden="true" />
              <span className="story-node-core">
                <GoldIcon name={done ? 'check' : NODE_ICON[node.icon]} className="w-4 h-4 sm:w-5 sm:h-5" />
              </span>
              <span className="story-node-label">{node.title}</span>
            </button>
          );
        })}
      </div>

      <footer className="story-foot">
        <div className="story-party-strip" aria-label="Your party">
          {buildStoryParty(progress).map((m) => (
            <span key={m.uid} className="story-party-chip" title={`${m.name} · Lv${m.level}`}>
              <img src={miniSpriteUrl(m.dexId)} alt="" aria-hidden="true" className="w-7 h-7" />
              <span className="story-party-lv">Lv{m.level}</span>
            </span>
          ))}
        </div>
        <p className="story-hint">
          {complete
            ? 'Journey complete — you are the Champion. Replay any cleared node any time.'
            : activeNode
              ? `Next: ${activeNode.title} — ${activeNode.subtitle}`
              : 'The path is complete.'}
        </p>
      </footer>

      {/* ── Dialogue scene ──────────────────────────────────────────── */}
      {sceneNode && (
        <DialogueScene
          node={sceneNode}
          progress={progress}
          playerName={playerName}
          onDone={() => finishScene(sceneNode)}
          onClose={() => setSceneNode(null)}
        />
      )}
    </div>
  );
}

/* ─────────────────────────── dialogue ─────────────────────────── */

const TYPEWRITER_MS = 16;

function DialogueScene({
  node,
  progress,
  playerName,
  onDone,
  onClose,
}: {
  node: StoryNode;
  progress: StoryProgress;
  playerName: string;
  onDone: () => void;
  onClose: () => void;
}) {
  const [lineIdx, setLineIdx] = useState(0);
  const [charIdx, setCharIdx] = useState(0);
  const line = node.lines[Math.min(lineIdx, node.lines.length - 1)];
  const fullText = useMemo(
    () => formatStoryLine(line.text, progress, playerName),
    [line.text, progress, playerName]
  );
  const timer = useRef<number | null>(null);

  useEffect(() => {
    setCharIdx(0);
    let i = 0;
    timer.current = window.setInterval(() => {
      i += 2;
      if (i >= fullText.length) {
        setCharIdx(fullText.length);
        if (timer.current) window.clearInterval(timer.current);
      } else {
        setCharIdx(i);
      }
    }, TYPEWRITER_MS);
    return () => {
      if (timer.current) window.clearInterval(timer.current);
    };
  }, [fullText]);

  const advance = () => {
    if (charIdx < fullText.length) {
      setCharIdx(fullText.length);
      return;
    }
    if (lineIdx < node.lines.length - 1) {
      setLineIdx((i) => i + 1);
      return;
    }
    onDone();
  };

  const role = ROLE_META[line.role] ?? ROLE_META.narrator;
  const visible = fullText.slice(0, charIdx);
  const doneTyping = charIdx >= fullText.length;
  const isLast = lineIdx >= node.lines.length - 1;

  return (
    <div
      className="story-scene"
      role="button"
      tabIndex={0}
      onClick={advance}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          advance();
        }
      }}
      aria-label="Advance dialogue"
    >
      <div className="story-scene-top">
        <span className="story-scene-place">{node.title}</span>
        <button
          type="button"
          className="story-scene-close"
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          aria-label="Close scene"
        >
          ✕
        </button>
      </div>

      <div className="story-dialogue">
        <div className="story-speaker">
          <span className="story-speaker-emblem" style={{ background: role.color }}>
            <GoldIcon name={role.icon} className="w-4 h-4 text-white" />
          </span>
          <span className="story-speaker-name">{line.speaker}</span>
        </div>
        <p className="story-dialogue-text">
          {visible}
          {!doneTyping && <span className="story-cursor" aria-hidden="true" />}
        </p>
        <span className={`story-dialogue-next ${doneTyping ? '' : 'story-dialogue-next-hidden'}`} aria-hidden="true">
          {isLast ? '▶' : '▼'}
        </span>
      </div>
    </div>
  );
}
