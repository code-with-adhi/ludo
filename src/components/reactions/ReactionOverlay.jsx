import { useEffect, useRef, useState } from 'react';
import { REACTION_EMOJIS } from './reactions.js';
import { seatIndex } from '../../game/track.js';

const REACTION_DURATION = 1900;

function profilePoint(seat, mySeat, N) {
  const index = seatIndex(seat);
  const perspective = typeof mySeat === 'string' ? seatIndex(mySeat) : mySeat;
  if (index === null || !Number.isInteger(perspective)) return [50, 50];
  const angle = Math.PI / 2 + (2 * Math.PI * (index - perspective)) / N;
  return [50 + Math.cos(angle) * 41, 50 + Math.sin(angle) * 41];
}

export default function ReactionOverlay({ events = [], N = 4, mySeat = 0 }) {
  const [active, setActive] = useState([]);
  const seen = useRef(new Set());
  const timers = useRef(new Map());

  useEffect(() => {
    events.forEach((event) => {
      if (!event.id || seen.current.has(event.id) || !REACTION_EMOJIS.has(event.text)) return;
      seen.current.add(event.id);
      const [fromX, fromY] = profilePoint(event.seat, mySeat, N);
      const [toX, toY] = event.targetSeat
        ? profilePoint(event.targetSeat, mySeat, N)
        : [50, 50];
      setActive((current) => {
        return [...current, {
          ...event,
          fromX,
          fromY,
          toX,
          toY,
        }].slice(-6);
      });
      timers.current.set(event.id, window.setTimeout(() => {
        setActive((current) => current.filter((reaction) => reaction.id !== event.id));
        timers.current.delete(event.id);
      }, REACTION_DURATION));
      if (seen.current.size > 200) seen.current.delete(seen.current.values().next().value);
    });
  }, [events]);

  useEffect(() => () => {
    timers.current.forEach((timer) => window.clearTimeout(timer));
    timers.current.clear();
  }, []);

  return (
    <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden" aria-hidden="true">
      {active.map((reaction) => (
        <span
          key={reaction.id}
          className={`reaction-flight ${reaction.text === '💣' ? 'reaction-bomb' : ''}`}
          style={{
            '--from-x': `${reaction.fromX}%`,
            '--from-y': `${reaction.fromY}%`,
            '--to-x': `${reaction.toX}%`,
            '--to-y': `${reaction.toY}%`,
          }}
        >
          {reaction.text}
        </span>
      ))}
    </div>
  );
}
