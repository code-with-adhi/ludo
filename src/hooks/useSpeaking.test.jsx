import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import useSpeaking from './useSpeaking.js';

const originalAudioContext = Object.getOwnPropertyDescriptor(window, 'AudioContext');
const originalAnimationFrame = Object.getOwnPropertyDescriptor(window, 'requestAnimationFrame');
const originalCancelAnimationFrame = Object.getOwnPropertyDescriptor(window, 'cancelAnimationFrame');

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  if (originalAudioContext) Object.defineProperty(window, 'AudioContext', originalAudioContext);
  else delete window.AudioContext;
  if (originalAnimationFrame) Object.defineProperty(window, 'requestAnimationFrame', originalAnimationFrame);
  else delete window.requestAnimationFrame;
  if (originalCancelAnimationFrame) Object.defineProperty(window, 'cancelAnimationFrame', originalCancelAnimationFrame);
  else delete window.cancelAnimationFrame;
});

describe('useSpeaking', () => {
  it('only reports speech after sustained RMS above the threshold', () => {
    vi.useFakeTimers();
    const analyzer = {
      fftSize: 512,
      getByteTimeDomainData: (samples) => samples.fill(180),
      connect: vi.fn(),
      disconnect: vi.fn(),
    };
    const silentGain = { gain: { value: 1 }, connect: vi.fn(), disconnect: vi.fn() };
    const context = {
      state: 'running',
      createMediaStreamSource: () => ({ connect: vi.fn(), disconnect: vi.fn() }),
      createAnalyser: () => analyzer,
      createGain: () => silentGain,
      destination: {},
      resume: vi.fn().mockResolvedValue(undefined),
      close: vi.fn().mockResolvedValue(undefined),
    };
    Object.defineProperty(window, 'AudioContext', {
      configurable: true,
      value: class { constructor() { return context; } },
    });
    Object.defineProperty(window, 'requestAnimationFrame', {
      configurable: true,
      value: (callback) => window.setTimeout(() => callback(Date.now()), 50),
    });
    Object.defineProperty(window, 'cancelAnimationFrame', {
      configurable: true,
      value: window.clearTimeout.bind(window),
    });
    const stream = {};
    const { result, unmount } = renderHook(() => useSpeaking(stream));

    act(() => vi.advanceTimersByTime(150));
    expect(result.current).toBe(false);
    act(() => vi.advanceTimersByTime(100));
    expect(result.current).toBe(true);

    unmount();
    expect(context.close).toHaveBeenCalledOnce();
    expect(analyzer.disconnect).toHaveBeenCalledOnce();
    expect(silentGain.gain.value).toBe(0);
    expect(silentGain.disconnect).toHaveBeenCalledOnce();
  });
});
