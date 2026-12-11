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
  const query = (reference, ...constraints) => ({ ...reference, constraints });
  return {
    data,
    db: {},
    user: { uid: 'host-uid' },
    getAt,
    setAt,
    ensureSignedIn: vi.fn(),
    get: vi.fn(async (reference) => {
      let value = structuredClone(getAt(reference.path) ?? null);
      const filter = reference.constraints?.find((constraint) => constraint.type === 'equalTo');
      if (filter && reference.path === 'rooms') {
        value = Object.fromEntries(Object.entries(value ?? {}).filter(
          ([, room]) => room?.meta?.hostUid === filter.value,
        ));
      }
      return { val: () => structuredClone(value) };
    }),
    ref: vi.fn((_database, path = '') => ({ path })),
    query: vi.fn(query),
    orderByChild: vi.fn((path) => ({ type: 'orderByChild', path })),
    equalTo: vi.fn((value) => ({ type: 'equalTo', value })),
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
    update: vi.fn(async (_reference, updates) => {
      for (const [path, value] of Object.entries(updates)) setAt(path, value);
    }),
  };
});

vi.mock('firebase/database', () => ({
  equalTo: mocks.equalTo,
  get: mocks.get,
  orderByChild: mocks.orderByChild,
  query: mocks.query,
  ref: mocks.ref,
  runTransaction: mocks.runTransaction,
  serverTimestamp: mocks.serverTimestamp,
  update: mocks.update,
}));
vi.mock('../firebase.js', () => ({
  db: mocks.db,
  ensureSignedIn: mocks.ensureSignedIn,
}));

import {
  claimSeat,
  createRoom,
  generateRoomId,
  joinRoom,
  leaveSeat,
  playAgain,
  cleanupFinishedRoom,
  startGame,
} from './roomService.js';

function seedRoom(roomId = 'ABC234', meta = {}) {
  mocks.setAt(`rooms/${roomId}`, {
    meta: {
      hostUid: mocks.user.uid,
      createdAt: 1,
      status: 'waiting',
      seatCount: 4,
      mode: 'ffa',
      teamSize: 2,
      ...meta,
    },
    seats: {},
    players: {},
  });
  return roomId;
}

beforeEach(() => {
  Object.keys(mocks.data).forEach((key) => delete mocks.data[key]);
  mocks.user.uid = 'host-uid';
  mocks.ensureSignedIn.mockResolvedValue(mocks.user);
  mocks.get.mockClear();
  mocks.update.mockClear();
  mocks.runTransaction.mockClear();
});

