import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import MicToggle from './MicToggle.jsx';
import SpeakerToggle from './SpeakerToggle.jsx';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('voice mode controls', () => {
  it('cycles microphone modes and opens its options on a long press', () => {
    vi.useFakeTimers();
    const onModeChange = vi.fn();
    render(
      <MicToggle
        status="live"
        mode="teams"
        micMode="team"
        onModeChange={onModeChange}
        onJoin={vi.fn()}
      />,
    );
    const button = screen.getByRole('button', { name: /Microphone Team/ });

    fireEvent.click(button);
    expect(onModeChange).toHaveBeenCalledWith('all');

    fireEvent.pointerDown(button);
    act(() => vi.advanceTimersByTime(500));
    fireEvent.pointerUp(button);
    fireEvent.click(button);
    expect(screen.getByRole('button', { name: /Everyone/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Team only/ })).toBeTruthy();
  });

  it('cycles speaker modes with the team option available in team games', () => {
    const onModeChange = vi.fn();
    render(<SpeakerToggle mode="teams" speakerMode="all" onModeChange={onModeChange} />);
    fireEvent.click(screen.getByRole('button', { name: /Speaker All/ }));
    expect(onModeChange).toHaveBeenCalledWith('off');
  });
});
