import {
  get,
  limitToLast,
  onChildAdded,
  onChildRemoved,
  push,
  query,
  ref,
  serverTimestamp,
  set,
} from 'firebase/database';
import { db, ensureSignedIn } from '../firebase.js';
import { seatIndex, seatKey } from '../game/track.js';

const ROOM_ID_PATTERN = /^[A-HJ-NP-Z2-9]{6}$/;

function requireRoom(roomId) {
  if (!db) {
    throw new Error('Firebase is not configured. Add settings from .env.example to .env.local.');
  }
  if (typeof roomId !== 'string' || !ROOM_ID_PATTERN.test(roomId)) {
    throw new Error('INVALID_ROOM_ID');
  }
}

function resolveSeat(seat) {
  const index = typeof seat === 'number' ? seat : seatIndex(seat);
  if (!Number.isInteger(index) || index < 0 || index > 7) throw new Error('INVALID_SEAT');
  return { index, key: seatKey(index) };
}

function channelPath(roomId, channel, team) {
  if (channel === 'all') return `chats/${roomId}/all`;
  if (channel === 'team' && Number.isInteger(team) && team >= 0) {
    return `chats/${roomId}/team/${team}`;
  }
  throw new Error('INVALID_CHAT_CHANNEL');
}

function orderedMessages(messages) {
  return [...messages.values()].sort((first, second) => first.id.localeCompare(second.id));
}

/**
 * Validate and append a room chat message.
 * @param {string} roomId
 * @param {'all' | 'team'} channel
 * @param {number | null} team
 * @param {{ type: 'text' | 'emote', text: string, targetSeat?: string }} message
 * @param {string | number} seat
 * @returns {Promise<string>}
 */
export async function sendMessage(roomId, channel, team, message, seat) {
  requireRoom(roomId);
  const { index, key } = resolveSeat(seat);
  const text = typeof message?.text === 'string' ? message.text.trim() : '';
  if (!text) throw new Error('EMPTY_MESSAGE');
  if (text.length > 300) throw new Error('MESSAGE_TOO_LONG');
  if (message?.type !== 'text' && message?.type !== 'emote') throw new Error('INVALID_MESSAGE_TYPE');
  const targetSeat = message.targetSeat;
  if (targetSeat !== undefined) {
    const targetIndex = seatIndex(targetSeat);
    if (message.type !== 'emote' || channel !== 'all' || targetIndex === null || targetIndex === index) {
      throw new Error('INVALID_GIFT_TARGET');
    }
  }
  const path = channelPath(roomId, channel, team);
  const user = await ensureSignedIn();
  const reads = [
    get(ref(db, `rooms/${roomId}/seats/${user.uid}`)),
    get(ref(db, `rooms/${roomId}/players/${key}`)),
  ];
  if (targetSeat !== undefined) reads.push(get(ref(db, `rooms/${roomId}/players/${targetSeat}`)));
  const [seatSnapshot, playerSnapshot, targetSnapshot] = await Promise.all(reads);
  const seatRecord = seatSnapshot.val();
  const player = playerSnapshot.val();
  if (seatRecord?.seat !== index || player?.uid !== user.uid) throw new Error('NOT_SEATED');
  if (channel === 'team' && seatRecord.team !== team) throw new Error('NOT_TEAM_MEMBER');
  if (targetSeat !== undefined && !targetSnapshot?.val()?.uid) throw new Error('GIFT_TARGET_NOT_SEATED');
  const name = typeof player.name === 'string' && player.name.trim()
    ? player.name.trim()
    : `Seat ${index + 1}`;

  const messageRef = push(ref(db, path));
  if (!messageRef?.key) throw new Error('CHAT_MESSAGE_ID_FAILED');
  const chatMessage = {
    uid: user.uid,
    seat: key,
    name,
    type: message.type,
    text,
    ts: serverTimestamp(),
  };
  if (targetSeat !== undefined) chatMessage.targetSeat = targetSeat;
  await set(messageRef, chatMessage);
  return messageRef.key;
}

/**
 * Subscribe to the last 50 messages in one channel.
 * @param {string} roomId
 * @param {'all' | 'team'} channel
 * @param {number | null} team
 * @param {(messages: object[], event: object) => void} callback
 * @param {(error: Error) => void} onError
 * @returns {() => void}
 */
export function subscribe(roomId, channel, team, callback, onError = (error) => console.error('Chat subscription failed:', error)) {
  requireRoom(roomId);
  const messages = new Map();
  const messagesQuery = query(
    ref(db, channelPath(roomId, channel, team)),
    limitToLast(50),
  );
  let active = true;
  let ready = false;
  const removedBeforeInitial = new Set();
  let unsubscribeAdded = () => {};
  let unsubscribeRemoved = () => {};

  unsubscribeAdded = onChildAdded(messagesQuery, (child) => {
    if (!active || !child.key) return;
    const message = { ...child.val(), id: child.key };
    const existed = messages.has(child.key);
    messages.set(child.key, message);
    removedBeforeInitial.delete(child.key);
    if (ready) {
      callback(orderedMessages(messages), {
        type: existed ? 'updated' : 'added',
        message,
      });
    }
  }, onError);
  unsubscribeRemoved = onChildRemoved(messagesQuery, (child) => {
    if (!active || !child.key) return;
    const existed = messages.delete(child.key);
    if (!ready) {
      removedBeforeInitial.add(child.key);
      return;
    }
    if (!existed) return;
    callback(orderedMessages(messages), { type: 'removed', id: child.key });
  }, onError);

  get(messagesQuery).then((snapshot) => {
    if (!active) return;
    snapshot.forEach((child) => {
      if (!removedBeforeInitial.has(child.key) && !messages.has(child.key)) {
        messages.set(child.key, { ...child.val(), id: child.key });
      }
    });
    const initialMessages = orderedMessages(messages).slice(-50);
    messages.clear();
    initialMessages.forEach((message) => messages.set(message.id, message));
    callback(initialMessages, { type: 'initial' });
    ready = true;
  }).catch((error) => {
    if (active) onError(error);
  });

  return () => {
    active = false;
    unsubscribeAdded();
    unsubscribeRemoved();
  };
}
