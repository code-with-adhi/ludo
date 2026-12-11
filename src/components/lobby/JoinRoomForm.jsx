import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

const ROOM_CODE = /^[A-HJ-NP-Z2-9]{6}$/;

export default function JoinRoomForm() {
  const navigate = useNavigate();
  const [roomId, setRoomId] = useState('');
  const [error, setError] = useState('');

  function submit(event) {
    event.preventDefault();
    const code = roomId.trim().toUpperCase();
    if (!ROOM_CODE.test(code)) {
      setError('Enter a valid six-character room code.');
      return;
    }
    navigate(`/room/${code}`);
  }

  return (
    <form onSubmit={submit} className="rounded-[1.75rem] border border-white/10 bg-gradient-to-br from-slate-900/95 to-slate-950/95 p-5 shadow-[0_20px_50px_#0005] sm:p-6">
      <p className="text-[0.65rem] font-black uppercase tracking-[0.2em] text-amber-200/70">Got an invite?</p>
      <h2 className="mt-1 text-xl font-extrabold text-white">Join a room</h2>
      <label className="mt-4 block text-sm text-slate-300">
        Room code
        <input
          required
          maxLength={6}
          value={roomId}
          onChange={(event) => {
            setRoomId(event.target.value.toUpperCase());
            setError('');
          }}
          className="mt-2 min-h-12 w-full rounded-xl border border-white/10 bg-slate-950/80 px-3 font-mono font-bold uppercase tracking-[0.25em] text-white outline-none transition placeholder:font-normal placeholder:tracking-widest placeholder:text-slate-600 focus:border-amber-300/70 focus:ring-2 focus:ring-amber-300/15"
          placeholder="ABC234"
        />
      </label>
      {error && <p role="alert" className="mt-3 text-sm text-rose-300">{error}</p>}
      <button
        type="submit"
        className="mt-5 min-h-12 w-full rounded-xl border border-white/10 bg-white/[.04] px-4 font-bold text-slate-100 transition hover:border-amber-200/50 hover:bg-amber-200/[.06]"
      >
        Join room
      </button>
    </form>
  );
}
