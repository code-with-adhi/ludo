import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import SeatPicker from './SeatPicker.jsx';
import TeamPreview from './TeamPreview.jsx';

afterEach(cleanup);

describe('lobby seat selection', () => {
  it('allows selecting an open base and exposes player names', () => {
    const onClaim = vi.fn();
    render(
      <SeatPicker
        N={4}
        mode="teams"
        teamSize={2}
        players={{ s0: { uid: 'host', name: 'Host' } }}
        uid="guest"
        mySeat={null}
        disabled={false}
        onClaim={onClaim}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 's1 · Open' }));
    expect(onClaim).toHaveBeenCalledWith(1);
    expect(screen.getByRole('button', { name: 'Seat 1: Host' })).toBeTruthy();
  });

  it('summarizes alternating teams and open seats', () => {
    render(<TeamPreview N={6} teamSize={3} players={{ s0: { name: 'Host' }, s3: { name: 'Guest' } }} />);

    expect(screen.getByText('Team 1')).toBeTruthy();
    expect(screen.getByText('Host · Seat 3 open · Seat 5 open')).toBeTruthy();
    expect(screen.getByText('Seat 2 open · Guest · Seat 6 open')).toBeTruthy();
  });
});
