import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Room from './Room.jsx';
import { finishedPos } from '../game/track.js';

const mocks = vi.hoisted(() => ({
  room: null,
  game: null,
  ctx: {
    N: 4,
    mode: 'teams',
    teamSize: 2,
    rules: { autoMoveSingleOption: false },
    seated: ['s0', 's1', 's2', 's3'],
  },
  claimSeat: vi.fn(),
  leaveSeat: vi.fn(),
  startGame: vi.fn(),
  playAgain: vi.fn(),
  cleanupFinishedRoom: vi.fn(),
  chat: {
    messages: { all: [], team: [] },
    reactionEvents: [],
    activeChannel: 'all',
    setActiveChannel: vi.fn(),
    send: vi.fn().mockResolvedValue(true),
    unread: { all: 0, team: 0 },
    markRead: vi.fn(),
    cooldown: false,
    sending: false,
    error: null,
  },
}));

vi.mock('../hooks/useRoom.js', () => ({ default: () => mocks.room }));
vi.mock('../hooks/useGame.js', () => ({ default: () => mocks.game }));
vi.mock('../hooks/usePresence.js', () => ({
  default: () => ({}),
}));
vi.mock('../hooks/useTurnTimer.js', () => ({
  default: () => ({ secondsLeft: null, error: null }),
}));
vi.mock('../hooks/useChat.js', () => ({ default: () => mocks.chat }));
vi.mock('../services/gameService.js', () => ({
  buildGameContext: vi.fn(() => mocks.ctx),
}));
vi.mock('../services/roomService.js', () => ({
  claimSeat: mocks.claimSeat,
  leaveSeat: mocks.leaveSeat,
  playAgain: mocks.playAgain,
  startGame: mocks.startGame,
  cleanupFinishedRoom: mocks.cleanupFinishedRoom,
}));

