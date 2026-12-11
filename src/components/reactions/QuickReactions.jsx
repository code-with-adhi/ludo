import { QUICK_REACTIONS } from './reactions.js';

export default function QuickReactions({ disabled = false, onSend, compact = false }) {
  return (
    <div
      role="group"
      aria-label="Quick reactions"
      className={`flex gap-1.5 overflow-x-auto py-1 ${compact ? 'justify-center' : ''}`}
    >
      {QUICK_REACTIONS.map(({ emoji, label }) => (
        <button
          key={emoji}
          type="button"
          aria-label={label}
          title={label}
          disabled={disabled}
          onClick={() => onSend('emote', emoji)}
          className="grid size-11 min-h-11 min-w-11 shrink-0 place-items-center rounded-2xl border border-white/10 bg-white/[0.04] text-xl shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-300/60 hover:bg-emerald-300/10 active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {emoji}
        </button>
      ))}
    </div>
  );
}
