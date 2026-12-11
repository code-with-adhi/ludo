import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import useChat from './useChat.js';

const mocks = vi.hoisted(() => ({
  sendMessage: vi.fn(),
  subscribe: vi.fn(),
  listeners: {},
  unsubscribers: [],
}));

vi.mock('../services/chatService.js', () => ({
  sendMessage: mocks.sendMessage,
  subscribe: mocks.subscribe,
}));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
  mocks.listeners = {};
  mocks.unsubscribers = [];
});

describe('useChat', () => {
  it('subscribes to both team channels, tracks unread messages, and rate-limits sends', async () => {
    vi.useFakeTimers();
    mocks.subscribe.mockImplementation((_roomId, channel, _team, onMessages) => {
      mocks.listeners[channel] = onMessages;
      const unsubscribe = vi.fn();
      mocks.unsubscribers.push(unsubscribe);
      return unsubscribe;
    });
    mocks.sendMessage.mockResolvedValue('new-id');

    const { result, unmount } = renderHook(() => useChat('ABC234', 0, 1, 'teams'));
    expect(mocks.subscribe).toHaveBeenCalledTimes(2);
    expect(mocks.subscribe).toHaveBeenCalledWith('ABC234', 'all', 1, expect.any(Function), expect.any(Function));
    expect(mocks.subscribe).toHaveBeenCalledWith('ABC234', 'team', 1, expect.any(Function), expect.any(Function));

    act(() => {
      mocks.listeners.all([{ id: 'old', seat: 's1', text: 'hello' }], { type: 'initial' });
      mocks.listeners.team([], { type: 'initial' });
    });
    expect(result.current.messages.all).toHaveLength(1);
    expect(result.current.unread).toEqual({ all: 0, team: 0 });

    act(() => {
      mocks.listeners.team(
        [{ id: 'team-message', seat: 's1', text: 'nice' }],
        { type: 'added', message: { id: 'team-message', seat: 's1', text: 'nice' } },
      );
    });
    expect(result.current.unread.team).toBe(1);
    act(() => {
      result.current.setActiveChannel('team');
      result.current.markRead('team');
    });
    expect(result.current.unread.team).toBe(0);

    await act(async () => {
      await result.current.send('text', 'hi team');
    });
    expect(mocks.sendMessage).toHaveBeenCalledWith(
      'ABC234',
      'team',
      1,
      { type: 'text', text: 'hi team' },
      0,
    );
    expect(result.current.cooldown).toBe(true);
    await act(async () => result.current.send('emote', 'gg'));
    expect(mocks.sendMessage).toHaveBeenCalledOnce();
    act(() => vi.advanceTimersByTime(1000));
    expect(result.current.cooldown).toBe(false);

    unmount();
    expect(mocks.unsubscribers).toHaveLength(2);
    mocks.unsubscribers.forEach((unsubscribe) => expect(unsubscribe).toHaveBeenCalledOnce());
  });

  it('subscribes only to all chat in FFA', () => {
    mocks.subscribe.mockReturnValue(vi.fn());
    const { result } = renderHook(() => useChat('ABC234', 0, null, 'ffa'));
    expect(mocks.subscribe).toHaveBeenCalledTimes(1);
    expect(mocks.subscribe).toHaveBeenCalledWith('ABC234', 'all', null, expect.any(Function), expect.any(Function));
    expect(result.current.activeChannel).toBe('all');
  });
});
