import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import Home from './Home.jsx';

afterEach(cleanup);

describe('Home', () => {
  it('renders the project landing page and Firebase setup hint', () => {
    render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: /a game night, together/i })).toBeTruthy();
  });

  it('offers team sizes for even seat counts and disables teams for odd counts', async () => {
    render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole('button', { name: '6' }));
    fireEvent.click(screen.getByRole('button', { name: 'teams' }));
    expect(screen.getByRole('button', { name: '2v2v2' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '3v3' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '5' }));
    expect(screen.getByRole('button', { name: 'teams' }).disabled).toBe(true);
    expect(screen.getByText(/teams need an even number of seats/i)).toBeTruthy();
  });
});
