import { useEffect } from 'react';

export default function Popup({ open, title, onClose, children, maxWidth = 'max-w-xl' }) {
  useEffect(() => {
    if (!open) return undefined;
    function closeOnEscape(event) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [open, onClose]);

  return (
    <div
      aria-hidden={!open}
      className={`fixed inset-0 z-[70] flex items-center justify-center p-3 transition ${open ? 'visible bg-black/75 backdrop-blur-sm' : 'invisible pointer-events-none'}`}
    >
      <button type="button" className="absolute inset-0 size-full cursor-default" aria-label={`Close ${title}`} onClick={onClose} tabIndex={-1} />
      <section
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`relative z-10 flex max-h-[92dvh] w-full ${maxWidth} flex-col rounded-[1.75rem] border border-white/10 bg-[#0b1115] p-4 shadow-[0_30px_90px_#000b] transition duration-200 sm:p-5 ${open ? 'translate-y-0 scale-100 opacity-100' : 'translate-y-3 scale-[.98] opacity-0'}`}
      >
        <header className="mb-3 flex shrink-0 items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold text-white">{title}</h2>
          <button type="button" onClick={onClose} className="grid size-11 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/[.04] text-lg text-slate-300 transition hover:border-white/25 hover:text-white" aria-label={`Close ${title}`}>
            ×
          </button>
        </header>
        {children}
      </section>
    </div>
  );
}
