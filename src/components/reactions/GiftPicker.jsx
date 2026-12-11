import Popup from '../hud/Popup.jsx';
import { QUICK_REACTIONS } from './reactions.js';

export default function GiftPicker({ targetName, open, onClose, onSend, disabled = false }) {
  return (
    <Popup open={open} title={`Send a gift to ${targetName}`} onClose={onClose} maxWidth="max-w-sm">
      <p className="mb-4 text-sm text-slate-400">Choose a reaction for this player.</p>
      <div className="grid grid-cols-3 gap-2">
        {QUICK_REACTIONS.map(({ emoji, label }) => (
          <button
            key={emoji}
            type="button"
            aria-label={`${label} to ${targetName}`}
            disabled={disabled}
            onClick={() => onSend(emoji)}
            className="flex min-h-16 flex-col items-center justify-center gap-1 rounded-2xl border border-white/10 bg-white/[.03] text-xl transition hover:-translate-y-0.5 hover:border-emerald-300/50 hover:bg-emerald-300/[.08] disabled:opacity-40"
          >
            <span aria-hidden="true">{emoji}</span>
            <span className="text-[0.65rem] font-semibold text-slate-400">{label}</span>
          </button>
        ))}
      </div>
    </Popup>
  );
}
