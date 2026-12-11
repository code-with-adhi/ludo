import { useState } from 'react';
import { Link } from 'react-router-dom';
import RoomStage from '../components/board/RoomStage.jsx';
import ChatPanel from '../components/chat/ChatPanel.jsx';
import VoiceSettings from '../components/voice/VoiceSettings.jsx';
import { PALETTE } from '../game/constants.js';
import useChat from '../hooks/useChat.js';
import useTurnTimer from '../hooks/useTurnTimer.js';

function ToolbarButton({ label, onClick, disabled = false, badge = 0, children }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="relative grid size-11 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/[.04] text-lg text-slate-200 transition hover:border-emerald-200/40 hover:bg-emerald-200/[.08] disabled:cursor-not-allowed disabled:opacity-40"
    >
      {children}
      {badge > 0 && (
        <span className="absolute -right-1 -top-1 grid min-h-5 min-w-5 place-items-center rounded-full bg-amber-300 px-1 text-[0.6rem] font-black text-slate-950">
          {badge}
        </span>
      )}
    </button>
  );
}

export default function PlayingRoom({
  roomId,
  room,
  game,
  ctx,
  presence = {},
  presenceError = null,
  voice = null,
  voiceEnabled = true,
  isHost = false,
  actionBusy = false,
  actionError = '',
  cleanupError = null,
  onPlayAgain,
}) {
  const [highlightedMove, setHighlightedMove] = useState(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const state = game.state;
  const chat = useChat(roomId, room.mySeat, room.myTeam, ctx.mode);
  const timer = useTurnTimer(state, ctx.rules, roomId);

  if (!state) {
    return <p className="p-6 text-center text-slate-400" role="status">Connecting to the table...</p>;
  }

  const mySeatIndex = typeof room.mySeat === 'string' ? Number(room.mySeat.slice(1)) : room.mySeat;
  const teamColor = PALETTE[ctx.mode === 'teams' ? room.myTeam ?? 0 : mySeatIndex ?? 0];
  const unreadTotal = chat.unread.all + (ctx.mode === 'teams' ? chat.unread.team : 0);
  const roomError = game.error || timer.error || presenceError || actionError || cleanupError;

  return (
    <main className="game-room relative mx-auto flex h-[100dvh] w-full max-w-[1480px] flex-col overflow-hidden px-2 py-2 text-slate-100 sm:px-4 sm:py-3">
      <header className="flex shrink-0 items-center justify-between gap-2 rounded-2xl border border-white/10 bg-slate-950/85 px-2.5 py-2 shadow-lg backdrop-blur sm:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-emerald-300 to-teal-500 text-lg shadow-[0_6px_18px_#10b98144]" aria-hidden="true">🎲</span>
          <div className="min-w-0">
            <p className="truncate text-[0.6rem] font-black uppercase tracking-[0.2em] text-emerald-200">Ludo table</p>
            <h1 className="truncate text-sm font-extrabold sm:text-base">Room {roomId}</h1>
          </div>
        </div>
        <nav aria-label="Game controls" className="flex shrink-0 items-center gap-1.5">
          <ToolbarButton
            label="Open chat"
            onClick={() => {
              chat.markRead(chat.activeChannel);
              setChatOpen(true);
            }}
            badge={unreadTotal}
          >
            💬
          </ToolbarButton>
          <ToolbarButton label="Voice settings" onClick={() => setVoiceOpen(true)} disabled={!voiceEnabled}>
            🎙️
          </ToolbarButton>
          {isHost && room.meta?.status === 'finished' && (
            <button type="button" disabled={actionBusy} onClick={onPlayAgain} className="min-h-11 rounded-xl bg-emerald-300 px-3 text-xs font-extrabold text-slate-950 disabled:opacity-50">
              {actionBusy ? 'Starting…' : 'Play Again'}
            </button>
          )}
          <Link aria-label="Exit room" title="Exit room" className="grid size-11 place-items-center rounded-xl border border-white/10 bg-white/[.04] text-sm font-bold text-slate-300 transition hover:border-white/25 hover:text-white" to="/">
            Exit
          </Link>
        </nav>
      </header>

      <RoomStage
        room={room}
        state={state}
        game={game}
        ctx={ctx}
        presence={presence}
        secondsLeft={timer.secondsLeft}
        reactionEvents={chat.reactionEvents}
        messageEvents={chat.messageEvents}
        highlightedMove={highlightedMove}
        onHighlight={setHighlightedMove}
        onGift={(targetSeat, emoji) => chat.send('emote', emoji, { channel: 'all', targetSeat })}
        giftDisabled={chat.cooldown || chat.sending || room.mySeat == null || state.winner != null}
      />

      {roomError && (
        <p role="alert" className="absolute bottom-2 left-1/2 z-20 max-w-[calc(100%-1rem)] -translate-x-1/2 truncate rounded-xl border border-rose-300/20 bg-slate-950/95 px-3 py-2 text-xs text-rose-100 shadow-lg">
          {roomError}
        </p>
      )}

      <ChatPanel
        chat={chat}
        mode={ctx.mode}
        mySeat={room.mySeat}
        players={room.players}
        teamColor={teamColor}
        open={chatOpen}
        onClose={() => setChatOpen(false)}
      />
      <VoiceSettings
        voice={voice}
        mode={ctx.mode}
        teamColor={teamColor}
        open={voiceOpen}
        onClose={() => setVoiceOpen(false)}
      />
    </main>
  );
}
