import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import useWakeLock from './useWakeLock.js';

const originalWakeLock = Object.getOwnPropertyDescriptor(navigator, 'wakeLock');

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  if (originalWakeLock) Object.defineProperty(navigator, 'wakeLock', originalWakeLock);
  else delete navigator.wakeLock;
});

describe('useWakeLock', () => {
  it('requests a screen lock and retries after a released lock', async () => {
    const sentinels = [];
    const request = vi.fn(async () => {
      const sentinel = new EventTarget();
      sentinel.released = false;
      sentinel.release = vi.fn(async () => { sentinel.released = true; });
      sentinels.push(sentinel);
      return sentinel;
    });
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request } });

    const { unmount } = renderHook(() => useWakeLock(true));
    await waitFor(() => expect(request).toHaveBeenCalledWith('screen'));
    sentinels[0].released = true;
    act(() => sentinels[0].dispatchEvent(new Event('release')));
    await waitFor(() => expect(request).toHaveBeenCalledTimes(2));

    unmount();
    expect(sentinels[1].release).toHaveBeenCalledOnce();
  });

  it('does nothing when inactive or unsupported', () => {
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: undefined });
    const { rerender } = renderHook(({ active }) => useWakeLock(active), {
      initialProps: { active: false },
    });
    rerender({ active: true });
    expect(navigator.wakeLock).toBeUndefined();
  });
});
