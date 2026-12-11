import { afterEach, describe, expect, it, vi } from 'vitest';
import { goOnline, serverNow, subscribeServerTimeOffset } from './presenceService.js';

const mocks = vi.hoisted(() => ({
  onValue: vi.fn(),
  onDisconnect: vi.fn(),
  disconnectUpdate: vi.fn(),
  set: vi.fn(),
  update: vi.fn(),
  serverTimestamp: vi.fn(),
  ensureSignedIn: vi.fn(),
  unsubscribe: vi.fn(),
  listeners: {},
  writes: [],
}));

vi.mock('firebase/database', () => ({
  onDisconnect: mocks.onDisconnect,
  onValue: mocks.onValue,
  ref: vi.fn((_database, path) => ({ path })),
  set: mocks.set,
  update: mocks.update,
  serverTimestamp: mocks.serverTimestamp,
}));
vi.mock('../firebase.js', () => ({
  db: {},
  ensureSignedIn: mocks.ensureSignedIn,
}));

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  mocks.listeners = {};
  mocks.writes = [];
});

describe('presenceService', () => {
  it('registers offline cleanup before setting online on every reconnect', async () => {
    mocks.ensureSignedIn.mockResolvedValue({ uid: 'user-1' });
    mocks.serverTimestamp.mockReturnValue('server-time');
    mocks.onDisconnect.mockReturnValue({ update: mocks.disconnectUpdate });
    mocks.disconnectUpdate.mockImplementation(async (value) => {
      mocks.writes.push(['disconnect', value]);
    });
    mocks.set.mockImplementation(async (_reference, value) => {
      mocks.writes.push(['online', value]);
    });
    mocks.onValue.mockImplementation((reference, onUpdate) => {
      mocks.listeners[reference.path] = onUpdate;
      return mocks.unsubscribe;
    });

    const unsubscribe = goOnline('ABC234', vi.fn());
    await mocks.listeners['.info/connected']({ val: () => true });
    await mocks.listeners['.info/connected']({ val: () => false });
    await mocks.listeners['.info/connected']({ val: () => true });

    expect(mocks.writes).toEqual([
      ['disconnect', { online: false, inVoice: false, lastSeen: 'server-time' }],
      ['online', { online: true, inVoice: false, muted: false, lastSeen: 'server-time' }],
      ['disconnect', { online: false, inVoice: false, lastSeen: 'server-time' }],
      ['online', { online: true, inVoice: false, muted: false, lastSeen: 'server-time' }],
    ]);
    expect(mocks.onDisconnect).toHaveBeenCalledTimes(2);
    unsubscribe();
    expect(mocks.unsubscribe).toHaveBeenCalledOnce();
  });

  it('caches the server offset for serverNow', () => {
    mocks.onValue.mockImplementation((reference, onUpdate) => {
      mocks.listeners[reference.path] = onUpdate;
      return mocks.unsubscribe;
    });
    mocks.serverTimestamp.mockReturnValue('server-time');

    const unsubscribe = subscribeServerTimeOffset(vi.fn());
    mocks.listeners['.info/serverTimeOffset']({ val: () => 1250 });
    vi.spyOn(Date, 'now').mockReturnValue(10000);

    expect(serverNow()).toBe(11250);
    expect(mocks.onValue).toHaveBeenCalledOnce();
    unsubscribe();
  });

  it('updates voice mode only for the authenticated user', async () => {
    const { setVoicePresence } = await import('./presenceService.js');
    mocks.ensureSignedIn.mockResolvedValue({ uid: 'user-1' });
    mocks.update.mockResolvedValue(undefined);

    await setVoicePresence('ABC234', 'user-1', { inVoice: true, micMode: 'team' });

    expect(mocks.update).toHaveBeenCalledWith(
      { path: 'presence/ABC234/user-1' },
      { inVoice: true, micMode: 'team' },
    );
    await expect(setVoicePresence('ABC234', 'another-user', { inVoice: true, micMode: 'all' }))
      .rejects.toThrow('VOICE_UID_MISMATCH');
  });
});
