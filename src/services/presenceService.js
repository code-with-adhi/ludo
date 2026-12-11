import {
  onDisconnect,
  onValue,
  ref,
  set,
  update,
  serverTimestamp,
} from 'firebase/database';
import { db, ensureSignedIn } from '../firebase.js';

const ROOM_ID_PATTERN = /^[A-HJ-NP-Z2-9]{6}$/;
let serverTimeOffset = 0;

function requireRoom(roomId) {
  if (!db) {
    throw new Error('Firebase is not configured. Add settings from .env.example to .env.local.');
  }
  if (typeof roomId !== 'string' || !ROOM_ID_PATTERN.test(roomId)) {
    throw new Error('INVALID_ROOM_ID');
  }
}

/**
 * Register and publish the current user's presence whenever RTDB reconnects.
 * @param {string} roomId
 * @param {(error: Error) => void} onError
 * @returns {() => void}
 */
export function goOnline(roomId, onError = (error) => console.error('Presence update failed:', error)) {
  requireRoom(roomId);
  let active = true;
  let connectionGeneration = 0;

  const unsubscribe = onValue(
    ref(db, '.info/connected'),
    async (snapshot) => {
      const generation = ++connectionGeneration;
      if (snapshot.val() !== true) return;

      try {
        const user = await ensureSignedIn();
        if (!active || generation !== connectionGeneration) return;
        const presenceRef = ref(db, `presence/${roomId}/${user.uid}`);
        await onDisconnect(presenceRef).update({
          online: false,
          inVoice: false,
          lastSeen: serverTimestamp(),
        });
        if (!active || generation !== connectionGeneration) return;
        await set(presenceRef, {
          online: true,
          inVoice: false,
          muted: false,
          lastSeen: serverTimestamp(),
        });
      } catch (error) {
        if (active && generation === connectionGeneration) onError(error);
      }
    },
    (error) => {
      if (active) onError(error);
    },
  );

  return () => {
    active = false;
    connectionGeneration += 1;
    unsubscribe();
  };
}

/**
 * Subscribe to all presence records for a room.
 * @param {string} roomId
 * @param {(presence: object) => void} onPresence
 * @param {(error: Error) => void} onError
 * @returns {() => void}
 */
export function subscribePresence(roomId, onPresence, onError) {
  requireRoom(roomId);
  return onValue(
    ref(db, `presence/${roomId}`),
    (snapshot) => onPresence(snapshot.val() ?? {}),
    onError,
  );
}

/**
 * Update voice-only presence fields for the signed-in user.
 * @param {string} roomId
 * @param {string} uid
 * @param {{ inVoice: boolean, micMode: 'off' | 'team' | 'all' }} voice
 * @returns {Promise<void>}
 */
export async function setVoicePresence(roomId, uid, voice) {
  requireRoom(roomId);
  if (typeof uid !== 'string' || !uid || !voice || typeof voice.inVoice !== 'boolean') {
    throw new Error('INVALID_VOICE_PRESENCE');
  }
  if (!['off', 'team', 'all'].includes(voice.micMode)) {
    throw new Error('INVALID_MIC_MODE');
  }
  const user = await ensureSignedIn();
  if (user.uid !== uid) throw new Error('VOICE_UID_MISMATCH');
  await update(ref(db, `presence/${roomId}/${uid}`), {
    inVoice: voice.inVoice,
    micMode: voice.inVoice ? voice.micMode : 'off',
  });
}

/**
 * Cache RTDB's server clock offset for client-side deadlines.
 * @param {(error: Error) => void} onError
 * @returns {() => void}
 */
export function subscribeServerTimeOffset(onError) {
  if (!db) {
    throw new Error('Firebase is not configured. Add settings from .env.example to .env.local.');
  }
  return onValue(
    ref(db, '.info/serverTimeOffset'),
    (snapshot) => {
      const offset = snapshot.val();
      if (Number.isFinite(offset)) serverTimeOffset = offset;
    },
    onError,
  );
}

/**
 * Return the local clock adjusted by the cached RTDB server offset.
 * @returns {number}
 */
export function serverNow() {
  return Date.now() + serverTimeOffset;
}
