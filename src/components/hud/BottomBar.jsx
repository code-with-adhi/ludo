/**
 * @param {{ children: import('react').ReactNode }} props
 */
export default function BottomBar({ children }) {
  return (
    <div className="grid grid-cols-2 gap-3 rounded-[1.65rem] border border-white/10 bg-gradient-to-br from-slate-900/95 to-slate-950/95 p-3 shadow-[0_16px_40px_#0005] sm:p-4 lg:grid-cols-1">
      {children}
    </div>
  );
}
