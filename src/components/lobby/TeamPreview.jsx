import { teamCount, teamOf } from '../../game/teams.js';
import { seatKey } from '../../game/track.js';
import { PALETTE } from '../../game/constants.js';

export default function TeamPreview({ N, teamSize, players }) {
  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
      <h2 className="text-lg font-semibold">Teams</h2>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {Array.from({ length: teamCount(N, teamSize) }, (_, team) => {
          const members = Array.from({ length: N }, (_, seat) => seat)
            .filter((seat) => teamOf(seat, N, teamSize) === team);
          const names = members.map((seat) => players[seatKey(seat)]?.name || `Seat ${seat + 1} open`);
          return (
            <li
              key={team}
              className="rounded-xl border-l-4 bg-slate-950/70 px-3 py-2"
              style={{ borderColor: PALETTE[team] }}
            >
              <p className="text-sm font-semibold" style={{ color: PALETTE[team] }}>
                Team {team + 1}
              </p>
              <p className="mt-1 text-sm text-slate-300">{names.join(' · ')}</p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
