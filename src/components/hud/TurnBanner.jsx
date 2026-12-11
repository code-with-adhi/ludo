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
      className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-300/15 bg-gradient-to-r from-emerald-300/[.12] via-slate-900/90 to-slate-900/90 px-4 py-3 text-left shadow-[inset_0_1px_0_#ffffff0d]"
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-emerald-200/20 bg-emerald-200/10 text-lg" aria-hidden="true">
        {state.winner != null ? '🏆' : state.phase === 'move' ? '🎯' : '🎲'}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[0.65rem] font-black uppercase tracking-[0.2em] text-emerald-200/70">
          {state.winner != null ? 'Game complete' : state.phase === 'move' ? 'Choose your move' : 'Next up'}
        </span>
        <span className="mt-0.5 block truncate font-bold text-white">{message}</span>
      </span>
      {state.winner == null && (
        <span className="size-2.5 shrink-0 rounded-full bg-emerald-300 shadow-[0_0_14px_#6ee7b7]" aria-hidden="true" />
      )}
    </div>
  );
}
