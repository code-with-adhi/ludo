import { afterEach, describe, expect, it, vi } from 'vitest';
import { startMicRecovery } from './micRecovery.js';

function makeTrack() {
  const track = new EventTarget();
  track.stop = vi.fn();
  track.readyState = 'live';
  return track;
}

function makeStream(track) {
  return {
    getAudioTracks: () => [track],
    getTracks: () => [track],
  };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('startMicRecovery', () => {
  it('reacquires an ended microphone track and replaces it on every peer', async () => {
    const oldTrack = makeTrack();
    const nextTrack = makeTrack();
    const oldStream = makeStream(oldTrack);
    const nextStream = makeStream(nextTrack);
    const replaceMicTrack = vi.fn().mockResolvedValue(undefined);
    const onStreamChange = vi.fn();
    const onInterrupted = vi.fn();
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: vi.fn().mockResolvedValue(nextStream) },
    });

    const stop = startMicRecovery({
      localStream: oldStream,
      peerManager: { replaceMicTrack },
      onStreamChange,
      onInterrupted,
    });
    oldTrack.dispatchEvent(new Event('ended'));
    await vi.waitFor(() => expect(replaceMicTrack).toHaveBeenCalledWith(nextTrack));

    expect(onStreamChange).toHaveBeenCalledWith(nextStream);
    expect(oldTrack.stop).toHaveBeenCalledOnce();
    expect(onInterrupted).toHaveBeenCalledWith(true);
    expect(onInterrupted).toHaveBeenCalledWith(false);
    stop();
  });

  it('reports mute and unmute events and unsubscribes during cleanup', () => {
    const track = makeTrack();
    const onInterrupted = vi.fn();
    const stop = startMicRecovery({
      localStream: makeStream(track),
      peerManager: { replaceMicTrack: vi.fn() },
      onInterrupted,
    });

    track.dispatchEvent(new Event('mute'));
    track.dispatchEvent(new Event('unmute'));
    stop();
    track.dispatchEvent(new Event('mute'));

    expect(onInterrupted.mock.calls).toEqual([[true], [false]]);
  });

  it('reacquires the microphone when the page becomes visible again', async () => {
    const oldTrack = makeTrack();
    const newTrack = makeTrack();
    const getUserMedia = vi.fn().mockResolvedValue(makeStream(newTrack));
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia },
    });
    const replaceMicTrack = vi.fn().mockResolvedValue(undefined);
    const stop = startMicRecovery({
      localStream: makeStream(oldTrack),
      peerManager: { replaceMicTrack },
    });

    document.dispatchEvent(new Event('visibilitychange'));
    await vi.waitFor(() => expect(replaceMicTrack).toHaveBeenCalledWith(newTrack));
    expect(getUserMedia).toHaveBeenCalledOnce();
    stop();
  });
});
