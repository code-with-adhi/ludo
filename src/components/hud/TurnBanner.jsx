import { PALETTE } from '../../game/constants.js';
import { seatIndex, seatKey } from '../../game/track.js';

export default function TurnBanner({ state, players, legalMoves, mySeat, mode }) {
  const activeIndex = seatIndex(state.turn);
  const activePlayer = players[state.turn];
  const partnerMove = legalMoves.find((move) => move.owner !== state.turn);
  const partner = partnerMove ? players[partnerMove.owner] : null;
  const name = activePlayer?.name ?? `Seat ${Number(activeIndex) + 1}`;
  const isMine = state.turn === seatKey(mySeat);
  const message = state.winner != null
    ? (mode === 'teams' ? `Team ${state.winner + 1} wins!` : 'Game finished')
    : partnerMove
      ? `Rolling for ${partner?.name ?? PALETTE[seatIndex(partnerMove.owner)]}`
      : state.phase === 'roll'
        ? `${isMine ? 'Your turn' : `${name}'s turn`} · roll the die`
        : `${isMine ? 'Choose a token' : `${name} is choosing a token`}`;

  return (
    <div
      role="status"
      aria-live="polite"
      className="rounded-2xl border border-slate-800 bg-slate-900/80 px-4 py-3 text-center font-semibold text-slate-100"
    >
      {message}
    </div>
  );
}
