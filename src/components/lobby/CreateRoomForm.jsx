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
    <form onSubmit={submit} className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
      <h2 className="text-lg font-semibold">Create a room</h2>
      <label className="mt-4 block text-sm text-slate-300">
        Your name
        <input
          required
          maxLength={20}
          value={name}
          onChange={(event) => setName(event.target.value)}
          className="mt-2 min-h-12 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-white"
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
              className={`min-h-11 min-w-11 rounded-xl border px-3 font-semibold ${seatCount === count ? 'border-emerald-400 bg-emerald-400/15 text-emerald-200' : 'border-slate-700 text-slate-300'}`}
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
              className={`min-h-11 rounded-xl border px-4 font-semibold capitalize disabled:opacity-40 ${mode === option ? 'border-emerald-400 bg-emerald-400/15 text-emerald-200' : 'border-slate-700 text-slate-300'}`}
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
                className={`min-h-11 rounded-xl border px-4 font-semibold ${activeTeamSize === size ? 'border-emerald-400 bg-emerald-400/15 text-emerald-200' : 'border-slate-700 text-slate-300'}`}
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
        className="mt-5 min-h-12 w-full rounded-xl bg-emerald-500 px-4 font-bold text-slate-950 hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {busy ? 'Creating room...' : 'Create room'}
      </button>
    </form>
  );
}
