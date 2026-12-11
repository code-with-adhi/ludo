import { lazy, Suspense } from 'react';
import { isFirebaseConfigured } from '../firebase.js';
import JoinRoomForm from '../components/lobby/JoinRoomForm.jsx';

const CreateRoomForm = lazy(() => import('../components/lobby/CreateRoomForm.jsx'));

export default function Home({ authError = '' }) {
  return (
    <section className="relative mx-auto flex min-h-screen w-full max-w-6xl flex-col justify-center overflow-hidden px-4 py-8 sm:px-6 sm:py-12">
      <div className="pointer-events-none absolute -right-32 top-12 size-80 rounded-full bg-emerald-400/[.06] blur-3xl" aria-hidden="true" />
      <div className="relative">
        <header className="mx-auto mb-8 w-full max-w-4xl">
          <div className="mb-5 flex items-center gap-3">
            <span className="grid size-12 place-items-center rounded-2xl bg-gradient-to-br from-emerald-300 to-teal-500 text-2xl shadow-[0_8px_24px_#10b9813d]" aria-hidden="true">🎲</span>
            <div>
              <p className="text-xs font-black uppercase tracking-[0.24em] text-emerald-200">Multiplayer Ludo</p>
              <p className="mt-1 text-xs font-medium text-slate-500">A little friendly rivalry</p>
            </div>
          </div>
          <h1 className="text-4xl font-black tracking-tight text-white sm:text-6xl">A game night, together.</h1>
          <p className="mt-4 max-w-prose text-base leading-7 text-slate-400 sm:text-lg">
            Create a table, invite your people, and let the dice decide.
          </p>
          <div className="mt-5 flex flex-wrap gap-2 text-xs font-bold text-slate-400">
            {['4–8 players', 'Free-for-all or teams', 'Chat & voice'].map((feature) => (
              <span key={feature} className="rounded-full border border-white/10 bg-white/[.03] px-3 py-2">{feature}</span>
            ))}
          </div>
        </header>
        {!isFirebaseConfigured && (
          <p role="status" className="mx-auto mb-6 w-full max-w-4xl rounded-2xl border border-amber-400/30 bg-amber-400/[.08] p-4 text-sm text-amber-100">
            Firebase is not configured yet. Copy <code>.env.example</code> to <code>.env.local</code> and add your Firebase project settings.
          </p>
        )}
        {authError && (
          <p role="alert" className="mx-auto mb-6 w-full max-w-4xl rounded-2xl border border-rose-400/30 bg-rose-400/[.08] p-4 text-sm text-rose-100">
            Could not sign in to Firebase: {authError}
          </p>
        )}
        <div className="mx-auto grid w-full max-w-4xl gap-4 sm:grid-cols-2">
          <Suspense fallback={<p className="rounded-3xl border border-white/10 p-5 text-slate-400" role="status">Loading room options...</p>}>
            <CreateRoomForm />
          </Suspense>
          <JoinRoomForm />
        </div>
      </div>
    </section>
  );
}
