const EMOTES = ['gg', 'nice', 'oops', 'hurry', '😂', '🔥'];

export default function EmoteBar({ disabled, onSend }) {
  return (
    <div aria-label="Quick emotes" className="flex flex-wrap gap-2">
      {EMOTES.map((emote) => (
        <button
          key={emote}
          type="button"
          aria-label={`Send ${emote}`}
          disabled={disabled}
          onClick={() => onSend('emote', emote)}
          className="min-h-11 min-w-11 rounded-xl border border-slate-700 bg-slate-900 px-3 text-sm font-semibold text-slate-200 hover:border-emerald-400 disabled:opacity-50"
        >
          {emote}
        </button>
      ))}
    </div>
  );
}
