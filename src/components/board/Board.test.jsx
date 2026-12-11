import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Board from './Board.jsx';
import { boardGeometry } from '../../game/boardGeometry.js';
import { placeTokens, rotatePoint, rotatedViewBox } from './boardUtils.js';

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

  it('lets keyboard users activate a legal token directly', () => {
    const onMoveToken = vi.fn();
    const { container } = render(
      <Board
        N={4}
        mySeat={0}
        state={{ tokens: { s0: [0, 0, 0, 0] } }}
        legalMoves={[{ owner: 's0', index: 0 }]}
        dice={6}
        onMoveToken={onMoveToken}
      />,
    );
    const token = container.querySelector('[data-token="s0:0"]');

    expect(token.getAttribute('role')).toBe('button');
    fireEvent.keyDown(token, { key: 'Enter' });
    expect(onMoveToken).toHaveBeenCalledWith({ owner: 's0', index: 0 });

    onMoveToken.mockClear();
    fireEvent.click(token);
    expect(onMoveToken).toHaveBeenCalledWith({ owner: 's0', index: 0 });
  });

  it('moves a legal token when its board position is tapped', () => {
    const N = 4;
    const angle = Math.PI / 2 - (Math.PI + (2 * Math.PI * 0) / N + Math.PI / N);
    const geometry = boardGeometry(N);
    const token = placeTokens(
      geometry,
      N,
      { tokens: { s0: [0, 0, 0, 0] } },
      [{ owner: 's0', index: 0 }],
    ).find(({ seat, index }) => seat === 's0' && index === 0);
    const [viewX, viewY, viewWidth, viewHeight] = rotatedViewBox(geometry, angle);
    const [rotatedX, rotatedY] = rotatePoint([
      token.point[0] + token.offset[0],
      token.point[1] + token.offset[1],
    ], angle);
    const clientX = ((rotatedX - viewX) / viewWidth) * 400;
    const clientY = ((rotatedY - viewY) / viewHeight) * 400;
    const onMoveToken = vi.fn();
    const { container } = render(
      <Board
        N={N}
        mySeat={0}
        state={{ tokens: { s0: [0, 0, 0, 0] } }}
        legalMoves={[{ owner: 's0', index: 0 }]}
        dice={6}
        onMoveToken={onMoveToken}
      />,
    );
    const svg = container.querySelector('svg');
    vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: 400,
      bottom: 400,
      width: 400,
      height: 400,
      toJSON: () => ({}),
    });

    for (const type of ['pointerdown', 'pointerup']) {
      const event = new Event(type, { bubbles: true, cancelable: true });
      Object.defineProperties(event, {
        clientX: { value: clientX },
        clientY: { value: clientY },
        pointerId: { value: 1 },
        buttons: { value: type === 'pointerdown' ? 1 : 0 },
      });
      fireEvent(svg, event);
    }

    expect(onMoveToken).toHaveBeenCalledWith({ owner: 's0', index: 0 });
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
