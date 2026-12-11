import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { rollDie } from '../game/dice.js';
import HotSeat from './HotSeat.jsx';

vi.mock('../game/dice.js', () => ({ rollDie: vi.fn() }));
afterEach(cleanup);

describe('HotSeat', () => {
  it('supports seat-count, team-mode, team-size, and board debug controls', async () => {
    render(
      <MemoryRouter>
        <HotSeat />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: 'Ludo Hot-seat' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '8' }));
    await waitFor(() => {
      expect(screen.getByRole('group', { name: '8-seat Ludo board' })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'teams' }));
    expect(screen.getByRole('button', { name: '2v2v2v2' })).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Debug indexes' }));
    expect(screen.getByText('103')).toBeTruthy();
  });

  it('rolls, offers a legal move, and returns to rolling after the move', async () => {
    vi.useFakeTimers();
    rollDie.mockReturnValue(6);

    try {
      render(
        <MemoryRouter>
          <HotSeat />
        </MemoryRouter>,
      );

      fireEvent.click(screen.getByRole('button', { name: 'Roll die' }));
      await act(async () => {
        vi.advanceTimersByTime(400);
      });

      fireEvent.click(screen.getByRole('button', { name: 'Token 1: Leave base' }));
      expect(screen.queryByRole('button', { name: 'Token 1: Leave base' })).toBeNull();
      expect(screen.getByRole('button', { name: 'Die shows 6; roll again' })).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });
});
