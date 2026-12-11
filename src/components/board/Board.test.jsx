import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Board from './Board.jsx';

afterEach(() => {
  vi.useRealTimers();
});

describe('Board', () => {
  it('renders the responsive SVG board, legal token hit target, and fit control', () => {
    const state = {
      tokens: Object.fromEntries(Array.from({ length: 4 }, (_, seat) => [`s${seat}`, [0, 0, 0, 0]])),
    };
    const { container } = render(
      <Board
        N={4}
        mySeat={0}
        state={state}
        legalMoves={[{ owner: 's0', index: 0 }]}
        dice={6}
        onMoveToken={vi.fn()}
      />,
    );

    expect(screen.getByRole('group', { name: '4-seat Ludo board' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Fit' })).toBeTruthy();
    expect(container.querySelectorAll('[data-token-hit]')).toHaveLength(1);
    expect(container.querySelectorAll('polygon').length).toBeGreaterThan(50);
    const tokenSprite = container.querySelector('image[href="/sprites/token.svg"]');
    const tileSprite = container.querySelector('image[href="/sprites/tile.svg"]');
    expect(tokenSprite).toBeTruthy();
    expect(tileSprite).toBeTruthy();
    fireEvent.error(tokenSprite);
    fireEvent.error(tileSprite);
    expect(tokenSprite.style.display).toBe('none');
    expect(tileSprite.style.display).toBe('none');
    expect(container.querySelector('circle[fill="red"]')).toBeTruthy();
  });

  it('shows absolute track indexes when debug mode is enabled', () => {
    render(
      <Board
        N={4}
        mySeat={0}
        state={{ tokens: {} }}
        legalMoves={[]}
        dice={null}
        onMoveToken={vi.fn()}
        debug
      />,
    );

    expect(screen.getByText('51')).toBeTruthy();
  });

  it('steps a moved token through each intermediate position at 120ms per step', () => {
    vi.useFakeTimers();
    const { container, rerender } = render(
      <Board
        N={4}
        mySeat={0}
        state={{ seq: 0, tokens: { s0: [0, 0, 0, 0] } }}
        legalMoves={[]}
        dice={null}
        onMoveToken={vi.fn()}
      />,
    );
    const props = {
      N: 4,
      mySeat: 0,
      legalMoves: [],
      dice: null,
      onMoveToken: vi.fn(),
    };
    const token = () => container.querySelector('[data-token="s0:0"]');
    expect(token().getAttribute('data-token-position')).toBe('0');

    rerender(<Board {...props} state={{ seq: 1, tokens: { s0: [3, 0, 0, 0] } }} />);
    act(() => vi.advanceTimersByTime(0));
    expect(token().getAttribute('data-token-position')).toBe('1');
    expect(token().style.transition).toContain('120ms');
    act(() => vi.advanceTimersByTime(120));
    expect(token().getAttribute('data-token-position')).toBe('2');
    act(() => vi.advanceTimersByTime(120));
    expect(token().getAttribute('data-token-position')).toBe('3');
  });

  it('animates captured tokens back to base over 300ms', () => {
    vi.useFakeTimers();
    const props = {
      N: 4,
      mySeat: 0,
      legalMoves: [],
      dice: null,
      onMoveToken: vi.fn(),
    };
    const { container, rerender } = render(
      <Board {...props} state={{ seq: 1, tokens: { s0: [4, 0, 0, 0] } }} />,
    );
    const token = () => container.querySelector('[data-token="s0:0"]');

    rerender(<Board {...props} state={{ seq: 2, tokens: { s0: [0, 0, 0, 0] } }} />);
    act(() => vi.advanceTimersByTime(0));
    expect(token().getAttribute('data-token-position')).toBe('0');
    expect(token().style.transition).toContain('300ms');
  });
});
