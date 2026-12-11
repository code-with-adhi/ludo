import {
  equalTo,
  get,
  orderByChild,
  ref,
  runTransaction,
  serverTimestamp,
  query,
  update,
} from 'firebase/database';
import { DEFAULT_RULES, MAX_SEATS, MIN_SEATS } from '../game/constants.js';
import { teamOf, validTeamSizes } from '../game/teams.js';
import { seatIndex, seatKey } from '../game/track.js';
import { db, ensureSignedIn } from '../firebase.js';

const ROOM_ID_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_ID_LENGTH = 6;
const ROOM_RETENTION_MS = 24 * 60 * 60 * 1000;

function requireDatabase() {
  if (!db) {
    throw new Error('Firebase is not configured. Add settings from .env.example to .env.local.');
  }
}

function validateRoomId(roomId) {
  if (typeof roomId !== 'string' || !/^[A-HJ-NP-Z2-9]{6}$/.test(roomId)) {
    throw new Error('INVALID_ROOM_ID');
  }
}

function cleanName(name) {
  const cleaned = typeof name === 'string' ? name.trim() : '';
  if (!cleaned || cleaned.length > 20) throw new Error('INVALID_PLAYER_NAME');
  return cleaned;
}

function roomPath(roomId) {
  validateRoomId(roomId);
  return `rooms/${roomId}`;
}

function seatedPlayers(room) {
  return Object.entries(room.players ?? {})
    .filter(([key, player]) => seatIndex(key) !== null
      && seatIndex(key) < room.meta.seatCount
      && player?.uid)
    .map(([key]) => key)
    .sort((first, second) => seatIndex(first) - seatIndex(second));
}

function initialGameState(seated) {
  if (!seated.length) throw new Error('NOT_ENOUGH_PLAYERS');
  return {
    seq: 0,
    turn: seated[0],
    phase: 'roll',
    sixesInRow: 0,
    tokens: Object.fromEntries(seated.map((seat) => [seat, [0, 0, 0, 0]])),
    winner: null,
    lastActionAt: serverTimestamp(),
  };
}

async function cleanupUserRooms(uid) {
  const roomsQuery = query(
    ref(db, 'rooms'),
    orderByChild('meta/hostUid'),
    equalTo(uid),
  );
  const snapshot = await get(roomsQuery);
  const rooms = snapshot.val() ?? {};
  const cutoff = Date.now() - ROOM_RETENTION_MS;
  const updates = {};

  for (const [roomId, room] of Object.entries(rooms)) {
    if (!/^[A-HJ-NP-Z2-9]{6}$/.test(roomId) || room?.meta?.hostUid !== uid) continue;
    const createdAt = room.meta.createdAt;
    const expired = Number.isFinite(createdAt) && createdAt < cutoff;
    if (room.meta.status === 'finished' || expired) {
      updates[`chats/${roomId}`] = null;
      updates[`signals/${roomId}`] = null;
    }
    if (expired) updates[`rooms/${roomId}`] = null;
  }

  if (Object.keys(updates).length) await update(ref(db), updates);
}

/**
 * Generate a six-character room code using unbiased cryptographic sampling.
 * @returns {string}
 */
export function generateRoomId() {
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi?.getRandomValues) throw new Error('Secure randomness is unavailable.');

  const cutoff = Math.floor(256 / ROOM_ID_ALPHABET.length) * ROOM_ID_ALPHABET.length;
  let id = '';
  const bytes = new Uint8Array(16);
  while (id.length < ROOM_ID_LENGTH) {
    cryptoApi.getRandomValues(bytes);
    for (const byte of bytes) {
      if (byte >= cutoff) continue;
      id += ROOM_ID_ALPHABET[byte % ROOM_ID_ALPHABET.length];
      if (id.length === ROOM_ID_LENGTH) break;
    }
  }
  return id;
}

function validateRoomOptions({ seatCount, mode, teamSize }) {
  if (!Number.isInteger(seatCount) || seatCount < MIN_SEATS || seatCount > MAX_SEATS) {
    throw new Error('INVALID_SEAT_COUNT');
  }
  if (mode !== 'ffa' && mode !== 'teams') throw new Error('INVALID_GAME_MODE');
  const options = validTeamSizes(seatCount);
  const resolvedTeamSize = mode === 'teams'
    ? teamSize ?? options[0]
    : options.includes(teamSize) ? teamSize : 2;
  if (mode === 'teams' && !options.includes(resolvedTeamSize)) {
    throw new Error('INVALID_TEAM_SIZE');
  }
  return resolvedTeamSize;
}

