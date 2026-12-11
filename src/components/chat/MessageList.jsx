import { useEffect, useRef, useState } from 'react';
import { PALETTE } from '../../game/constants.js';
import { seatIndex, seatKey } from '../../game/track.js';

export default function MessageList({ messages, mySeat, channel, teamColor, players = {} }) {
  const listRef = useRef(null);
  const previousCount = useRef(messages.length);
  const nearBottom = useRef(true);
  const [showNew, setShowNew] = useState(false);
  const mySeatKey = typeof mySeat === 'string'
    ? mySeat
    : Number.isInteger(mySeat) ? seatKey(mySeat) : null;

  useEffect(() => {
    const list = listRef.current;
    previousCount.current = messages.length;
    nearBottom.current = true;
    setShowNew(false);
    if (list) list.scrollTop = list.scrollHeight;
  }, [channel]);

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    if (messages.length > previousCount.current) {
      if (nearBottom.current) {
        list.scrollTop = list.scrollHeight;
        setShowNew(false);
      } else {
        setShowNew(true);
      }
    }
    previousCount.current = messages.length;
  }, [messages]);

  function updateScrollPosition() {
    const list = listRef.current;
    if (!list) return;
    nearBottom.current = list.scrollHeight - list.clientHeight - list.scrollTop <= 80;
    if (nearBottom.current) setShowNew(false);
  }

  function scrollToLatest() {
    const list = listRef.current;
    if (!list) return;
    list.scrollTop = list.scrollHeight;
    nearBottom.current = true;
    setShowNew(false);
  }

  return (
    <div className="relative min-h-0">
      <ul
        ref={listRef}
        aria-label="Messages"
        onScroll={updateScrollPosition}
        className="flex max-h-72 min-h-32 flex-col gap-2 overflow-y-auto overscroll-contain py-2 lg:max-h-80"
      >
        {messages.map((message) => {
          const index = seatIndex(message.seat);
          const own = message.seat === mySeatKey;
          const seatColor = index === null ? '#94a3b8' : PALETTE[index];
          const targetName = message.targetSeat
            ? players[message.targetSeat]?.name || `Seat ${Number(message.targetSeat.slice(1)) + 1}`
            : null;
          return (
            <li
              key={message.id}
              className={`max-w-[88%] break-words rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm [overflow-wrap:anywhere] ${own ? 'ml-auto text-right' : 'mr-auto'}`}
              style={channel === 'team' ? { borderLeftColor: teamColor, borderLeftWidth: 3 } : undefined}
            >
              <div className={`mb-1 flex items-center gap-2 text-xs ${own ? 'justify-end' : ''}`}>
                <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: seatColor }} aria-hidden="true" />
                <span style={{ color: seatColor }}>{message.name}</span>
              </div>
              <p>
                {targetName ? `Gift to ${targetName}: ` : null}
                {message.text}
              </p>
            </li>
          );
        })}
      </ul>
      {showNew && (
        <button
          type="button"
          onClick={scrollToLatest}
          className="absolute bottom-2 left-1/2 min-h-11 -translate-x-1/2 rounded-full border border-emerald-400 bg-slate-900 px-4 text-xs font-semibold text-emerald-200 shadow-lg"
        >
          New messages
        </button>
      )}
    </div>
  );
}
