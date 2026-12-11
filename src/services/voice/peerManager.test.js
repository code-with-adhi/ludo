import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPeerManager } from './peerManager.js';

const mocks = vi.hoisted(() => ({
  sendSignal: vi.fn(),
}));

vi.mock('./signaling.js', () => ({
  sendSignal: mocks.sendSignal,
}));

const peerConnections = [];

function createSender(track) {
  const sender = {
    track,
    parameters: { encodings: [{}] },
    getParameters: vi.fn(() => sender.parameters),
    setParameters: vi.fn(async (parameters) => {
      sender.parameters = parameters;
    }),
    replaceTrack: vi.fn(async (nextTrack) => {
      sender.track = nextTrack;
    }),
  };
  return sender;
}

class FakePeerConnection {
  constructor(configuration) {
    this.configuration = configuration;
    this.connectionState = 'new';
    this.localDescription = null;
    this.remoteDescription = null;
    this.senders = [];
    this.restartIce = vi.fn();
    this.close = vi.fn(() => {
      this.connectionState = 'closed';
      this.onconnectionstatechange?.();
    });
    this.addTrack = vi.fn((track) => {
      const sender = createSender(track);
      this.senders.push(sender);
      return sender;
    });
    this.createOffer = vi.fn(async (options) => ({
      type: 'offer',
      sdp: 'local-offer',
      options,
    }));
    this.createAnswer = vi.fn(async () => ({ type: 'answer', sdp: 'local-answer' }));
    this.setLocalDescription = vi.fn(async (description) => {
      this.localDescription = description;
    });
    this.setRemoteDescription = vi.fn(async (description) => {
      this.remoteDescription = description;
    });
    this.addIceCandidate = vi.fn(async () => {});
    peerConnections.push(this);
  }
}

function createLocalStream(track = { id: 'mic-track' }) {
  return {
    track,
    getAudioTracks: () => [track],
  };
}

function createManager(options = {}) {
  const localStream = options.localStream ?? createLocalStream();
  return createPeerManager({
    roomId: 'ABCDEF',
    myUid: 'alice',
    localStream,
    iceServers: [{ urls: 'stun:stun.example.test' }],
    onRemoteStream: options.onRemoteStream,
    onPeerClosed: options.onPeerClosed,
    onStateChange: options.onStateChange,
  });
}

