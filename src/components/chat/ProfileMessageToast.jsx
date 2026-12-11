import { useEffect, useRef, useState } from 'react';

const MESSAGE_DURATION = 3000;

export default function ProfileMessageToast({ events = [], seat, mySeat }) {
  const [message, setMessage] = useState(null);
  const seen = useRef(new Set());
  const timer = useRef(null);

  useEffect(() => {
    const incoming = events.filter((event) => (
      event?.id
      && event.seat === seat
      && event.seat !== mySeat
      && !seen.current.has(event.id)
    ));
    if (!incoming.length) return undefined;

    incoming.forEach((event) => seen.current.add(event.id));
    const latest = incoming[incoming.length - 1];
    setMessage(latest);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      setMessage((current) => current?.id === latest.id ? null : current);
      timer.current = null;
    }, MESSAGE_DURATION);

    if (seen.current.size > 200) seen.current.delete(seen.current.values().next().value);
    return undefined;
  }, [events, seat, mySeat]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  if (!message) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="profile-message-popover pointer-events-none absolute left-1/2 top-full z-40 mt-1 w-44 -translate-x-1/2 break-words rounded-xl border border-emerald-200/20 bg-slate-950/95 px-3 py-2 text-left text-xs leading-5 text-slate-100 shadow-xl [overflow-wrap:anywhere]"
    >
      <span className="font-bold text-emerald-200">{message.name}: </span>
      {message.text}
    </div>
  );
}
