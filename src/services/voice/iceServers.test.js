import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getIdToken: vi.fn(),
}));

vi.mock('../../firebase.js', () => ({
  auth: { currentUser: { getIdToken: mocks.getIdToken } },
}));

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('getIceServers', () => {
  it('uses the Firebase token, adds STUN fallbacks, and caches for one hour', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-11T00:00:00.000Z'));
    mocks.getIdToken.mockResolvedValue('firebase-id-token');
    const cloudflareServers = [
      {
        urls: ['turn:turn.cloudflare.com:3478?transport=udp'],
        username: 'temporary-user',
        credential: 'temporary-password',
      },
    ];
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ iceServers: cloudflareServers }),
    });
    vi.stubGlobal('fetch', fetchMock);
    const { getIceServers } = await import('./iceServers.js');

    const first = await getIceServers();
    const second = await getIceServers();

    expect(first).toEqual([
      ...cloudflareServers,
      { urls: 'stun:stun.cloudflare.com:3478' },
      { urls: 'stun:stun.l.google.com:19302' },
    ]);
    expect(second).toEqual(first);
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock).toHaveBeenCalledWith('/api/turn', {
      headers: { Authorization: 'Bearer firebase-id-token' },
    });

    await vi.advanceTimersByTimeAsync(60 * 60 * 1000);
    await getIceServers();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('logs failures and caches STUN-only fallback servers', async () => {
    mocks.getIdToken.mockResolvedValue('firebase-id-token');
    const fetchMock = vi.fn().mockRejectedValue(new Error('network unavailable'));
    vi.stubGlobal('fetch', fetchMock);
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { getIceServers } = await import('./iceServers.js');

    const expected = [
      { urls: 'stun:stun.cloudflare.com:3478' },
      { urls: 'stun:stun.l.google.com:19302' },
    ];
    expect(await getIceServers()).toEqual(expected);
    expect(await getIceServers()).toEqual(expected);
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(errorSpy).toHaveBeenCalledOnce();
  });
});
