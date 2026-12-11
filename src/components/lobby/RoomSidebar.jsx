import { Link } from 'react-router-dom';

export default function RoomSidebar({
  roomId,
  meta,
  players,
  isHost,
  mySeat,
  busy,
  startReason,
  actionError,
  onCopy,
  onLeave,
  onStart,
}) {
  return (
    <aside className="flex flex-col gap-4">
      <section className="rounded-[1.75rem] border border-white/10 bg-gradient-to-br from-slate-900/95 to-slate-950/95 p-4 shadow-[0_20px_50px_#0005]">
        <h2 className="text-lg font-extrabold">Players ({Object.keys(players).length}/{meta.seatCount})</h2>
        <ul className="mt-3 space-y-2">
          {Array.from({ length: meta.seatCount }, (_, index) => {
            const player = players[`s${index}`];
            return (
              <li key={index} className="flex min-h-11 items-center gap-3 rounded-xl border border-white/5 bg-white/[.02] px-3 text-sm text-slate-300">
                <span className="w-14 text-xs font-bold uppercase tracking-wide text-slate-500">Seat {index + 1}</span>
                <span>{player?.name ?? 'Waiting for player'}</span>
                {player?.uid === meta.hostUid && (
                  <span className="ml-auto text-xs text-emerald-300">Host</span>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="flex flex-col gap-2 rounded-[1.75rem] border border-white/10 bg-gradient-to-br from-slate-900/95 to-slate-950/95 p-4 shadow-[0_20px_50px_#0005]">
        <button
          type="button"
          onClick={onCopy}
          className="min-h-11 rounded-xl border border-slate-700 px-3 font-semibold hover:border-emerald-400"
        >
          Copy invite link
        </button>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(`Join my Ludo room ${roomId}: ${window.location.href}`)}`}
          target="_blank"
          rel="noreferrer"
          className="flex min-h-11 items-center justify-center rounded-xl border border-slate-700 px-3 font-semibold hover:border-emerald-400"
        >
          Share on WhatsApp
        </a>
        {mySeat !== null && meta.status === 'waiting' && (
          <button
            type="button"
            disabled={busy}
            onClick={onLeave}
            className="min-h-11 rounded-xl border border-slate-700 px-3 font-semibold text-slate-300 hover:border-rose-400 disabled:opacity-50"
          >
            Leave seat
          </button>
        )}
        {isHost && (
          <>
            <button
              type="button"
              disabled={busy || Boolean(startReason)}
              onClick={onStart}
              className="min-h-12 rounded-xl bg-emerald-500 px-3 font-bold text-slate-950 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy ? 'Starting...' : 'Start game'}
            </button>
            {startReason && <p className="text-xs text-slate-400">{startReason}</p>}
          </>
        )}
        {actionError && <p role="alert" className="text-sm text-rose-300">{actionError}</p>}
        <Link to="/" className="mt-1 min-h-11 rounded-xl px-3 py-3 text-center text-sm text-slate-400 hover:text-white">
          Back to home
        </Link>
      </section>
    </aside>
  );
}
