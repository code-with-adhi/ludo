import BottomBar from './BottomBar.jsx';
import Dice from '../board/Dice.jsx';
import VoiceControls from '../voice/VoiceControls.jsx';
import { seatIndex } from '../../game/track.js';

export default function RoomBottomBar({
  state,
  game,
  mode,
  teamColor,
  voice,
  voiceEnabled,
  unreadTotal,
  onOpenChat,
}) {
  return (
    <BottomBar>
      <div className="col-span-2 flex items-center justify-between gap-3 lg:col-span-1">
        <span className="text-sm text-slate-400">
          {game.isMyTurn ? 'Your roll' : `Seat ${Number(seatIndex(state.turn)) + 1}`}
        </span>
        <Dice
          value={state.dice ?? state.lastRoll?.value ?? null}
          disabled={!game.isMyTurn || state.phase !== 'roll' || game.pending}
          onRoll={game.roll}
        />
      </div>
      {voice && voiceEnabled && (
        <VoiceControls voice={voice} mode={mode} teamColor={teamColor} />
      )}
      <span className="flex min-h-12 items-center justify-center text-xs text-slate-500">
        {game.pending ? 'Syncing move...' : `Move ${state.seq ?? 0}`}
      </span>
      <button
        type="button"
        aria-label={unreadTotal > 0 ? `Open chat, ${unreadTotal} unread` : 'Open chat'}
        onClick={onOpenChat}
        className="col-span-2 flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-700 text-sm font-semibold text-slate-200 hover:border-emerald-400 lg:hidden"
      >
        Chat
        {unreadTotal > 0 && (
          <span className="grid min-h-6 min-w-6 place-items-center rounded-full bg-emerald-500 px-1.5 text-xs font-bold text-slate-950">
            {unreadTotal}
          </span>
        )}
      </button>
    </BottomBar>
  );
}
