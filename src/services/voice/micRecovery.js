const AUDIO_CONSTRAINTS = {
  audio: {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
  },
};

function notify(callback, value) {
  if (typeof callback !== 'function') return;
  try {
    callback(value);
  } catch (error) {
    console.error('Microphone recovery callback failed:', error);
  }
}

export function startMicRecovery({
  localStream,
  peerManager,
  onStreamChange,
  onInterrupted,
  onError,
}) {
  let active = true;
  let recovering = false;
  let stream = localStream;
  let track = stream?.getAudioTracks?.()[0] ?? null;

  function setInterrupted(interrupted) {
    notify(onInterrupted, interrupted);
  }

  function stopStream(nextStream) {
    nextStream?.getTracks?.().forEach((nextTrack) => nextTrack.stop());
  }

  function detachTrackListeners(currentTrack) {
    if (!currentTrack) return;
    currentTrack.removeEventListener?.('ended', onEnded);
    currentTrack.removeEventListener?.('mute', onMute);
    currentTrack.removeEventListener?.('unmute', onUnmute);
  }

  function attachTrackListeners(currentTrack) {
    if (!currentTrack) return;
    currentTrack.addEventListener?.('ended', onEnded);
    currentTrack.addEventListener?.('mute', onMute);
    currentTrack.addEventListener?.('unmute', onUnmute);
  }

  async function recover() {
    if (!active || recovering) return;
    recovering = true;
    let recoveredStream;
    try {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        throw new Error('This browser cannot reacquire microphone access.');
      }
      recoveredStream = await navigator.mediaDevices.getUserMedia(AUDIO_CONSTRAINTS);
      if (!active) {
        stopStream(recoveredStream);
        return;
      }

      const recoveredTrack = recoveredStream.getAudioTracks?.()[0];
      if (!recoveredTrack) throw new Error('No microphone audio track was returned.');
      await peerManager.replaceMicTrack(recoveredTrack);
      if (!active) {
        stopStream(recoveredStream);
        return;
      }

      const previousStream = stream;
      detachTrackListeners(track);
      stream = recoveredStream;
      track = recoveredTrack;
      attachTrackListeners(track);
      notify(onStreamChange, stream);
      previousStream?.getTracks?.().forEach((previousTrack) => {
        if (previousTrack !== recoveredTrack) previousTrack.stop();
      });
      setInterrupted(false);
    } catch (error) {
      if (recoveredStream && recoveredStream !== stream) stopStream(recoveredStream);
      if (active) {
        setInterrupted(true);
        notify(onError, error);
        console.error('Microphone recovery failed:', error);
      }
    } finally {
      recovering = false;
    }
  }

  function onEnded() {
    setInterrupted(true);
    void recover();
  }

  function onMute() {
    setInterrupted(true);
  }

  function onUnmute() {
    setInterrupted(false);
  }

  function onVisibilityChange() {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
      void recover();
    }
  }

  attachTrackListeners(track);
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibilityChange);

  return () => {
    active = false;
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibilityChange);
    detachTrackListeners(track);
  };
}
