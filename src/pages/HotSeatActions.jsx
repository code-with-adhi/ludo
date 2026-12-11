import { Link } from 'react-router-dom';
import BottomBar from '../components/hud/BottomBar.jsx';
import Dice from '../components/board/Dice.jsx';

/**
 * @param {{ status: string, dice: number | null, disabled: boolean, onRoll: Function, onRestart: Function }} props
 */
export default function HotSeatActions({ status, dice, disabled, onRoll, onRestart }) {
  return (
    <>
      <p className="min-h-6 text-center text-sm font-semibold text-slate-300" aria-live="polite">
        {status}
      </p>
      <BottomBar>
        <div className="col-span-2 flex items-center justify-between gap-3 lg:col-span-1">
          <span className="text-sm text-slate-400">Roll to play</span>
          <Dice value={dice} disabled={disabled} onRoll={onRoll} />
        </div>
        <button
          type="button"
          onClick={onRestart}
          className="min-h-12 rounded-xl border border-slate-700 bg-slate-800 px-4 font-semibold hover:border-emerald-400"
        >
          Restart
        </button>
        <Link
          className="flex min-h-12 items-center justify-center rounded-xl border border-slate-700 px-4 font-semibold text-slate-300 hover:border-slate-500"
          to="/"
        >
          Exit
        </Link>
      </BottomBar>
    </>
  );
}
