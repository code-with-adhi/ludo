import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clearInbox,
  listenSignals,
  registerInboxCleanup,
  sendSignal,
} from './signaling.js';

const mocks = vi.hoisted(() => ({
  db: {},
  ensureSignedIn: vi.fn(),
  push: vi.fn(),
  set: vi.fn(),
  remove: vi.fn(),
  onDisconnect: vi.fn(),
  disconnectRemove: vi.fn(),
  onChildAdded: vi.fn(),
  onChildRemoved: vi.fn(),
  addedListeners: new Map(),
  removedListeners: new Map(),
  unsubscribers: [],
}));

vi.mock('firebase/database', () => ({
  onChildAdded: mocks.onChildAdded,
  onChildRemoved: mocks.onChildRemoved,
  onDisconnect: mocks.onDisconnect,
  push: mocks.push,
  ref: (_database, path) => ({ path }),
  remove: mocks.remove,
  set: mocks.set,
}));
vi.mock('../../firebase.js', () => ({
  db: mocks.db,
  ensureSignedIn: mocks.ensureSignedIn,
}));

afterEach(() => {
  vi.clearAllMocks();
  mocks.addedListeners.clear();
  mocks.removedListeners.clear();
  mocks.unsubscribers = [];
});

describe('voice signaling service', () => {
  it('pushes a signal under the recipient and authenticated sender paths', async () => {
    mocks.ensureSignedIn.mockResolvedValue({ uid: 'sender-1' });
    mocks.push.mockReturnValue({ key: 'signal-1', path: 'signals/ABCDEF/recipient-1/sender-1' });
    mocks.set.mockResolvedValue(undefined);
    const message = { type: 'offer', sdp: { type: 'offer', sdp: 'local-sdp' } };

    await expect(sendSignal('ABCDEF', 'recipient-1', message)).resolves.toBe('signal-1');

    expect(mocks.push).toHaveBeenCalledWith({
      path: 'signals/ABCDEF/recipient-1/sender-1',
    });
    expect(mocks.set).toHaveBeenCalledWith(
      { key: 'signal-1', path: 'signals/ABCDEF/recipient-1/sender-1' },
      message,
    );
  });

  it('handles each sender inbox, then removes each successfully handled message', async () => {
    mocks.onChildAdded.mockImplementation((reference, callback) => {
      mocks.addedListeners.set(reference.path, callback);
      const unsubscribe = vi.fn();
      mocks.unsubscribers.push(unsubscribe);
      return unsubscribe;
    });
    mocks.onChildRemoved.mockImplementation((reference, callback) => {
      mocks.removedListeners.set(reference.path, callback);
      const unsubscribe = vi.fn();
      mocks.unsubscribers.push(unsubscribe);
      return unsubscribe;
    });
    mocks.remove.mockResolvedValue(undefined);
    let finishHandling;
    const onMessage = vi.fn(() => new Promise((resolve) => {
      finishHandling = resolve;
    }));

    const unsubscribe = listenSignals('ABCDEF', 'recipient-1', onMessage);
    mocks.addedListeners.get('signals/ABCDEF/recipient-1')({ key: 'sender-1' });
    const message = { type: 'candidate', candidate: { candidate: 'candidate-data' } };
    mocks.addedListeners.get('signals/ABCDEF/recipient-1/sender-1')({
      key: 'signal-1',
      val: () => message,
    });

    await vi.waitFor(() => expect(onMessage).toHaveBeenCalledWith('sender-1', message));
    expect(mocks.remove).not.toHaveBeenCalled();
    finishHandling();
    await vi.waitFor(() => expect(mocks.remove).toHaveBeenCalledWith({
      path: 'signals/ABCDEF/recipient-1/sender-1/signal-1',
    }));

    mocks.removedListeners.get('signals/ABCDEF/recipient-1')({ key: 'sender-1' });
    expect(mocks.unsubscribers[2]).toHaveBeenCalledOnce();
    unsubscribe();
    expect(mocks.unsubscribers[0]).toHaveBeenCalledOnce();
    expect(mocks.unsubscribers[1]).toHaveBeenCalledOnce();
  });

  it('clears the current inbox and registers disconnect cleanup', async () => {
    mocks.remove.mockResolvedValue(undefined);
    mocks.disconnectRemove.mockResolvedValue(undefined);
    mocks.onDisconnect.mockReturnValue({ remove: mocks.disconnectRemove });

    await clearInbox('ABCDEF', 'recipient-1');
    await registerInboxCleanup('ABCDEF', 'recipient-1');

    expect(mocks.remove).toHaveBeenCalledWith({
      path: 'signals/ABCDEF/recipient-1',
    });
    expect(mocks.onDisconnect).toHaveBeenCalledWith({
      path: 'signals/ABCDEF/recipient-1',
    });
    expect(mocks.disconnectRemove).toHaveBeenCalledOnce();
  });
});
