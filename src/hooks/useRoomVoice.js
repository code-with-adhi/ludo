import { useEffect, useMemo } from 'react';
import useVoice from './useVoice.js';
import useWakeLock from './useWakeLock.js';

export default function useRoomVoice(roomId, room, presence) {
  const teammateUids = useMemo(() => {
    if (room.meta?.mode !== 'teams' || room.myTeam === null || room.myTeam === undefined) return [];
    return Object.entries(room.seats ?? {})
      .filter(([uid, seat]) => uid !== room.uid && seat?.team === room.myTeam)
      .map(([uid]) => uid);
  }, [room.meta?.mode, room.myTeam, room.seats, room.uid]);
  const mode = room.meta?.mode === 'teams' ? 'teams' : 'ffa';
  const voice = useVoice(roomId, room.uid, presence, { mode, teammateUids });

  useWakeLock(room.meta?.status === 'playing');
  useEffect(() => {
    if (room.meta?.status === 'finished' && voice.status === 'live') void voice.leave();
  }, [room.meta?.status, voice.status, voice.leave]);

  return voice;
}
