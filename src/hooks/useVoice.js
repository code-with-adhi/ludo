import { useCallback, useEffect, useRef, useState } from 'react';
import { getIceServers } from '../services/voice/iceServers.js';
import { createPeerManager } from '../services/voice/peerManager.js';
import {
  clearInbox,
  listenSignals,
  registerInboxCleanup,
} from '../services/voice/signaling.js';
import { setVoicePresence } from '../services/presenceService.js';
import { startMicRecovery } from '../services/voice/micRecovery.js';

const MIC_MODE_KEY = 'ludo-voice-mic-mode';
const SPEAKER_MODE_KEY = 'ludo-voice-speaker-mode';
const HOLD_TO_TALK_KEY = 'ludo-voice-hold-to-talk';
const EARPHONES_TIP_KEY = 'ludo-earphones-tip-shown';
const MIC_CONSTRAINTS = {
  audio: {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
  },
};

function readStorage(key, fallback) {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch (error) {
    console.warn(`Could not persist ${key}:`, error);
  }
}

function modeOptions(mode) {
  return mode === 'teams' ? ['off', 'team', 'all'] : ['off', 'all'];
}

function isEditableTarget(target) {
  return target instanceof Element
    && Boolean(target.closest('input, textarea, select, [contenteditable="true"]'));
}

function currentSendTargets(micMode, presence, myUid, teammateUids) {
  const connected = Object.entries(presence ?? {})
    .filter(([uid, value]) => uid !== myUid && value?.online === true && value?.inVoice === true)
    .map(([uid]) => uid);
  if (micMode === 'all') return new Set(connected);
  if (micMode === 'team') {
    const teammates = new Set(teammateUids ?? []);
    return new Set(connected.filter((uid) => teammates.has(uid)));
  }
  return new Set();
}

function permissionMessage(error) {
  if (error?.name === 'NotAllowedError' || error?.name === 'PermissionDeniedError') {
    return 'Microphone access was blocked. Allow microphone access in your browser settings, then try again.';
  }
  if (error?.name === 'NotFoundError' || error?.name === 'DevicesNotFoundError') {
    return 'No microphone was found. Connect a microphone and try again.';
  }
  return `Voice could not start: ${error?.message ?? String(error)}`;
}

