import { sendSignal } from './signaling.js';

const DISCONNECT_GRACE_MS = 5000;
const MAX_RESTART_ATTEMPTS = 2;
const INVALID_UID_CHARS = /[.#$\[\]\/]/;

export function createPeerManager({
  roomId,
  myUid,
  localStream,
  iceServers,
  onRemoteStream,
  onPeerClosed,
  onStateChange,
}) {
  const peers = new Map();
  const signalQueues = new Map();
  let sendTargets = new Set();
  let micTrack = localStream?.getAudioTracks?.()[0] ?? null;

  function logPeerError(uid, action, error) {
    console.error(`Voice peer ${uid} ${action} failed:`, error);
  }

  function callPeerCallback(uid, action, callback, ...args) {
    if (typeof callback !== 'function') return;
    try {
      Promise.resolve(callback(...args)).catch((error) => logPeerError(uid, action, error));
    } catch (error) {
      logPeerError(uid, action, error);
    }
  }

  function clearDisconnectTimer(peer) {
    if (peer.disconnectTimer === null) return;
    clearTimeout(peer.disconnectTimer);
    peer.disconnectTimer = null;
  }

  async function setPeerSenders(peer) {
    await Promise.all(peer.senders.map(async (sender, index) => {
      const track = sendTargets.has(peer.uid) && index === 0 ? micTrack : null;
      try {
        await sender.replaceTrack(track);
      } catch (error) {
        logPeerError(peer.uid, 'replaceTrack', error);
      }
    }));
  }

  async function capSenderBitrate(uid, sender) {
    try {
      const parameters = sender.getParameters();
      if (!parameters.encodings?.length) parameters.encodings = [{}];
      parameters.encodings[0].maxBitrate = 24000;
      await sender.setParameters(parameters);
    } catch (error) {
      logPeerError(uid, 'setParameters', error);
    }
  }

  function closePeer(uid) {
    const peer = peers.get(uid);
    if (!peer) return;

    peers.delete(uid);
    clearDisconnectTimer(peer);
    peer.candidateQueue.length = 0;
    peer.pc.onicecandidate = null;
    peer.pc.ontrack = null;
    peer.pc.onconnectionstatechange = null;
    try {
      peer.pc.close();
    } catch (error) {
      logPeerError(uid, 'close', error);
    }
    callPeerCallback(uid, 'onPeerClosed', onPeerClosed, uid);
  }

  async function createPeer(uid, isOfferer, queuedCandidates = []) {
    const pc = new RTCPeerConnection({ iceServers });
    const peer = {
      uid,
      pc,
      sender: null,
      senders: [],
      candidateQueue: [...queuedCandidates],
      remoteDescriptionSet: false,
      isOfferer,
      offerStarted: false,
      restartAttempts: 0,
      disconnectTimer: null,
    };
    peers.set(uid, peer);

    pc.onicecandidate = (event) => {
      if (!event.candidate || peers.get(uid) !== peer) return;
      try {
        Promise.resolve(sendSignal(roomId, uid, {
          type: 'candidate',
          candidate: event.candidate.toJSON(),
        })).catch((error) => logPeerError(uid, 'send candidate', error));
      } catch (error) {
        logPeerError(uid, 'send candidate', error);
      }
    };
    pc.ontrack = (event) => {
      const stream = event.streams?.[0];
      if (stream) callPeerCallback(uid, 'onRemoteStream', onRemoteStream, uid, stream);
    };
    pc.onconnectionstatechange = () => {
      if (peers.get(uid) !== peer) return;
      const state = pc.connectionState;
      callPeerCallback(uid, 'onStateChange', onStateChange, uid, state);

      if (state === 'connected') {
        clearDisconnectTimer(peer);
        peer.restartAttempts = 0;
      } else if (state === 'disconnected') {
        if (peer.disconnectTimer === null) {
          peer.disconnectTimer = setTimeout(() => {
            peer.disconnectTimer = null;
            if (peers.get(uid) === peer && pc.connectionState === 'disconnected') {
              void restartOrClosePeer(peer);
            }
          }, DISCONNECT_GRACE_MS);
        }
      } else if (state === 'failed') {
        clearDisconnectTimer(peer);
        void restartOrClosePeer(peer);
      } else {
        clearDisconnectTimer(peer);
        if (state === 'closed') closePeer(uid);
      }
    };

    try {
      const tracks = localStream?.getAudioTracks?.() ?? [];
      for (const track of tracks) {
        const sender = pc.addTrack(track, localStream);
        peer.senders.push(sender);
        if (!peer.sender) peer.sender = sender;
      }
      await Promise.all(peer.senders.map((sender) => capSenderBitrate(uid, sender)));
      await setPeerSenders(peer);
      return peer;
    } catch (error) {
      closePeer(uid);
      throw error;
    }
  }

  async function setRemoteDescription(peer, description) {
    await peer.pc.setRemoteDescription(description);
    peer.remoteDescriptionSet = true;
    while (peer.candidateQueue.length > 0) {
      const candidate = peer.candidateQueue[0];
      await peer.pc.addIceCandidate(candidate);
      peer.candidateQueue.shift();
    }
  }

  async function restartOrClosePeer(peer) {
    if (peers.get(peer.uid) !== peer || !peer.isOfferer) return;
    if (peer.restartAttempts >= MAX_RESTART_ATTEMPTS) {
      closePeer(peer.uid);
      return;
    }

    peer.restartAttempts += 1;
    try {
      peer.pc.restartIce();
      const offer = await peer.pc.createOffer({ iceRestart: true });
      await peer.pc.setLocalDescription(offer);
      await sendSignal(roomId, peer.uid, {
        type: 'offer',
        sdp: peer.pc.localDescription,
      });
    } catch (error) {
      logPeerError(peer.uid, 'restart ICE', error);
      if (peer.restartAttempts >= MAX_RESTART_ATTEMPTS) closePeer(peer.uid);
    }
  }

  async function connectTo(uid) {
    try {
      if (typeof uid !== 'string' || !uid || INVALID_UID_CHARS.test(uid) || myUid >= uid) return;

      let peer = peers.get(uid);
      if (!peer) peer = await createPeer(uid, true);
      if (!peer.isOfferer || peer.offerStarted) return;

      peer.offerStarted = true;
      try {
        const offer = await peer.pc.createOffer();
        await peer.pc.setLocalDescription(offer);
        await sendSignal(roomId, uid, {
          type: 'offer',
          sdp: peer.pc.localDescription,
        });
      } catch (error) {
        peer.offerStarted = false;
        throw error;
      }
    } catch (error) {
      logPeerError(uid, 'connect', error);
    }
  }

  async function processSignal(fromUid, message) {
    if (typeof fromUid !== 'string' || !fromUid || INVALID_UID_CHARS.test(fromUid)) {
      throw new Error('INVALID_SIGNAL_SENDER');
    }
    if (!message || typeof message.type !== 'string') throw new Error('INVALID_SIGNAL');

    if (message.type === 'offer') {
      const existingPeer = peers.get(fromUid);
      const queuedCandidates = existingPeer ? [...existingPeer.candidateQueue] : [];
      if (existingPeer) closePeer(fromUid);
      const peer = await createPeer(fromUid, false, queuedCandidates);
      await setRemoteDescription(peer, message.sdp);
      const answer = await peer.pc.createAnswer();
      await peer.pc.setLocalDescription(answer);
      await sendSignal(roomId, fromUid, {
        type: 'answer',
        sdp: peer.pc.localDescription,
      });
      return;
    }

    if (message.type === 'answer') {
      const peer = peers.get(fromUid);
      if (!peer) throw new Error('ANSWER_WITHOUT_PEER');
      await setRemoteDescription(peer, message.sdp);
      return;
    }

    if (message.type === 'candidate') {
      let peer = peers.get(fromUid);
      if (!peer) peer = await createPeer(fromUid, myUid < fromUid);
      if (!peer.remoteDescriptionSet) {
        peer.candidateQueue.push(message.candidate);
      } else {
        await peer.pc.addIceCandidate(message.candidate);
      }
      return;
    }

    throw new Error(`UNKNOWN_SIGNAL_TYPE: ${message.type}`);
  }

  function handleSignal(fromUid, message) {
    const previous = signalQueues.get(fromUid) ?? Promise.resolve();
    const current = previous
      .then(() => processSignal(fromUid, message))
      .catch((error) => logPeerError(fromUid, 'handle signal', error));
    signalQueues.set(fromUid, current);
    current.then(() => {
      if (signalQueues.get(fromUid) === current) signalQueues.delete(fromUid);
    });
    return current;
  }

  async function setSendTargets(uidSet, nextMicTrack) {
    try {
      sendTargets = new Set(uidSet);
      micTrack = nextMicTrack ?? null;
    } catch (error) {
      console.error('Voice send-target update failed:', error);
      return;
    }
    await Promise.all([...peers.values()].map(setPeerSenders));
  }

  async function replaceMicTrack(nextMicTrack) {
    micTrack = nextMicTrack ?? null;
    const replacements = [];
    for (const peer of peers.values()) {
      for (const sender of peer.senders) {
        if (!sender.track) continue;
        try {
          replacements.push(Promise.resolve(sender.replaceTrack(micTrack)).catch((error) => {
            logPeerError(peer.uid, 'replace microphone track', error);
          }));
        } catch (error) {
          logPeerError(peer.uid, 'replace microphone track', error);
        }
      }
    }
    await Promise.all(replacements);
  }

  function closeAll() {
    [...peers.keys()].forEach(closePeer);
    signalQueues.clear();
  }

  return {
    connectTo,
    handleSignal,
    closePeer,
    closeAll,
    setSendTargets,
    replaceMicTrack,
  };
}
