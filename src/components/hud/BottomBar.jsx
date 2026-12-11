/**
 * @param {{ children: import('react').ReactNode }} props
 */
export default function BottomBar({ children }) {
  return (
    <div className="grid grid-cols-2 gap-3 rounded-2xl border border-slate-800 bg-slate-900/80 p-3 lg:grid-cols-1">
      {children}
    </div>
  );
}
