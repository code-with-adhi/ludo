import { DEFAULT_RULES } from './constants.js';
import { applyMove, legalMoves, nextTurn, normalizeState } from './rules.js';
import { seatIndex, seatKey } from './track.js';

/**
 * @param {object} state
 * @param {object} ctx
 * @param {string} seat
 * @param {number} dieValue
 * @returns {object | null}
 */
export function reduceRoll(state, ctx, seat, dieValue) {
  if (
    state?.phase !== 'roll'
    || state.turn !== seat
    || !ctx.seated.includes(seat)
    || state.winner != null
    || !Number.isInteger(dieValue)
    || dieValue < 1
    || dieValue > 6
  ) return null;

  const nextState = normalizeState(state, ctx);
  const sixesInRow = dieValue === 6 ? nextState.sixesInRow + 1 : 0;
  const rules = { ...DEFAULT_RULES, ...ctx.rules };
  nextState.lastRoll = { seat, value: dieValue };

  if (rules.threeSixesForfeit && sixesInRow >= 3) {
    nextState.sixesInRow = 0;
    nextState.turn = nextTurn(nextState, ctx, seat);
    nextState.phase = 'roll';
    nextState.dice = null;
    return nextState;
  }

  nextState.sixesInRow = sixesInRow;
  if (legalMoves(nextState, ctx, seat, dieValue).length === 0) {
    nextState.turn = nextTurn(nextState, ctx, seat);
    nextState.phase = 'roll';
    nextState.dice = null;
    return nextState;
  }

  nextState.phase = 'move';
  nextState.dice = dieValue;
  return nextState;
}

/**
 * @param {object} state
 * @param {object} ctx
 * @param {string} seat
 * @param {{ owner: string, index: number }} pick
 * @returns {object | null}
 */
export function reduceMove(state, ctx, seat, pick) {
  if (
    state?.phase !== 'move'
    || state.turn !== seat
    || !ctx.seated.includes(seat)
    || state.winner != null
    || !Number.isInteger(state.dice)
    || !legalMoves(state, ctx, seat, state.dice)
      .some((move) => move.owner === pick?.owner && move.index === pick?.index)
  ) return null;

  const result = applyMove(state, ctx, seat, pick, state.dice);
  const nextState = result.state;
  nextState.phase = 'roll';
  nextState.dice = null;

  if (result.winner !== null) {
    nextState.winner = result.winner;
    nextState.sixesInRow = 0;
  } else if (result.extraTurn) {
    nextState.turn = seat;
  } else {
    nextState.turn = nextTurn(nextState, ctx, seat);
    nextState.sixesInRow = 0;
  }
  return nextState;
}

/**
 * @param {object} state
 * @param {object} ctx
 * @returns {object | null}
 */
export function reduceSkip(state, ctx) {
  const seat = state?.turn;
  if (
    !ctx.seated.includes(seat)
    || (state.phase !== 'roll' && state.phase !== 'move')
    || state.winner != null
    || seatIndex(seat) === null
  ) return null;

  const nextState = normalizeState(state, ctx);
  nextState.skips[seat] = (nextState.skips[seat] ?? 0) + 1;
  nextState.turn = nextTurn(nextState, ctx, seat);
  nextState.phase = 'roll';
  nextState.dice = null;
  nextState.sixesInRow = 0;
  return nextState;
}
