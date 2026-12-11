import { useEffect, useMemo, useRef, useState } from 'react';

const TOKEN_COUNT = 4;

function readTokenPositions(state, N) {
  const positions = {};
  for (let seatIndex = 0; seatIndex < N; seatIndex += 1) {
    const seat = `s${seatIndex}`;
    const tokens = state.tokens?.[seat] ?? [0, 0, 0, 0];
    for (let index = 0; index < TOKEN_COUNT; index += 1) {
      const position = tokens[index] ?? 0;
      positions[`${seat}:${index}`] = Number.isFinite(position) && position >= 0 ? position : 0;
    }
  }
  return positions;
}

function prefersReducedMotion() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}

export default function useTokenAnimation(state, N) {
  const targetPositions = useMemo(
    () => readTokenPositions(state, N),
    [state.tokens, N],
  );
  const signature = JSON.stringify(targetPositions);
  const [positions, setPositions] = useState(targetPositions);
  const [durations, setDurations] = useState({});
  const positionsRef = useRef(positions);
  const previousPositionsRef = useRef(targetPositions);
  const previousSeqRef = useRef(state.seq ?? 0);
  const timersRef = useRef(new Set());

  useEffect(() => {
    const previousPositions = previousPositionsRef.current;
    const previousSeq = previousSeqRef.current;
    const currentPositions = positionsRef.current;
    const isReplayReset = Number.isInteger(state.seq) && state.seq < previousSeq;
    previousPositionsRef.current = targetPositions;
    previousSeqRef.current = state.seq ?? previousSeq;

    for (const timer of timersRef.current) window.clearTimeout(timer);
    timersRef.current.clear();

    if (isReplayReset || prefersReducedMotion()) {
      positionsRef.current = targetPositions;
      setPositions(targetPositions);
      setDurations({});
      return undefined;
    }

    const nextPositions = { ...currentPositions };
    const nextDurations = {};
    const captures = [];
    const moves = [];

    for (const [id, target] of Object.entries(targetPositions)) {
      const current = currentPositions[id] ?? previousPositions[id] ?? 0;
      if (target === current) continue;

      if (target === 0 && current > 0) {
        nextDurations[id] = 300;
        captures.push(id);
      } else if (target > current) {
        nextDurations[id] = 120;
        moves.push({
          id,
          steps: Array.from({ length: target - current }, (_, step) => current + step + 1),
        });
      } else {
        nextPositions[id] = target;
      }
    }

    positionsRef.current = nextPositions;
    setPositions(nextPositions);
    setDurations(nextDurations);

    function schedule(callback, delay) {
      const timer = window.setTimeout(() => {
        timersRef.current.delete(timer);
        callback();
      }, delay);
      timersRef.current.add(timer);
    }

    for (const id of captures) {
      schedule(() => {
        const next = { ...positionsRef.current, [id]: 0 };
        positionsRef.current = next;
        setPositions(next);
        schedule(() => {
          setDurations((current) => {
            const updated = { ...current };
            delete updated[id];
            return updated;
          });
        }, 300);
      }, 0);
    }

    for (const move of moves) {
      const advance = (stepIndex) => {
        const next = { ...positionsRef.current, [move.id]: move.steps[stepIndex] };
        positionsRef.current = next;
        setPositions(next);
        if (stepIndex + 1 < move.steps.length) {
          schedule(() => advance(stepIndex + 1), 120);
        } else {
          schedule(() => {
            setDurations((current) => {
              const updated = { ...current };
              delete updated[move.id];
              return updated;
            });
          }, 120);
        }
      };
      schedule(() => advance(0), 0);
    }

    return () => {
      for (const timer of timersRef.current) window.clearTimeout(timer);
      timersRef.current.clear();
    };
  }, [signature, N]);

  const animatedState = useMemo(
    () => ({ ...state, tokens: Object.fromEntries(
      Array.from({ length: N }, (_, seatIndex) => {
        const seat = `s${seatIndex}`;
        return [seat, Array.from({ length: TOKEN_COUNT }, (_, index) => positions[`${seat}:${index}`] ?? 0)];
      }),
    ) }),
    [state, N, positions],
  );

  return { state: animatedState, durations };
}
