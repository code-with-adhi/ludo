import { useEffect, useRef, useState } from 'react';

const ROLL_DURATION = 400;
const ROLL_FACES = [2, 5, 1, 6, 3, 4];
const PIPS = {
  1: [5],
  2: [1, 9],
  3: [1, 5, 9],
  4: [1, 3, 7, 9],
  5: [1, 3, 5, 7, 9],
  6: [1, 3, 4, 6, 7, 9],
};

/**
 * @param {{ value: number | null, disabled?: boolean, onRoll: () => void }} props
 */
export default function Dice({ value, disabled = false, onRoll }) {
  const [rolling, setRolling] = useState(false);
  const [rollFace, setRollFace] = useState(1);
  const rollingRef = useRef(false);
  const timers = useRef([]);

  useEffect(() => () => timers.current.forEach(window.clearTimeout), []);

  function handleRoll() {
    if (disabled || rollingRef.current) return;
    rollingRef.current = true;
    setRolling(true);
    let faceIndex = 0;
    timers.current.push(window.setInterval(() => {
      faceIndex = (faceIndex + 1) % ROLL_FACES.length;
      setRollFace(ROLL_FACES[faceIndex]);
    }, 60));
    timers.current.push(window.setTimeout(() => {
      timers.current.forEach((timer) => {
        window.clearTimeout(timer);
        window.clearInterval(timer);
      });
      timers.current = [];
      rollingRef.current = false;
      setRolling(false);
      onRoll();
    }, ROLL_DURATION));
  }

  const face = rolling ? rollFace : value;

  return (
    <div className="flex flex-col items-center gap-1">
      <button
        type="button"
        onClick={handleRoll}
        disabled={disabled || rolling}
        aria-label={rolling ? 'Rolling die' : value === null ? 'Roll die' : `Die shows ${value}; roll again`}
        aria-busy={rolling}
        className={`dice-button grid size-[4.5rem] min-h-16 min-w-16 place-items-center rounded-[1.35rem] border border-white/80 bg-gradient-to-br from-white via-slate-100 to-slate-300 text-slate-950 shadow-[0_8px_0_#64748b,0_14px_28px_#0008] transition enabled:hover:-translate-y-0.5 enabled:hover:shadow-[0_10px_0_#64748b,0_16px_30px_#0009] disabled:cursor-not-allowed disabled:opacity-70 ${rolling ? 'dice-roll' : ''}`}
      >
        <span className="dice-face grid size-12 grid-cols-3 grid-rows-3 gap-1 p-1" aria-hidden="true">
          {Array.from({ length: 9 }, (_, index) => {
            const pipIndex = index + 1;
            const visible = face !== null && PIPS[face]?.includes(pipIndex);
            return (
              <span
                key={pipIndex}
                className={`die-pip grid place-items-center rounded-full ${visible ? 'bg-slate-900' : ''}`}
              >
                {face === null && pipIndex === 5 ? <span className="text-sm font-black text-slate-900">?</span> : null}
              </span>
            );
          })}
        </span>
      </button>
      <span className="text-[0.65rem] font-black uppercase tracking-[0.24em] text-emerald-200" aria-live="polite">
        {rolling ? 'Rolling' : 'Roll'}
      </span>
    </div>
  );
}
