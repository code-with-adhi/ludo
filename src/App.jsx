import { lazy, Suspense, useEffect, useState } from 'react';
import { Route, Routes } from 'react-router-dom';
import { ensureSignedIn, isFirebaseConfigured } from './firebase.js';
import Home from './pages/Home.jsx';

const HotSeat = lazy(() => import('./pages/HotSeat.jsx'));
const Room = lazy(() => import('./pages/Room.jsx'));

export default function App() {
  const [authError, setAuthError] = useState('');

  useEffect(() => {
    if (!isFirebaseConfigured) return undefined;

    let active = true;
    ensureSignedIn().then(
      (user) => console.info('Signed in anonymously:', user.uid),
      (error) => {
        console.error('Firebase sign-in failed:', error);
        if (active) setAuthError(error.message);
      },
    );

    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="min-h-screen bg-[#0f1115] text-slate-100">
      <Routes>
        <Route path="/" element={<Home authError={authError} />} />
        <Route
          path="/dev/hotseat"
          element={(
            <Suspense fallback={<p className="p-6 text-slate-400" role="status">Loading hot-seat game...</p>}>
              <HotSeat />
            </Suspense>
          )}
        />
        <Route
          path="/room/:roomId"
          element={(
            <Suspense fallback={<p className="p-6 text-slate-400" role="status">Loading room...</p>}>
              <Room />
            </Suspense>
          )}
        />
        <Route path="*" element={<Home />} />
      </Routes>
    </main>
  );
}
