import { useEffect, useState } from 'react';
import { onValue, ref } from 'firebase/database';
import { db } from '../firebase.js';
import { joinRoom } from '../services/roomService.js';

const EMPTY_ROOM = { meta: null, players: {}, seats: {} };

/**
 * Subscribe to one room and resolve the current user's seat.
 * @param {string} roomId
 * @returns {{ meta: object | null, players: object, seats: object, uid: string | null, mySeat: number | null, myTeam: number | null, isHost: boolean, loading: boolean, error: string | null }}
 */
export default function useRoom(roomId) {
  const [room, setRoom] = useState(EMPTY_ROOM);
  const [uid, setUid] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    let unsubscribe = () => {};
    setRoom(EMPTY_ROOM);
    setUid(null);
    setLoading(true);
    setError(null);

    joinRoom(roomId).then(
      (identity) => {
        if (!active) return;
        setUid(identity.uid);
        const received = new Set();
        const paths = ['meta', 'players', 'seats'];
        const unsubscribers = paths.map((key) => onValue(
          ref(db, `rooms/${roomId}/${key}`),
          (snapshot) => {
            if (!active) return;
            const value = snapshot.val();
            if (key === 'meta' && !value) {
              setError('ROOM_NOT_FOUND');
            } else {
              setRoom((current) => ({ ...current, [key]: value ?? (key === 'meta' ? null : {}) }));
              if (key === 'meta') setError(null);
            }
            received.add(key);
            if (received.size === paths.length) setLoading(false);
          },
          (subscriptionError) => {
            if (!active) return;
            setError(subscriptionError.message);
            setLoading(false);
          },
        ));
        unsubscribe = () => unsubscribers.forEach((stop) => stop());
      },
      (joinError) => {
        if (!active) return;
        setError(joinError.message);
        setLoading(false);
      },
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [roomId]);

  const mySeat = Number.isInteger(room.seats?.[uid]?.seat) ? room.seats[uid].seat : null;
  const myTeam = mySeat === null ? null : room.seats[uid]?.team ?? null;

  return {
    ...room,
    uid,
    mySeat,
    myTeam,
    isHost: Boolean(uid && room.meta?.hostUid === uid),
    loading,
    error,
  };
}
