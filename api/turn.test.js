// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  cert: vi.fn((serviceAccount) => ({ serviceAccount })),
  getApps: vi.fn(() => []),
  getAuth: vi.fn(),
  initializeApp: vi.fn(() => ({ name: 'turn-credentials' })),
  verifyIdToken: vi.fn(),
}));

vi.mock('firebase-admin/app', () => ({
  cert: mocks.cert,
  getApps: mocks.getApps,
  initializeApp: mocks.initializeApp,
}));
vi.mock('firebase-admin/auth', () => ({
  getAuth: mocks.getAuth,
}));

import handler from './turn.js';

const envKeys = [
  'FIREBASE_SERVICE_ACCOUNT',
  'CLOUDFLARE_TURN_KEY_ID',
  'CLOUDFLARE_TURN_API_TOKEN',
];
let previousEnv;

function createResponse() {
  return {
    headers: {},
    statusCode: 200,
    body: undefined,
    setHeader(name, value) {
      this.headers[name] = value;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

function createRequest(method = 'GET', authorization = 'Bearer firebase-id-token') {
  return {
    method,
    headers: authorization ? { authorization } : {},
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  previousEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
  process.env.FIREBASE_SERVICE_ACCOUNT = JSON.stringify({
    project_id: 'test-project',
    client_email: 'firebase-admin@test-project.iam.gserviceaccount.com',
    private_key: 'test-key',
  });
  process.env.CLOUDFLARE_TURN_KEY_ID = 'turn-key-id';
  process.env.CLOUDFLARE_TURN_API_TOKEN = 'turn-api-token';
  mocks.getApps.mockReturnValue([]);
  mocks.getAuth.mockReturnValue({ verifyIdToken: mocks.verifyIdToken });
  mocks.verifyIdToken.mockResolvedValue({ uid: 'user-1' });
  vi.stubGlobal('fetch', vi.fn());
});

afterEach(() => {
  envKeys.forEach((key) => {
    if (previousEnv[key] === undefined) delete process.env[key];
    else process.env[key] = previousEnv[key];
  });
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('TURN credentials endpoint', () => {
  it('verifies a Firebase token and returns Cloudflare servers with STUN fallbacks', async () => {
    const cloudflareServers = [
      { urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.cloudflare.com:443'] },
      {
        urls: ['turn:turn.cloudflare.com:3478?transport=udp'],
        username: 'temporary-user',
        credential: 'temporary-password',
      },
    ];
    fetch.mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({ iceServers: cloudflareServers }),
    });
    const response = createResponse();

    await handler(createRequest(), response);

    expect(mocks.verifyIdToken).toHaveBeenCalledWith('firebase-id-token');
    expect(fetch).toHaveBeenCalledWith(
      'https://rtc.live.cloudflare.com/v1/turn/keys/turn-key-id/credentials/generate-ice-servers',
      {
        method: 'POST',
        headers: {
          Authorization: 'Bearer turn-api-token',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ ttl: 14400 }),
      },
    );
    expect(response.statusCode).toBe(200);
    expect(response.headers['Cache-Control']).toBe('no-store');
    expect(response.body).toEqual({
      iceServers: [
        ...cloudflareServers,
        { urls: 'stun:stun.l.google.com:19302' },
      ],
    });
  });

  it('rejects requests without a Firebase ID token', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const response = createResponse();

    await handler(createRequest('GET', ''), response);

    expect(response.statusCode).toBe(401);
    expect(response.headers['Cache-Control']).toBe('no-store');
    expect(fetch).not.toHaveBeenCalled();
    expect(errorSpy).toHaveBeenCalledOnce();
  });

  it('rejects an invalid Firebase ID token', async () => {
    mocks.verifyIdToken.mockRejectedValue(new Error('invalid token'));
    const response = createResponse();
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await handler(createRequest(), response);

    expect(response.statusCode).toBe(401);
    expect(fetch).not.toHaveBeenCalled();
    expect(errorSpy).toHaveBeenCalledOnce();
  });

  it('rejects methods other than GET', async () => {
    const response = createResponse();

    await handler(createRequest('POST'), response);

    expect(response.statusCode).toBe(405);
    expect(response.headers.Allow).toBe('GET');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('returns STUN-only servers and marks degraded when Cloudflare fails', async () => {
    fetch.mockResolvedValue({ ok: false, status: 503 });
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const response = createResponse();

    await handler(createRequest(), response);

    expect(response.statusCode).toBe(200);
    expect(response.body).toEqual({
      iceServers: [
        { urls: 'stun:stun.cloudflare.com:3478' },
        { urls: 'stun:stun.l.google.com:19302' },
      ],
      degraded: true,
    });
    expect(errorSpy).toHaveBeenCalledOnce();
  });
});
