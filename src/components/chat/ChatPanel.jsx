import { useEffect } from 'react';
import ChannelTabs from './ChannelTabs.jsx';
import ChatInput from './ChatInput.jsx';
import EmoteBar from './EmoteBar.jsx';
import MessageList from './MessageList.jsx';
import Popup from '../hud/Popup.jsx';

export default function ChatPanel({ chat, mode, mySeat, teamColor, players, open, onClose }) {
  const unreadTotal = chat.unread.all + chat.unread.team;

  useEffect(() => {
    if (open) chat.markRead(chat.activeChannel);
  }, [open, chat.activeChannel, chat.messages[chat.activeChannel].length, chat.markRead]);

  function selectChannel(channel) {
    chat.setActiveChannel(channel);
    chat.markRead(channel);
  }

  return (
    <Popup open={open} title="Room chat" onClose={onClose}>
      <section aria-label="Room chat" className="flex min-h-0 flex-col">
        <div className="mb-2 flex items-center justify-between text-xs text-slate-500">
          <span>{chat.activeChannel === 'team' ? 'Team channel' : 'Everyone in the room'}</span>
          {unreadTotal > 0 && <span>{unreadTotal} unread</span>}
        </div>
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
          players={players}
        />
        {chat.error && <p role="alert" className="py-2 text-sm text-rose-300">{chat.error}</p>}
        <div className="mt-2 space-y-3 border-t border-white/10 pt-3">
          <EmoteBar disabled={chat.cooldown || chat.sending} onSend={chat.send} />
          <ChatInput
            channel={chat.activeChannel}
            teamColor={teamColor}
            disabled={chat.cooldown || chat.sending}
            onSend={chat.send}
          />
        </div>
      </section>
    </Popup>
  );
}