beforeEach(() => {
  peerConnections.length = 0;
  mocks.sendSignal.mockReset().mockResolvedValue('signal-id');
  vi.stubGlobal('RTCPeerConnection', FakePeerConnection);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('voice peer manager', () => {
  it('only lets the lexicographically smaller uid create an offer', async () => {
    const manager = createManager();

    await manager.connectTo('zoe');

    const pc = peerConnections[0];
    expect(pc.configuration.iceServers).toEqual([{ urls: 'stun:stun.example.test' }]);
    expect(pc.addTrack).toHaveBeenCalledOnce();
    expect(pc.addTrack.mock.invocationCallOrder[0]).toBeLessThan(
      pc.createOffer.mock.invocationCallOrder[0],
    );
    expect(pc.senders[0].parameters.encodings[0].maxBitrate).toBe(24000);
    expect(mocks.sendSignal).toHaveBeenCalledWith('ABCDEF', 'zoe', {
      type: 'offer',
      sdp: pc.localDescription,
    });

    const waitingManager = createPeerManager({
      roomId: 'ABCDEF',
      myUid: 'zoe',
      localStream: createLocalStream(),
      iceServers: [],
    });
    await waitingManager.connectTo('alice');
    expect(peerConnections).toHaveLength(1);
    expect(mocks.sendSignal).toHaveBeenCalledOnce();
  });

  it('answers offers, flushing candidates that arrived before the offer', async () => {
    const manager = createPeerManager({
      roomId: 'ABCDEF',
      myUid: 'zoe',
      localStream: createLocalStream(),
      iceServers: [],
    });
    const candidate = { candidate: 'queued-candidate' };
    const offer = { type: 'offer', sdp: 'remote-offer' };

    await manager.handleSignal('alice', { type: 'candidate', candidate });
    const oldPeer = peerConnections[0];
    await manager.handleSignal('alice', { type: 'offer', sdp: offer });

    const answerPeer = peerConnections[1];
    expect(oldPeer.close).toHaveBeenCalledOnce();
    expect(answerPeer.setRemoteDescription).toHaveBeenCalledWith(offer);
    expect(answerPeer.addIceCandidate).toHaveBeenCalledWith(candidate);
    expect(answerPeer.createAnswer).toHaveBeenCalledOnce();
    expect(mocks.sendSignal).toHaveBeenLastCalledWith('ABCDEF', 'alice', {
      type: 'answer',
      sdp: answerPeer.localDescription,
    });
  });

  it('applies answers and immediately adds candidates after remote description', async () => {
    const manager = createManager();
    await manager.connectTo('zoe');
    const pc = peerConnections[0];
    const answer = { type: 'answer', sdp: 'remote-answer' };
    const candidate = { candidate: 'ready-candidate' };

    await manager.handleSignal('zoe', { type: 'answer', sdp: answer });
    await manager.handleSignal('zoe', { type: 'candidate', candidate });

    expect(pc.setRemoteDescription).toHaveBeenCalledWith(answer);
    expect(pc.addIceCandidate).toHaveBeenCalledWith(candidate);
  });

  it('sends local candidates and reports remote streams and connection state', async () => {
    const onRemoteStream = vi.fn();
    const onStateChange = vi.fn();
    const manager = createManager({ onRemoteStream, onStateChange });
    await manager.connectTo('zoe');
    const pc = peerConnections[0];
    const remoteStream = { id: 'remote-stream' };

    pc.onicecandidate({ candidate: { toJSON: () => ({ candidate: 'local-candidate' }) } });
    pc.ontrack({ streams: [remoteStream] });
    pc.connectionState = 'connected';
    pc.onconnectionstatechange();

    await vi.waitFor(() => expect(mocks.sendSignal).toHaveBeenLastCalledWith(
      'ABCDEF',
      'zoe',
      { type: 'candidate', candidate: { candidate: 'local-candidate' } },
    ));
    expect(onRemoteStream).toHaveBeenCalledWith('zoe', remoteStream);
    expect(onStateChange).toHaveBeenCalledWith('zoe', 'connected');
  });

  it('limits ICE restarts to two attempts before closing an offerer peer', async () => {
    const onPeerClosed = vi.fn();
    const manager = createManager({ onPeerClosed });
    await manager.connectTo('zoe');
    const pc = peerConnections[0];

    for (let attempt = 0; attempt < 2; attempt += 1) {
      pc.connectionState = 'failed';
      pc.onconnectionstatechange();
      await vi.waitFor(() => expect(pc.restartIce).toHaveBeenCalledTimes(attempt + 1));
    }

    pc.connectionState = 'failed';
    pc.onconnectionstatechange();

    expect(pc.close).toHaveBeenCalledOnce();
    expect(onPeerClosed).toHaveBeenCalledWith('zoe');
    expect(pc.restartIce).toHaveBeenCalledTimes(2);
  });

  it('waits five seconds after disconnection and cancels the timer on recovery', async () => {
    vi.useFakeTimers();
    const manager = createManager();
    await manager.connectTo('zoe');
    const pc = peerConnections[0];

    pc.connectionState = 'disconnected';
    pc.onconnectionstatechange();
    await vi.advanceTimersByTimeAsync(4999);
    expect(pc.restartIce).not.toHaveBeenCalled();

    pc.connectionState = 'connected';
    pc.onconnectionstatechange();
    await vi.advanceTimersByTimeAsync(1);
    expect(pc.restartIce).not.toHaveBeenCalled();
  });

  it('restarts an offerer if it remains disconnected for five seconds', async () => {
    vi.useFakeTimers();
    const manager = createManager();
    await manager.connectTo('zoe');
    const pc = peerConnections[0];

    pc.connectionState = 'disconnected';
    pc.onconnectionstatechange();
    await vi.advanceTimersByTimeAsync(5000);

    expect(pc.restartIce).toHaveBeenCalledOnce();
    expect(pc.close).not.toHaveBeenCalled();
  });

  it('waits for the offerer to recover when an answerer connection fails', async () => {
    const manager = createPeerManager({
      roomId: 'ABCDEF',
      myUid: 'zoe',
      localStream: createLocalStream(),
      iceServers: [],
    });
    await manager.handleSignal('alice', {
      type: 'offer',
      sdp: { type: 'offer', sdp: 'remote-offer' },
    });
    const pc = peerConnections[0];
    pc.connectionState = 'failed';
    pc.onconnectionstatechange();

    expect(pc.restartIce).not.toHaveBeenCalled();
    expect(pc.close).not.toHaveBeenCalled();
  });

  it('changes peer send targets, replaces active mic tracks, and closes all peers', async () => {
    const onPeerClosed = vi.fn();
    const manager = createManager({ onPeerClosed });
    await manager.connectTo('zoe');
    const pc = peerConnections[0];
    const sender = pc.senders[0];
    const firstMic = { id: 'first-mic' };
    const recoveredMic = { id: 'recovered-mic' };

    await manager.setSendTargets(new Set(['zoe']), firstMic);
    expect(sender.track).toBe(firstMic);
    await manager.replaceMicTrack(recoveredMic);
    expect(sender.track).toBe(recoveredMic);
    await manager.setSendTargets(new Set(), recoveredMic);
    expect(sender.track).toBeNull();

    manager.closeAll();
    expect(pc.close).toHaveBeenCalledOnce();
    expect(onPeerClosed).toHaveBeenCalledWith('zoe');
  });
});
