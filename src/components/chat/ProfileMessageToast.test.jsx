import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ProfileMessageToast from './ProfileMessageToast.jsx';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('ProfileMessageToast', () => {
  it('shows a received message beside its sender for three seconds', () => {
    vi.useFakeTimers();
    const events = [{
      id: 'all:message-1',
      seat: 's1',
      name: 'Rae',
      text: 'Your turn!',
    }];
    const { rerender } = render(
      <ProfileMessageToast events={events} seat="s1" mySeat="s0" />,
    );

    expect(screen.getByRole('status').textContent).toContain('Your turn!');
    act(() => vi.advanceTimersByTime(2999));
    expect(screen.getByRole('status')).toBeTruthy();
    act(() => vi.advanceTimersByTime(1));
    expect(screen.queryByRole('status')).toBeNull();

    rerender(
      <ProfileMessageToast events={events} seat="s1" mySeat="s1" />,
    );
    expect(screen.queryByRole('status')).toBeNull();
  });
});