function renderRoom() {
  return render(
    <MemoryRouter initialEntries={['/room/ABC234']}>
      <Routes>
        <Route path="/room/:roomId" element={<Room />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  localStorage.removeItem('ludo-player-name');
  mocks.game = {
    state: null,
    isMyTurn: false,
    legalMoves: [],
    roll: vi.fn(),
    move: vi.fn(),
    pending: false,
    error: null,
    toasts: [],
    dismissToast: vi.fn(),
  };
  mocks.claimSeat.mockResolvedValue({});
  mocks.leaveSeat.mockResolvedValue({});
  mocks.startGame.mockResolvedValue({});
  mocks.playAgain.mockResolvedValue({});
});

afterEach(cleanup);

describe('Room lobby', () => {
  it('lets a named player claim an open seat and disables starting until all teams are seated', async () => {
    mocks.room = {
      meta: { hostUid: 'host', seatCount: 4, mode: 'teams', teamSize: 2, status: 'waiting' },
      players: { s0: { uid: 'host', name: 'Host' }, s1: { uid: 'guest', name: 'Guest' }, s2: { uid: 'p3', name: 'P3' } },
      seats: { host: { seat: 0 }, guest: { seat: 1 } },
      uid: 'guest',
      mySeat: 1,
      myTeam: 1,
      isHost: false,
      loading: false,
      error: null,
    };
    renderRoom();

    fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'Guest' } });
    fireEvent.click(screen.getByRole('button', { name: 'Seat 4: Open' }));
    await waitFor(() => expect(mocks.claimSeat).toHaveBeenCalledWith('ABC234', 3, 'Guest'));
    expect(screen.queryByRole('button', { name: 'Start game' })).toBeNull();
  });

  it('shows why an FFA host cannot start with fewer than two players', () => {
    mocks.room = {
      meta: { hostUid: 'host', seatCount: 4, mode: 'ffa', teamSize: 2, status: 'waiting' },
      players: { s0: { uid: 'host', name: 'Host' } },
      seats: { host: { seat: 0 } },
      uid: 'host',
      mySeat: 0,
      myTeam: null,
      isHost: true,
      loading: false,
      error: null,
    };
    renderRoom();

    expect(screen.getByRole('button', { name: 'Start game' }).disabled).toBe(true);
    expect(screen.getByText('At least two players are needed to start.')).toBeTruthy();
  });

  it('renders the board-focused stage, partner-roll prompt, and locked dice', () => {
    mocks.room = {
      meta: { hostUid: 'host', seatCount: 4, mode: 'teams', teamSize: 2, status: 'playing' },
      players: {
        s0: { uid: 'host', name: 'Host' },
        s1: { uid: 'partner', name: 'Partner' },
        s2: { uid: 'third', name: 'Third' },
        s3: { uid: 'fourth', name: 'Fourth' },
      },
      seats: { host: { seat: 0 } },
      uid: 'host',
      mySeat: 0,
      myTeam: 0,
      isHost: true,
      loading: false,
      error: null,
    };
    mocks.game = {
      ...mocks.game,
      state: {
        seq: 5,
        turn: 's0',
        phase: 'move',
        dice: 6,
        lastRoll: { seat: 's0', value: 6 },
        tokens: { s0: [finishedPos(4), 0, 0, 0], s1: [0, 0, 0, 0], s2: [0, 0, 0, 0], s3: [0, 0, 0, 0] },
        skips: {},
        winner: null,
      },
      isMyTurn: true,
      legalMoves: [{ owner: 's1', index: 0 }],
    };
    renderRoom();

    expect(screen.getByRole('group', { name: '4-seat Ludo board' })).toBeTruthy();
    expect(screen.getByText('Rolling for Partner')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Team 1' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Die shows 6; roll again' }).disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Open chat' }));
    expect(screen.getByRole('region', { name: 'Room chat' })).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Throw tomato' })[0]);
    expect(mocks.chat.send).toHaveBeenCalledWith('emote', '🍅');
  });

  it('sends an opponent gift to the selected seat through the room-wide channel', async () => {
    mocks.room = {
      meta: { hostUid: 'host', seatCount: 4, mode: 'teams', teamSize: 2, status: 'playing' },
      players: {
        s0: { uid: 'host', name: 'Host' },
        s1: { uid: 'partner', name: 'Partner' },
        s2: { uid: 'third', name: 'Third' },
        s3: { uid: 'fourth', name: 'Fourth' },
      },
      seats: { host: { seat: 0 } },
      uid: 'host',
      mySeat: 0,
      myTeam: 0,
      isHost: true,
      loading: false,
      error: null,
    };
    mocks.game = {
      ...mocks.game,
      state: {
        seq: 5,
        turn: 's0',
        phase: 'move',
        dice: 6,
        tokens: { s0: [finishedPos(4), 0, 0, 0], s1: [0, 0, 0, 0], s2: [0, 0, 0, 0], s3: [0, 0, 0, 0] },
        skips: {},
        winner: null,
      },
      isMyTurn: true,
      legalMoves: [{ owner: 's1', index: 0 }],
    };
    renderRoom();

    fireEvent.click(screen.getByRole('button', { name: 'Gift to Third' }));
    fireEvent.click(screen.getByRole('button', { name: 'Throw tomato to Third' }));
    await waitFor(() => {
      expect(mocks.chat.send).toHaveBeenCalledWith('emote', '🍅', {
        channel: 'all',
        targetSeat: 's2',
      });
    });
  });

  it('lets the host replay a finished game without leaving the room', async () => {
    mocks.room = {
      meta: { hostUid: 'host', seatCount: 4, mode: 'ffa', teamSize: 2, status: 'finished' },
      players: { s0: { uid: 'host', name: 'Host' }, s2: { uid: 'guest', name: 'Guest' } },
      seats: { host: { seat: 0 }, guest: { seat: 2 } },
      uid: 'host',
      mySeat: 0,
      myTeam: null,
      isHost: true,
      loading: false,
      error: null,
    };
    mocks.game = {
      ...mocks.game,
      state: {
        seq: 12,
        turn: 's0',
        phase: 'finished',
        winner: 's0',
        tokens: { s0: [57, 57, 57, 57], s2: [0, 0, 0, 0] },
      },
    };
    renderRoom();

    fireEvent.click(screen.getByRole('button', { name: 'Play Again' }));
    await waitFor(() => expect(mocks.playAgain).toHaveBeenCalledWith('ABC234'));
  });
});
