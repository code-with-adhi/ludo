import { useEffect, useState } from 'react';
import { skipTurn } from '../services/gameService.js';
import { serverNow } from '../services/presenceService.js';

/**
 * Track the server-adjusted turn deadline and let a seated client claim timeout.
 * @param {object | null} state
 * @param {{ turnTimeoutMs?: number } | null} rules
 * @param {string} roomId
 * @returns {{ secondsLeft: number | null, error: string | null }}
 */
export default function useTurnTimer(state, rules, roomId) {
  const timeoutMs = rules?.turnTimeoutMs;
  const active = Boolean(
    state
    && state.winner == null
    && Number.isFinite(state.lastActionAt)
    && Number.isFinite(timeoutMs)
    && timeoutMs > 0,
  );
  const [now, setNow] = useState(serverNow);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!active) {
      setNow(serverNow());
      return undefined;
    }

    setError(null);
    const tick = () => setNow(serverNow());
    tick();
    const interval = window.setInterval(tick, 250);
    return () => window.clearInterval(interval);
  }, [active, state?.seq, state?.lastActionAt]);

  const remainingMs = active
    ? Math.max(0, timeoutMs - (now - state.lastActionAt))
    : null;
  const secondsLeft = remainingMs === null ? null : remainingMs / 1000;

  useEffect(() => {
    if (remainingMs !== 0 || !roomId || !Number.isInteger(state?.seq)) return undefined;
    const timer = window.setTimeout(() => {
      skipTurn(roomId, state.seq).catch((skipError) => setError(skipError.message));
    }, Math.floor(Math.random() * 1501));
    return () => window.clearTimeout(timer);
  }, [remainingMs, roomId, state?.seq]);

  return { secondsLeft, error };
}
