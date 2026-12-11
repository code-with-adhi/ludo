const CHANNELS = ['all', 'team'];

export default function ChannelTabs({ activeChannel, unread, mode, teamColor, onChange }) {
  const channels = mode === 'teams' ? CHANNELS : ['all'];
  return (
    <div role="tablist" aria-label="Chat channels" className="flex gap-2 border-b border-slate-800 pb-2">
      {channels.map((channel) => {
        const active = channel === activeChannel;
        const count = unread[channel] ?? 0;
        const label = channel === 'all' ? 'All' : 'Team';
        const color = channel === 'team' ? teamColor : '#34d399';
        return (
          <button
            key={channel}
            type="button"
            role="tab"
            aria-selected={active}
            aria-label={count ? `${label}, ${count} unread` : label}
            onClick={() => onChange(channel)}
            className={`flex min-h-11 items-center gap-2 rounded-xl border px-3 text-sm font-semibold ${active ? 'bg-slate-800 text-white' : 'border-transparent text-slate-400 hover:text-white'}`}
            style={active ? { borderColor: color } : undefined}
          >
            {label}
            {count > 0 && (
              <span className="grid min-h-5 min-w-5 place-items-center rounded-full bg-slate-700 px-1 text-xs text-white">
                {count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
