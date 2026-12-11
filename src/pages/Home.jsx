import { lazy, Suspense } from 'react';
import { isFirebaseConfigured } from '../firebase.js';
import JoinRoomForm from '../components/lobby/JoinRoomForm.jsx';

const CreateRoomForm = lazy(() => import('../components/lobby/CreateRoomForm.jsx'));

export default function Home({ authError = '' }) {
  return (
    <section className="mx-auto flex min-h-screen w-full max-w-5xl flex-col justify-center px-4 py-10 sm:px-6">
      <div className="mx-auto mb-8 w-full max-w-2xl">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-400">Multiplayer Ludo</p>
        <h1 className="mt-3 text-4xl font-bold tracking-tight">A game night, together.</h1>
        <p className="mt-4 max-w-prose leading-7 text-slate-400">
          Create a room for friends or join with a six-character room code.
        </p>
      </div>
      {!isFirebaseConfigured && (
        <p role="status" className="mx-auto mb-6 w-full max-w-2xl rounded-xl border border-amber-400/30 bg-amber-400/10 p-4 text-sm text-amber-100">
          Firebase is not configured yet. Copy <code>.env.example</code> to <code>.env.local</code> and add your Firebase project settings.
        </p>
      )}
      {authError && (
        <p role="alert" className="mx-auto mb-6 w-full max-w-2xl rounded-xl border border-rose-400/30 bg-rose-400/10 p-4 text-sm text-rose-100">
          Could not sign in to Firebase: {authError}
        </p>
      )}
      <div className="mx-auto grid w-full max-w-2xl gap-4 sm:grid-cols-2">
        <Suspense fallback={<p className="rounded-2xl border border-slate-800 p-5 text-slate-400" role="status">Loading room options...</p>}>
          <CreateRoomForm />
        </Suspense>
        <JoinRoomForm />
      </div>
    </section>
  );
}
