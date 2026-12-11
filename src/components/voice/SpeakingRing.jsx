import useSpeaking from '../../hooks/useSpeaking.js';

export default function SpeakingRing({ stream, color = '#34d399', children, label = 'Speaking' }) {
  const speaking = useSpeaking(stream);
  return (
    <span className="relative inline-flex shrink-0">
      {children}
      {speaking && (
        <span
          aria-label={label}
          className="pointer-events-none absolute -inset-1 rounded-full border-2"
          style={{ borderColor: color }}
        />
      )}
    </span>
  );
}
