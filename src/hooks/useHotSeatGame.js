import { useEffect, useMemo, useState } from 'react';
import { DEFAULT_RULES, MIN_SEATS, PALETTE } from '../game/constants.js';
import { legalMoves } from '../game/rules.js';
import { reduceMove, reduceRoll } from '../game/turnEngine.js';
import { rollDie } from '../game/dice.js';
import { seatIndex, seatKey } from '../game/track.js';
import { validTeamSizes } from '../game/teams.js';

function initialState(N) {
  return {
    tokens: Object.fromEntries(
      Array.from({ length: N }, (_, seat) => [seatKey(seat), [0, 0, 0, 0]]),
    ),
    turn: seatKey(0),
    phase: 'roll',
    dice: null,
    lastRoll: null,
    finished: [],
    skips: {},
    sixesInRow: 0,
    winner: null,
  };
}

export default function useHotSeatGame() {
  const [seatCount, setSeatCount] = useState(MIN_SEATS);
  const [mode, setMode] = useState('ffa');
  const [teamSize, setTeamSize] = useState(2);
  const [state, setState] = useState(() => initialState(MIN_SEATS));
  const [debug, setDebug] = useState(false);
  const [highlightedMove, setHighlightedMove] = useState(null);

  const teamSizes = validTeamSizes(seatCount);
  const activeTeamSize = teamSizes.includes(teamSize) ? teamSize : teamSizes[0] ?? 2;
  const ctx = useMemo(() => ({
    N: seatCount,
    mode,
    teamSize: activeTeamSize,
    rules: DEFAULT_RULES,
    seated: Array.from({ length: seatCount }, (_, seat) => seatKey(seat)),
  }), [seatCount, mode, activeTeamSize]);
  const moves = useMemo(
    () => (state.phase === 'move' && state.dice
      ? legalMoves(state, ctx, state.turn, state.dice)
      : []),
    [state.phase, state.dice, state, ctx],
  );
  const isPartnerMove = moves.some((move) => move.owner !== state.turn);

  useEffect(() => {
    setState(initialState(seatCount));
    setHighlightedMove(null);
  }, [seatCount, mode, activeTeamSize]);

  function changeSeatCount(nextCount) {
    const sizes = validTeamSizes(nextCount);
    if (mode === 'teams' && sizes.length === 0) setMode('ffa');
    if (!sizes.includes(teamSize) && sizes.length > 0) setTeamSize(sizes[0]);
    setSeatCount(nextCount);
  }

  function roll() {
    const nextState = reduceRoll(state, ctx, state.turn, rollDie());
    if (nextState) setState(nextState);
  }

  function moveToken(pick) {
    const nextState = reduceMove(state, ctx, state.turn, pick);
    if (!nextState) return;
    setHighlightedMove(null);
    setState(nextState);
  }

  function restart() {
    setState(initialState(seatCount));
    setHighlightedMove(null);
  }

  const activeSeat = seatIndex(state.turn) ?? 0;
  const status = state.winner !== null
    ? (mode === 'teams' ? `Team ${state.winner + 1} wins!` : `${PALETTE[seatIndex(state.winner)]} wins!`)
    : isPartnerMove
      ? `Seat ${activeSeat + 1} is helping a teammate`
      : `Seat ${activeSeat + 1} · ${PALETTE[activeSeat]}'s turn`;

  return {
    seatCount, mode, activeTeamSize, state, debug,
    highlightedMove, moves, isPartnerMove, activeSeat, status,
    changeSeatCount, setMode, setTeamSize, setDebug, setHighlightedMove,
    roll, restart, moveToken,
  };
}
