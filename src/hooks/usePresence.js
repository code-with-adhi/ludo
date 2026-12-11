import { useEffect, useRef, useState } from 'react';
import {
  goOnline,
  subscribePresence,
  subscribeServerTimeOffset,
} from '../services/presenceService.js';

function logPresenceError(message) {
  console.error('Presence subscription failed:', message);
}

/**
 * Subscribe to presence records and publish this client's connection status.
 * @param {string} roomId
 * @param {(error: string) => void} onError
 * @returns {object}
 */
export default function usePresence(roomId, onError = logPresenceError) {
  const [presence, setPresence] = useState({});
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  useEffect(() => {
    let active = true;
    const unsubscribe = [];
    const reportError = (presenceError) => {
      if (active) onErrorRef.current(presenceError?.message ?? String(presenceError));
    };

    setPresence({});
    try {
      unsubscribe.push(subscribePresence(roomId, (next) => {
        if (active) setPresence(next);
      }, reportError));
      unsubscribe.push(subscribeServerTimeOffset(reportError));
      unsubscribe.push(goOnline(roomId, reportError));
    } catch (presenceError) {
      reportError(presenceError);
    }

    return () => {
      active = false;
      unsubscribe.forEach((stop) => stop());
    };
  }, [roomId]);

  return presence;
}
