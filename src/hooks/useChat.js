import { useCallback, useEffect, useRef, useState } from 'react';
import { seatIndex, seatKey } from '../game/track.js';
import { sendMessage, subscribe } from '../services/chatService.js';

const EMPTY_MESSAGES = { all: [], team: [] };
const EMPTY_UNREAD = { all: 0, team: 0 };

function normalizeSeat(seat) {
  if (typeof seat === 'string') return seatIndex(seat) === null ? null : seat;
  return Number.isInteger(seat) && seat >= 0 && seat <= 7 ? seatKey(seat) : null;
}

/**
 * Subscribe to the room's permitted chat channels and expose sending/read state.
 * @param {string} roomId
 * @param {number | string | null} seat
 * @param {number | null} team
 * @param {'ffa' | 'teams'} mode
 */
export default function useChat(roomId, seat, team, mode) {
  const [messages, setMessages] = useState(EMPTY_MESSAGES);
  const [reactionEvents, setReactionEvents] = useState([]);
  const [messageEvents, setMessageEvents] = useState([]);
  const [activeChannel, setActiveChannelState] = useState('all');
  const [unread, setUnread] = useState(EMPTY_UNREAD);
  const [cooldown, setCooldown] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);
  const cooldownRef = useRef(false);
  const sendingRef = useRef(false);
  const cooldownTimer = useRef(null);
  const currentSeat = normalizeSeat(seat);

  useEffect(() => {
    let active = true;
    const unsubscribers = [];
    const seen = { all: new Set(), team: new Set() };
    const reportError = (chatError) => {
      if (active) setError(chatError?.message ?? String(chatError));
    };

    setMessages(EMPTY_MESSAGES);
    setReactionEvents([]);
    setMessageEvents([]);
    setUnread(EMPTY_UNREAD);
    setActiveChannelState('all');
    setError(null);
    const channels = mode === 'teams' ? ['all', 'team'] : ['all'];
    for (const channel of channels) {
      try {
        unsubscribers.push(subscribe(
          roomId,
          channel,
          team,
          (next, event) => {
            if (!active) return;
            setMessages((current) => ({
              ...current,
              [channel]: next.filter((message) => message.type === 'text'),
            }));
            if (event?.type === 'initial') {
              next.forEach((message) => seen[channel].add(message.id));
              return;
            }
            if (event?.type === 'removed') {
              seen[channel].delete(event.id);
              return;
            }
            const message = event?.message;
            if (event?.type === 'added' && message?.id && !seen[channel].has(message.id)) {
              seen[channel].add(message.id);
              if (message.type === 'emote') {
                setReactionEvents((current) => [
                  ...current,
                  { ...message, id: `${channel}:${message.id}`, channel },
                ].slice(-20));
              } else if (message.type === 'text' && message.seat !== currentSeat) {
                setMessageEvents((current) => [
                  ...current,
                  { ...message, id: `${channel}:${message.id}`, channel },
                ].slice(-20));
                setUnread((current) => ({ ...current, [channel]: current[channel] + 1 }));
              }
            }
          },
          reportError,
        ));
      } catch (subscriptionError) {
        reportError(subscriptionError);
      }
    }

    return () => {
      active = false;
      unsubscribers.forEach((unsubscribe) => unsubscribe());
    };
  }, [roomId, currentSeat, team, mode]);

  useEffect(() => () => window.clearTimeout(cooldownTimer.current), []);

  const setActiveChannel = useCallback((channel) => {
    if (channel === 'all' || (channel === 'team' && mode === 'teams')) {
      setActiveChannelState(channel);
    }
  }, [mode]);

  const markRead = useCallback((channel) => {
    if (channel === 'all' || channel === 'team') {
      setUnread((current) => ({ ...current, [channel]: 0 }));
    }
  }, []);

  const send = useCallback(async (type, text, options = {}) => {
    if (!currentSeat) {
      setError('You need a seat to send chat messages.');
      return false;
    }
    if (cooldownRef.current || sendingRef.current) return false;
    const channel = options.channel ?? activeChannel;
    if (options.targetSeat !== undefined && channel !== 'all') {
      setError('Opponent gifts can only be sent to the All channel.');
      return false;
    }
    sendingRef.current = true;
    setSending(true);
    setError(null);
    try {
      const message = { type, text };
      if (options.targetSeat !== undefined) message.targetSeat = options.targetSeat;
      await sendMessage(roomId, channel, team, message, seat);
      cooldownRef.current = true;
      setCooldown(true);
      cooldownTimer.current = window.setTimeout(() => {
        cooldownRef.current = false;
        setCooldown(false);
      }, 1000);
      return true;
    } catch (sendError) {
      setError(sendError?.message ?? String(sendError));
      return false;
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }, [roomId, activeChannel, team, seat, currentSeat]);

  return {
    messages,
    reactionEvents,
    messageEvents,
    activeChannel,
    setActiveChannel,
    send,
    unread,
    markRead,
    cooldown,
    sending,
    error,
  };
}
