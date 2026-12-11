import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import useTurnTimer from './useTurnTimer.js';

const mocks = vi.hoisted(() => ({
  serverNow: vi.fn(),
  skipTurn: vi.fn(),
}));

vi.mock('../services/presenceService.js', () => ({ serverNow: mocks.serverNow }));
vi.mock('../services/gameService.js', () => ({ skipTurn: mocks.skipTurn }));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe('useTurnTimer', () => {
  it('ticks every 250ms and claims an expired turn after a randomized delay', async () => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    let serverTime = 5000;
    mocks.serverNow.mockImplementation(() => serverTime);
    mocks.skipTurn.mockResolvedValue(null);

    const state = { seq: 12, lastActionAt: 5000, winner: null };
    const { result } = renderHook(() => useTurnTimer(state, { turnTimeoutMs: 1000 }, 'ABC234'));
    expect(result.current.secondsLeft).toBe(1);

    act(() => {
      serverTime = 5250;
      vi.advanceTimersByTime(250);
    });
    expect(result.current.secondsLeft).toBeCloseTo(0.75);

    act(() => {
      serverTime = 6000;
      vi.advanceTimersByTime(250);
    });
    expect(result.current.secondsLeft).toBe(0);
    expect(mocks.skipTurn).not.toHaveBeenCalled();

    await act(async () => {
      vi.advanceTimersByTime(749);
    });
    expect(mocks.skipTurn).not.toHaveBeenCalled();
    await act(async () => {
      vi.advanceTimersByTime(1);
    });
    expect(mocks.skipTurn).toHaveBeenCalledWith('ABC234', 12);
  });

  it('does not expire a finished game or state without a timestamp', () => {
    vi.useFakeTimers();
    mocks.serverNow.mockReturnValue(100000);
    const { result, rerender } = renderHook(
      ({ state }) => useTurnTimer(state, { turnTimeoutMs: 1000 }, 'ABC234'),
      { initialProps: { state: { seq: 1, lastActionAt: 1, winner: 's0' } } },
    );

    expect(result.current.secondsLeft).toBeNull();
    rerender({ state: { seq: 2, winner: null } });
    expect(result.current.secondsLeft).toBeNull();
  });
});
