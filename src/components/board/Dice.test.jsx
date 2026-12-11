import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Dice from './Dice.jsx';

afterEach(() => {
  vi.useRealTimers();
});

describe('Dice', () => {
  it('animates through faces before triggering the roll action', () => {
    vi.useFakeTimers();
    const onRoll = vi.fn();
    render(<Dice value={null} onRoll={onRoll} />);

    fireEvent.click(screen.getByRole('button', { name: 'Roll die' }));
    expect(screen.getByRole('button', { name: 'Rolling die' }).getAttribute('aria-busy')).toBe('true');
    expect(onRoll).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(399));
    expect(onRoll).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(onRoll).toHaveBeenCalledOnce();
    expect(screen.getByText('Roll')).toBeTruthy();
  });

  it('does not roll when disabled', () => {
    const onRoll = vi.fn();
    render(<Dice value={3} disabled onRoll={onRoll} />);
    fireEvent.click(screen.getByRole('button', { name: 'Die shows 3; roll again' }));
    expect(onRoll).not.toHaveBeenCalled();
  });
});
