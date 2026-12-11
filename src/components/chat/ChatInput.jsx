import { useState } from 'react';

export default function ChatInput({ channel, teamColor, disabled, onSend }) {
  const [text, setText] = useState('');
  const isTeam = channel === 'team';

  async function submit(event) {
    event.preventDefault();
    const message = text.trim();
    if (!message || disabled) return;
    const sent = await onSend('text', message);
    if (sent !== false) setText('');
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <label className="sr-only" htmlFor="chat-message">Chat message</label>
      <textarea
        id="chat-message"
        aria-label="Chat message"
        value={text}
        maxLength={300}
        onChange={(event) => setText(event.target.value)}
        placeholder="Write a message..."
        className="min-h-20 w-full resize-y rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
      />
      <div className="flex items-center justify-between gap-2">
        <span
          className="rounded-full border px-3 py-1 text-xs font-semibold"
          style={{
            color: isTeam ? teamColor : '#6ee7b7',
            borderColor: isTeam ? teamColor : '#34d399',
          }}
        >
          To: {isTeam ? 'Team' : 'All'}
        </span>
        <button
          type="submit"
          aria-label="Send message"
          disabled={disabled || !text.trim()}
          className="min-h-11 rounded-xl bg-emerald-500 px-4 text-sm font-bold text-slate-950 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Send
        </button>
      </div>
    </form>
  );
}
