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
      mocks.listeners.all([
        { id: 'old', seat: 's1', type: 'text', text: 'hello' },
        { id: 'old-emote', seat: 's1', type: 'emote', text: '🍅' },
      ], { type: 'initial' });
      mocks.listeners.team([], { type: 'initial' });
    });
    expect(result.current.messages.all).toHaveLength(1);
    expect(result.current.messages.all[0].text).toBe('hello');
    expect(result.current.unread).toEqual({ all: 0, team: 0 });
    expect(result.current.reactionEvents).toEqual([]);

    act(() => {
      mocks.listeners.team(
        [{ id: 'team-message', seat: 's1', type: 'emote', text: '🍅' }],
        { type: 'added', message: { id: 'team-message', seat: 's1', type: 'emote', text: '🍅' } },
      );
    });
    expect(result.current.unread.team).toBe(0);
    expect(result.current.messages.team).toEqual([]);
    expect(result.current.reactionEvents).toEqual([
      expect.objectContaining({ id: 'team:team-message', text: '🍅', channel: 'team' }),
    ]);

    act(() => {
      mocks.listeners.all(
        [
          { id: 'old', seat: 's1', type: 'text', text: 'hello' },
          { id: 'text-message', seat: 's2', type: 'text', text: 'Your turn!' },
          { id: 'team-message', seat: 's1', type: 'emote', text: '🍅' },
        ],
        {
          type: 'added',
          message: { id: 'text-message', seat: 's2', type: 'text', name: 'Nia', text: 'Your turn!' },
        },
      );
    });
    expect(result.current.messages.all.map((message) => message.type)).toEqual(['text', 'text']);
    expect(result.current.messageEvents).toEqual([
      expect.objectContaining({ id: 'all:text-message', seat: 's2', text: 'Your turn!' }),
    ]);
    expect(result.current.unread.all).toBe(1);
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
    await act(async () => {
      await result.current.send('emote', '🍅', { channel: 'all', targetSeat: 's1' });
    });
    expect(mocks.sendMessage).toHaveBeenLastCalledWith(
      'ABC234',
      'all',
      1,
      { type: 'emote', text: '🍅', targetSeat: 's1' },
      0,
    );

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
