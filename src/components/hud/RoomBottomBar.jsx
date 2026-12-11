import BottomBar from './BottomBar.jsx';
import Dice from '../board/Dice.jsx';
import QuickReactions from '../reactions/QuickReactions.jsx';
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
  onSendReaction,
  reactionDisabled,
}) {
  const activeSeat = seatIndex(state.turn);

  return (
    <BottomBar>
      <div className="col-span-2 flex items-center justify-between gap-4 rounded-2xl border border-white/5 bg-black/20 px-4 py-3 lg:col-span-1">
        <div className="min-w-0">
          <p className="text-[0.65rem] font-black uppercase tracking-[0.2em] text-emerald-200/70">
            {game.isMyTurn ? 'Your turn' : `Seat ${Number(activeSeat) + 1}`}
          </p>
          <p className="mt-1 truncate text-sm font-semibold text-slate-200">
            {state.phase === 'move' ? 'Choose a highlighted token' : 'Roll to make your move'}
          </p>
        </div>
        <Dice
          value={state.dice ?? state.lastRoll?.value ?? null}
          disabled={!game.isMyTurn || state.phase !== 'roll' || game.pending}
          onRoll={game.roll}
        />
      </div>
      <div className="col-span-2 rounded-2xl border border-white/5 bg-black/20 px-3 py-2 lg:col-span-1">
        <p className="px-1 text-[0.65rem] font-black uppercase tracking-[0.18em] text-slate-500">Send a reaction</p>
        <QuickReactions disabled={reactionDisabled} onSend={onSendReaction} compact />
      </div>
      {voice && voiceEnabled && (
        <VoiceControls voice={voice} mode={mode} teamColor={teamColor} />
      )}
      <div className="col-span-2 flex items-center justify-between gap-2 lg:col-span-1">
        <span className="pl-1 text-xs font-medium text-slate-500">
          {game.pending ? 'Syncing your move...' : `Move ${state.seq ?? 0}`}
        </span>
        <button
          type="button"
          aria-label={unreadTotal > 0 ? `Open chat, ${unreadTotal} unread` : 'Open chat'}
          onClick={onOpenChat}
          className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[.04] px-4 text-sm font-bold text-slate-100 transition hover:border-emerald-300/50 hover:bg-emerald-300/10 lg:hidden"
        >
          Chat
          {unreadTotal > 0 && (
            <span className="grid min-h-6 min-w-6 place-items-center rounded-full bg-emerald-300 px-1.5 text-xs font-black text-slate-950">
              {unreadTotal}
            </span>
          )}
        </button>
      </div>
    </BottomBar>
  );
}
