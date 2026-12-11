export default function RoomFeedback({ presenceError, timerError, gameError, actionError, cleanupError, chatError }) {
  const messages = [
    presenceError && `Could not load presence: ${presenceError}`,
    timerError && `Could not skip expired turn: ${timerError}`,
    gameError,
    actionError && `Could not start a new game: ${actionError}`,
    cleanupError && `Could not clean up old chat and voice signals: ${cleanupError}`,
    chatError,
  ].filter(Boolean);

  return messages.map((message, index) => (
    <p
      key={`${index}-${message}`}
      role="alert"
      className="rounded-2xl border border-rose-300/20 bg-rose-400/[.08] p-3 text-sm text-rose-100"
    >
      {message}
    </p>
  ));
}
