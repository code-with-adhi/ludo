import { useEffect, useState } from 'react';
import ChannelTabs from './ChannelTabs.jsx';
import ChatInput from './ChatInput.jsx';
import EmoteBar from './EmoteBar.jsx';
import MessageList from './MessageList.jsx';

function useDesktopLayout() {
  const [desktop, setDesktop] = useState(false);

  useEffect(() => {
    if (!window.matchMedia) return undefined;
    const media = window.matchMedia('(min-width: 1024px)');
    const update = () => setDesktop(media.matches);
    update();
    if (media.addEventListener) media.addEventListener('change', update);
    else media.addListener?.(update);
    return () => {
      if (media.removeEventListener) media.removeEventListener('change', update);
      else media.removeListener?.(update);
    };
  }, []);

  return desktop;
}

export default function ChatPanel({ chat, mode, mySeat, teamColor, open, onClose }) {
  const desktop = useDesktopLayout();
  const visible = open || desktop;
  const unreadTotal = chat.unread.all + chat.unread.team;

  useEffect(() => {
    if (visible) chat.markRead(chat.activeChannel);
  }, [visible, chat.activeChannel, chat.messages[chat.activeChannel].length, chat.markRead]);

  function selectChannel(channel) {
    chat.setActiveChannel(channel);
    chat.markRead(channel);
  }

  return (
    <div
      aria-hidden={!visible}
      className={`fixed inset-0 z-50 ${visible ? 'visible bg-black/60' : 'invisible pointer-events-none'} lg:visible lg:pointer-events-auto lg:static lg:z-auto lg:bg-transparent`}
    >
      {open && !desktop && (
        <button
          type="button"
          aria-label="Close chat"
          onClick={onClose}
          className="absolute inset-0 w-full lg:hidden"
        />
      )}
      <section
        aria-label="Room chat"
        className={`absolute inset-x-0 bottom-0 mx-auto flex max-h-[85dvh] w-full max-w-xl flex-col gap-3 rounded-t-2xl border border-slate-700 bg-slate-950 p-4 shadow-2xl transition-transform ${visible ? 'translate-y-0' : 'translate-y-full'} lg:static lg:max-h-[38rem] lg:max-w-none lg:translate-y-0 lg:rounded-2xl`}
      >
        <header className="flex items-center justify-between gap-2">
          <h2 className="font-semibold">Chat</h2>
          <div className="flex items-center gap-2">
            {unreadTotal > 0 && (
              <span className="grid min-h-6 min-w-6 place-items-center rounded-full bg-emerald-500 px-1.5 text-xs font-bold text-slate-950">
                {unreadTotal}
              </span>
            )}
            <button
              type="button"
              aria-label="Close chat"
              onClick={onClose}
              className="min-h-11 min-w-11 rounded-xl text-slate-300 hover:bg-slate-800 lg:hidden"
            >
              Close
            </button>
          </div>
        </header>
        <ChannelTabs
          activeChannel={chat.activeChannel}
          unread={chat.unread}
          mode={mode}
          teamColor={teamColor}
          onChange={selectChannel}
        />
        <MessageList
          messages={chat.messages[chat.activeChannel]}
          mySeat={mySeat}
          channel={chat.activeChannel}
          teamColor={teamColor}
        />
        {chat.error && <p role="alert" className="text-sm text-rose-300">{chat.error}</p>}
        <EmoteBar disabled={chat.cooldown || chat.sending} onSend={chat.send} />
        <ChatInput
          channel={chat.activeChannel}
          teamColor={teamColor}
          disabled={chat.cooldown || chat.sending}
          onSend={chat.send}
        />
      </section>
    </div>
  );
}
