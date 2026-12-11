import { Link } from 'react-router-dom';
import SeatPicker from '../components/lobby/SeatPicker.jsx';
import TeamPreview from '../components/lobby/TeamPreview.jsx';
import RoomSidebar from '../components/lobby/RoomSidebar.jsx';

export default function RoomLobby({
  roomId,
  room,
  presenceError,
  name,
  onNameChange,
  busy,
  startReason,
  actionError,
  onClaim,
  onCopy,
  onLeave,
  onStart,
}) {
  return (
    <section className="mx-auto min-h-screen w-full max-w-6xl px-3 py-5 text-slate-100 sm:px-6 sm:py-7">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-4 rounded-[1.75rem] border border-white/10 bg-slate-950/75 px-4 py-4 shadow-lg backdrop-blur sm:px-5">
        <div className="flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-2xl bg-gradient-to-br from-emerald-300 to-teal-500 text-xl shadow-[0_6px_18px_#10b98144]" aria-hidden="true">🎲</span>
          <div>
            <p className="text-xs font-black uppercase tracking-[0.2em] text-emerald-200">Game room</p>
            <h1 className="mt-1 text-2xl font-extrabold">Room {roomId}</h1>
          </div>
        </div>
        <Link className="flex min-h-11 items-center rounded-xl border border-white/10 bg-white/[.04] px-4 text-sm font-bold text-slate-300 transition hover:border-white/25 hover:text-white" to="/">
          Home
        </Link>
        {room.meta && (
          <p className="w-full text-sm text-slate-400 sm:pl-14">
            {room.meta.seatCount} seats · {room.meta.mode === 'teams' ? `${room.meta.teamSize}-seat teams` : 'Free for all'} · {room.meta.status}
          </p>
        )}
      </header>

      {room.error && (
        <p role="alert" className="mb-4 rounded-xl border border-rose-400/30 bg-rose-400/10 p-4 text-rose-100">
          Could not load this room: {room.error}
        </p>
      )}
      {presenceError && (
        <p role="alert" className="mb-4 rounded-xl border border-rose-400/30 bg-rose-400/10 p-4 text-rose-100">
          Could not load presence: {presenceError}
        </p>
      )}
      {!room.error && room.meta && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="flex flex-col gap-4">
            {room.meta.status === 'waiting' && (
              <>
                <label className="block rounded-2xl border border-slate-800 bg-slate-900/70 p-4 text-sm text-slate-300">
                  Your name
                  <input
                    value={name}
                    maxLength={20}
                    onChange={onNameChange}
                    className="mt-2 min-h-12 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-white"
                    placeholder="Name (up to 20 characters)"
                  />
                </label>
                <SeatPicker
                  N={room.meta.seatCount}
                  mode={room.meta.mode}
                  teamSize={room.meta.teamSize}
                  players={room.players}
                  mySeat={room.mySeat}
                  uid={room.uid}
                  disabled={busy || !name.trim()}
                  onClaim={onClaim}
                />
              </>
            )}
            {room.meta.mode === 'teams' && (
              <TeamPreview N={room.meta.seatCount} teamSize={room.meta.teamSize} players={room.players} />
            )}
          </div>
          <RoomSidebar
            roomId={roomId}
            meta={room.meta}
            players={room.players}
            isHost={room.isHost}
            mySeat={room.mySeat}
            busy={busy}
            startReason={startReason}
            actionError={actionError}
            onCopy={onCopy}
            onLeave={onLeave}
            onStart={onStart}
          />
        </div>
      )}
    </section>
  );
}
