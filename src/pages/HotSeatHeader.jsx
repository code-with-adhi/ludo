import { Link } from 'react-router-dom';

export default function HotSeatHeader() {
  return (
    <header className="mx-auto mb-5 flex max-w-6xl flex-wrap items-end justify-between gap-3">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-400">Local game</p>
        <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Ludo Hot-seat</h1>
      </div>
      <Link className="min-h-11 rounded-xl border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:text-white" to="/">
        Home
      </Link>
    </header>
  );
}
