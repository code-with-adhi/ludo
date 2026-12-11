import MicToggle from './MicToggle.jsx';
import SpeakerToggle from './SpeakerToggle.jsx';

export default function VoiceControls({ voice, mode, teamColor }) {
  return (
    <>
      <div className="col-span-2 flex flex-wrap items-center justify-center gap-2 lg:col-span-1">
        <MicToggle
          status={voice.status}
          mode={mode}
          onJoin={voice.join}
          onLeave={voice.leave}
          micMode={voice.micMode}
          onModeChange={voice.setMicMode}
          teamColor={teamColor}
          holdToTalkEnabled={voice.holdToTalkEnabled}
          onHoldToTalkEnabledChange={voice.setHoldToTalkEnabled}
          onHoldStart={voice.startHoldToTalk}
          onHoldEnd={voice.stopHoldToTalk}
        />
        <SpeakerToggle
          mode={mode}
          speakerMode={voice.speakerMode}
          onModeChange={voice.setSpeakerMode}
          teamColor={teamColor}
        />
      </div>
      {voice.error && voice.status !== 'live' && (
        <p role="alert" className="col-span-2 rounded-xl border border-rose-400/30 bg-rose-400/10 p-3 text-sm text-rose-100 lg:col-span-1">
          {voice.error}
        </p>
      )}
      {voice.micInterrupted && (
        <p role="status" className="col-span-2 rounded-xl border border-amber-400/30 bg-amber-400/10 p-3 text-sm text-amber-100 lg:col-span-1">
          {voice.error || 'Mic interrupted. Reconnecting...'}
        </p>
      )}
      {voice.showEarphonesTip && (
        <p role="status" className="col-span-2 flex items-center justify-between gap-2 rounded-xl border border-sky-400/30 bg-sky-400/10 p-3 text-sm text-sky-100 lg:col-span-1">
          Earphones recommended for clearer voice chat.
          <button type="button" className="min-h-11 px-2 text-sky-200" onClick={voice.dismissEarphonesTip} aria-label="Dismiss earphones tip">
            ×
          </button>
        </p>
      )}
    </>
  );
}
