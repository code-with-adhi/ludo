import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import useRoom from './useRoom.js';

const mocks = vi.hoisted(() => ({
  onValue: vi.fn(),
  joinRoom: vi.fn(),
  unsubscribe: vi.fn(),
}));

vi.mock('firebase/database', () => ({
  onValue: mocks.onValue,
  ref: vi.fn((_database, path) => ({ path })),
}));
vi.mock('../firebase.js', () => ({ db: {} }));
vi.mock('../services/roomService.js', () => ({ joinRoom: mocks.joinRoom }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function RoomStatus() {
  const room = useRoom('ABC234');
  if (room.loading) return <p>Loading</p>;
  if (room.error) return <p>{room.error}</p>;
  return <p>{`${room.mySeat}:${room.myTeam}:${room.isHost}:${room.players.s0.name}`}</p>;
}

describe('useRoom', () => {
  it('resolves identity, reads room updates, and unsubscribes on cleanup', async () => {
    mocks.joinRoom.mockResolvedValue({ uid: 'host', seat: 0, team: null });
    mocks.onValue.mockImplementation((reference, onUpdate) => {
      const key = reference.path.split('/').pop();
      onUpdate({
        val: () => ({
          meta: { hostUid: 'host' },
          players: { s0: { uid: 'host', name: 'Host' } },
          seats: { host: { seat: 0 } },
        }[key]),
      });
      return mocks.unsubscribe;
    });

    const { unmount } = render(<RoomStatus />);
    await waitFor(() => expect(screen.getByText('0:null:true:Host')).toBeTruthy());
    unmount();
    expect(mocks.unsubscribe).toHaveBeenCalledTimes(3);
  });
});
