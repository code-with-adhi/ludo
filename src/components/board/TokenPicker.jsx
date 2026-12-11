import { PALETTE } from '../../game/constants.js';
import { seatIndex } from '../../game/track.js';

/**
 * @param {{ moves: { owner: string, index: number }[], state: object, dice: number, actor: string, onMove: Function, onHighlight: Function }} props
 */
export default function TokenPicker({ moves, state, dice, actor, onMove, onHighlight }) {
  function labelFor(move) {
    const position = state.tokens?.[move.owner]?.[move.index] ?? 0;
    const destination = position === 0
      ? `Token ${move.index + 1}: Leave base`
      : `Token ${move.index + 1}: ${dice} ${dice === 1 ? 'square' : 'squares'}`;
    if (move.owner === actor) return destination;
    const ownerIndex = seatIndex(move.owner);
    const colorName = PALETTE[ownerIndex];
    return `${colorName[0].toUpperCase()}${colorName.slice(1)} · ${destination}`;
  }

  return (
    <div className="flex snap-x gap-2 overflow-x-auto py-1" aria-label="Legal token moves">
      {moves.map((move) => (
        <button
          key={`${move.owner}-${move.index}`}
          type="button"
          onPointerDown={() => onHighlight(move)}
          onPointerCancel={() => onHighlight(null)}
          onPointerLeave={() => onHighlight(null)}
          onClick={() => {
            onHighlight(move);
            onMove(move);
          }}
          className="min-h-12 min-w-12 shrink-0 snap-start rounded-xl border border-slate-600 bg-slate-800 px-4 py-2 text-sm font-semibold text-slate-100 hover:border-emerald-400 active:border-yellow-300 active:bg-slate-700"
        >
          {labelFor(move)}
        </button>
      ))}
    </div>
  );
}
