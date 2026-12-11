import { useRef, useState } from 'react';
import PeerAudio from './PeerAudio.jsx';
import SpeakingRing from './SpeakingRing.jsx';

export default function VoiceAvatar({ uid, name, color, micMode, stream, speakerMuted = false }) {
  const [controlsOpen, setControlsOpen] = useState(false);
  const timerRef = useRef(null);
  const longPressRef = useRef(false);
  const initials = (name || '?').trim().slice(0, 1).toUpperCase();
  const avatar = (
    <button
      type="button"
      aria-label={stream ? `Audio settings for ${name}; hold to open` : `${name} voice status`}
      onPointerDown={() => {
        if (!stream) return;
        longPressRef.current = false;
        timerRef.current = window.setTimeout(() => {
          longPressRef.current = true;
          setControlsOpen(true);
        }, 500);
      }}
      onPointerUp={() => window.clearTimeout(timerRef.current)}
      onPointerLeave={() => window.clearTimeout(timerRef.current)}
      onPointerCancel={() => window.clearTimeout(timerRef.current)}
      onContextMenu={(event) => event.preventDefault()}
      onClick={(event) => {
        if (longPressRef.current) {
          longPressRef.current = false;
          return;
        }
        if (event.detail === 0 && stream) setControlsOpen(true);
      }}
      className="grid size-11 shrink-0 place-items-center rounded-full border border-white/20 text-xs font-bold text-slate-950"
      style={{ backgroundColor: color }}
    >
      {initials}
    </button>
  );

  return (
    <span className="relative inline-flex shrink-0">
      {stream
        ? <SpeakingRing stream={stream} color={color} label={`${name} speaking`}>{avatar}</SpeakingRing>
        : avatar}
      {micMode === 'team' && (
        <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded bg-slate-950 px-1 text-[9px] font-bold text-violet-300">
          TEAM
        </span>
      )}
      {micMode === 'all' && (
        <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded bg-slate-950 px-1 text-[9px] font-bold text-emerald-300">
          ALL
        </span>
      )}
      {stream && (
        <PeerAudio
          uid={uid}
          stream={stream}
          channelMuted={speakerMuted}
          controlsOpen={controlsOpen}
          onClose={() => setControlsOpen(false)}
        />
      )}
    </span>
  );
}
