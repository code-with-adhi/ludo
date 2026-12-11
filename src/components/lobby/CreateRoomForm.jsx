import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MAX_SEATS, MIN_SEATS } from '../../game/constants.js';
import { teamCount, validTeamSizes } from '../../game/teams.js';
import { createRoom } from '../../services/roomService.js';

function teamLabel(seatCount, size) {
  return Array.from({ length: teamCount(seatCount, size) }, () => size).join('v');
}

export default function CreateRoomForm() {
  const navigate = useNavigate();
  const [name, setName] = useState(() => localStorage.getItem('ludo-player-name') ?? '');
  const [seatCount, setSeatCount] = useState(4);
  const [mode, setMode] = useState('ffa');
  const [teamSize, setTeamSize] = useState(2);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const sizes = validTeamSizes(seatCount);
  const activeTeamSize = sizes.includes(teamSize) ? teamSize : sizes[0];

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    localStorage.setItem('ludo-player-name', name.trim());
    try {
      const roomId = await createRoom({
        name,
        seatCount,
        mode,
        teamSize: activeTeamSize,
      });
      navigate(`/room/${roomId}`);
    } catch (createError) {
      setError(createError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="rounded-[1.75rem] border border-white/10 bg-gradient-to-br from-slate-900/95 to-slate-950/95 p-5 shadow-[0_20px_50px_#0005] sm:p-6">
      <p className="text-[0.65rem] font-black uppercase tracking-[0.2em] text-emerald-200/70">Host a table</p>
      <h2 className="mt-1 text-xl font-extrabold text-white">Create a room</h2>
      <label className="mt-4 block text-sm text-slate-300">
        Your name
        <input
          required
          maxLength={20}
          value={name}
          onChange={(event) => setName(event.target.value)}
          className="mt-2 min-h-12 w-full rounded-xl border border-white/10 bg-slate-950/80 px-3 text-white outline-none transition placeholder:text-slate-600 focus:border-emerald-300/70 focus:ring-2 focus:ring-emerald-300/15"
          placeholder="Name (up to 20 characters)"
        />
      </label>

      <fieldset className="mt-4">
        <legend className="mb-2 text-sm text-slate-300">Seats</legend>
        <div className="flex flex-wrap gap-2">
          {Array.from({ length: MAX_SEATS - MIN_SEATS + 1 }, (_, index) => MIN_SEATS + index).map((count) => (
            <button
              key={count}
              type="button"
              aria-pressed={seatCount === count}
              onClick={() => {
                setSeatCount(count);
                const nextSizes = validTeamSizes(count);
                if (!nextSizes.includes(teamSize)) setTeamSize(nextSizes[0]);
                if (nextSizes.length === 0) setMode('ffa');
              }}
              className={`min-h-11 min-w-11 rounded-xl border px-3 font-bold transition ${seatCount === count ? 'border-emerald-300/70 bg-emerald-300/15 text-emerald-100 shadow-[inset_0_0_0_1px_#6ee7b722]' : 'border-white/10 bg-white/[.02] text-slate-300 hover:border-white/25'}`}
            >
              {count}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="mt-4">
        <legend className="mb-2 text-sm text-slate-300">Mode</legend>
        <div className="flex flex-wrap gap-2">
          {['ffa', 'teams'].map((option) => (
            <button
              key={option}
              type="button"
              disabled={option === 'teams' && sizes.length === 0}
              aria-pressed={mode === option}
              onClick={() => setMode(option)}
              className={`min-h-11 rounded-xl border px-4 font-bold capitalize transition disabled:opacity-40 ${mode === option ? 'border-emerald-300/70 bg-emerald-300/15 text-emerald-100' : 'border-white/10 bg-white/[.02] text-slate-300 hover:border-white/25'}`}
            >
              {option}
            </button>
          ))}
        </div>
        {sizes.length === 0 && (
          <p className="mt-2 text-xs text-slate-400">Teams need an even number of seats (4, 6, or 8).</p>
        )}
      </fieldset>

      {mode === 'teams' && (
        <fieldset className="mt-4">
          <legend className="mb-2 text-sm text-slate-300">Team size</legend>
          <div className="flex flex-wrap gap-2">
            {sizes.map((size) => (
              <button
                key={size}
                type="button"
                aria-pressed={activeTeamSize === size}
                onClick={() => setTeamSize(size)}
                className={`min-h-11 rounded-xl border px-4 font-bold transition ${activeTeamSize === size ? 'border-emerald-300/70 bg-emerald-300/15 text-emerald-100' : 'border-white/10 bg-white/[.02] text-slate-300 hover:border-white/25'}`}
              >
                {teamLabel(seatCount, size)}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      {error && <p role="alert" className="mt-4 text-sm text-rose-300">{error}</p>}
      <button
        type="submit"
        disabled={busy || !name.trim()}
        className="mt-5 min-h-12 w-full rounded-xl bg-gradient-to-r from-emerald-300 to-teal-400 px-4 font-extrabold text-slate-950 shadow-[0_8px_24px_#10b98126] transition hover:-translate-y-0.5 hover:shadow-[0_12px_30px_#10b98140] disabled:cursor-not-allowed disabled:opacity-50"
      >
        {busy ? 'Creating room...' : 'Create room'}
      </button>
    </form>
  );
}
