import { useEffect, useRef, useState } from 'react';

const ROLL_DURATION = 400;

/**
 * @param {{ value: number | null, disabled?: boolean, onRoll: () => void }} props
 */
export default function Dice({ value, disabled = false, onRoll }) {
  const [rolling, setRolling] = useState(false);
  const rollingRef = useRef(false);
  const timer = useRef(null);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  function handleRoll() {
    if (disabled || rollingRef.current) return;
    rollingRef.current = true;
    setRolling(true);
    timer.current = window.setTimeout(() => {
      rollingRef.current = false;
      setRolling(false);
      onRoll();
    }, ROLL_DURATION);
  }

  return (
    <button
      type="button"
      onClick={handleRoll}
      disabled={disabled || rolling}
      aria-label={value === null ? 'Roll die' : `Die shows ${value}; roll again`}
      className={`grid size-16 min-h-16 min-w-16 place-items-center rounded-2xl border-2 border-slate-600 bg-slate-800 text-3xl font-bold text-white shadow-lg transition hover:border-emerald-400 disabled:cursor-not-allowed disabled:opacity-50 ${rolling ? 'dice-roll' : ''}`}
    >
      {value ?? '?'}
    </button>
  );
}