/**
 * Create a waiting room and claim its first seat for the signed-in user.
 * @param {{ name: string, seatCount: number, mode: 'ffa' | 'teams', teamSize?: number }} options
 * @returns {Promise<string>}
 */
export async function createRoom({ name, seatCount, mode, teamSize }) {
  requireDatabase();
  const playerName = cleanName(name);
  const resolvedTeamSize = validateRoomOptions({ seatCount, mode, teamSize });
  const user = await ensureSignedIn();
  await cleanupUserRooms(user.uid);

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const roomId = generateRoomId();
    const metaRef = ref(db, `${roomPath(roomId)}/meta`);
    const result = await runTransaction(metaRef, (current) => {
      if (current !== null) return undefined;
      return {
        hostUid: user.uid,
        createdAt: serverTimestamp(),
        status: 'waiting',
        seatCount,
        mode,
        teamSize: resolvedTeamSize,
        rules: { ...DEFAULT_RULES },
      };
    }, { applyLocally: false });

    if (!result.committed) continue;
    await claimSeat(roomId, 0, playerName);
    return roomId;
  }

  throw new Error('ROOM_ID_COLLISION');
}

/**
 * Claim a seat and update the player's seat mapping atomically.
 * @param {string} roomId
 * @param {number} selectedSeat
 * @param {string} name
 * @returns {Promise<{ seat: number, team: number | null }>}
 */
export async function claimSeat(roomId, selectedSeat, name) {
  requireDatabase();
  const path = roomPath(roomId);
  const playerName = cleanName(name);
  if (!Number.isInteger(selectedSeat) || selectedSeat < 0 || selectedSeat >= MAX_SEATS) {
    throw new Error('INVALID_SEAT');
  }
  const user = await ensureSignedIn();
  const snapshot = await get(ref(db, path));
  const room = snapshot.val();
  if (!room?.meta) throw new Error('ROOM_NOT_FOUND');
  if (room.meta.status !== 'waiting') throw new Error('ROOM_NOT_WAITING');
  if (selectedSeat >= room.meta.seatCount) throw new Error('INVALID_SEAT');

  const selectedKey = seatKey(selectedSeat);
  const occupyingPlayer = room.players?.[selectedKey];
  if (occupyingPlayer && occupyingPlayer.uid !== user.uid) throw new Error('SEAT_TAKEN');

  const previousSeat = room.seats?.[user.uid]?.seat;
  const previousSeatKey = Number.isInteger(previousSeat)
    ? seatKey(previousSeat)
    : Object.entries(room.players ?? {}).find(([, player]) => player?.uid === user.uid)?.[0];
  const team = room.meta.mode === 'teams'
    ? teamOf(selectedSeat, room.meta.seatCount, room.meta.teamSize)
    : null;
  const playerRecord = {
    uid: user.uid,
    name: playerName,
    joinedAt: serverTimestamp(),
  };
  const updates = {
    [`${path}/players/${selectedKey}`]: playerRecord,
    [`${path}/seats/${user.uid}`]: {
      seat: selectedSeat,
      ...(team === null ? {} : { team }),
    },
  };
  if (previousSeatKey && previousSeatKey !== selectedKey) {
    updates[`${path}/players/${previousSeatKey}`] = null;
  }

  try {
    await update(ref(db), updates);
  } catch (error) {
    const latestSnapshot = await get(ref(db, `${path}/players/${selectedKey}`));
    const latestPlayer = latestSnapshot.val();
    if (latestPlayer && latestPlayer.uid !== user.uid) throw new Error('SEAT_TAKEN', { cause: error });
    throw error;
  }
  return { seat: selectedSeat, team };
}

/**
 * Resolve the signed-in user's existing seat for reconnects.
 * @param {string} roomId
 * @returns {Promise<{ uid: string, seat: number | null, team: number | null }>}
 */
