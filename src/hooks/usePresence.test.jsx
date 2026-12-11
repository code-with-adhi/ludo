import { act, cleanup, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import usePresence from './usePresence.js';

const mocks = vi.hoisted(() => ({
  goOnline: vi.fn(),
  subscribePresence: vi.fn(),
  subscribeServerTimeOffset: vi.fn(),
  onPresence: null,
  onError: null,
  unsubscribe: vi.fn(),
}));

vi.mock('../services/presenceService.js', () => ({
  goOnline: mocks.goOnline,
  subscribePresence: mocks.subscribePresence,
  subscribeServerTimeOffset: mocks.subscribeServerTimeOffset,
}));

function PresenceStatus() {
  const [error, setError] = useState('');
  const presence = usePresence('ABC234', setError);
  return (
    <>
      <p>{presence.guest?.online ? 'guest-online' : 'guest-offline'}</p>
      {error && <p role="alert">{error}</p>}
    </>
  );
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  mocks.onPresence = null;
  mocks.onError = null;
});

describe('usePresence', () => {
  it('publishes the presence map and cleans up each subscription', () => {
    mocks.subscribePresence.mockImplementation((_roomId, onPresence) => {
      mocks.onPresence = onPresence;
      return mocks.unsubscribe;
    });
    mocks.goOnline.mockImplementation((_roomId, onError) => {
      mocks.onError = onError;
      return mocks.unsubscribe;
    });
    mocks.subscribeServerTimeOffset.mockReturnValue(mocks.unsubscribe);

    const { unmount } = render(<PresenceStatus />);
    act(() => mocks.onPresence({ guest: { online: true } }));
    expect(screen.getByText('guest-online')).toBeTruthy();

    act(() => mocks.onError(new Error('presence unavailable')));
    expect(screen.getByRole('alert').textContent).toBe('presence unavailable');

    unmount();
    expect(mocks.unsubscribe).toHaveBeenCalledTimes(3);
  });
});
