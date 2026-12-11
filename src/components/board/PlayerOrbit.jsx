import { useState } from 'react';
import { PALETTE } from '../../game/constants.js';
import { teamOf } from '../../game/teams.js';
import { seatIndex, seatKey } from '../../game/track.js';
import Dice from './Dice.jsx';
import GiftPicker from '../reactions/GiftPicker.jsx';
import ProfileMessageToast from '../chat/ProfileMessageToast.jsx';

function playerColor(index, ctx) {
  return ctx.mode === 'teams' ? PALETTE[teamOf(index, ctx.N, ctx.teamSize)] : PALETTE[index];
}

function initials(name) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || '?';
}

export default function PlayerOrbit({
  room,
  state,
  game,
  ctx,
  presence,
  secondsLeft,
  reactionEvents,
  messageEvents = [],
  onGift,
  giftDisabled,
}) {
  const [target, setTarget] = useState(null);
  const myIndex = typeof room.mySeat === 'string' ? seatIndex(room.mySeat) : room.mySeat;
  const mySeatKey = Number.isInteger(myIndex) ? seatKey(myIndex) : null;
  const activeIndex = myIndex ?? seatIndex(state.turn) ?? 0;
  const me = mySeatKey ? room.players[mySeatKey] : null;
  const canMoveOwnToken = game.legalMoves.some((move) => move.owner === state.turn);
  const partnerMove = ctx.mode === 'teams' && state.phase === 'move' && !canMoveOwnToken
    ? game.legalMoves.find((move) => move.owner !== state.turn)
    : null;
  const rollingFor = partnerMove ? room.players[partnerMove.owner]?.name : null;
  const opponents = ctx.seated
    .filter((seat) => seat !== mySeatKey && room.players[seat]?.uid)
    .map((seat) => ({ seat, index: seatIndex(seat), player: room.players[seat] }));

  async function sendGift(emoji) {
    const sent = await onGift(target.seat, emoji);
    if (sent !== false) setTarget(null);
  }

  return (
    <>
      <div className="flex w-full max-w-[680px] shrink-0 flex-wrap items-start justify-center gap-x-1.5 gap-y-1">
        {opponents.map(({ seat, index, player }) => {
          const color = playerColor(index, ctx);
          const isTurn = state.turn === seat;
          const gotGift = reactionEvents?.some((event) => event.targetSeat === seat);
          const progress = Number.isFinite(secondsLeft) && isTurn && ctx.rules.turnTimeoutMs > 0
            ? Math.max(0, Math.min(1, secondsLeft / (ctx.rules.turnTimeoutMs / 1000)))
            : null;
          const initialsText = initials(player.name ?? `Seat ${index + 1}`);

          return (
            <div key={seat} className="relative flex w-12 flex-col items-center">
              <button
                type="button"
                aria-label={`Gift to ${player.name || `Seat ${index + 1}`}`}
                title={`Gift to ${player.name || `Seat ${index + 1}`}`}
                onClick={() => setTarget({ seat, name: player.name || `Seat ${index + 1}` })}
                className={`relative grid size-11 shrink-0 place-items-center rounded-full border-2 text-xs font-black text-white shadow-lg transition hover:scale-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${isTurn ? 'ring-2 ring-white/80 ring-offset-2 ring-offset-[#101815]' : ''} ${gotGift ? 'gift-arrival' : ''}`}
                style={{
                  borderColor: color,
                  backgroundColor: `${color}44`,
                  ...(progress === null ? {} : { background: `conic-gradient(${color} ${progress * 360}deg, #1e293b ${progress * 360}deg)` }),
                }}
              >
                <span className="grid size-8 place-items-center rounded-full bg-[#111820]">{initialsText}</span>
                <span className="absolute -bottom-1 -right-1 grid size-5 place-items-center rounded-full border border-slate-950 bg-amber-300 text-[0.65rem] text-slate-950" aria-hidden="true">🎁</span>
                <span className={`absolute -left-0.5 -top-0.5 size-2.5 rounded-full border border-slate-950 ${presence?.[player.uid]?.online ? 'bg-emerald-300' : 'bg-slate-500'}`} aria-hidden="true" />
              </button>
              <span className="mt-1 max-w-full truncate text-[0.6rem] font-semibold text-slate-400" title={player.name}>
                {player.name || `Seat ${index + 1}`}
              </span>
              <ProfileMessageToast events={messageEvents} seat={seat} mySeat={mySeatKey} />
            </div>
          );
        })}
      </div>

      <div className="flex w-full max-w-[680px] shrink-0 items-center justify-between gap-3 rounded-2xl border border-white/10 bg-slate-950/85 px-3 py-2 shadow-lg backdrop-blur sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className={`grid size-10 shrink-0 place-items-center rounded-full border-2 text-xs font-black text-white ${state.turn === mySeatKey ? 'ring-2 ring-white/80 ring-offset-2 ring-offset-slate-950' : ''}`}
            style={{ borderColor: playerColor(activeIndex, ctx), backgroundColor: `${playerColor(activeIndex, ctx)}55` }}
            aria-label="Your profile"
          >
            {initials(me?.name ?? 'You')}
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-white">{me?.name || 'You'}</p>
            <p className="truncate text-[0.62rem] font-black uppercase tracking-[0.12em] text-slate-500">
              {rollingFor ? `Rolling for ${rollingFor}` : 'Your seat'}
            </p>
          </div>
        </div>
        <Dice
          value={state.dice ?? state.lastRoll?.value ?? null}
          disabled={!game.isMyTurn || state.phase !== 'roll' || game.pending || state.winner != null}
          onRoll={game.roll}
        />
      </div>

      <GiftPicker
        targetName={target?.name ?? ''}
        open={target !== null}
        onClose={() => setTarget(null)}
        onSend={sendGift}
        disabled={giftDisabled}
      />
    </>
  );
}
