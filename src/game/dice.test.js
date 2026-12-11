import { describe, expect, it, vi } from 'vitest';
import { rollDie } from './dice.js';

describe('rollDie', () => {
  it('returns values from one to six over repeated rolls', () => {
    for (let attempt = 0; attempt < 10000; attempt += 1) {
      const value = rollDie();
      expect(value).toBeGreaterThanOrEqual(1);
      expect(value).toBeLessThanOrEqual(6);
    }
  });

  it('rejects values outside the evenly divisible range', () => {
    const getRandomValues = vi.spyOn(globalThis.crypto, 'getRandomValues');
    getRandomValues
      .mockImplementationOnce((buffer) => {
        buffer[0] = 0xffffffff;
        return buffer;
      })
      .mockImplementationOnce((buffer) => {
        buffer[0] = 5;
        return buffer;
      });

    expect(rollDie()).toBe(6);
    expect(getRandomValues).toHaveBeenCalledTimes(2);
  });
});
