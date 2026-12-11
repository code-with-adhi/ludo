import { boardGeometry } from '../../game/boardGeometry.js';
import { PALETTE } from '../../game/constants.js';
import { teamOf } from '../../game/teams.js';
import { seatKey } from '../../game/track.js';

function playerName(players, seat, emptyLabel = 'Open') {
  return players[seat]?.name || emptyLabel;
}

export default function SeatPicker({
  N,
  mode,
  teamSize,
  players,
  mySeat,
  uid,
  disabled,
  onClaim,
}) {
  const geometry = boardGeometry(N);

  function choose(seat) {
    if (!disabled && (!players[seat] || players[seat].uid === uid)) onClaim(seat);
  }

  return (
    <section className="rounded-[1.75rem] border border-white/10 bg-gradient-to-br from-slate-900/95 to-slate-950/95 p-4 shadow-[0_20px_50px_#0005] sm:p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-lg font-extrabold">Choose a seat</h2>
        <span className="text-xs font-semibold text-slate-500">Tap an open base</span>
      </div>
      <svg
        role="group"
        aria-label={`${N}-seat room board`}
        viewBox={geometry.viewBox.join(' ')}
        className="mx-auto block max-h-[50vh] w-full max-w-sm rounded-2xl border border-white/10 bg-[#101815] shadow-inner"
      >
        {geometry.track.map((cell) => (
          <polygon
            key={cell.id}
            points={cell.polygon.map(([x, y]) => `${x},${y}`).join(' ')}
            fill={PALETTE[Math.floor(cell.abs / 13)]}
            fillOpacity="0.22"
            stroke="#0f1115"
            strokeWidth="0.06"
          />
        ))}
        {geometry.centerPolygon.map((point, index) => (
          <polygon
            key={`center-${index}`}
            points={`0,0 ${point.join(',')} ${geometry.centerPolygon[(index + 1) % N].join(',')}`}
            fill={PALETTE[index]}
            fillOpacity="0.25"
          />
        ))}
        {Object.entries(geometry.bases).map(([seat, base]) => {
          const index = Number(seat.slice(1));
          const occupied = players[seat];
          const available = !occupied || occupied.uid === uid;
          const outline = mode === 'teams'
            ? PALETTE[teamOf(index, N, teamSize)]
            : PALETTE[index];
          const isSelected = mySeat === index;
          const label = `${seatKey(index)} · ${playerName(players, seat)}${isSelected ? ' (you)' : ''}`;
          return (
            <g
              key={seat}
              role="button"
              tabIndex={available && !disabled ? 0 : -1}
              aria-label={label}
              aria-disabled={!available || disabled}
              onClick={() => choose(index)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  choose(index);
                }
              }}
              className={available && !disabled ? 'cursor-pointer' : 'cursor-not-allowed'}
            >
              <title>{available ? `Claim ${label}` : `${label}, occupied`}</title>
              <circle
                cx={base.center[0]}
                cy={base.center[1]}
                r={base.radius}
                fill={PALETTE[index]}
                fillOpacity={occupied ? 0.6 : 0.17}
                stroke={outline}
                strokeWidth={isSelected ? 0.3 : 0.18}
              />
              <text
                x={base.center[0]}
                y={base.center[1] - 0.12}
                textAnchor="middle"
                fontSize={Math.min(0.52, base.radius * 0.28)}
                fill="white"
                pointerEvents="none"
              >
                {seat.toUpperCase()}
              </text>
              <text
                x={base.center[0]}
                y={base.center[1] + 0.5}
                textAnchor="middle"
                fontSize={Math.min(0.3, base.radius * 0.16)}
                fill="white"
                pointerEvents="none"
              >
                {playerName(players, seat).slice(0, 12)}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {Array.from({ length: N }, (_, index) => {
          const seat = seatKey(index);
          const occupied = players[seat];
          const available = !occupied || occupied.uid === uid;
          return (
            <button
              key={seat}
              type="button"
              disabled={disabled || !available}
              onClick={() => choose(index)}
              className={`min-h-11 rounded-xl border px-3 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-50 ${mySeat === index ? 'border-emerald-300/70 bg-emerald-300/15 text-emerald-100' : 'border-white/10 bg-white/[.02] text-slate-300 hover:border-white/25'}`}
            >
              {`Seat ${index + 1}: ${playerName(players, seat)}`}
            </button>
          );
        })}
      </div>
    </section>
  );
}
