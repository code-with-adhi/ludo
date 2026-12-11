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
    <form onSubmit={submit} className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
      <h2 className="text-lg font-semibold">Join a room</h2>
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
          className="mt-2 min-h-12 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 font-mono uppercase tracking-widest text-white"
          placeholder="ABC234"
        />
      </label>
      {error && <p role="alert" className="mt-3 text-sm text-rose-300">{error}</p>}
      <button
        type="submit"
        className="mt-5 min-h-12 w-full rounded-xl border border-slate-600 px-4 font-semibold text-slate-100 hover:border-emerald-400"
      >
        Join room
      </button>
    </form>
  );
}
