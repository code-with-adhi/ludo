import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ChannelTabs from './ChannelTabs.jsx';
import ChatInput from './ChatInput.jsx';
import EmoteBar from './EmoteBar.jsx';
import MessageList from './MessageList.jsx';

describe('chat components', () => {
  it('shows channel unread counts and hides Team in FFA', () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <ChannelTabs
        activeChannel="all"
        unread={{ all: 2, team: 3 }}
        mode="teams"
        teamColor="purple"
        onChange={onChange}
      />,
    );
    fireEvent.click(screen.getByRole('tab', { name: /Team/ }));
    expect(onChange).toHaveBeenCalledWith('team');
    expect(screen.getByText('3')).toBeTruthy();

    rerender(
      <ChannelTabs
        activeChannel="all"
        unread={{ all: 0, team: 3 }}
        mode="ffa"
        teamColor="purple"
        onChange={onChange}
      />,
    );
    expect(screen.queryByRole('tab', { name: /Team/ })).toBeNull();
  });

  it('shows the active target chip and sends plain text and emotes', async () => {
    const onSend = vi.fn().mockResolvedValue(true);
    render(
      <>
        <ChatInput channel="team" teamColor="purple" disabled={false} onSend={onSend} />
        <EmoteBar disabled={false} onSend={onSend} />
      </>,
    );
    expect(screen.getByText('To: Team')).toBeTruthy();
    fireEvent.change(screen.getByRole('textbox', { name: 'Chat message' }), {
      target: { value: 'hello' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    expect(onSend).toHaveBeenCalledWith('text', 'hello');
    fireEvent.click(screen.getByRole('button', { name: 'Send gg' }));
    expect(onSend).toHaveBeenCalledWith('emote', 'gg');
    fireEvent.click(screen.getByRole('button', { name: 'Throw tomato' }));
    expect(onSend).toHaveBeenCalledWith('emote', '🍅');
  });

  it('renders text safely and offers a pill when the reader is away from the bottom', () => {
    const baseMessages = [
      { id: 'one', uid: 'mine', seat: 's0', name: 'Me', type: 'text', text: '<img src=x>' },
      { id: 'two', uid: 'other', seat: 's1', name: 'Friend', type: 'text', text: 'hi' },
    ];
    const { rerender } = render(
      <MessageList messages={baseMessages} mySeat={0} channel="all" teamColor="purple" />,
    );
    const list = screen.getByRole('list', { name: 'Messages' });
    Object.defineProperties(list, {
      clientHeight: { configurable: true, value: 300 },
      scrollHeight: { configurable: true, value: 1000 },
    });
    list.scrollTop = 0;
    fireEvent.scroll(list);
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.getByText('<img src=x>')).toBeTruthy();

    rerender(
      <MessageList
        messages={[...baseMessages, { id: 'three', uid: 'other', seat: 's1', name: 'Friend', type: 'text', text: 'new' }]}
        mySeat={0}
        channel="all"
        teamColor="purple"
      />,
    );
    expect(screen.getByRole('button', { name: 'New messages' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'New messages' }));
    expect(list.scrollTop).toBe(1000);
    expect(screen.getByText('<img src=x>').closest('li').className).toContain('ml-auto');
  });
});