describe('roomService', () => {
  it('generates six-character room ids from the documented alphabet', () => {
    const id = generateRoomId();
    expect(id).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
  });

  it('validates options, creates metadata, and claims the host seat', async () => {
    await expect(createRoom({ name: 'Host', seatCount: 5, mode: 'teams', teamSize: 2 }))
      .rejects.toThrow('INVALID_TEAM_SIZE');

    const roomId = await createRoom({ name: 'Host', seatCount: 4, mode: 'teams', teamSize: 2 });
    const room = mocks.getAt(`rooms/${roomId}`);
    expect(room.meta.hostUid).toBe(mocks.user.uid);
    expect(room.meta.status).toBe('waiting');
    expect(room.meta.mode).toBe('teams');
    expect(room.players.s0.name).toBe('Host');
    expect(room.seats[mocks.user.uid]).toEqual({ seat: 0, team: 0 });

    const oddSeatRoom = await createRoom({ name: 'Host', seatCount: 5, mode: 'ffa' });
    expect(mocks.getAt(`rooms/${oddSeatRoom}/meta`)).toMatchObject({
      seatCount: 5,
      mode: 'ffa',
      teamSize: 2,
    });
  });

  it('moves a reconnecting user to a free seat in one multipath update', async () => {
    const roomId = seedRoom();
    mocks.setAt(`rooms/${roomId}/players/s0`, { uid: mocks.user.uid, name: 'Host', joinedAt: 1 });
    mocks.setAt(`rooms/${roomId}/seats/${mocks.user.uid}`, { seat: 0 });

    await claimSeat(roomId, 2, 'Host');

    expect(mocks.update).toHaveBeenCalledTimes(1);
    expect(mocks.getAt(`rooms/${roomId}/players/s0`)).toBeUndefined();
    expect(mocks.getAt(`rooms/${roomId}/players/s2`).uid).toBe(mocks.user.uid);
    expect(mocks.getAt(`rooms/${roomId}/seats/${mocks.user.uid}`)).toEqual({ seat: 2 });
  });

  it('rejects occupied seats and resolves an existing seat on reconnect', async () => {
    const roomId = seedRoom();
    mocks.setAt(`rooms/${roomId}/players/s1`, { uid: 'other', name: 'Other', joinedAt: 1 });
    await expect(claimSeat(roomId, 1, 'Host')).rejects.toThrow('SEAT_TAKEN');
    expect(await joinRoom(roomId)).toEqual({ uid: mocks.user.uid, seat: null, team: null });

    mocks.setAt(`rooms/${roomId}/seats/${mocks.user.uid}`, { seat: 0, team: 1 });
    expect(await joinRoom(roomId)).toEqual({ uid: mocks.user.uid, seat: 0, team: 1 });
  });

  it('migrates host ownership to the earliest remaining player when leaving', async () => {
    const roomId = seedRoom();
    mocks.setAt(`rooms/${roomId}/players/s0`, { uid: mocks.user.uid, name: 'Host', joinedAt: 1 });
    mocks.setAt(`rooms/${roomId}/seats/${mocks.user.uid}`, { seat: 0 });
    mocks.setAt(`rooms/${roomId}/players/s1`, { uid: 'first', name: 'First', joinedAt: 10 });
    mocks.setAt(`rooms/${roomId}/players/s2`, { uid: 'later', name: 'Later', joinedAt: 20 });

    await leaveSeat(roomId);

    expect(mocks.getAt(`rooms/${roomId}/meta/hostUid`)).toBe('first');
    expect(mocks.getAt(`rooms/${roomId}/players/s0`)).toBeUndefined();
  });

  it('starts FFA with the lowest occupied seat and rejects a non-host', async () => {
    const roomId = seedRoom();
    mocks.setAt(`rooms/${roomId}/players/s2`, { uid: 'second', name: 'Second' });
    mocks.setAt(`rooms/${roomId}/players/s0`, { uid: mocks.user.uid, name: 'Host' });
    mocks.setAt(`rooms/${roomId}/seats/${mocks.user.uid}`, { seat: 0 });

    await startGame(roomId);
    expect(mocks.getAt(`rooms/${roomId}/state`)).toMatchObject({
      seq: 0,
      turn: 's0',
      phase: 'roll',
      tokens: { s0: [0, 0, 0, 0], s2: [0, 0, 0, 0] },
    });
    expect(mocks.getAt(`rooms/${roomId}/state`)).not.toHaveProperty('dice');
    expect(mocks.getAt(`rooms/${roomId}/state`)).not.toHaveProperty('finished');
    expect(mocks.getAt(`rooms/${roomId}/state`)).not.toHaveProperty('skips');
    expect(mocks.getAt(`rooms/${roomId}/meta/status`)).toBe('playing');

    mocks.user.uid = 'another-user';
    await expect(startGame(roomId)).rejects.toThrow('NOT_HOST');
  });

  it('requires every team seat before starting and creates tokens for each seat', async () => {
    const roomId = seedRoom('ABC235', { mode: 'teams', seatCount: 4, teamSize: 2 });
    for (let index = 0; index < 3; index += 1) {
      mocks.setAt(`rooms/${roomId}/players/s${index}`, {
        uid: index === 0 ? mocks.user.uid : `player-${index}`,
        name: `Player ${index}`,
      });
    }

    await expect(startGame(roomId)).rejects.toThrow('ALL_SEATS_REQUIRED');
    mocks.setAt(`rooms/${roomId}/players/s3`, { uid: 'player-3', name: 'Player 3' });
    await startGame(roomId);

    expect(mocks.getAt(`rooms/${roomId}/state/turn`)).toBe('s0');
    expect(Object.keys(mocks.getAt(`rooms/${roomId}/state/tokens`))).toEqual(['s0', 's1', 's2', 's3']);
  });

  it('restarts a finished game at seq zero while preserving seats', async () => {
    const roomId = seedRoom('ABC236', { status: 'finished' });
    mocks.setAt(`rooms/${roomId}/players`, {
      s0: { uid: mocks.user.uid, name: 'Host' },
      s2: { uid: 'guest', name: 'Guest' },
    });
    mocks.setAt(`rooms/${roomId}/seats`, {
      [mocks.user.uid]: { seat: 0 },
      guest: { seat: 2 },
    });
    mocks.setAt(`rooms/${roomId}/state`, {
      seq: 18,
      turn: 's0',
      phase: 'finished',
      winner: 's0',
      tokens: { s0: [57, 57, 57, 57], s2: [0, 0, 0, 0] },
    });

    await playAgain(roomId);

    expect(mocks.getAt(`rooms/${roomId}/meta/status`)).toBe('playing');
    expect(mocks.getAt(`rooms/${roomId}/state`)).toMatchObject({
      seq: 0,
      turn: 's0',
      phase: 'roll',
      winner: null,
      tokens: { s0: [0, 0, 0, 0], s2: [0, 0, 0, 0] },
    });
    expect(mocks.getAt(`rooms/${roomId}/seats`)).toEqual({
      [mocks.user.uid]: { seat: 0 },
      guest: { seat: 2 },
    });
  });

  it('rejects replay requests from non-hosts or rooms that are not finished', async () => {
    const roomId = seedRoom();
    mocks.setAt(`rooms/${roomId}/players`, {
      s0: { uid: mocks.user.uid, name: 'Host' },
      s1: { uid: 'guest', name: 'Guest' },
    });
    mocks.setAt(`rooms/${roomId}/state`, { winner: 's0', seq: 2 });
    mocks.user.uid = 'guest';
    await expect(playAgain(roomId)).rejects.toThrow('NOT_HOST');

    mocks.user.uid = 'host-uid';
    await expect(playAgain(roomId)).rejects.toThrow('ROOM_NOT_FINISHED');
  });

  it('cleans this host’s finished chat data and rooms older than 24 hours on creation', async () => {
    const now = 2_000_000_000_000;
    vi.spyOn(Date, 'now').mockReturnValue(now);
    seedRoom('ABCD23', { createdAt: now - 25 * 60 * 60 * 1000 });
    mocks.setAt('rooms/ABCD23/players', {});
    mocks.setAt('rooms/ABCD23/seats', {});
    seedRoom('ABCD24', { createdAt: now - 60 * 60 * 1000, status: 'finished' });
    seedRoom('ABCD25', { createdAt: now - 60 * 60 * 1000, status: 'playing' });
    seedRoom('ABCD26', { hostUid: 'other-host', createdAt: now - 30 * 60 * 60 * 1000 });
    for (const roomId of ['ABCD23', 'ABCD24', 'ABCD25', 'ABCD26']) {
      mocks.setAt(`chats/${roomId}/all`, { message: { text: 'old' } });
      mocks.setAt(`signals/${roomId}/uid-a`, { offer: { type: 'offer' } });
    }

    await createRoom({ name: 'Host', seatCount: 4, mode: 'ffa' });

    expect(mocks.getAt('rooms/ABCD23')).toBeUndefined();
    expect(mocks.getAt('chats/ABCD23')).toBeUndefined();
    expect(mocks.getAt('signals/ABCD23')).toBeUndefined();
    expect(mocks.getAt('chats/ABCD24')).toBeUndefined();
    expect(mocks.getAt('signals/ABCD24')).toBeUndefined();
    expect(mocks.getAt('rooms/ABCD25')).toBeDefined();
    expect(mocks.getAt('chats/ABCD25')).toBeDefined();
    expect(mocks.getAt('rooms/ABCD26')).toBeDefined();
  });

  it('deletes finished chat and signalling data only for its host', async () => {
    const roomId = seedRoom('ABC237', { status: 'finished' });
    mocks.setAt(`chats/${roomId}`, { all: { message: { text: 'hi' } } });
    mocks.setAt(`signals/${roomId}`, { uid: { offer: { type: 'offer' } } });

    await expect(cleanupFinishedRoom(roomId)).resolves.toBeUndefined();
    expect(mocks.getAt(`chats/${roomId}`)).toBeUndefined();
    expect(mocks.getAt(`signals/${roomId}`)).toBeUndefined();

    mocks.user.uid = 'guest';
    await expect(cleanupFinishedRoom(roomId)).rejects.toThrow('NOT_HOST');
  });
});
