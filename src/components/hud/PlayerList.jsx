import { teamCount, teamOf } from '../../game/teams.js';
import { seatIndex } from '../../game/track.js';
import { PALETTE } from '../../game/constants.js';
import VoiceAvatar from '../voice/VoiceAvatar.jsx';

function playerRow(seat, player, state, teamColor, presence, secondsLeft, timeoutMs, voice, mode, team, myTeam) {
  const active = state.turn === seat;
  const left = (state.skips?.[seat] ?? 0) >= 3;
  const seatNumber = Number(seat.slice(1)) + 1;
  const online = presence?.[player.uid]?.online === true;
  const peerStream = voice?.remoteStreams?.[player.uid] ?? null;
  const speakerMode = voice?.speakerMode ?? 'all';
  const speakerMuted = speakerMode === 'off'
    || (speakerMode === 'team' && mode === 'teams' && team !== myTeam);
  const hasTimer = active && Number.isFinite(secondsLeft) && timeoutMs > 0;
  const timerProgress = hasTimer
    ? Math.max(0, Math.min(1, secondsLeft / (timeoutMs / 1000)))
    : 0;
  return (
    <li key={seat} className={`flex min-h-12 items-center gap-2 rounded-xl border px-2.5 text-sm transition-colors ${active ? 'border-white/10 bg-white/[.07] text-white shadow-sm' : 'border-transparent text-slate-300 hover:bg-white/[.03]'}`}>
      {hasTimer ? (
        <span
          role="img"
          aria-label={`${Math.ceil(secondsLeft)} seconds left`}
          className="grid size-5 shrink-0 place-items-center rounded-full p-0.5"
          style={{ background: `conic-gradient(#34d399 ${timerProgress * 360}deg, #334155 0deg)` }}
        >
          <span className="size-3 rounded-full" style={{ backgroundColor: teamColor }} />
        </span>
      ) : (
        <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: teamColor }} aria-hidden="true" />
      )}
      <span
        role="img"
        aria-label={online ? 'Online' : 'Offline'}
        className={`size-2.5 shrink-0 rounded-full ${online ? 'bg-emerald-400' : 'bg-slate-600'}`}
      />
      <VoiceAvatar
        uid={player.uid}
        name={player.name || `Seat ${seatNumber}`}
        color={teamColor}
        micMode={presence?.[player.uid]?.inVoice === true ? presence[player.uid].micMode : 'off'}
        stream={peerStream}
        speakerMuted={speakerMuted}
      />
      <span className="min-w-0 flex-1 truncate">{player.name || `Seat ${seatNumber}`}</span>
      {active && <span className="text-xs text-emerald-300">Turn</span>}
      {left && <span className="text-xs text-rose-300">Left</span>}
    </li>
  );
}

export default function PlayerList({
  N,
  mode,
  teamSize,
  players,
  state,
  presence = {},
  secondsLeft = null,
  timeoutMs = 0,
  voice = null,
  myTeam = null,
}) {
  const seated = Object.entries(players)
    .filter(([seat, player]) => seatIndex(seat) !== null && seatIndex(seat) < N && player?.uid)
    .sort(([first], [second]) => seatIndex(first) - seatIndex(second));

  if (mode !== 'teams') {
    return (
      <section className="rounded-[1.65rem] border border-white/10 bg-gradient-to-br from-slate-900/90 to-slate-950/90 p-4 shadow-[0_16px_40px_#0004]">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-bold">Players</h2>
          <span className="rounded-full border border-white/10 bg-white/[.04] px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-widest text-slate-400">
            {seated.length} seated
          </span>
        </div>
        <ul className="mt-2 space-y-1">
          {seated.map(([seat, player]) => playerRow(
            seat,
            player,
            state,
            PALETTE[seatIndex(seat)],
            presence,
            secondsLeft,
            timeoutMs,
            voice,
            mode,
            seatIndex(seat),
            myTeam,
          ))}
        </ul>
      </section>
    );
  }

  return (
    <section className="rounded-[1.65rem] border border-white/10 bg-gradient-to-br from-slate-900/90 to-slate-950/90 p-4 shadow-[0_16px_40px_#0004]">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-bold">Teams</h2>
        <span className="rounded-full border border-white/10 bg-white/[.04] px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-widest text-slate-400">
          {seated.length} seated
        </span>
      </div>
      <div className="mt-2 space-y-3">
        {Array.from({ length: teamCount(N, teamSize) }, (_, team) => {
          const members = seated.filter(([seat]) => teamOf(seatIndex(seat), N, teamSize) === team);
          return (
            <section key={team} aria-label={`Team ${team + 1}`}>
              <h3 className="mb-1 text-xs font-bold uppercase tracking-wide" style={{ color: PALETTE[team] }}>
                Team {team + 1}
              </h3>
              <ul className="space-y-1">
                {members.map(([seat, player]) => playerRow(
                  seat,
                  player,
                  state,
                  PALETTE[team],
                  presence,
                  secondsLeft,
                  timeoutMs,
                  voice,
                  mode,
                  team,
                  myTeam,
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </section>
  );
}
