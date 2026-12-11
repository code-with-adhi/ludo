import {
  onChildAdded,
  onChildRemoved,
  onDisconnect,
  push,
  ref,
  remove,
  set,
} from 'firebase/database';
import { db, ensureSignedIn } from '../../firebase.js';

const ROOM_ID_PATTERN = /^[A-HJ-NP-Z2-9]{6}$/;
const INVALID_KEY_CHARS = /[.#$\[\]\/]/;

function requirePathParts(roomId, uid) {
  if (!db) {
    throw new Error('Firebase is not configured. Add settings from .env.example to .env.local.');
  }
  if (typeof roomId !== 'string' || !ROOM_ID_PATTERN.test(roomId)) {
    throw new Error('INVALID_ROOM_ID');
  }
  if (typeof uid !== 'string' || !uid || INVALID_KEY_CHARS.test(uid)) {
    throw new Error('INVALID_UID');
  }
}

function logSignalError(fromUid, messageId, error) {
  console.error(`Voice signal from ${fromUid} (${messageId}) failed:`, error);
}

export async function sendSignal(roomId, toUid, message) {
  requirePathParts(roomId, toUid);
  if (!message || typeof message !== 'object' || Array.isArray(message)) {
    throw new Error('INVALID_SIGNAL');
  }

  const user = await ensureSignedIn();
  requirePathParts(roomId, user.uid);
  const messageRef = push(ref(db, `signals/${roomId}/${toUid}/${user.uid}`));
  if (!messageRef.key) throw new Error('SIGNAL_ID_FAILED');
  await set(messageRef, message);
  return messageRef.key;
}

export function listenSignals(roomId, myUid, onMessage) {
  requirePathParts(roomId, myUid);
  if (typeof onMessage !== 'function') throw new Error('INVALID_SIGNAL_HANDLER');

  const inboxPath = `signals/${roomId}/${myUid}`;
  const sourceUnsubscribers = new Map();
  let active = true;

  const removeSourceListener = (fromUid) => {
    const unsubscribe = sourceUnsubscribers.get(fromUid);
    if (!unsubscribe) return;
    unsubscribe();
    sourceUnsubscribers.delete(fromUid);
  };

  const unsubscribeAdded = onChildAdded(
    ref(db, inboxPath),
    (sourceSnapshot) => {
      const fromUid = sourceSnapshot.key;
      if (!active || !fromUid || sourceUnsubscribers.has(fromUid)) return;

      const sourcePath = `${inboxPath}/${fromUid}`;
      const unsubscribeSource = onChildAdded(
        ref(db, sourcePath),
        (messageSnapshot) => {
          const messageId = messageSnapshot.key;
          if (!active || !messageId) return;
          Promise.resolve()
            .then(() => onMessage(fromUid, messageSnapshot.val()))
            .then(() => remove(ref(db, `${sourcePath}/${messageId}`)))
            .catch((error) => logSignalError(fromUid, messageId, error));
        },
        (error) => console.error(`Could not listen to voice signals from ${fromUid}:`, error),
      );
      sourceUnsubscribers.set(fromUid, unsubscribeSource);
    },
    (error) => console.error(`Could not listen to voice inbox for ${myUid}:`, error),
  );
  const unsubscribeRemoved = onChildRemoved(
    ref(db, inboxPath),
    (sourceSnapshot) => {
      if (sourceSnapshot.key) removeSourceListener(sourceSnapshot.key);
    },
    (error) => console.error(`Could not watch voice inbox cleanup for ${myUid}:`, error),
  );

  return () => {
    active = false;
    unsubscribeAdded();
    unsubscribeRemoved();
    sourceUnsubscribers.forEach((unsubscribe) => unsubscribe());
    sourceUnsubscribers.clear();
  };
}

export function clearInbox(roomId, myUid) {
  requirePathParts(roomId, myUid);
  return remove(ref(db, `signals/${roomId}/${myUid}`));
}

export function registerInboxCleanup(roomId, myUid) {
  requirePathParts(roomId, myUid);
  return onDisconnect(ref(db, `signals/${roomId}/${myUid}`)).remove();
}
