import { describe, expect, it } from 'vitest';
import { DEFAULT_RULES } from './constants.js';
import { legalMoves } from './rules.js';
import { reduceMove, reduceRoll, reduceSkip } from './turnEngine.js';
import { finishedPos, seatKey } from './track.js';

const configs = [
  { N: 4, mode: 'ffa', teamSize: 2 },
  { N: 6, mode: 'teams', teamSize: 2 },
  { N: 8, mode: 'teams', teamSize: 4 },
];

function context({ N, mode, teamSize }, overrides = {}) {
  return {
    N,
    mode,
    teamSize,
    rules: { ...DEFAULT_RULES, ...overrides.rules },
    seated: overrides.seated ?? Array.from({ length: N }, (_, index) => seatKey(index)),
  };
}

function gameState(N, overrides = {}) {
  return {
    turn: 's0',
    phase: 'roll',
    dice: null,
    lastRoll: null,
    sixesInRow: 0,
    tokens: Object.fromEntries(
      Array.from({ length: N }, (_, index) => [seatKey(index), [0, 0, 0, 0]]),
    ),
    finished: [],
    winner: null,
    skips: {},
    ...overrides,
  };
}

describe.each(configs)('turn engine for $N seats ($mode, team size $teamSize)', (config) => {
  const { N } = config;

  it('rejects rolls for the wrong phase, seat, or die value', () => {
    const ctx = context(config);
    expect(reduceRoll(gameState(N, { phase: 'move' }), ctx, 's0', 6)).toBeNull();
    expect(reduceRoll(gameState(N), ctx, 's1', 6)).toBeNull();
    expect(reduceRoll(gameState(N), ctx, 's0', 0)).toBeNull();
    expect(reduceRoll(gameState(N, { winner: 's0' }), ctx, 's0', 6)).toBeNull();
  });

  it('records a roll and starts the move phase when a legal move exists', () => {
    const ctx = context(config);
    const state = gameState(N, { sixesInRow: 2 });
    state.tokens.s0[0] = 1;
    const result = reduceRoll(state, ctx, 's0', 2);

    expect(result.phase).toBe('move');
    expect(result.dice).toBe(2);
    expect(result.sixesInRow).toBe(0);
    expect(result.lastRoll).toEqual({ seat: 's0', value: 2 });
    expect(state.lastRoll).toBeNull();
  });

  it('auto-passes without losing the last roll, and forfeits on the third six', () => {
    const ctx = context(config);
    const passed = reduceRoll(gameState(N), ctx, 's0', 1);
    expect(passed.phase).toBe('roll');
    expect(passed.turn).toBe('s1');
    expect(passed.dice).toBeNull();
    expect(passed.lastRoll).toEqual({ seat: 's0', value: 1 });

    const forfeited = reduceRoll(gameState(N, { sixesInRow: 2 }), ctx, 's0', 6);
    expect(forfeited.phase).toBe('roll');
    expect(forfeited.turn).toBe('s1');
    expect(forfeited.dice).toBeNull();
    expect(forfeited.sixesInRow).toBe(0);
    expect(forfeited.lastRoll).toEqual({ seat: 's0', value: 6 });

    const noForfeitCtx = context(config, { rules: { threeSixesForfeit: false } });
    const thirdSix = reduceRoll(gameState(N, { sixesInRow: 2 }), noForfeitCtx, 's0', 6);
    expect(thirdSix.phase).toBe('move');
    expect(thirdSix.sixesInRow).toBe(3);
  });

  it('allows a finished team seat to roll a teammate token when partner rolls apply', () => {
    if (config.mode !== 'teams') return;
    const ctx = context(config);
    const state = gameState(N);
    state.tokens.s0 = Array(4).fill(finishedPos(N));
    const partner = config.teamSize === 4 ? 's2' : 's3';
    const result = reduceRoll(state, ctx, 's0', 6);

    expect(result.phase).toBe('move');
    expect(result.dice).toBe(6);
    expect(result.turn).toBe('s0');
    expect(legalMoves(result, ctx, 's0', result.dice)
      .some((move) => move.owner === partner)).toBe(true);
  });

  it('rejects moves outside the active move phase and moves that are not legal', () => {
    const ctx = context(config);
    const moving = gameState(N, { phase: 'move', dice: 6 });
    expect(reduceMove(gameState(N), ctx, 's0', { owner: 's0', index: 0 })).toBeNull();
    expect(reduceMove(moving, ctx, 's1', { owner: 's0', index: 0 })).toBeNull();
    expect(reduceMove(moving, ctx, 's0', { owner: 's1', index: 0 })).toBeNull();
  });

  it('keeps the turn for an extra move and advances/reset counts otherwise', () => {
    const ctx = context(config);
    const sixState = gameState(N, { phase: 'move', dice: 6, sixesInRow: 1 });
    const extra = reduceMove(sixState, ctx, 's0', { owner: 's0', index: 0 });
    expect(extra.turn).toBe('s0');
    expect(extra.phase).toBe('roll');
    expect(extra.dice).toBeNull();
    expect(extra.tokens.s0[0]).toBe(1);
    expect(extra.sixesInRow).toBe(1);

    const regularState = gameState(N, { phase: 'move', dice: 2, sixesInRow: 1 });
    regularState.tokens.s0[0] = 1;
    const regular = reduceMove(regularState, ctx, 's0', { owner: 's0', index: 0 });
    expect(regular.turn).toBe('s1');
    expect(regular.sixesInRow).toBe(0);
    expect(regular.tokens.s0[0]).toBe(3);
  });

  it('moves a teammate token on a partner roll and detects a winner', () => {
    if (config.mode !== 'teams') return;
    const ctx = context(config);
    const finish = finishedPos(N);
    const partner = config.teamSize === 4 ? 's2' : 's3';
    const partnerState = gameState(N, { phase: 'move', dice: 6 });
    partnerState.tokens.s0 = Array(4).fill(finish);
    const helped = reduceMove(partnerState, ctx, 's0', { owner: partner, index: 0 });
    expect(helped.tokens[partner][0]).toBe(1);
    expect(helped.turn).toBe('s0');

    const winningState = gameState(N, { turn: partner, phase: 'move', dice: 1 });
    winningState.tokens.s0 = Array(4).fill(finish);
    if (config.teamSize === 4) {
      winningState.tokens.s4 = Array(4).fill(finish);
      winningState.tokens.s6 = Array(4).fill(finish);
    }
    winningState.tokens[partner] = [finish, finish, finish, finish - 1];
    const winner = reduceMove(winningState, ctx, partner, { owner: partner, index: 3 });
    expect(winner.winner).toBe(0);
  });

  it('sets the FFA winner when a move finishes the active seat', () => {
    if (config.mode !== 'ffa') return;
    const ctx = context(config);
    const finish = finishedPos(N);
    const state = gameState(N, { phase: 'move', dice: 1 });
    state.tokens.s0 = [finish, finish, finish, finish - 1];

    const result = reduceMove(state, ctx, 's0', { owner: 's0', index: 3 });
    expect(result.winner).toBe('s0');
    expect(result.turn).toBe('s0');
  });

  it('increments skips, resets the turn state, and forfeits at three', () => {
    const ctx = context(config);
    const state = gameState(N, {
      phase: 'move',
      dice: 4,
      sixesInRow: 2,
      skips: { s0: 2, s1: 3, s2: 3 },
    });
    const result = reduceSkip(state, ctx);

    expect(result.skips.s0).toBe(3);
    expect(result.turn).toBe('s3');
    expect(result.phase).toBe('roll');
    expect(result.dice).toBeNull();
    expect(result.sixesInRow).toBe(0);
    expect(state.skips.s0).toBe(2);
    expect(reduceSkip({ ...state, winner: 0 }, ctx)).toBeNull();
    expect(reduceSkip({ ...state, phase: 'invalid' }, ctx)).toBeNull();
    expect(reduceSkip({ ...state, turn: 's9' }, ctx)).toBeNull();
  });
});
