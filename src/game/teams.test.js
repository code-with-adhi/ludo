import { describe, expect, it } from 'vitest';
import { teamCount, teamOf, teammates, validTeamSizes } from './teams.js';

describe('team helpers', () => {
  it('returns unique team sizes only for even seat counts', () => {
    expect(validTeamSizes(4)).toEqual([2]);
    expect(validTeamSizes(5)).toEqual([]);
    expect(validTeamSizes(6)).toEqual([2, 3]);
    expect(validTeamSizes(8)).toEqual([2, 4]);
  });

  it('calculates team counts and alternates team assignments around the board', () => {
    expect(teamCount(4, 2)).toBe(2);
    expect(teamCount(6, 2)).toBe(3);
    expect(teamCount(8, 4)).toBe(2);
    expect(Array.from({ length: 4 }, (_, seat) => teamOf(seat, 4, 2))).toEqual([0, 1, 0, 1]);
    expect(Array.from({ length: 6 }, (_, seat) => teamOf(seat, 6, 2))).toEqual([0, 1, 2, 0, 1, 2]);
    expect(Array.from({ length: 8 }, (_, seat) => teamOf(seat, 8, 4))).toEqual([0, 1, 0, 1, 0, 1, 0, 1]);
  });

  it('returns the other seats assigned to the same team', () => {
    expect(teammates(0, 4, 2)).toEqual([2]);
    expect(teammates(1, 8, 4)).toEqual([3, 5, 7]);
  });
});
