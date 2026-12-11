import QuickReactions from '../reactions/QuickReactions.jsx';

const TEXT_EMOTES = ['gg', 'nice', 'oops', 'hurry'];

export default function EmoteBar({ disabled, onSend }) {
  return (
    <div className="space-y-2">
      <div role="group" aria-label="Quick chat emotes" className="flex flex-wrap gap-2">
        {TEXT_EMOTES.map((emote) => (
          <button
            key={emote}
            type="button"
            aria-label={`Send ${emote}`}
            disabled={disabled}
            onClick={() => onSend('emote', emote)}
            className="min-h-11 rounded-xl border border-white/10 bg-white/[0.04] px-3 text-sm font-bold text-slate-200 transition hover:border-emerald-300/60 hover:bg-emerald-300/10 disabled:opacity-40"
          >
            {emote}
          </button>
        ))}
      </div>
      <QuickReactions disabled={disabled} onSend={onSend} />
    </div>
  );
}
