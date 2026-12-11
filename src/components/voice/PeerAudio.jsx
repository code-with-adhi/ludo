import { useEffect, useRef, useState } from 'react';

function readVolume(uid) {
  try {
    const saved = Number.parseFloat(localStorage.getItem(`ludo-peer-volume-${uid}`) ?? '0.8');
    return Number.isFinite(saved) ? Math.max(0, Math.min(1, saved)) : 0.8;
  } catch {
    return 0.8;
  }
}

function readMuted(uid) {
  try {
    return localStorage.getItem(`ludo-peer-muted-${uid}`) === 'true';
  } catch {
    return false;
  }
}

export default function PeerAudio({ uid, stream, channelMuted = false, controlsOpen = false, onClose }) {
  const audioRef = useRef(null);
  const [volume, setVolume] = useState(() => readVolume(uid));
  const [muted, setMuted] = useState(() => readMuted(uid));

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return undefined;
    audio.srcObject = stream;
    audio.play().catch((error) => {
      if (error?.name !== 'NotAllowedError') console.warn(`Could not play peer audio ${uid}:`, error);
    });
    return () => {
      audio.pause();
      audio.srcObject = null;
    };
  }, [stream, uid]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = volume;
    audio.muted = muted || channelMuted;
  }, [volume, muted, channelMuted]);

  function changeVolume(event) {
    const nextVolume = Number(event.target.value);
    setVolume(nextVolume);
    try {
      localStorage.setItem(`ludo-peer-volume-${uid}`, String(nextVolume));
    } catch (error) {
      console.warn('Could not persist peer volume:', error);
    }
  }

  function toggleMuted() {
    const nextMuted = !muted;
    setMuted(nextMuted);
    try {
      localStorage.setItem(`ludo-peer-muted-${uid}`, String(nextMuted));
    } catch (error) {
      console.warn('Could not persist peer mute:', error);
    }
  }

  return (
    <>
      <audio ref={audioRef} autoPlay playsInline aria-hidden="true" className="sr-only" />
      {controlsOpen && (
        <div className="absolute left-0 top-full z-30 mt-2 w-52 rounded-xl border border-slate-700 bg-slate-950 p-3 shadow-xl">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs text-slate-300">Peer audio</span>
            <button type="button" onClick={onClose} className="min-h-11 min-w-11 rounded-lg text-slate-400 hover:bg-slate-800" aria-label="Close peer audio settings">
              ×
            </button>
          </div>
          <button type="button" onClick={toggleMuted} className="mt-1 min-h-11 w-full rounded-lg px-2 text-left text-sm text-slate-100 hover:bg-slate-800">
            {muted ? 'Unmute locally' : 'Mute locally'}
          </button>
          <label className="block py-2 text-xs text-slate-400">
            Volume
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={volume}
              onChange={changeVolume}
              className="mt-2 w-full accent-emerald-400"
              aria-label="Peer audio volume"
            />
          </label>
          {channelMuted && <p className="text-xs text-amber-300">Muted by speaker mode</p>}
        </div>
      )}
    </>
  );
}
