import { useRef, useState } from 'react';

function micModes(mode) {
  return mode === 'teams' ? ['off', 'team', 'all'] : ['off', 'all'];
}

export default function MicToggle({
  status,
  mode,
  onJoin,
  onLeave,
  micMode,
  onModeChange,
  teamColor = '#a78bfa',
  holdToTalkEnabled = false,
  onHoldToTalkEnabledChange,
  onHoldStart,
  onHoldEnd,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const longPressRef = useRef(false);
  const timerRef = useRef(null);
  const modes = micModes(mode);
  const modeName = micMode === 'off' ? 'Off' : micMode === 'team' ? 'Team' : 'All';
  const color = micMode === 'team' ? teamColor : micMode === 'all' ? '#34d399' : '#94a3b8';

  function clearLongPress() {
    window.clearTimeout(timerRef.current);
  }

  function onPointerDown() {
    longPressRef.current = false;
    timerRef.current = window.setTimeout(() => {
      longPressRef.current = true;
      setMenuOpen(true);
    }, 500);
  }

  function onClick() {
    if (longPressRef.current) {
      longPressRef.current = false;
      return;
    }
    if (status !== 'live') {
      onJoin?.();
      return;
    }
    const index = modes.indexOf(micMode);
    onModeChange?.(modes[(index + 1) % modes.length]);
  }

  return (
    <div className="relative flex min-w-0 flex-col items-center gap-1">
      <button
        type="button"
        aria-label={status === 'live' ? `Microphone ${modeName}; tap to cycle, hold for options` : 'Join voice chat'}
        aria-pressed={status === 'live' && micMode !== 'off'}
        disabled={status === 'joining'}
        onPointerDown={onPointerDown}
        onPointerUp={clearLongPress}
        onPointerLeave={clearLongPress}
        onPointerCancel={clearLongPress}
        onContextMenu={(event) => event.preventDefault()}
        onClick={onClick}
        className="flex min-h-12 min-w-12 items-center justify-center gap-2 rounded-xl border border-slate-700 px-3 text-sm font-semibold text-slate-100 hover:border-emerald-400 disabled:opacity-50"
        style={{ borderColor: status === 'live' ? color : undefined }}
      >
        <span aria-hidden="true">{status === 'joining' ? '…' : '🎙'}</span>
        <span>{status === 'live' ? modeName : status === 'joining' ? 'Joining' : 'Mic'}</span>
      </button>
      {status === 'live' && holdToTalkEnabled && (
        <button
          type="button"
          className="min-h-11 rounded-lg border border-slate-700 px-3 text-xs text-slate-300 active:border-emerald-400 active:text-white"
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture?.(event.pointerId);
            onHoldStart?.();
          }}
          onPointerUp={onHoldEnd}
          onPointerLeave={onHoldEnd}
          onPointerCancel={onHoldEnd}
          onLostPointerCapture={onHoldEnd}
          onKeyDown={(event) => {
            if (event.key === ' ' || event.key === 'Enter') onHoldStart?.();
          }}
          onKeyUp={(event) => {
            if (event.key === ' ' || event.key === 'Enter') onHoldEnd?.();
          }}
        >
          Hold to talk
        </button>
      )}
      {status === 'live' && (
        <button type="button" className="sr-only" onClick={onLeave}>Leave voice chat</button>
      )}
      {menuOpen && (
        <div className="absolute bottom-full z-30 mb-2 w-48 rounded-xl border border-slate-700 bg-slate-950 p-2 shadow-xl">
          <p className="px-2 py-1 text-xs font-semibold uppercase tracking-wide text-slate-400">Microphone</p>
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
              {item === 'off' ? 'Off' : item === 'team' ? 'Team only' : 'Everyone'}
              {micMode === item ? ' ✓' : ''}
            </button>
          ))}
          <button
            type="button"
            onClick={() => onHoldToTalkEnabledChange?.(!holdToTalkEnabled)}
            className="mt-1 min-h-11 w-full rounded-lg border-t border-slate-800 px-3 text-left text-sm text-slate-300 hover:bg-slate-800"
          >
            Hold-to-talk {holdToTalkEnabled ? 'On' : 'Off'}
          </button>
          <button
            type="button"
            onClick={() => {
              onLeave?.();
              setMenuOpen(false);
            }}
            className="min-h-11 w-full rounded-lg px-3 text-left text-sm text-rose-300 hover:bg-slate-800"
          >
            Leave voice chat
          </button>
          <button
            type="button"
            onClick={() => setMenuOpen(false)}
            className="min-h-11 w-full rounded-lg px-3 text-left text-xs text-slate-400 hover:bg-slate-800"
          >
            Close
          </button>
        </div>
      )}
    </div>
  );
}
