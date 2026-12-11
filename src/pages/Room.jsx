import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import PlayingRoom from './PlayingRoom.jsx';
import RoomLobby from './RoomLobby.jsx';
import useGame from '../hooks/useGame.js';
import usePresence from '../hooks/usePresence.js';
import { buildGameContext } from '../services/gameService.js';
import {
  claimSeat,
  cleanupFinishedRoom,
  leaveSeat,
  playAgain,
  startGame,
} from '../services/roomService.js';
import useRoom from '../hooks/useRoom.js';
import useRoomVoice from '../hooks/useRoomVoice.js';

export default function Room() {
  const { roomId } = useParams();
  const room = useRoom(roomId);
  const ctx = useMemo(
    () => (room.meta && ['playing', 'finished'].includes(room.meta.status)
      ? buildGameContext(room.meta, room.players)
      : null),
    [room.meta, room.players],
  );
  const game = useGame(roomId, room.mySeat, ctx);
  const [presenceError, setPresenceError] = useState(null);
  const [cleanupError, setCleanupError] = useState(null);
  const presence = usePresence(roomId, setPresenceError);
  const voice = useRoomVoice(roomId, room, presence);
  useEffect(() => {
    if (room.meta?.status !== 'finished' || !room.isHost) {
      setCleanupError(null);
      return undefined;
    }

    let active = true;
    const timer = window.setTimeout(() => {
      cleanupFinishedRoom(roomId).catch((error) => {
        console.error(`Finished-room cleanup for ${roomId} failed:`, error);
        if (active) setCleanupError(error.message);
      });
    }, 10 * 60 * 1000);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [roomId, room.meta?.status, room.isHost]);
  const [name, setName] = useState(() => localStorage.getItem('ludo-player-name') ?? '');
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);
  const playerCount = Object.values(room.players).filter((player) => player?.uid).length;
  const startReason = room.meta?.status !== 'waiting'
    ? 'This room is no longer waiting.'
    : room.meta.mode === 'teams' && playerCount < room.meta.seatCount
      ? 'Every seat must be filled before starting.'
      : room.meta.mode === 'ffa' && playerCount < 2
        ? 'At least two players are needed to start.'
        : '';

  async function runAction(action) {
    setBusy(true);
    setActionError('');
    try {
      await action();
    } catch (error) {
      setActionError(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function selectSeat(index) {
    localStorage.setItem('ludo-player-name', name.trim());
    await runAction(() => claimSeat(roomId, index, name));
  }

  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setActionError('');
    } catch (error) {
      setActionError(`Could not copy invite link: ${error.message}`);
    }
  }

  if (room.loading) {
    return <p className="p-6 text-center text-slate-400" role="status">Loading room...</p>;
  }
  if (room.meta?.status === 'playing' || room.meta?.status === 'finished') {
    return (
      <PlayingRoom
        roomId={roomId}
        room={room}
        game={game}
        ctx={ctx}
        presence={presence}
        presenceError={presenceError}
        cleanupError={cleanupError}
        voice={voice}
        voiceEnabled={room.meta?.status === 'playing'}
        isHost={room.isHost}
        actionBusy={busy}
        actionError={actionError}
        onPlayAgain={() => runAction(() => playAgain(roomId))}
      />
    );
  }

  return (
    <RoomLobby
      roomId={roomId}
      room={room}
      presenceError={presenceError}
      name={name}
      onNameChange={(event) => setName(event.target.value)}
      busy={busy}
      startReason={startReason}
      actionError={actionError}
      onClaim={selectSeat}
      onCopy={copyInvite}
      onLeave={() => runAction(() => leaveSeat(roomId))}
      onStart={() => runAction(() => startGame(roomId))}
    />
  );
}
