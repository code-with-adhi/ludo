import Popup from '../hud/Popup.jsx';
import VoiceControls from './VoiceControls.jsx';

export default function VoiceSettings({ open, onClose, voice, mode, teamColor }) {
  return (
    <Popup open={open} title="Voice settings" onClose={onClose} maxWidth="max-w-md">
      <p className="mb-4 text-sm leading-6 text-slate-400">
        Join voice when you’re ready. Microphone and speaker modes can be changed independently.
      </p>
      {voice ? (
        <VoiceControls voice={voice} mode={mode} teamColor={teamColor} />
      ) : (
        <p className="rounded-2xl border border-white/10 bg-white/[.03] p-4 text-sm text-slate-400">
          Voice is unavailable for this game.
        </p>
      )}
    </Popup>
  );
}
