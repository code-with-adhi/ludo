import { MAX_SEATS, MIN_SEATS } from '../game/constants.js';
import { teamCount, validTeamSizes } from '../game/teams.js';

const activeClasses = 'border-emerald-400 bg-emerald-400/15 text-emerald-200';
const inactiveClasses = 'border-slate-700 text-slate-300';

function teamLabel(N, size) {
  return Array.from({ length: teamCount(N, size) }, () => size).join('v');
}

/**
 * @param {{ seatCount: number, mode: string, teamSize: number, debug: boolean, onSeatCount: Function, onMode: Function, onTeamSize: Function, onDebug: Function }} props
 */
export default function HotSeatOptions({
  seatCount,
  mode,
  teamSize,
  debug,
  onSeatCount,
  onMode,
  onTeamSize,
  onDebug,
}) {
  const teamSizes = validTeamSizes(seatCount);
  return (
    <section className="mx-auto mb-5 flex max-w-6xl flex-wrap items-center gap-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-3">
      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Seats</p>
        <div className="flex flex-wrap gap-2">
          {Array.from({ length: MAX_SEATS - MIN_SEATS + 1 }, (_, index) => MIN_SEATS + index).map((count) => (
            <button
              key={count}
              type="button"
              aria-pressed={seatCount === count}
              onClick={() => onSeatCount(count)}
              className={`min-h-11 min-w-11 rounded-xl border px-3 font-semibold ${seatCount === count ? activeClasses : inactiveClasses}`}
            >
              {count}
            </button>
          ))}
        </div>
      </div>
      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Mode</p>
        <div className="flex gap-2">
          {['ffa', 'teams'].map((option) => (
            <button
              key={option}
              type="button"
              disabled={option === 'teams' && teamSizes.length === 0}
              aria-pressed={mode === option}
              onClick={() => onMode(option)}
              className={`min-h-11 rounded-xl border px-4 font-semibold capitalize disabled:cursor-not-allowed disabled:opacity-40 ${mode === option ? activeClasses : inactiveClasses}`}
            >
              {option}
            </button>
          ))}
        </div>
        {teamSizes.length === 0 && <p className="mt-1 text-xs text-slate-500">Teams require an even seat count.</p>}
      </div>
      {mode === 'teams' && (
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Teams</p>
          <div className="flex gap-2">
            {teamSizes.map((size) => (
              <button
                key={size}
                type="button"
                aria-pressed={teamSize === size}
                onClick={() => onTeamSize(size)}
                className={`min-h-11 rounded-xl border px-3 font-semibold ${teamSize === size ? activeClasses : inactiveClasses}`}
              >
                {teamLabel(seatCount, size)}
              </button>
            ))}
          </div>
        </div>
      )}
      <label className="ml-auto flex min-h-11 cursor-pointer items-center gap-2 text-sm text-slate-300">
        <input type="checkbox" checked={debug} onChange={(event) => onDebug(event.target.checked)} />
        Debug indexes
      </label>
    </section>
  );
}
