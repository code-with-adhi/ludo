import {
  get,
  ref,
  runTransaction,
  serverTimestamp,
  update,
} from 'firebase/database';
import { DEFAULT_RULES, MAX_SEATS, MIN_SEATS } from '../game/constants.js';
import { reduceMove, reduceRoll, reduceSkip } from '../game/turnEngine.js';
import { rollDie } from '../game/dice.js';
import { seatIndex, seatKey } from '../game/track.js';
import { validTeamSizes } from '../game/teams.js';
import { db, ensureSignedIn } from '../firebase.js';

function roomPath(roomId) {
  if (typeof roomId !== 'string' || !/^[A-HJ-NP-Z2-9]{6}$/.test(roomId)) {
    throw new Error('INVALID_ROOM_ID');
  }
  if (!db) {
    throw new Error('Firebase is not configured. Add settings from .env.example to .env.local.');
  }
  return `rooms/${roomId}`;
}

/**
 * Build game rules context from the room metadata and seated players.
 * @param {object} meta
 * @param {object} players
 * @returns {{ N: number, mode: 'ffa' | 'teams', teamSize: number, rules: object, seated: string[] }}
 */
export function buildGameContext(meta, players) {
  if (
    !Number.isInteger(meta?.seatCount)
    || meta.seatCount < MIN_SEATS
    || meta.seatCount > MAX_SEATS
    || (meta.mode !== 'ffa' && meta.mode !== 'teams')
  ) throw new Error('INVALID_ROOM_CONFIGURATION');
  if (meta.mode === 'teams' && !validTeamSizes(meta.seatCount).includes(meta.teamSize)) {
    throw new Error('INVALID_ROOM_CONFIGURATION');
  }

  const N = meta.seatCount;
  const seated = Object.entries(players ?? {})
    .filter(([seat, player]) => seatIndex(seat) !== null
      && seatIndex(seat) < N
      && Boolean(player?.uid))
    .map(([seat]) => seat)
    .sort((a, b) => seatIndex(a) - seatIndex(b));

  return {
    N,
    mode: meta.mode,
    teamSize: meta.teamSize,
    rules: { ...DEFAULT_RULES, ...(meta.rules ?? {}) },
    seated,
  };
}

async function loadGameContext(roomId) {
  const path = roomPath(roomId);
  const user = await ensureSignedIn();
  const [metaSnapshot, playersSnapshot, seatSnapshot] = await Promise.all([
    get(ref(db, `${path}/meta`)),
    get(ref(db, `${path}/players`)),
    get(ref(db, `${path}/seats/${user.uid}`)),
  ]);
  const meta = metaSnapshot.val();
  if (!meta) throw new Error('ROOM_NOT_FOUND');
  if (meta.status !== 'playing') throw new Error('ROOM_NOT_PLAYING');
  const seat = seatSnapshot.val();
  if (!seat || !Number.isInteger(seat.seat)) throw new Error('NOT_SEATED');
  return {
    path,
    user,
    seat,
    ctx: buildGameContext(meta, playersSnapshot.val() ?? {}),
  };
}

function toSeatKey(mySeat) {
  const index = typeof mySeat === 'number' ? mySeat : seatIndex(mySeat);
  if (!Number.isInteger(index) || index < 0 || index > 7) throw new Error('INVALID_SEAT');
  return seatKey(index);
}

async function setFinishedIfHost(roomId, user) {
  const path = roomPath(roomId);
  const metaSnapshot = await get(ref(db, `${path}/meta`));
  const meta = metaSnapshot.val();
  if (!meta || meta.hostUid !== user.uid || meta.status === 'finished') return;

  await update(ref(db, `${path}/meta`), { status: 'finished' });
}

/**
 * Update game state through the rules reducer and an RTDB transaction.
 * @param {string} roomId
 * @param {number} expectedSeq
 * @param {(state: object, ctx: object) => object | null} reducer
 * @returns {Promise<{ state: object, previousState: object } | null>}
 */
async function transactGameState(roomId, expectedSeq, reducer, expectedSeat = null) {
  if (!Number.isInteger(expectedSeq) || expectedSeq < 0) throw new Error('INVALID_SEQUENCE');
  const { path, user, seat, ctx } = await loadGameContext(roomId);
  if (!ctx.seated.includes(seatKey(seat.seat))) throw new Error('NOT_SEATED');
  if (expectedSeat !== null && seat.seat !== seatIndex(expectedSeat)) {
    throw new Error('NOT_YOUR_SEAT');
  }

  let previousState = null;
  const result = await runTransaction(ref(db, `${path}/state`), (current) => {
    if (current === null) return current;
    if (current.seq !== expectedSeq) return undefined;
    const next = reducer(current, ctx);
    if (next === null) return undefined;
    previousState = structuredClone(current);
    return {
      ...next,
      seq: current.seq + 1,
      lastActionAt: serverTimestamp(),
    };
  }, { applyLocally: false });

  if (!result.committed) return null;
  const state = result.snapshot.val();
  if (state?.winner != null) await setFinishedIfHost(roomId, user);
  return { state, previousState };
}

/**
 * Roll once for the expected state sequence.
 * @param {string} roomId
 * @param {string | number} mySeat
 * @param {number} expectedSeq
 * @returns {Promise<{ state: object, previousState: object } | null>}
 */
export function rollDice(roomId, mySeat, expectedSeq) {
  const seat = toSeatKey(mySeat);
  const dieValue = rollDie();
  return transactGameState(roomId, expectedSeq, (state, ctx) => (
    state.turn === seat ? reduceRoll(state, ctx, seat, dieValue) : null
  ), seat);
}

/**
 * Apply the selected legal token move for the expected state sequence.
 * @param {string} roomId
 * @param {string | number} mySeat
 * @param {{ owner: string, index: number }} pick
 * @param {number} expectedSeq
 * @returns {Promise<{ state: object, previousState: object } | null>}
 */
export function moveToken(roomId, mySeat, pick, expectedSeq) {
  const seat = toSeatKey(mySeat);
  return transactGameState(roomId, expectedSeq, (state, ctx) => (
    state.turn === seat ? reduceMove(state, ctx, seat, pick) : null
  ), seat);
}

/**
 * Skip the active turn, usually after a timeout.
 * @param {string} roomId
 * @param {number} expectedSeq
 * @returns {Promise<{ state: object, previousState: object } | null>}
 */
export function skipTurn(roomId, expectedSeq) {
  return transactGameState(roomId, expectedSeq, (state, ctx) => reduceSkip(state, ctx));
}

/**
 * Mark a winning room finished when called by its host.
 * @param {string} roomId
 * @returns {Promise<void>}
 */
export async function finishRoomIfHost(roomId) {
  roomPath(roomId);
  const user = await ensureSignedIn();
  await setFinishedIfHost(roomId, user);
}
