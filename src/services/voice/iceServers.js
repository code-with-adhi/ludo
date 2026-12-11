import { auth } from '../../firebase.js';

const CACHE_DURATION_MS = 60 * 60 * 1000;
const STUN_FALLBACKS = [
  { urls: 'stun:stun.cloudflare.com:3478' },
  { urls: 'stun:stun.l.google.com:19302' },
];

let cachedIceServers = null;
let cachedAt = 0;
let pendingRequest = null;

function stunOnlyServers() {
  return STUN_FALLBACKS.map((server) => ({ ...server }));
}

function withStunFallbacks(iceServers) {
  const configuredUrls = new Set(iceServers.flatMap((server) => (
    Array.isArray(server.urls) ? server.urls : [server.urls]
  )));
  return [
    ...iceServers,
    ...STUN_FALLBACKS.filter((server) => !configuredUrls.has(server.urls)),
  ];
}

async function requestIceServers() {
  try {
    const user = auth?.currentUser;
    if (!user) throw new Error('No signed-in Firebase user is available.');

    const idToken = await user.getIdToken();
    const response = await fetch('/api/turn', {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (!response.ok) throw new Error(`TURN endpoint returned HTTP ${response.status}.`);

    const payload = await response.json();
    if (!Array.isArray(payload?.iceServers) || payload.iceServers.length === 0) {
      throw new Error('TURN endpoint returned an invalid iceServers response.');
    }
    return withStunFallbacks(payload.iceServers);
  } catch (error) {
    console.error('Could not load TURN credentials; using STUN fallbacks.', error);
    return stunOnlyServers();
  }
}

export async function getIceServers() {
  if (cachedIceServers && Date.now() - cachedAt < CACHE_DURATION_MS) {
    return cachedIceServers;
  }
  if (pendingRequest) return pendingRequest;

  pendingRequest = requestIceServers()
    .then((iceServers) => {
      cachedIceServers = iceServers;
      cachedAt = Date.now();
      return cachedIceServers;
    })
    .finally(() => {
      pendingRequest = null;
    });
  return pendingRequest;
}
