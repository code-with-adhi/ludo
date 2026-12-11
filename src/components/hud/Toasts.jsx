import { useEffect } from 'react';

export default function Toasts({ toasts, onDismiss }) {
  useEffect(() => {
    const timers = toasts.map((toast) => window.setTimeout(() => onDismiss(toast.id), 3500));
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [toasts, onDismiss]);

  return (
    <div className="pointer-events-none fixed bottom-24 left-1/2 z-50 flex w-[min(90vw,24rem)] -translate-x-1/2 flex-col gap-2" aria-live="polite">
      {toasts.map((toast) => (
        <p
          key={toast.id}
          role="status"
          className="pointer-events-auto rounded-xl border border-emerald-400/30 bg-slate-900/95 px-4 py-3 text-center text-sm font-semibold text-slate-100 shadow-xl"
        >
          {toast.message}
        </p>
      ))}
    </div>
  );
}
