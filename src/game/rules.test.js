import { describe, expect, it } from 'vitest';
import { DEFAULT_RULES } from './constants.js';
import { applyMove, isFinishedSeat, legalMoves, nextTurn, normalizeState } from './rules.js';
import { finishedPos, seatKey, toAbsolute, trackLength } from './track.js';

const makeContext = (N, options = {}) => ({
  N,
  mode: options.mode ?? 'ffa',
  teamSize: options.teamSize ?? 2,
  rules: { ...DEFAULT_RULES, ...options.rules },
  seated: options.seated ?? Array.from({ length: N }, (_, index) => seatKey(index)),
});

const makeState = (N, overrides = {}) => ({
  tokens: Object.fromEntries(
    Array.from({ length: N }, (_, index) => [seatKey(index), [0, 0, 0, 0]]),
  ),
  finished: [],
  skips: {},
  sixesInRow: 0,
  ...overrides,
});

const relAtAbsolute = (N, seat, absolute) => (
  ((absolute - (13 * seat) + trackLength(N)) % trackLength(N)) + 1
);

describe.each([4, 8])('rules for %i seats', (N) => {
  const finish = finishedPos(N);

  it('allows leaving base only on a six', () => {
    const ctx = makeContext(N);
    const state = makeState(N);

    expect(legalMoves(state, ctx, 's0', 5)).toEqual([]);
    expect(legalMoves(state, ctx, 's0', 6)).toEqual(
      Array.from({ length: 4 }, (_, index) => ({ owner: 's0', index })),
    );
  });

  it('rejects overshoots and permits an exact finish', () => {
    const ctx = makeContext(N);
    const state = makeState(N);
    state.tokens.s0[0] = finish - 1;

    expect(legalMoves(state, ctx, 's0', 2)).toEqual([]);
    expect(legalMoves(state, ctx, 's0', 1)).toContainEqual({ owner: 's0', index: 0 });

    const result = applyMove(state, ctx, 's0', { owner: 's0', index: 0 }, 1);
    expect(result.state.tokens.s0[0]).toBe(finish);
    expect(result.reachedHome).toBe(true);
  });

  it('captures every opponent token on a normal square', () => {
    const ctx = makeContext(N);
    const state = makeState(N);
    state.tokens.s0[0] = 1;
    state.tokens.s1[0] = relAtAbsolute(N, 1, 1);
    state.tokens.s2[1] = relAtAbsolute(N, 2, 1);
    const original = structuredClone(state);

    const result = applyMove(state, ctx, 's0', { owner: 's0', index: 0 }, 1);

    expect(state).toEqual(original);
    expect(result.captured).toEqual([{ seat: 's1', index: 0 }, { seat: 's2', index: 1 }]);
    expect(result.state.tokens.s1[0]).toBe(0);
    expect(result.state.tokens.s2[1]).toBe(0);
    expect(result.extraTurn).toBe(true);
  });

  it('does not capture on start or star squares', () => {
    const ctx = makeContext(N);
    const atStart = makeState(N);
    atStart.tokens.s1[0] = relAtAbsolute(N, 1, 0);
    const startResult = applyMove(atStart, ctx, 's0', { owner: 's0', index: 0 }, 6);
    expect(startResult.captured).toEqual([]);
    expect(startResult.state.tokens.s1[0]).not.toBe(0);

    const atStar = makeState(N);
    atStar.tokens.s0[0] = 8;
    atStar.tokens.s1[0] = relAtAbsolute(N, 1, 8);
    const starResult = applyMove(atStar, ctx, 's0', { owner: 's0', index: 0 }, 1);
    expect(starResult.captured).toEqual([]);
    expect(starResult.state.tokens.s1[0]).not.toBe(0);
  });

  it('captures across the track wrap', () => {
    const ctx = makeContext(N);
    const state = makeState(N);
    const movingSeat = N - 1;
    const movingSeatKey = seatKey(movingSeat);
    state.tokens[movingSeatKey][0] = 15;
    state.tokens.s0[0] = 3;

    expect(toAbsolute(N, movingSeat, 16)).toBe(2);
    expect(applyMove(state, ctx, movingSeatKey, { owner: movingSeatKey, index: 0 }, 1).captured)
      .toEqual([{ seat: 's0', index: 0 }]);
  });

  it('does not capture tokens while entering or moving through a home lane', () => {
    const ctx = makeContext(N);
    const state = makeState(N);
    state.tokens.s0[0] = trackLength(N) - 1;
    state.tokens.s1[0] = 1;

    const result = applyMove(state, ctx, 's0', { owner: 's0', index: 0 }, 1);

    expect(result.state.tokens.s0[0]).toBe(trackLength(N));
    expect(result.captured).toEqual([]);
    expect(result.state.tokens.s1[0]).toBe(1);
  });

  it('never captures teammates, but captures opponents in team mode', () => {
    const ctx = makeContext(N, { mode: 'teams', teamSize: N === 8 ? 4 : 2 });
    const state = makeState(N);
    state.tokens.s0[0] = 1;
    state.tokens.s2[0] = relAtAbsolute(N, 2, 1);
    state.tokens.s1[0] = relAtAbsolute(N, 1, 1);

    const result = applyMove(state, ctx, 's0', { owner: 's0', index: 0 }, 1);

    expect(result.captured).toEqual([{ seat: 's1', index: 0 }]);
    expect(result.state.tokens.s2[0]).toBe(relAtAbsolute(N, 2, 1));
    expect(result.state.tokens.s1[0]).toBe(0);
  });

  it('offers unfinished teammate tokens only to a finished partner-roll actor', () => {
    const ctx = makeContext(N, { mode: 'teams', teamSize: N === 8 ? 4 : 2 });
    const state = makeState(N);
    state.tokens.s0 = Array(4).fill(finish);
    state.tokens.s2 = [0, 2, finish, finish];
    if (N === 8) {
      state.tokens.s4 = Array(4).fill(finish);
      state.tokens.s6 = Array(4).fill(finish);
    }

    expect(legalMoves(state, ctx, 's0', 6)).toEqual([
      { owner: 's2', index: 0 },
      { owner: 's2', index: 1 },
    ]);

    state.tokens.s0[0] = finish - 1;
    expect(legalMoves(state, ctx, 's0', 6).every((move) => move.owner === 's0')).toBe(true);
  });

  it('advances to the next seated, non-forfeited player and skips finished FFA seats', () => {
    const seated = N === 8 ? ['s0', 's2', 's3', 's5'] : ['s0', 's2', 's3'];
    const ctx = makeContext(N, { seated });
    const state = makeState(N);
    state.skips.s2 = 3;
    state.tokens.s3 = Array(4).fill(finish);

    expect(nextTurn(state, ctx, 's0')).toBe(N === 8 ? 's5' : 's0');
    expect(nextTurn(state, ctx, N === 8 ? 's5' : 's3')).toBe('s0');
  });

  it('does not skip finished seats in team mode', () => {
    const ctx = makeContext(N, { mode: 'teams', seated: ['s0', 's1'] });
    const state = makeState(N);
    state.tokens.s1 = Array(4).fill(finish);

    expect(nextTurn(state, ctx, 's0')).toBe('s1');
  });

  it('detects FFA and team winners when the last required seat finishes', () => {
    const ffaCtx = makeContext(N);
    const ffaState = makeState(N);
    ffaState.tokens.s0 = [finish, finish, finish, finish - 1];
    const ffaResult = applyMove(ffaState, ffaCtx, 's0', { owner: 's0', index: 3 }, 1);
    expect(ffaResult.winner).toBe('s0');
    expect(isFinishedSeat(ffaResult.state, ffaCtx, 's0')).toBe(true);

    const teamCtx = makeContext(N, { mode: 'teams', teamSize: 2 });
    const teamState = makeState(N);
    teamState.tokens.s0 = [finish, finish, finish, finish - 1];
    for (let seat = 2; seat < N; seat += 2) {
      teamState.tokens[seatKey(seat)] = Array(4).fill(finish);
    }
    const teamResult = applyMove(teamState, teamCtx, 's0', { owner: 's0', index: 3 }, 1);
    expect(teamResult.winner).toBe(0);
  });

  it('defaults missing state fields without mutating its input', () => {
    const ctx = makeContext(N);
    const state = {};

    const normalized = normalizeState(state, ctx);

    expect(normalized.tokens.s0).toEqual([0, 0, 0, 0]);
    expect(normalized.tokens[seatKey(N - 1)]).toEqual([0, 0, 0, 0]);
    expect(normalized.finished).toEqual([]);
    expect(normalized.skips).toEqual({});
    expect(normalized.sixesInRow).toBe(0);
    expect(state).toEqual({});
  });
});
