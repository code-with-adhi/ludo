import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import useGame from './useGame.js';
import { finishedPos } from '../game/track.js';

const mocks = vi.hoisted(() => ({
  onValue: vi.fn(),
  rollDice: vi.fn(),
  moveToken: vi.fn(),
  finishRoomIfHost: vi.fn(),
  listener: null,
  unsubscribe: vi.fn(),
}));

vi.mock('firebase/database', () => ({
  onValue: mocks.onValue,
  ref: vi.fn((_database, path) => ({ path })),
}));
vi.mock('../firebase.js', () => ({ db: {} }));
vi.mock('../services/gameService.js', () => ({
  finishRoomIfHost: mocks.finishRoomIfHost,
  moveToken: mocks.moveToken,
  rollDice: mocks.rollDice,
}));

const ctx = {
  N: 4,
  mode: 'ffa',
  teamSize: 2,
  rules: { autoMoveSingleOption: false },
  seated: ['s0', 's1'],
};

function state(overrides = {}) {
  return {
    seq: 1,
    turn: 's0',
    phase: 'roll',
    dice: null,
    lastRoll: null,
    sixesInRow: 0,
    tokens: { s0: [0, 0, 0, 0], s1: [0, 0, 0, 0] },
    skips: {},
    winner: null,
    ...overrides,
  };
}

function GameStatus({ context = ctx }) {
  const game = useGame('ABC234', 0, context);
  return (
    <>
      <p>{`seq:${game.state?.seq ?? 'loading'} moves:${game.legalMoves.length}`}</p>
      <button type="button" disabled={!game.isMyTurn || game.pending} onClick={game.roll}>Roll</button>
      {game.error && <p role="alert">{game.error}</p>}
      {game.toasts.map((toast) => <p key={toast.id}>{toast.message}</p>)}
    </>
  );
}

function publish(next) {
  act(() => mocks.listener({ val: () => next }));
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
  mocks.listener = null;
});

describe('useGame', () => {
  it('subscribes only to game state, locks while pending, and cleans up', async () => {
    let finishRoll;
    mocks.onValue.mockImplementation((reference, onUpdate) => {
      expect(reference.path).toBe('rooms/ABC234/state');
      mocks.listener = onUpdate;
      return mocks.unsubscribe;
    });
    mocks.rollDice.mockImplementation(() => new Promise((resolve) => {
      finishRoll = resolve;
    }));

    const { unmount } = render(<GameStatus />);
    await waitFor(() => expect(mocks.listener).toBeTypeOf('function'));
    publish(state());
    fireEvent.click(screen.getByRole('button', { name: 'Roll' }));

    await waitFor(() => expect(screen.getByRole('button', { name: 'Roll' }).disabled).toBe(true));
    expect(mocks.rollDice).toHaveBeenCalledWith('ABC234', 's0', 1);
    await act(async () => finishRoll(null));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Roll' }).disabled).toBe(false));

    unmount();
    expect(mocks.unsubscribe).toHaveBeenCalledOnce();
  });

  it('diffs snapshots into local six and capture toasts', async () => {
    mocks.onValue.mockImplementation((_reference, onUpdate) => {
      mocks.listener = onUpdate;
      return mocks.unsubscribe;
    });
    render(<GameStatus />);
    await waitFor(() => expect(mocks.listener).toBeTypeOf('function'));
    publish(state({ tokens: { s0: [0, 0, 0, 0], s1: [5, 0, 0, 0] } }));
    publish(state({
      seq: 2,
      phase: 'move',
      dice: 6,
      lastRoll: { seat: 's0', value: 6 },
      sixesInRow: 1,
      tokens: { s0: [0, 0, 0, 0], s1: [5, 0, 0, 0] },
    }));
    expect(screen.getByText('Six! Roll again.')).toBeTruthy();

    publish(state({
      seq: 3,
      phase: 'roll',
      turn: 's0',
      lastRoll: { seat: 's0', value: 6 },
      sixesInRow: 1,
      tokens: { s0: [1, 0, 0, 0], s1: [0, 0, 0, 0] },
    }));
    expect(screen.getByText('1 token captured.')).toBeTruthy();
  });

  it('auto-moves exactly one legal token after 600 milliseconds', async () => {
    vi.useFakeTimers();
    mocks.onValue.mockImplementation((_reference, onUpdate) => {
      mocks.listener = onUpdate;
      return mocks.unsubscribe;
    });
    mocks.moveToken.mockResolvedValue(null);
    render(<GameStatus context={{ ...ctx, rules: { autoMoveSingleOption: true } }} />);
    await act(async () => Promise.resolve());
    publish(state({
      phase: 'move',
      dice: 1,
      tokens: { s0: [1, 0, 0, 0], s1: [0, 0, 0, 0] },
    }));
    await act(async () => {
      vi.advanceTimersByTime(599);
    });
    expect(mocks.moveToken).not.toHaveBeenCalled();
    await act(async () => {
      vi.advanceTimersByTime(1);
      await Promise.resolve();
    });
    expect(mocks.moveToken).toHaveBeenCalledWith('ABC234', 's0', { owner: 's0', index: 0 }, 1);
  });

  it('creates local home, timeout-skip, and team-win toasts from state diffs', async () => {
    mocks.finishRoomIfHost.mockResolvedValue(null);
    mocks.onValue.mockImplementation((_reference, onUpdate) => {
      mocks.listener = onUpdate;
      return mocks.unsubscribe;
    });
    render(<GameStatus context={{ ...ctx, mode: 'teams' }} />);
    await waitFor(() => expect(mocks.listener).toBeTypeOf('function'));
    publish(state({
      phase: 'move',
      dice: 1,
      tokens: { s0: [finishedPos(4) - 1, 0, 0, 0], s1: [0, 0, 0, 0] },
    }));
    publish(state({
      seq: 2,
      turn: 's1',
      phase: 'roll',
      dice: null,
      winner: 1,
      skips: { s1: 1 },
      tokens: { s0: [finishedPos(4), 0, 0, 0], s1: [0, 0, 0, 0] },
    }));

    expect(screen.getByText('Seat 1 got a token home.')).toBeTruthy();
    expect(screen.getByText('Seat 2 skipped.')).toBeTruthy();
    expect(screen.getByText('Team 2 wins!')).toBeTruthy();
  });
});
