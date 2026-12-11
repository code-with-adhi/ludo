import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const data = {};
  const getAt = (path) => path.split('/').filter(Boolean).reduce((value, key) => value?.[key], data);
  const setAt = (path, value) => {
    const parts = path.split('/').filter(Boolean);
    const key = parts.pop();
    let node = data;
    for (const part of parts) {
      node[part] ??= {};
      node = node[part];
    }
    if (value === null) delete node[key];
    else node[key] = structuredClone(value);
  };
  return {
    data,
    db: {},
    user: { uid: 'uid-0' },
    getAt,
    setAt,
    ensureSignedIn: vi.fn(),
    get: vi.fn(async (reference) => ({ val: () => structuredClone(getAt(reference.path) ?? null) })),
    ref: vi.fn((_database, path) => ({ path })),
    runTransaction: vi.fn(async (reference, updater) => {
      const current = structuredClone(getAt(reference.path) ?? null);
      const next = updater(current);
      if (next === undefined) {
        return { committed: false, snapshot: { val: () => current } };
      }
      setAt(reference.path, next);
      return { committed: true, snapshot: { val: () => structuredClone(next) } };
    }),
    serverTimestamp: vi.fn(() => 123456),
    update: vi.fn(async (reference, values) => {
      Object.entries(values).forEach(([path, value]) => {
        setAt(reference.path ? `${reference.path}/${path}` : path, value);
      });
    }),
    rollDie: vi.fn(),
  };
});

vi.mock('firebase/database', () => ({
  get: mocks.get,
  ref: mocks.ref,
  runTransaction: mocks.runTransaction,
  serverTimestamp: mocks.serverTimestamp,
  update: mocks.update,
}));
vi.mock('../firebase.js', () => ({
  db: mocks.db,
  ensureSignedIn: mocks.ensureSignedIn,
}));
vi.mock('../game/dice.js', () => ({ rollDie: mocks.rollDie }));

import {
  buildGameContext,
  moveToken,
  rollDice,
  skipTurn,
} from './gameService.js';
import { finishedPos } from '../game/track.js';

function seedGame(overrides = {}) {
  const room = {
    meta: {
      hostUid: mocks.user.uid,
      status: 'playing',
      seatCount: 4,
      mode: 'ffa',
      teamSize: 2,
      rules: {},
    },
    players: {
      s0: { uid: 'uid-0', name: 'Zero' },
      s2: { uid: 'uid-2', name: 'Two' },
    },
    seats: { 'uid-0': { seat: 0 }, 'uid-2': { seat: 2 } },
    state: {
      seq: 4,
      turn: 's0',
      phase: 'roll',
      dice: null,
      lastRoll: null,
      sixesInRow: 0,
      tokens: { s0: [0, 0, 0, 0], s2: [0, 0, 0, 0] },
      finished: [],
      winner: null,
      skips: {},
      ...overrides.state,
    },
  };
  mocks.setAt('rooms/ABC234', room);
  return room;
}

beforeEach(() => {
  Object.keys(mocks.data).forEach((key) => delete mocks.data[key]);
  mocks.user.uid = 'uid-0';
  mocks.ensureSignedIn.mockResolvedValue(mocks.user);
  mocks.rollDie.mockReturnValue(6);
  mocks.get.mockClear();
  mocks.runTransaction.mockClear();
  mocks.update.mockClear();
  mocks.serverTimestamp.mockClear();
});

describe('gameService', () => {
  it('builds the seated context from metadata and players', () => {
    expect(buildGameContext(
      { seatCount: 4, mode: 'ffa', teamSize: 2, rules: { partnerRolls: false } },
      { s2: { uid: 'u2' }, s0: { uid: 'u0' }, s8: { uid: 'u8' }, s1: null },
    )).toMatchObject({
      N: 4,
      mode: 'ffa',
      seated: ['s0', 's2'],
      rules: { partnerRolls: false, extraTurnOnSix: true },
    });
  });

  it('rolls once outside the updater and commits the next sequence', async () => {
    const original = seedGame();
    const result = await rollDice('ABC234', 0, 4);

    expect(mocks.rollDie).toHaveBeenCalledOnce();
    expect(mocks.runTransaction).toHaveBeenCalledOnce();
    expect(result.previousState).toEqual(original.state);
    expect(result.state).toMatchObject({
      seq: 5,
      turn: 's0',
      phase: 'move',
      dice: 6,
      lastRoll: { seat: 's0', value: 6 },
      lastActionAt: 123456,
    });
  });

  it('aborts stale sequences and returns unchanged when state is missing', async () => {
    seedGame();
    expect(await rollDice('ABC234', 0, 3)).toBeNull();
    expect(mocks.getAt('rooms/ABC234/state/seq')).toBe(4);

    mocks.setAt('rooms/ABC234/state', null);
    const result = await rollDice('ABC234', 0, 4);
    expect(result.state).toBeNull();
    expect(mocks.getAt('rooms/ABC234/state')).toBeUndefined();
  });

  it('rejects actions submitted for another authenticated seat', async () => {
    seedGame();
    await expect(rollDice('ABC234', 2, 4)).rejects.toThrow('NOT_YOUR_SEAT');
  });

  it('commits moves and skips through the same transaction wrapper', async () => {
    seedGame({ state: { phase: 'move', dice: 6 } });
    const moved = await moveToken('ABC234', 's0', { owner: 's0', index: 0 }, 4);
    expect(moved.state.tokens.s0[0]).toBe(1);
    expect(moved.state.seq).toBe(5);

    const skippedRoom = seedGame({ state: { skips: { s0: 1 } } });
    const skipped = await skipTurn('ABC234', 4);
    expect(skipped.state.turn).toBe('s2');
    expect(skipped.state.skips.s0).toBe(2);
    expect(skippedRoom.state.seq).toBe(4);
  });

  it('marks a winning room finished after the winning transaction commits', async () => {
    seedGame({
      state: {
        phase: 'move',
        dice: 1,
        tokens: { s0: [finishedPos(4), finishedPos(4), finishedPos(4), finishedPos(4) - 1], s2: [0, 0, 0, 0] },
      },
    });

    const result = await moveToken('ABC234', 0, { owner: 's0', index: 3 }, 4);
    expect(result.state.winner).toBe('s0');
    expect(mocks.getAt('rooms/ABC234/meta/status')).toBe('finished');
  });
});
