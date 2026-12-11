import { useState } from 'react';
import { Link } from 'react-router-dom';
import Board from '../components/board/Board.jsx';
import ChatPanel from '../components/chat/ChatPanel.jsx';
import TokenPicker from '../components/board/TokenPicker.jsx';
import PlayerList from '../components/hud/PlayerList.jsx';
import RoomBottomBar from '../components/hud/RoomBottomBar.jsx';
import Toasts from '../components/hud/Toasts.jsx';
import TurnBanner from '../components/hud/TurnBanner.jsx';
import { seatIndex } from '../game/track.js';
import { PALETTE } from '../game/constants.js';
import useChat from '../hooks/useChat.js';
import useTurnTimer from '../hooks/useTurnTimer.js';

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
  const state = game.state;
  const chat = useChat(roomId, room.mySeat, room.myTeam, ctx.mode);
  const timer = useTurnTimer(state, ctx.rules, roomId);

  if (!state) {
    return <p className="p-6 text-center text-slate-400" role="status">Synchronizing game...</p>;
  }

  const boardSeat = room.mySeat ?? seatIndex(state.turn) ?? 0;
  const teamColor = PALETTE[ctx.mode === 'teams' ? room.myTeam ?? 0 : room.mySeat ?? 0];
  const unreadTotal = chat.unread.all + (ctx.mode === 'teams' ? chat.unread.team : 0);

  return (
    <main className="mx-auto min-h-screen w-full max-w-6xl px-3 py-5 text-slate-100 sm:px-6">
      <header className="mb-4 flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-400">Live game</p>
          <h1 className="mt-1 text-xl font-bold">Room {roomId}</h1>
        </div>
        <div className="flex items-center gap-2">
          {isHost && room.meta?.status === 'finished' && (
            <button type="button" disabled={actionBusy} onClick={onPlayAgain} className="min-h-11 rounded-xl bg-emerald-500 px-4 font-semibold text-slate-950 disabled:opacity-50">
              {actionBusy ? 'Starting...' : 'Play Again'}
            </button>
          )}
          <Link className="min-h-11 rounded-xl border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:text-white" to="/">
            Exit
          </Link>
        </div>
      </header>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-6">
        <section className="flex min-w-0 flex-col gap-3">
          <TurnBanner
            state={state}
            players={room.players}
            legalMoves={game.legalMoves}
            mySeat={room.mySeat}
            mode={ctx.mode}
          />
          <Board
            N={ctx.N}
            mySeat={boardSeat}
            state={state}
            legalMoves={game.legalMoves}
            dice={state.dice}
            onMoveToken={game.move}
            highlightedMove={highlightedMove}
            onHighlight={setHighlightedMove}
          />
          <TokenPicker
            moves={game.legalMoves}
            state={state}
            dice={state.dice}
            actor={state.turn}
            onMove={game.move}
            onHighlight={setHighlightedMove}
          />
        </section>

        <aside className="flex min-w-0 flex-col gap-3">
          <PlayerList
            N={ctx.N}
            mode={ctx.mode}
            teamSize={ctx.teamSize}
            players={room.players}
            state={state}
            presence={presence}
            secondsLeft={timer.secondsLeft}
            timeoutMs={ctx.rules.turnTimeoutMs}
            voice={voice}
            myTeam={room.myTeam}
          />
          {presenceError && (
            <p role="alert" className="rounded-xl border border-rose-400/30 bg-rose-400/10 p-3 text-sm text-rose-100">
              Could not load presence: {presenceError}
            </p>
          )}
          {timer.error && (
            <p role="alert" className="rounded-xl border border-rose-400/30 bg-rose-400/10 p-3 text-sm text-rose-100">
              Could not skip expired turn: {timer.error}
            </p>
          )}
          {game.error && (
            <p role="alert" className="rounded-xl border border-rose-400/30 bg-rose-400/10 p-3 text-sm text-rose-100">
              {game.error}
            </p>
          )}
          {actionError && (
            <p role="alert" className="rounded-xl border border-rose-400/30 bg-rose-400/10 p-3 text-sm text-rose-100">
              Could not start a new game: {actionError}
            </p>
          )}
          {cleanupError && (
            <p role="alert" className="rounded-xl border border-rose-400/30 bg-rose-400/10 p-3 text-sm text-rose-100">
              Could not clean up old chat and voice signals: {cleanupError}
            </p>
          )}
          {chat.error && !chatOpen && (
            <p role="alert" className="rounded-xl border border-rose-400/30 bg-rose-400/10 p-3 text-sm text-rose-100">
              {chat.error}
            </p>
          )}
          <ChatPanel
            chat={chat}
            mode={ctx.mode}
            mySeat={room.mySeat}
            teamColor={teamColor}
            open={chatOpen}
            onClose={() => setChatOpen(false)}
          />
          <RoomBottomBar
            state={state}
            game={game}
            mode={ctx.mode}
            teamColor={teamColor}
            voice={voice}
            voiceEnabled={voiceEnabled}
            unreadTotal={unreadTotal}
            onOpenChat={() => {
              chat.markRead(chat.activeChannel);
              setChatOpen(true);
            }}
          />
        </aside>
      </div>

      <Toasts toasts={game.toasts} onDismiss={game.dismissToast} />
    </main>
  );
}
