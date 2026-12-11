import Board from './Board.jsx';
import PlayerOrbit from './PlayerOrbit.jsx';
import ReactionOverlay from '../reactions/ReactionOverlay.jsx';
import { seatIndex } from '../../game/track.js';

export default function RoomStage({
  room,
  state,
  game,
  ctx,
  presence,
  secondsLeft,
  reactionEvents,
  messageEvents,
  highlightedMove,
  onHighlight,
  onGift,
  giftDisabled,
}) {
  const boardSeat = room.mySeat ?? seatIndex(state.turn) ?? 0;

  return (
    <section className="flex min-h-0 w-full flex-1 flex-col items-center justify-between gap-1">
      <PlayerOrbit
        room={room}
        state={state}
        game={game}
        ctx={ctx}
        presence={presence}
        secondsLeft={secondsLeft}
        reactionEvents={reactionEvents}
        messageEvents={messageEvents}
        onGift={onGift}
        giftDisabled={giftDisabled}
      />
      <div className="game-board-frame relative min-h-0 shrink-0">
        <Board
          N={ctx.N}
          mySeat={boardSeat}
          state={state}
          legalMoves={game.legalMoves}
          dice={state.dice}
          onMoveToken={game.move}
          highlightedMove={highlightedMove}
          onHighlight={onHighlight}
        />
        <ReactionOverlay events={reactionEvents} N={ctx.N} mySeat={boardSeat} />
      </div>
    </section>
  );
}
