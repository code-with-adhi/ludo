import { afterEach, describe, expect, it, vi } from 'vitest';
import { sendMessage, subscribe } from './chatService.js';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  push: vi.fn(),
  set: vi.fn(),
  query: vi.fn(),
  limitToLast: vi.fn(),
  onChildAdded: vi.fn(),
  onChildRemoved: vi.fn(),
  serverTimestamp: vi.fn(),
  ensureSignedIn: vi.fn(),
  unsubscribeAdded: vi.fn(),
  unsubscribeRemoved: vi.fn(),
  listeners: {},
}));

vi.mock('firebase/database', () => ({
  get: mocks.get,
  limitToLast: mocks.limitToLast,
  onChildAdded: mocks.onChildAdded,
  onChildRemoved: mocks.onChildRemoved,
  push: mocks.push,
  query: mocks.query,
  ref: vi.fn((_database, path) => ({ path })),
  serverTimestamp: mocks.serverTimestamp,
  set: mocks.set,
}));
vi.mock('../firebase.js', () => ({
  db: {},
  ensureSignedIn: mocks.ensureSignedIn,
}));

afterEach(() => {
  vi.clearAllMocks();
  mocks.listeners = {};
});

describe('chatService', () => {
  it('stores a trimmed, authenticated message under its channel path', async () => {
    mocks.ensureSignedIn.mockResolvedValue({ uid: 'user-1' });
    mocks.get.mockImplementation(async ({ path }) => ({
      val: () => (path.endsWith('/seats/user-1')
        ? { seat: 0, team: 1 }
        : { uid: 'user-1', name: 'Player' }),
    }));
    mocks.serverTimestamp.mockReturnValue('server-time');
    mocks.push.mockReturnValue({ path: 'chats/ABC234/team/1/message-1', key: 'message-1' });
    mocks.set.mockResolvedValue(undefined);

    await expect(sendMessage('ABC234', 'team', 1, { type: 'text', text: '  hello  ' }, 0))
      .resolves.toBe('message-1');

    expect(mocks.push).toHaveBeenCalledWith({ path: 'chats/ABC234/team/1' });
    expect(mocks.set).toHaveBeenCalledWith(
      { path: 'chats/ABC234/team/1/message-1', key: 'message-1' },
      {
        uid: 'user-1',
        seat: 's0',
        name: 'Player',
        type: 'text',
        text: 'hello',
        ts: 'server-time',
      },
    );
  });

  it('stores a targeted gift only in the all channel and requires an occupied opponent seat', async () => {
    mocks.ensureSignedIn.mockResolvedValue({ uid: 'user-1' });
    mocks.get.mockImplementation(async ({ path }) => ({
      val: () => {
        if (path.endsWith('/seats/user-1')) return { seat: 0 };
        if (path.endsWith('/players/s0')) return { uid: 'user-1', name: 'Sender' };
        return { uid: 'user-2', name: 'Opponent' };
      },
    }));
    mocks.serverTimestamp.mockReturnValue('server-time');
    mocks.push.mockReturnValue({ path: 'chats/ABC234/all/message-2', key: 'message-2' });
    mocks.set.mockResolvedValue(undefined);

    await expect(sendMessage(
      'ABC234',
      'all',
      null,
      { type: 'emote', text: '🍅', targetSeat: 's1' },
      0,
    )).resolves.toBe('message-2');

    expect(mocks.set).toHaveBeenCalledWith(
      { path: 'chats/ABC234/all/message-2', key: 'message-2' },
      expect.objectContaining({ type: 'emote', text: '🍅', targetSeat: 's1' }),
    );
  });

  it('rejects empty or overlong messages before writing', async () => {
    await expect(sendMessage('ABC234', 'all', null, { type: 'text', text: '  ' }, 0))
      .rejects.toThrow('EMPTY_MESSAGE');
    await expect(sendMessage('ABC234', 'all', null, { type: 'text', text: 'x'.repeat(301) }, 0))
      .rejects.toThrow('MESSAGE_TOO_LONG');
    await expect(sendMessage('ABC234', 'all', null, { type: 'emote', text: '🍅', targetSeat: 's0' }, 0))
      .rejects.toThrow('INVALID_GIFT_TARGET');
    expect(mocks.push).not.toHaveBeenCalled();
  });

  it('loads the last 50 messages and maintains them through child events', async () => {
    mocks.get.mockResolvedValue({
      forEach: (visit) => visit({
        key: 'first',
        val: () => ({ uid: 'user-1', seat: 's0', name: 'Player', type: 'text', text: 'hello', ts: 1 }),
      }),
    });
    mocks.query.mockImplementation((reference, constraint) => ({ ...reference, constraint }));
    mocks.limitToLast.mockReturnValue('last-50');
    mocks.onChildAdded.mockImplementation((_query, onAdded) => {
      mocks.listeners.added = onAdded;
      return mocks.unsubscribeAdded;
    });
    mocks.onChildRemoved.mockImplementation((_query, onRemoved) => {
      mocks.listeners.removed = onRemoved;
      return mocks.unsubscribeRemoved;
    });
    const receive = vi.fn();

    const unsubscribe = subscribe('ABC234', 'all', null, receive);
    await vi.waitFor(() => expect(mocks.listeners.added).toBeTypeOf('function'));

    expect(mocks.limitToLast).toHaveBeenCalledWith(50);
    expect(receive).toHaveBeenCalledWith(
      [{ id: 'first', uid: 'user-1', seat: 's0', name: 'Player', type: 'text', text: 'hello', ts: 1 }],
      { type: 'initial' },
    );

    mocks.listeners.added({
      key: 'second',
      val: () => ({ uid: 'user-2', seat: 's1', name: 'Friend', type: 'emote', text: 'gg', ts: 2 }),
    });
    expect(receive).toHaveBeenLastCalledWith(
      expect.arrayContaining([expect.objectContaining({ id: 'second', text: 'gg' })]),
      expect.objectContaining({ type: 'added' }),
    );
    mocks.listeners.removed({ key: 'first' });
    expect(receive).toHaveBeenLastCalledWith(
      [expect.objectContaining({ id: 'second' })],
      { type: 'removed', id: 'first' },
    );

    unsubscribe();
    expect(mocks.unsubscribeAdded).toHaveBeenCalledOnce();
    expect(mocks.unsubscribeRemoved).toHaveBeenCalledOnce();
  });

  it('keeps messages that arrive while the initial history is loading', async () => {
    let resolveHistory;
    mocks.get.mockReturnValue(new Promise((resolve) => {
      resolveHistory = resolve;
    }));
    mocks.query.mockImplementation((reference, constraint) => ({ ...reference, constraint }));
    mocks.limitToLast.mockReturnValue('last-50');
    mocks.onChildAdded.mockImplementation((_query, onAdded) => {
      mocks.listeners.added = onAdded;
      return mocks.unsubscribeAdded;
    });
    mocks.onChildRemoved.mockImplementation((_query, onRemoved) => {
      mocks.listeners.removed = onRemoved;
      return mocks.unsubscribeRemoved;
    });
    const receive = vi.fn();
    subscribe('ABC234', 'all', null, receive);

    mocks.listeners.added({
      key: 'arrived-during-load',
      val: () => ({ uid: 'user-2', seat: 's1', name: 'Friend', type: 'text', text: 'new', ts: 2 }),
    });
    resolveHistory({
      forEach: (visit) => visit({
        key: 'first',
        val: () => ({ uid: 'user-1', seat: 's0', name: 'Player', type: 'text', text: 'hello', ts: 1 }),
      }),
    });

    await vi.waitFor(() => expect(receive).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ id: 'first' }),
        expect.objectContaining({ id: 'arrived-during-load' }),
      ]),
      { type: 'initial' },
    ));
  });
});
