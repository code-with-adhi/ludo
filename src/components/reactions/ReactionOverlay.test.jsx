import { act, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ReactionOverlay from './ReactionOverlay.jsx';

afterEach(() => {
  vi.useRealTimers();
});

describe('ReactionOverlay', () => {
  it('animates each new game reaction once and removes it after the flight', () => {
    vi.useFakeTimers();
    const events = [{ id: 'all:tomato-1', text: '🍅' }];
    const { container, rerender } = render(<ReactionOverlay events={events} />);

    expect(container.querySelectorAll('.reaction-flight')).toHaveLength(1);
    rerender(<ReactionOverlay events={events} />);
    expect(container.querySelectorAll('.reaction-flight')).toHaveLength(1);

    act(() => vi.advanceTimersByTime(1900));
    expect(container.querySelectorAll('.reaction-flight')).toHaveLength(0);
  });
});