export async function joinRoom(roomId) {
  requireDatabase();
  const path = roomPath(roomId);
  const user = await ensureSignedIn();
  const [metaSnapshot, seatSnapshot, playersSnapshot] = await Promise.all([
    get(ref(db, `${path}/meta`)),
    get(ref(db, `${path}/seats/${user.uid}`)),
    get(ref(db, `${path}/players`)),
  ]);
  if (!metaSnapshot.val()) throw new Error('ROOM_NOT_FOUND');
  const seat = seatSnapshot.val();
  const playerSeat = Object.entries(playersSnapshot.val() ?? {})
    .find(([, player]) => player?.uid === user.uid)?.[0];
  const recoveredSeat = Number.isInteger(seat?.seat)
    ? seat.seat
    : playerSeat ? seatIndex(playerSeat) : null;
  return {
    uid: user.uid,
    seat: recoveredSeat,
    team: recoveredSeat === null ? null : seat.team ?? null,
  };
}

/**
 * Leave the room and transfer host ownership to the earliest remaining player.
 * @param {string} roomId
 * @returns {Promise<void>}
 */
export async function leaveSeat(roomId) {
  requireDatabase();
  const path = roomPath(roomId);
  const user = await ensureSignedIn();
  const snapshot = await get(ref(db, path));
  const room = snapshot.val();
  if (!room?.meta) throw new Error('ROOM_NOT_FOUND');

  const seat = room.seats?.[user.uid];
  const playerSeat = Object.entries(room.players ?? {})
    .find(([, player]) => player?.uid === user.uid)?.[0];
  const seatNumber = Number.isInteger(seat?.seat)
    ? seat.seat
    : playerSeat ? seatIndex(playerSeat) : null;
  const playerEntries = Object.entries(room.players ?? {})
    .filter(([, player]) => player?.uid !== user.uid);
  if (!Number.isInteger(seatNumber)) return;

  const updates = {
    [`${path}/seats/${user.uid}`]: null,
    [`${path}/players/${seatKey(seatNumber)}`]: null,
  };
  if (room.meta.hostUid === user.uid) {
    const earliest = playerEntries
      .sort(([, first], [, second]) => (first.joinedAt ?? 0) - (second.joinedAt ?? 0))[0];
    updates[`${path}/meta/hostUid`] = earliest?.[1].uid ?? null;
  }
  await update(ref(db), updates);
}

/**
 * Start the room after validating its host and player requirements.
 * @param {string} roomId
 * @returns {Promise<void>}
 */
export async function startGame(roomId) {
  requireDatabase();
  const path = roomPath(roomId);
  const user = await ensureSignedIn();
  const snapshot = await get(ref(db, path));
  const room = snapshot.val();
  if (!room?.meta) throw new Error('ROOM_NOT_FOUND');
  if (room.meta.hostUid !== user.uid) throw new Error('NOT_HOST');
  if (room.meta.status !== 'waiting') throw new Error('ROOM_NOT_WAITING');
  if (
    !Number.isInteger(room.meta.seatCount)
    || room.meta.seatCount < MIN_SEATS
    || room.meta.seatCount > MAX_SEATS
    || (room.meta.mode !== 'ffa' && room.meta.mode !== 'teams')
  ) throw new Error('INVALID_ROOM_CONFIGURATION');
  if (
    room.meta.mode === 'teams'
    && !validTeamSizes(room.meta.seatCount).includes(room.meta.teamSize)
  ) throw new Error('INVALID_TEAM_CONFIGURATION');

  const seated = seatedPlayers(room);
  if (room.meta.mode === 'teams' && seated.length !== room.meta.seatCount) {
    throw new Error('ALL_SEATS_REQUIRED');
  }
  if (room.meta.mode === 'ffa' && seated.length < 2) throw new Error('NOT_ENOUGH_PLAYERS');
  if (!seated.length) throw new Error('NOT_ENOUGH_PLAYERS');

  const initialState = initialGameState(seated);

  const metaResult = await runTransaction(ref(db, `${path}/meta`), (meta) => {
    if (meta === null) return meta;
    if (meta.hostUid !== user.uid || meta.status !== 'waiting') return undefined;
    return { ...meta, status: 'playing' };
  }, { applyLocally: false });
  if (!metaResult.committed) throw new Error('GAME_START_FAILED');

  try {
    const stateResult = await runTransaction(ref(db, `${path}/state`), (current) => {
      if (current !== null) return undefined;
      return initialState;
    }, { applyLocally: false });
    if (!stateResult.committed) throw new Error('GAME_ALREADY_STARTED');
  } catch (error) {
    try {
      await runTransaction(ref(db, `${path}/meta`), (meta) => (
        meta?.hostUid === user.uid && meta.status === 'playing'
          ? { ...meta, status: 'waiting' }
          : undefined
      ), { applyLocally: false });
    } catch (rollbackError) {
      throw new Error(`Could not start the game or restore the lobby status: ${rollbackError.message}`, {
        cause: error,
      });
    }
    throw error;
  }
}

