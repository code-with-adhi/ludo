import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const TURN_TTL_SECONDS = 14400;
const FIREBASE_APP_NAME = 'turn-credentials';
const STUN_FALLBACKS = [
  { urls: 'stun:stun.cloudflare.com:3478' },
  { urls: 'stun:stun.l.google.com:19302' },
];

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

function getAdminAuth() {
  const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!serviceAccountJson) throw new Error('FIREBASE_SERVICE_ACCOUNT is not configured.');

  const serviceAccount = JSON.parse(serviceAccountJson);
  const app = getApps().find((candidate) => candidate.name === FIREBASE_APP_NAME)
    ?? initializeApp({ credential: cert(serviceAccount) }, FIREBASE_APP_NAME);
  return getAuth(app);
}

async function authorizeRequest(authorization) {
  const match = typeof authorization === 'string'
    ? /^Bearer\s+([^\s]+)$/i.exec(authorization.trim())
    : null;
  if (!match) throw new Error('A Firebase ID token is required.');

  await getAdminAuth().verifyIdToken(match[1]);
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    await authorizeRequest(req.headers?.authorization);
  } catch (error) {
    console.error('TURN endpoint authentication failed.', error);
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const keyId = process.env.CLOUDFLARE_TURN_KEY_ID;
    const apiToken = process.env.CLOUDFLARE_TURN_API_TOKEN;
    if (!keyId || !apiToken) throw new Error('Cloudflare TURN credentials are not configured.');

    // Endpoint and response contract: https://developers.cloudflare.com/realtime/turn/generate-credentials/
    const response = await fetch(
      `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(keyId)}/credentials/generate-ice-servers`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ ttl: TURN_TTL_SECONDS }),
      },
    );
    if (!response.ok) throw new Error(`Cloudflare TURN returned HTTP ${response.status}.`);

    const payload = await response.json();
    if (!Array.isArray(payload?.iceServers) || payload.iceServers.length === 0) {
      throw new Error('Cloudflare TURN returned an invalid iceServers response.');
    }

    return res.status(200).json({ iceServers: withStunFallbacks(payload.iceServers) });
  } catch (error) {
    console.error('Could not generate TURN credentials; using STUN fallbacks.', error);
    return res.status(200).json({ iceServers: stunOnlyServers(), degraded: true });
  }
}
