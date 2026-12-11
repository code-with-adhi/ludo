import { useRef, useState } from 'react';

function speakerModes(mode) {
  return mode === 'teams' ? ['all', 'off', 'team'] : ['all', 'off'];
}

export default function SpeakerToggle({
  mode,
  speakerMode,
  onModeChange,
  teamColor = '#a78bfa',
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const longPressRef = useRef(false);
  const timerRef = useRef(null);
  const modes = speakerModes(mode);
  const modeName = speakerMode === 'off' ? 'Off' : speakerMode === 'team' ? 'Team' : 'All';
  const color = speakerMode === 'team' ? teamColor : speakerMode === 'all' ? '#34d399' : '#94a3b8';

  function onClick() {
    if (longPressRef.current) {
      longPressRef.current = false;
      return;
    }
    const index = modes.indexOf(speakerMode);
    onModeChange?.(modes[(index + 1) % modes.length]);
  }

  return (
    <div className="relative flex min-w-0 flex-col items-center gap-1">
      <button
        type="button"
        aria-label={`Speaker ${modeName}; tap to cycle, hold for options`}
        aria-pressed={speakerMode !== 'off'}
        onPointerDown={() => {
          longPressRef.current = false;
          timerRef.current = window.setTimeout(() => {
            longPressRef.current = true;
            setMenuOpen(true);
          }, 500);
        }}
        onPointerUp={() => window.clearTimeout(timerRef.current)}
        onPointerLeave={() => window.clearTimeout(timerRef.current)}
        onPointerCancel={() => window.clearTimeout(timerRef.current)}
        onContextMenu={(event) => event.preventDefault()}
        onClick={onClick}
        className="flex min-h-12 min-w-12 items-center justify-center gap-2 rounded-xl border border-slate-700 px-3 text-sm font-semibold text-slate-100 hover:border-emerald-400"
        style={{ borderColor: color }}
      >
        <span aria-hidden="true">🔊</span>
        <span>{modeName}</span>
      </button>
      {menuOpen && (
        <div className="absolute bottom-full z-30 mb-2 w-44 rounded-xl border border-slate-700 bg-slate-950 p-2 shadow-xl">
          <p className="px-2 py-1 text-xs font-semibold uppercase tracking-wide text-slate-400">Hear</p>
          {modes.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => {
                onModeChange?.(item);
                setMenuOpen(false);
              }}
              className="min-h-11 w-full rounded-lg px-3 text-left text-sm text-slate-100 hover:bg-slate-800"
              style={{ color: item === 'team' ? teamColor : undefined }}
            >
              {item === 'off' ? 'Nobody' : item === 'team' ? 'Team only' : 'Everyone'}
              {speakerMode === item ? ' ✓' : ''}
            </button>
          ))}
          <button type="button" onClick={() => setMenuOpen(false)} className="min-h-11 w-full rounded-lg px-3 text-left text-xs text-slate-400 hover:bg-slate-800">
            Close
          </button>
        </div>
      )}
    </div>
  );
}