export default function useVoice(roomId, myUid, presence, { mode = 'ffa', teammateUids = [] } = {}) {
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState(null);
  const [micInterrupted, setMicInterrupted] = useState(false);
  const [localStream, setLocalStream] = useState(null);
  const [remoteStreams, setRemoteStreams] = useState({});
  const [peerStates, setPeerStates] = useState({});
  const [micMode, setMicModeState] = useState(() => {
    const saved = readStorage(MIC_MODE_KEY, 'off');
    return modeOptions(mode).includes(saved) ? saved : 'off';
  });
  const [speakerMode, setSpeakerModeState] = useState(() => {
    const saved = readStorage(SPEAKER_MODE_KEY, 'all');
    return modeOptions(mode).includes(saved) ? saved : 'all';
  });
  const [holdToTalkEnabled, setHoldToTalkEnabledState] = useState(
    () => readStorage(HOLD_TO_TALK_KEY, 'false') === 'true',
  );
  const [holdingToTalk, setHoldingToTalk] = useState(false);
  const [temporaryMicMode, setTemporaryMicMode] = useState(null);
  const [showEarphonesTip, setShowEarphonesTip] = useState(false);
  const [peerRevision, setPeerRevision] = useState(0);
  const sessionRef = useRef(null);
  const activePeersRef = useRef(new Set());
  const failedPeersRef = useRef(new Set());
  const heldKeysRef = useRef(new Set());
  const presenceRef = useRef(presence);
  const voiceConfigRef = useRef({ mode, teammateUids, myUid });
  const micModeRef = useRef(micMode);
  const holdToTalkEnabledRef = useRef(holdToTalkEnabled);
  const holdingToTalkRef = useRef(holdingToTalk);
  const temporaryMicModeRef = useRef(temporaryMicMode);
  const lastTalkChannelRef = useRef(
    readStorage('ludo-voice-last-channel', 'all') === 'team' ? 'team' : 'all',
  );
  const mountedRef = useRef(true);

  presenceRef.current = presence;
  voiceConfigRef.current = { mode, teammateUids, myUid };
  micModeRef.current = micMode;
  holdToTalkEnabledRef.current = holdToTalkEnabled;
  holdingToTalkRef.current = holdingToTalk;
  temporaryMicModeRef.current = temporaryMicMode;

  function getEffectiveMicMode() {
    if (temporaryMicModeRef.current) return temporaryMicModeRef.current;
    if (holdToTalkEnabledRef.current) {
      const channel = lastTalkChannelRef.current;
      return holdingToTalkRef.current
        ? (channel === 'team' && voiceConfigRef.current.mode !== 'teams' ? 'all' : channel)
        : 'off';
    }
    return micModeRef.current;
  }

  function applyCurrentSendTargets(session) {
    if (!session?.active || !session.peerManager) return Promise.resolve();
    const effectiveMode = getEffectiveMicMode();
    return session.peerManager.setSendTargets(
      currentSendTargets(
        effectiveMode,
        presenceRef.current,
        voiceConfigRef.current.myUid,
        voiceConfigRef.current.teammateUids,
      ),
      session.localStream?.getAudioTracks?.()[0] ?? null,
    );
  }

  async function stopSession(session, updateState) {
    if (!session || session.cleaned) return;
    session.cleaned = true;
    session.active = false;
    if (sessionRef.current === session) sessionRef.current = null;

    session.unsubscribeSignals?.();
    session.stopMicRecovery?.();
    session.peerManager?.closeAll();
    session.localStream?.getTracks?.().forEach((track) => track.stop());
    activePeersRef.current.clear();
    failedPeersRef.current.clear();

    const cleanupTasks = [
      setVoicePresence(session.roomId, session.myUid, { inVoice: false, micMode: 'off' }),
      clearInbox(session.roomId, session.myUid),
    ];
    const cleanupResults = await Promise.allSettled(cleanupTasks);
    cleanupResults.forEach((result) => {
      if (result.status === 'rejected') {
        console.error(`Voice cleanup for ${session.myUid} failed:`, result.reason);
      }
    });

    if (session.audioContext && session.audioContext.state !== 'closed') {
      try {
        await session.audioContext.close();
      } catch (closeError) {
        console.error(`Voice audio cleanup for ${session.myUid} failed:`, closeError);
      }
    }
    if (updateState && mountedRef.current && sessionRef.current === null) {
      setStatus('idle');
      setError(null);
      setMicInterrupted(false);
      setLocalStream(null);
      setRemoteStreams({});
      setPeerStates({});
      setHoldingToTalk(false);
      setTemporaryMicMode(null);
    }
  }

  const leave = useCallback(async () => {
    await stopSession(sessionRef.current, true);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      const session = sessionRef.current;
      if (session) void stopSession(session, false);
    };
  }, []);

  const identityRef = useRef({ roomId, myUid });
  useEffect(() => {
    const previous = identityRef.current;
    if (previous.roomId === roomId && previous.myUid === myUid) return;
    identityRef.current = { roomId, myUid };
    const session = sessionRef.current;
    if (session) void stopSession(session, true);
    else {
      setStatus('idle');
      setError(null);
      setLocalStream(null);
      setRemoteStreams({});
      setPeerStates({});
    }
  }, [roomId, myUid]);

  const join = useCallback(async () => {
    if (sessionRef.current || !roomId || !myUid) return false;
    const session = {
      roomId,
      myUid,
      active: true,
      cleaned: false,
      localStream: null,
      audioContext: null,
      peerManager: null,
      unsubscribeSignals: null,
      stopMicRecovery: null,
    };
    sessionRef.current = session;
    setStatus('joining');
    setError(null);
    setMicInterrupted(false);

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('This browser does not support microphone access.');
      }

      const AudioContextConstructor = window.AudioContext ?? window.webkitAudioContext;
      if (AudioContextConstructor) {
        session.audioContext = new AudioContextConstructor();
        session.audioContext.resume().catch((resumeError) => {
          console.warn('Voice audio context could not resume:', resumeError);
        });
      }
      const stream = await navigator.mediaDevices.getUserMedia(MIC_CONSTRAINTS);
      if (!session.active) {
        stream.getTracks().forEach((track) => track.stop());
        return false;
      }
      session.localStream = stream;
      if (mountedRef.current) setLocalStream(stream);

      const iceServers = await getIceServers();
      if (!session.active) return false;
      const manager = createPeerManager({
        roomId,
        myUid,
        localStream: stream,
        iceServers,
        onRemoteStream: (uid, remoteStream) => {
          if (session.active && mountedRef.current) {
            setRemoteStreams((current) => ({ ...current, [uid]: remoteStream }));
          }
        },
        onPeerClosed: (uid) => {
          if (!session.active) return;
          activePeersRef.current.delete(uid);
          if (presenceRef.current?.[uid]?.online && presenceRef.current?.[uid]?.inVoice) {
            failedPeersRef.current.add(uid);
          }
          setPeerRevision((revision) => revision + 1);
          setRemoteStreams((current) => {
            const next = { ...current };
            delete next[uid];
            return next;
          });
          setPeerStates((current) => {
            const next = { ...current };
            delete next[uid];
            return next;
          });
        },
        onStateChange: (uid, state) => {
          if (state === 'connected') failedPeersRef.current.delete(uid);
          if (session.active && mountedRef.current) {
            setPeerStates((current) => ({ ...current, [uid]: state }));
          }
        },
      });
      session.peerManager = manager;
      session.unsubscribeSignals = listenSignals(roomId, myUid, async (fromUid, message) => {
        if (!session.active) return;
        failedPeersRef.current.delete(fromUid);
        activePeersRef.current.add(fromUid);
        await manager.handleSignal(fromUid, message);
        if (!session.active) return;
        activePeersRef.current.add(fromUid);
        await applyCurrentSendTargets(session);
      });
      session.stopMicRecovery = startMicRecovery({
        localStream: stream,
        peerManager: manager,
        onStreamChange: (nextStream) => {
          session.localStream = nextStream;
          if (session.active && mountedRef.current) setLocalStream(nextStream);
        },
        onInterrupted: (interrupted) => {
          if (session.active && mountedRef.current) {
            setMicInterrupted(interrupted);
            if (!interrupted) setError(null);
          }
        },
        onError: (recoveryError) => {
          if (session.active && mountedRef.current) {
            setError(`Mic interrupted: ${recoveryError?.message ?? String(recoveryError)}`);
          }
        },
      });
      await registerInboxCleanup(roomId, myUid);
      if (!session.active) return false;
      await setVoicePresence(roomId, myUid, { inVoice: true, micMode: 'off' });
      if (!session.active) {
        await setVoicePresence(roomId, myUid, { inVoice: false, micMode: 'off' });
        return false;
      }

      if (readStorage(EARPHONES_TIP_KEY, 'false') !== 'true') {
        writeStorage(EARPHONES_TIP_KEY, 'true');
        if (mountedRef.current) setShowEarphonesTip(true);
      }
      if (mountedRef.current) setStatus('live');
      return true;
    } catch (joinError) {
      if (!session.active) return false;
      await stopSession(session, false);
      if (mountedRef.current) {
        setStatus('error');
        setError(permissionMessage(joinError));
      }
      return false;
    }
  }, [roomId, myUid]);

  const setMicMode = useCallback((nextMode) => {
    if (!modeOptions(mode).includes(nextMode)) return;
    micModeRef.current = nextMode;
    if (nextMode !== 'off') {
      lastTalkChannelRef.current = nextMode;
      writeStorage('ludo-voice-last-channel', nextMode);
    }
    writeStorage(MIC_MODE_KEY, nextMode);
    setMicModeState(nextMode);
  }, [mode]);

  const setSpeakerMode = useCallback((nextMode) => {
    if (!modeOptions(mode).includes(nextMode)) return;
    writeStorage(SPEAKER_MODE_KEY, nextMode);
    setSpeakerModeState(nextMode);
  }, [mode]);

  useEffect(() => {
    if (!modeOptions(mode).includes(micMode)) setMicMode('off');
    if (!modeOptions(mode).includes(speakerMode)) setSpeakerMode('all');
  }, [mode, micMode, speakerMode, setMicMode, setSpeakerMode]);

  const setHoldToTalkEnabled = useCallback((enabled) => {
    const nextEnabled = Boolean(enabled);
    holdToTalkEnabledRef.current = nextEnabled;
    writeStorage(HOLD_TO_TALK_KEY, String(nextEnabled));
    setHoldToTalkEnabledState(nextEnabled);
    if (!nextEnabled) {
      holdingToTalkRef.current = false;
      setHoldingToTalk(false);
    }
  }, []);

  const startHoldToTalk = useCallback(() => {
    if (!holdToTalkEnabledRef.current || !sessionRef.current) return;
    holdingToTalkRef.current = true;
    setHoldingToTalk(true);
  }, []);

  const stopHoldToTalk = useCallback(() => {
    holdingToTalkRef.current = false;
    setHoldingToTalk(false);
  }, []);

  const dismissEarphonesTip = useCallback(() => setShowEarphonesTip(false), []);

  useEffect(() => {
    if (status !== 'live') return;
    const session = sessionRef.current;
    if (session) {
      void applyCurrentSendTargets(session).catch((sendError) => {
        console.error(`Voice send-target update for ${myUid} failed:`, sendError);
      });
    }
  }, [
    status,
    micMode,
    temporaryMicMode,
    holdToTalkEnabled,
    holdingToTalk,
    presence,
    mode,
    teammateUids,
    peerRevision,
    myUid,
  ]);

  useEffect(() => {
    if (status !== 'live') return;
    setVoicePresence(roomId, myUid, {
      inVoice: true,
      micMode: getEffectiveMicMode(),
    }).catch((presenceError) => {
      console.error(`Voice presence update for ${myUid} failed:`, presenceError);
    });
  }, [
    status,
    micMode,
    temporaryMicMode,
    holdingToTalk,
    holdToTalkEnabled,
    mode,
    roomId,
    myUid,
  ]);

  useEffect(() => {
    if (status !== 'live') {
      heldKeysRef.current.clear();
      temporaryMicModeRef.current = null;
      setTemporaryMicMode(null);
      return undefined;
    }

    function updateTemporaryMode() {
      const nextMode = heldKeysRef.current.has('v')
        ? 'all'
        : heldKeysRef.current.has('b') && mode === 'teams'
          ? 'team'
          : null;
      temporaryMicModeRef.current = nextMode;
      setTemporaryMicMode(nextMode);
    }

    function onKeyDown(event) {
      if (!window.matchMedia?.('(min-width: 1024px)').matches || isEditableTarget(event.target)) return;
      const key = event.key.toLowerCase();
      if (key !== 'v' && key !== 'b') return;
      if (key === 'b' && mode !== 'teams') return;
      event.preventDefault();
      heldKeysRef.current.add(key);
      updateTemporaryMode();
    }

    function onKeyUp(event) {
      const key = event.key.toLowerCase();
      if (key !== 'v' && key !== 'b') return;
      heldKeysRef.current.delete(key);
      updateTemporaryMode();
    }

    function onWindowBlur() {
      heldKeysRef.current.clear();
      updateTemporaryMode();
    }

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
      heldKeysRef.current.clear();
    };
  }, [status, mode]);

  useEffect(() => {
    if (status !== 'live') return;
    const connectedPeers = Object.entries(presence ?? {})
      .filter(([uid, value]) => uid !== myUid && value?.online === true && value?.inVoice === true)
      .map(([uid]) => uid);
    const desiredPeers = new Set(connectedPeers);
    const session = sessionRef.current;
    if (!session?.peerManager) return;

    for (const uid of failedPeersRef.current) {
      if (!desiredPeers.has(uid)) failedPeersRef.current.delete(uid);
    }
    for (const uid of activePeersRef.current) {
      if (!desiredPeers.has(uid)) {
        session.peerManager.closePeer(uid);
        activePeersRef.current.delete(uid);
      }
    }
    for (const uid of connectedPeers) {
      if (activePeersRef.current.has(uid) || failedPeersRef.current.has(uid)) continue;
      activePeersRef.current.add(uid);
      session.peerManager.connectTo(uid).then(() => applyCurrentSendTargets(session)).catch((connectError) => {
        console.error(`Voice connection to ${uid} failed:`, connectError);
      });
    }
  }, [presence, status, myUid, peerRevision]);

  return {
    status,
    error,
    micInterrupted,
    localStream,
    remoteStreams,
    peerStates,
    micMode,
    setMicMode,
    speakerMode,
    setSpeakerMode,
    holdToTalkEnabled,
    setHoldToTalkEnabled,
    holdingToTalk,
    startHoldToTalk,
    stopHoldToTalk,
    showEarphonesTip,
    dismissEarphonesTip,
    join,
    leave,
  };
}
