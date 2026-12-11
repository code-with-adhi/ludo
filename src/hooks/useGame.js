import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onValue, ref } from 'firebase/database';
import { finishedPos, seatIndex, seatKey } from '../game/track.js';
import { legalMoves as findLegalMoves } from '../game/rules.js';
import { db } from '../firebase.js';
import {
  finishRoomIfHost,
  moveToken,
  rollDice,
} from '../services/gameService.js';

function transitionMessages(previous, next, ctx) {
  if (!previous || !next || !ctx || next.seq <= previous.seq) return [];
  const messages = [];
  const actor = previous.turn;
  const finish = finishedPos(ctx.N);
  const captured = [];
  const reachedHome = [];

  for (const seat of ctx.seated) {
    const before = previous.tokens?.[seat] ?? [];
    const after = next.tokens?.[seat] ?? [];
    for (let index = 0; index < 4; index += 1) {
      if (seat !== actor && before[index] > 0 && after[index] === 0) captured.push(seat);
      if (before[index] < finish && after[index] === finish) reachedHome.push(seat);
    }
  }

  if (captured.length) {
    messages.push(`${captured.length} token${captured.length === 1 ? '' : 's'} captured.`);
  }
  if (reachedHome.length) messages.push(`Seat ${Number(seatIndex(reachedHome[0])) + 1} got a token home.`);

  const rollChanged = next.lastRoll?.seat === actor
    && (previous.lastRoll?.seat !== next.lastRoll.seat
      || previous.lastRoll?.value !== next.lastRoll.value
      || previous.sixesInRow !== next.sixesInRow);
  if (rollChanged && next.lastRoll.value === 6) {
    messages.push(previous.sixesInRow >= 2 && next.sixesInRow === 0
      ? 'Three sixes: turn skipped.'
      : 'Six! Roll again.');
  } else if (
    next.lastRoll?.seat === actor
    && next.phase === 'roll'
    && next.turn !== actor
    && next.lastRoll?.value !== 6
  ) {
    messages.push('No legal moves: turn passed.');
  }

  const skippedSeat = ctx.seated.find((seat) => (
    (next.skips?.[seat] ?? 0) > (previous.skips?.[seat] ?? 0)
  ));
  if (skippedSeat) messages.push(`Seat ${Number(seatIndex(skippedSeat)) + 1} skipped.`);
  if (previous.winner == null && next.winner != null) {
    messages.push(ctx.mode === 'teams' ? `Team ${next.winner + 1} wins!` : 'Game won!');
  }

  return messages.map((message, index) => ({
    id: `${next.seq}-${index}`,
    message,
  }));
}

function normalizeSeat(mySeat) {
  if (typeof mySeat === 'string') return mySeat;
  return Number.isInteger(mySeat) ? seatKey(mySeat) : null;
}

/**
 * Subscribe to game state and expose transaction-backed actions for this seat.
 * @param {string} roomId
 * @param {string | number | null} mySeat
 * @param {object | null} ctx
 */
export default function useGame(roomId, mySeat, ctx) {
  const [state, setState] = useState(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);
  const [toasts, setToasts] = useState([]);
  const pendingRef = useRef(false);
  const previousState = useRef(null);
  const contextRef = useRef(ctx);
  const finishedSeq = useRef(null);
  contextRef.current = ctx;
  const shouldListen = Boolean(ctx);

  useEffect(() => {
    if (!shouldListen) {
      setState(null);
      return undefined;
    }
    if (!/^[A-HJ-NP-Z2-9]{6}$/.test(roomId ?? '')) {
      setError('INVALID_ROOM_ID');
      setState(null);
      return undefined;
    }

    let active = true;
    previousState.current = null;
    finishedSeq.current = null;
    setState(null);
    setError(null);
    setToasts([]);
    pendingRef.current = false;
    setPending(false);
    const unsubscribe = onValue(
      ref(db, `rooms/${roomId}/state`),
      (snapshot) => {
        if (!active) return;
        const next = snapshot.val();
        const messages = transitionMessages(previousState.current, next, contextRef.current);
        previousState.current = next;
        setState(next);
        if (messages.length) setToasts((current) => [...current, ...messages].slice(-4));
        if (next?.winner != null && finishedSeq.current !== next.seq) {
          finishedSeq.current = next.seq;
          finishRoomIfHost(roomId).catch((finishError) => {
            if (active) setError(finishError.message);
          });
        }
      },
      (subscriptionError) => {
        if (active) setError(subscriptionError.message);
      },
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [roomId, shouldListen]);

  const seat = normalizeSeat(mySeat);
  const isMyTurn = Boolean(
    state
    && seat
    && state.turn === seat
    && state.winner == null
    && ctx?.seated?.includes(seat),
  );
  const legalMoves = useMemo(() => (
    state?.phase === 'move' && isMyTurn && !pending && ctx
      ? findLegalMoves(state, ctx, state.turn, state.dice)
      : []
  ), [state, isMyTurn, pending, ctx]);

  const perform = useCallback(async (action) => {
    if (pendingRef.current) return null;
    pendingRef.current = true;
    setPending(true);
    setError(null);
    try {
      return await action();
    } catch (actionError) {
      setError(actionError.message);
      return null;
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  }, []);

  const roll = useCallback(() => {
    if (!state || !isMyTurn || state.phase !== 'roll') return null;
    return perform(() => rollDice(roomId, seat, state.seq));
  }, [state, isMyTurn, perform, roomId, seat]);

  const move = useCallback((pick) => {
    if (!state || !isMyTurn || state.phase !== 'move') return null;
    if (!legalMoves.some((candidate) => (
      candidate.owner === pick?.owner && candidate.index === pick?.index
    ))) return null;
    return perform(() => moveToken(roomId, seat, pick, state.seq));
  }, [state, isMyTurn, legalMoves, perform, roomId, seat]);

  useEffect(() => {
    const enabled = ctx?.rules?.autoMoveSingleOption;
    if (!enabled || error || !isMyTurn || state?.phase !== 'move' || pending || legalMoves.length !== 1) {
      return undefined;
    }
    const timer = window.setTimeout(() => move(legalMoves[0]), 600);
    return () => window.clearTimeout(timer);
  }, [ctx, error, isMyTurn, state?.phase, pending, legalMoves, move]);

  const dismissToast = useCallback((id) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  return { state, isMyTurn, legalMoves, roll, move, pending, error, toasts, dismissToast };
}
