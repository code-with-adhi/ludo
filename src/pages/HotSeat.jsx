import Board from '../components/board/Board.jsx';
import TokenPicker from '../components/board/TokenPicker.jsx';
import HotSeatActions from './HotSeatActions.jsx';
import HotSeatHeader from './HotSeatHeader.jsx';
import HotSeatOptions from './HotSeatOptions.jsx';
import useHotSeatGame from '../hooks/useHotSeatGame.js';

export default function HotSeat() {
  const game = useHotSeatGame();

  return (
    <main className="min-h-screen bg-[#0f1115] px-3 py-5 text-slate-100 sm:px-6">
      <HotSeatHeader />
      <HotSeatOptions
        seatCount={game.seatCount}
        mode={game.mode}
        teamSize={game.activeTeamSize}
        debug={game.debug}
        onSeatCount={game.changeSeatCount}
        onMode={game.setMode}
        onTeamSize={game.setTeamSize}
        onDebug={game.setDebug}
      />

      <div className="mx-auto grid max-w-6xl grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-6">
        <Board
          N={game.seatCount}
          mySeat={game.activeSeat}
          state={game.state}
          legalMoves={game.moves}
          dice={game.state.dice ?? game.state.lastRoll?.value ?? null}
          onMoveToken={game.moveToken}
          highlightedMove={game.highlightedMove}
          onHighlight={game.setHighlightedMove}
          debug={game.debug}
        />
        <aside className="flex min-w-0 flex-col gap-3">
          <TokenPicker
            moves={game.moves}
            state={game.state}
            dice={game.state.dice}
            actor={game.state.turn}
            onMove={game.moveToken}
            onHighlight={game.setHighlightedMove}
          />
          <HotSeatActions
            status={game.status}
            dice={game.state.dice ?? game.state.lastRoll?.value ?? null}
            disabled={game.state.phase !== 'roll' || game.state.winner !== null}
            onRoll={game.roll}
            onRestart={game.restart}
          />
        </aside>
      </div>
    </main>
  );
}
