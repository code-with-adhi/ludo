import { describe, expect, it } from 'vitest';
import {
  finishedPos,
  homeStart,
  isSafeAbsolute,
  seatIndex,
  seatKey,
  startAbs,
  toAbsolute,
  trackLength,
} from './track.js';

describe('track coordinates', () => {
  it('maps seats and derives track and finish positions for 4 and 8 seats', () => {
    expect(seatKey(3)).toBe('s3');
    expect(seatIndex('s3')).toBe(3);
    expect(seatIndex('s8')).toBeNull();
    expect(trackLength(4)).toBe(52);
    expect(trackLength(8)).toBe(104);
    expect(homeStart(8)).toBe(104);
    expect(finishedPos(8)).toBe(109);
    expect(startAbs(7)).toBe(91);
  });

  it('converts only main-track relative positions to absolute positions', () => {
    expect(toAbsolute(4, 0, 1)).toBe(0);
    expect(toAbsolute(4, 3, 14)).toBe(0);
    expect(toAbsolute(8, 7, 1)).toBe(91);
    expect(toAbsolute(8, 7, 14)).toBe(0);
    expect(toAbsolute(6, 0, 77)).toBe(76);
    expect(toAbsolute(6, 0, 78)).toBeNull();
    expect(toAbsolute(4, 0, 0)).toBeNull();
  });

  it('identifies start and star squares as safe', () => {
    expect(isSafeAbsolute(0)).toBe(true);
    expect(isSafeAbsolute(8)).toBe(true);
    expect(isSafeAbsolute(1)).toBe(false);
  });
});