/**
 * Reset a finished game for the host while keeping all room seats intact.
 * @param {string} roomId
 * @returns {Promise<void>}
 */
export async function playAgain(roomId) {
  requireDatabase();
  const path = roomPath(roomId);
  const user = await ensureSignedIn();
  const snapshot = await get(ref(db, path));
  const room = snapshot.val();
  if (!room?.meta) throw new Error('ROOM_NOT_FOUND');
  if (room.meta.hostUid !== user.uid) throw new Error('NOT_HOST');
  if (room.meta.status !== 'finished') throw new Error('ROOM_NOT_FINISHED');
  if (
    !Number.isInteger(room.meta.seatCount)
    || room.meta.seatCount < MIN_SEATS
    || room.meta.seatCount > MAX_SEATS
    || (room.meta.mode !== 'ffa' && room.meta.mode !== 'teams')
  ) throw new Error('INVALID_ROOM_CONFIGURATION');
  if (room.meta.mode === 'teams' && !validTeamSizes(room.meta.seatCount).includes(room.meta.teamSize)) {
    throw new Error('INVALID_TEAM_CONFIGURATION');
  }

  const seated = seatedPlayers(room);
  if (room.meta.mode === 'teams' && seated.length !== room.meta.seatCount) {
    throw new Error('ALL_SEATS_REQUIRED');
  }
  if (room.meta.mode === 'ffa' && seated.length < 2) throw new Error('NOT_ENOUGH_PLAYERS');
  const state = initialGameState(seated);

  const metaResult = await runTransaction(ref(db, `${path}/meta`), (meta) => {
    if (meta === null) return meta;
    if (meta.hostUid !== user.uid || meta.status !== 'finished') return undefined;
    return { ...meta, status: 'playing' };
  }, { applyLocally: false });
  if (!metaResult.committed) throw new Error('GAME_REPLAY_FAILED');

  try {
    const stateResult = await runTransaction(ref(db, `${path}/state`), (current) => {
      if (current === null) return current;
      if (current.winner == null) return undefined;
      return state;
    }, { applyLocally: false });
    if (!stateResult.committed || !stateResult.snapshot.val()) {
      throw new Error('GAME_REPLAY_FAILED');
    }
  } catch (error) {
    try {
      await runTransaction(ref(db, `${path}/meta`), (meta) => (
        meta?.hostUid === user.uid && meta.status === 'playing'
          ? { ...meta, status: 'finished' }
          : undefined
      ), { applyLocally: false });
    } catch (rollbackError) {
      throw new Error(`Could not restart the game or restore its finished status: ${rollbackError.message}`, {
        cause: error,
      });
    }
    throw error;
  }
}

/**
 * Delete chat and signalling data after a finished-room grace period.
 * @param {string} roomId
 * @returns {Promise<void>}
 */
export async function cleanupFinishedRoom(roomId) {
  const path = roomPath(roomId);
  const user = await ensureSignedIn();
  const snapshot = await get(ref(db, `${path}/meta`));
  const meta = snapshot.val();
  if (!meta) throw new Error('ROOM_NOT_FOUND');
  if (meta.hostUid !== user.uid) throw new Error('NOT_HOST');
  if (meta.status !== 'finished') throw new Error('ROOM_NOT_FINISHED');
  await update(ref(db), {
    [`chats/${roomId}`]: null,
    [`signals/${roomId}`]: null,
  });
}
