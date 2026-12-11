import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import useVoice from './useVoice.js';

const mocks = vi.hoisted(() => ({
  getIceServers: vi.fn(),
  createPeerManager: vi.fn(),
  listenSignals: vi.fn(),
  registerInboxCleanup: vi.fn(),
  clearInbox: vi.fn(),
  setVoicePresence: vi.fn(),
  startMicRecovery: vi.fn(),
  manager: {
    connectTo: vi.fn(),
    handleSignal: vi.fn(),
    closePeer: vi.fn(),
    closeAll: vi.fn(),
    setSendTargets: vi.fn(),
    replaceMicTrack: vi.fn(),
  },
  unsubscribe: vi.fn(),
  stopRecovery: vi.fn(),
}));
const originalAudioContext = Object.getOwnPropertyDescriptor(window, 'AudioContext');
const originalMediaDevices = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices');

vi.mock('../services/voice/iceServers.js', () => ({ getIceServers: mocks.getIceServers }));
vi.mock('../services/voice/peerManager.js', () => ({
  createPeerManager: mocks.createPeerManager,
}));
vi.mock('../services/voice/signaling.js', () => ({
  clearInbox: mocks.clearInbox,
  listenSignals: mocks.listenSignals,
  registerInboxCleanup: mocks.registerInboxCleanup,
}));
vi.mock('../services/presenceService.js', () => ({
  setVoicePresence: mocks.setVoicePresence,
}));
vi.mock('../services/voice/micRecovery.js', () => ({
  startMicRecovery: mocks.startMicRecovery,
}));

function makeAudioStream() {
  const track = { stop: vi.fn() };
  return {
    track,
    stream: {
      getAudioTracks: () => [track],
      getTracks: () => [track],
    },
  };
}

function setupBrowser(stream) {
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia: vi.fn().mockResolvedValue(stream) },
  });
  Object.defineProperty(window, 'AudioContext', {
    configurable: true,
    value: class {
      state = 'running';
      resume = vi.fn().mockResolvedValue(undefined);
      close = vi.fn().mockResolvedValue(undefined);
    },
  });
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  if (originalAudioContext) Object.defineProperty(window, 'AudioContext', originalAudioContext);
  else delete window.AudioContext;
  if (originalMediaDevices) Object.defineProperty(navigator, 'mediaDevices', originalMediaDevices);
  else delete navigator.mediaDevices;
});

describe('useVoice', () => {
  it('joins from a user action, connects online peers, and applies team send targets', async () => {
    const { stream, track } = makeAudioStream();
    setupBrowser(stream);
    mocks.getIceServers.mockResolvedValue([{ urls: 'stun:example.test' }]);
    mocks.createPeerManager.mockReturnValue(mocks.manager);
    mocks.listenSignals.mockReturnValue(mocks.unsubscribe);
    mocks.registerInboxCleanup.mockResolvedValue(undefined);
    mocks.setVoicePresence.mockResolvedValue(undefined);
    mocks.clearInbox.mockResolvedValue(undefined);
    mocks.startMicRecovery.mockReturnValue(mocks.stopRecovery);
    mocks.manager.connectTo.mockResolvedValue(undefined);
    mocks.manager.setSendTargets.mockResolvedValue(undefined);

    const presence = {
      'user-self': { online: true },
      'user-teammate': { online: true, inVoice: true },
      'user-opponent': { online: true, inVoice: true },
    };
    const { result } = renderHook(() => useVoice(
      'ABC234',
      'user-self',
      presence,
      { mode: 'teams', teammateUids: ['user-teammate'] },
    ));

    expect(result.current.status).toBe('idle');
    await act(async () => {
      expect(await result.current.join()).toBe(true);
    });

    expect(result.current.status).toBe('live');
    expect(mocks.listenSignals).toHaveBeenCalledWith('ABC234', 'user-self', expect.any(Function));
    expect(mocks.registerInboxCleanup).toHaveBeenCalledWith('ABC234', 'user-self');
    expect(mocks.setVoicePresence).toHaveBeenCalledWith(
      'ABC234',
      'user-self',
      { inVoice: true, micMode: 'off' },
    );
    await waitFor(() => expect(mocks.manager.connectTo).toHaveBeenCalledTimes(2));

    act(() => result.current.setMicMode('team'));
    await waitFor(() => {
      const lastTargets = mocks.manager.setSendTargets.mock.lastCall[0];
      expect(lastTargets).toEqual(new Set(['user-teammate']));
    });
    await waitFor(() => expect(mocks.setVoicePresence).toHaveBeenLastCalledWith(
      'ABC234',
      'user-self',
      { inVoice: true, micMode: 'team' },
    ));
    expect(mocks.manager.setSendTargets).toHaveBeenLastCalledWith(
      new Set(['user-teammate']),
      track,
    );

    await act(async () => result.current.leave());
    expect(mocks.manager.closeAll).toHaveBeenCalledOnce();
    expect(mocks.stopRecovery).toHaveBeenCalledOnce();
    expect(mocks.setVoicePresence).toHaveBeenLastCalledWith(
      'ABC234',
      'user-self',
      { inVoice: false, micMode: 'off' },
    );
    expect(result.current.status).toBe('idle');
  });

  it('keeps voice permission errors local and presents a clear recovery message', async () => {
    const denied = new Error('permission denied');
    denied.name = 'NotAllowedError';
    const { stream } = makeAudioStream();
    setupBrowser(stream);
    navigator.mediaDevices.getUserMedia.mockRejectedValue(denied);
    mocks.setVoicePresence.mockResolvedValue(undefined);
    mocks.clearInbox.mockResolvedValue(undefined);

    const { result } = renderHook(() => useVoice('ABC234', 'user-self', {}, { mode: 'ffa' }));
    await act(async () => {
      expect(await result.current.join()).toBe(false);
    });

    expect(result.current.status).toBe('error');
    expect(result.current.error).toMatch(/Microphone access was blocked/);
    expect(mocks.createPeerManager).not.toHaveBeenCalled();
  });
});
