import { DEFAULT_RULES } from './constants.js';
import { finishedPos, isSafeAbsolute, seatIndex, seatKey, toAbsolute, trackLength } from './track.js';
import { teamOf, teammates } from './teams.js';

const TOKEN_COUNT = 4;

/**
 * @typedef {{ N: number, mode: 'ffa' | 'teams', teamSize: number, rules: object, seated: string[] }} GameContext
 * @typedef {{ owner: string, index: number }} TokenPick
 */

/**
 * @param {object | null | undefined} state
 * @param {GameContext} ctx
 * @returns {object}
 */
export function normalizeState(state, ctx) {
  const normalized = structuredClone(state ?? {});
  if (!normalized.tokens || typeof normalized.tokens !== 'object' || Array.isArray(normalized.tokens)) {
    normalized.tokens = {};
  }

  for (const seat of ctx.seated) {
    if (!Array.isArray(normalized.tokens[seat])) {
      normalized.tokens[seat] = Array(TOKEN_COUNT).fill(0);
    }
  }

  if (!Array.isArray(normalized.finished)) normalized.finished = [];
  if (!normalized.skips || typeof normalized.skips !== 'object' || Array.isArray(normalized.skips)) {
    normalized.skips = {};
  }
  normalized.sixesInRow ??= 0;
  return normalized;
}

/**
 * @param {object} state
 * @param {GameContext} ctx
 * @param {string} seat
 * @returns {boolean}
 */
export function isFinishedSeat(state, ctx, seat) {
  const tokens = state?.tokens?.[seat];
  return Array.isArray(tokens)
    && tokens.length === TOKEN_COUNT
    && tokens.every((position) => position === finishedPos(ctx.N));
}

/**
 * @param {object} state
 * @param {GameContext} ctx
 * @param {string} actor
 * @param {number} dice
 * @returns {TokenPick[]}
 */
export function legalMoves(state, ctx, actor, dice) {
  if (!Number.isInteger(dice) || dice < 1 || dice > 6 || !ctx.seated.includes(actor)) return [];

  const normalized = normalizeState(state, ctx);
  let candidates = [actor];
  const actorIndex = seatIndex(actor);
  const rules = { ...DEFAULT_RULES, ...ctx.rules };

  if (ctx.mode === 'teams' && rules.partnerRolls && isFinishedSeat(normalized, ctx, actor)) {
    candidates = teammates(actorIndex, ctx.N, ctx.teamSize)
      .map(seatKey)
      .filter((seat) => ctx.seated.includes(seat) && !isFinishedSeat(normalized, ctx, seat));
  }

  const finish = finishedPos(ctx.N);
  const moves = [];
  for (const owner of candidates) {
    const tokens = normalized.tokens[owner];
    for (let index = 0; index < TOKEN_COUNT; index += 1) {
      const position = tokens[index];
      if ((position === 0 && dice === 6) || (position > 0 && position + dice <= finish)) {
        moves.push({ owner, index });
      }
    }
  }
  return moves;
}

/**
 * @param {object} state
 * @param {GameContext} ctx
 * @param {string} actor
 * @param {TokenPick} pick
 * @param {number} dice
 * @returns {{ state: object, captured: { seat: string, index: number }[], reachedHome: boolean, extraTurn: boolean, winner: string | number | null }}
 */
export function applyMove(state, ctx, actor, pick, dice) {
  const possibleMoves = legalMoves(state, ctx, actor, dice);
  if (!possibleMoves.some((move) => move.owner === pick?.owner && move.index === pick?.index)) {
    throw new RangeError('Cannot apply an illegal token move.');
  }

  const nextState = normalizeState(state, ctx);
  const length = trackLength(ctx.N);
  const finish = finishedPos(ctx.N);
  const tokens = nextState.tokens[pick.owner];
  const previousPosition = tokens[pick.index];
  const nextPosition = previousPosition === 0 ? 1 : previousPosition + dice;
  tokens[pick.index] = nextPosition;

  const captured = [];
  if (nextPosition > 0 && nextPosition < length) {
    const absolute = toAbsolute(ctx.N, seatIndex(pick.owner), nextPosition);
    if (!isSafeAbsolute(absolute)) {
      const movingTeam = ctx.mode === 'teams'
        ? teamOf(seatIndex(pick.owner), ctx.N, ctx.teamSize)
        : null;

      for (const seat of ctx.seated) {
        if (seat === pick.owner) continue;
        const otherSeatIndex = seatIndex(seat);
        if (ctx.mode === 'teams' && teamOf(otherSeatIndex, ctx.N, ctx.teamSize) === movingTeam) continue;

        for (let index = 0; index < TOKEN_COUNT; index += 1) {
          const otherAbsolute = toAbsolute(ctx.N, otherSeatIndex, nextState.tokens[seat][index]);
          if (otherAbsolute === absolute) {
            nextState.tokens[seat][index] = 0;
            captured.push({ seat, index });
          }
        }
      }
    }
  }

  const reachedHome = nextPosition === finish;
  if (isFinishedSeat(nextState, ctx, pick.owner) && !nextState.finished.includes(pick.owner)) {
    nextState.finished.push(pick.owner);
  }

  const rules = { ...DEFAULT_RULES, ...ctx.rules };
  const extraTurn = (rules.extraTurnOnSix && dice === 6)
    || (rules.extraTurnOnCapture && captured.length > 0)
    || (rules.extraTurnOnHome && reachedHome);

  let winner = null;
  if (isFinishedSeat(nextState, ctx, pick.owner)) {
    if (ctx.mode === 'ffa') {
      winner = pick.owner;
    } else {
      const ownerIndex = seatIndex(pick.owner);
      const winningTeam = teamOf(ownerIndex, ctx.N, ctx.teamSize);
      const teamSeats = Array.from({ length: ctx.N }, (_, index) => index)
        .filter((index) => teamOf(index, ctx.N, ctx.teamSize) === winningTeam);
      if (teamSeats.every((index) => isFinishedSeat(nextState, ctx, seatKey(index)))) {
        winner = winningTeam;
      }
    }
  }

  return { state: nextState, captured, reachedHome, extraTurn, winner };
}

/**
 * @param {object} state
 * @param {GameContext} ctx
 * @param {string} current
 * @returns {string | null}
 */
export function nextTurn(state, ctx, current) {
  const currentIndex = seatIndex(current);
  if (currentIndex === null) return null;

  const normalized = normalizeState(state, ctx);
  const seated = new Set(ctx.seated);
  for (let offset = 1; offset <= ctx.N; offset += 1) {
    const candidate = seatKey((currentIndex + offset) % ctx.N);
    if (!seated.has(candidate) || normalized.skips[candidate] >= 3) continue;
    if (ctx.mode === 'ffa' && isFinishedSeat(normalized, ctx, candidate)) continue;
    return candidate;
  }
  return null;
}
