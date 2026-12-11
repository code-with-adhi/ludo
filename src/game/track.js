import { ARM, HOME_LEN, MAX_SEATS } from './constants.js';

/**
 * @param {number} index
 * @returns {string}
 */
export function seatKey(index) {
  return `s${index}`;
}

/**
 * @param {string} key
 * @returns {number | null}
 */
export function seatIndex(key) {
  const match = typeof key === 'string' ? /^s(\d+)$/.exec(key) : null;
  if (!match) return null;

  const index = Number(match[1]);
  return index < MAX_SEATS ? index : null;
}

/**
 * @param {number} seatCount
 * @returns {number}
 */
export function trackLength(seatCount) {
  return ARM * seatCount;
}

/**
 * @param {number} seatCount
 * @returns {number}
 */
export function homeStart(seatCount) {
  return trackLength(seatCount);
}

/**
 * @param {number} seatCount
 * @returns {number}
 */
export function finishedPos(seatCount) {
  return homeStart(seatCount) + HOME_LEN;
}

/**
 * @param {number} seat
 * @returns {number}
 */
export function startAbs(seat) {
  return ARM * seat;
}

/**
 * @param {number} seatCount
 * @param {number} seat
 * @param {number} relativePosition
 * @returns {number | null}
 */
export function toAbsolute(seatCount, seat, relativePosition) {
  const length = trackLength(seatCount);
  if (relativePosition < 1 || relativePosition >= length) return null;
  return (ARM * seat + relativePosition - 1) % length;
}

/**
 * @param {number} absolutePosition
 * @returns {boolean}
 */
export function isSafeAbsolute(absolutePosition) {
  return absolutePosition % ARM === 0 || absolutePosition % ARM === 8;
}
