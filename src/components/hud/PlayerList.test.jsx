import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import PlayerList from './PlayerList.jsx';

describe('PlayerList', () => {
  it('shows presence, active-turn timer ring, and forfeited players', () => {
    render(
      <PlayerList
        N={4}
        mode="ffa"
        teamSize={2}
        players={{
          s0: { uid: 'host', name: 'Host' },
          s1: { uid: 'guest', name: 'Guest' },
        }}
        presence={{
          host: { online: true },
          guest: { online: false },
        }}
        state={{ turn: 's0', skips: { s1: 3 } }}
        secondsLeft={15}
        timeoutMs={30000}
      />,
    );

    expect(screen.getByRole('img', { name: 'Online' })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Offline' })).toBeTruthy();
    expect(screen.getByRole('img', { name: '15 seconds left' })).toBeTruthy();
    expect(screen.getByText('Left')).toBeTruthy();
  });
});
