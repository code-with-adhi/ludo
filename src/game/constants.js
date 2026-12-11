/** @type {string[]} */
export const PALETTE = ['red', 'green', 'yellow', 'blue', 'purple', 'orange', 'cyan', 'pink'];

export const MIN_SEATS = 4;
export const MAX_SEATS = 8;
export const ARM = 13;
export const HOME_LEN = 5;

/**
 * @typedef {object} GameRules
 * @property {boolean} extraTurnOnSix
 * @property {boolean} extraTurnOnCapture
 * @property {boolean} extraTurnOnHome
 * @property {boolean} threeSixesForfeit
 * @property {boolean} autoMoveSingleOption
 * @property {boolean} partnerRolls
 * @property {number} turnTimeoutMs
 */

/** @type {GameRules} */
export const DEFAULT_RULES = {
  extraTurnOnSix: true,
  extraTurnOnCapture: true,
  extraTurnOnHome: true,
  threeSixesForfeit: true,
  autoMoveSingleOption: true,
  partnerRolls: true,
  turnTimeoutMs: 30000,
};
