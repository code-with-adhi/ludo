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
    <section className="mx-auto min-h-screen w-full max-w-5xl px-4 py-6 sm:px-6">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-400">Game room</p>
          <h1 className="mt-2 text-3xl font-bold">Room {roomId}</h1>
          {room.meta && (
            <p className="mt-2 text-sm text-slate-400">
              {room.meta.seatCount} seats · {room.meta.mode === 'teams' ? `${room.meta.teamSize}-seat teams` : 'Free for all'} · {room.meta.status}
            </p>
          )}
        </div>
        <Link className="min-h-11 rounded-xl border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:text-white" to="/">
          Home
        </Link>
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
