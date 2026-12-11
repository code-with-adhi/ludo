import { describe, expect, it } from 'vitest';
import { ARM, DEFAULT_RULES, HOME_LEN, MAX_SEATS, MIN_SEATS, PALETTE } from './constants.js';

describe('game constants', () => {
  it('defines the supported seats, palette, track arm, home lane, and default rules', () => {
    expect(PALETTE).toEqual(['red', 'green', 'yellow', 'blue', 'purple', 'orange', 'cyan', 'pink']);
    expect([MIN_SEATS, MAX_SEATS, ARM, HOME_LEN]).toEqual([4, 8, 13, 5]);
    expect(DEFAULT_RULES).toEqual({
      extraTurnOnSix: true,
      extraTurnOnCapture: true,
      extraTurnOnHome: true,
      threeSixesForfeit: true,
      autoMoveSingleOption: true,
      partnerRolls: true,
      turnTimeoutMs: 30000,
    });
  });
});
