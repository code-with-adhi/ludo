/**
 * @param {number} seatCount
 * @returns {number[]}
 */
export function validTeamSizes(seatCount) {
  if (seatCount % 2 !== 0) return [];
  return [...new Set([2, seatCount / 2])];
}

/**
 * @param {number} seatCount
 * @param {number} teamSize
 * @returns {number}
 */
export function teamCount(seatCount, teamSize) {
  return seatCount / teamSize;
}

/**
 * @param {number} seat
 * @param {number} seatCount
 * @param {number} teamSize
 * @returns {number}
 */
export function teamOf(seat, seatCount, teamSize) {
  return seat % teamCount(seatCount, teamSize);
}

/**
 * @param {number} seat
 * @param {number} seatCount
 * @param {number} teamSize
 * @returns {number[]}
 */
export function teammates(seat, seatCount, teamSize) {
  const team = teamOf(seat, seatCount, teamSize);
  return Array.from({ length: seatCount }, (_, index) => index)
    .filter((index) => index !== seat && teamOf(index, seatCount, teamSize) === team);
}
