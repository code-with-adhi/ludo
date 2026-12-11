import { useEffect, useState } from 'react';

const SPEAKING_THRESHOLD = 0.035;
const SPEAKING_DELAY_MS = 150;

export default function useSpeaking(stream) {
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    setSpeaking(false);
    if (!stream) return undefined;

    const AudioContextConstructor = window.AudioContext ?? window.webkitAudioContext;
    if (!AudioContextConstructor) return undefined;

    let active = true;
    let frameId;
    let aboveThresholdSince = null;
    let context;
    let source;
    let analyser;
    let silentGain;

    try {
      context = new AudioContextConstructor();
      source = context.createMediaStreamSource(stream);
      analyser = context.createAnalyser();
      silentGain = context.createGain();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.1;
      source.connect(analyser);
      silentGain.gain.value = 0;
      analyser.connect(silentGain);
      silentGain.connect(context.destination);
      const samples = new Uint8Array(analyser.fftSize);
      const requestFrame = window.requestAnimationFrame
        ? window.requestAnimationFrame.bind(window)
        : (callback) => window.setTimeout(() => callback(Date.now()), 50);
      const cancelFrame = window.cancelAnimationFrame
        ? window.cancelAnimationFrame.bind(window)
        : window.clearTimeout.bind(window);

      function measure() {
        if (!active) return;
        try {
          analyser.getByteTimeDomainData(samples);
          let sumSquares = 0;
          for (const sample of samples) {
            const amplitude = (sample - 128) / 128;
            sumSquares += amplitude * amplitude;
          }
          const rms = Math.sqrt(sumSquares / samples.length);
          if (rms > SPEAKING_THRESHOLD) {
            if (aboveThresholdSince === null) aboveThresholdSince = Date.now();
            if (Date.now() - aboveThresholdSince >= SPEAKING_DELAY_MS) setSpeaking(true);
          } else {
            aboveThresholdSince = null;
            setSpeaking(false);
          }
          frameId = requestFrame(measure);
        } catch (error) {
          console.error('Speaking analysis failed:', error);
          setSpeaking(false);
        }
      }

      context.resume().catch((error) => console.error('Speaking audio context failed:', error));
      frameId = requestFrame(measure);
      return () => {
        active = false;
        cancelFrame(frameId);
        source.disconnect();
        analyser.disconnect();
        silentGain.disconnect();
        if (context.state !== 'closed') {
          context.close().catch((error) => console.error('Speaking audio context cleanup failed:', error));
        }
      };
    } catch (error) {
      console.error('Could not analyze remote audio:', error);
      source?.disconnect();
      analyser?.disconnect();
      silentGain?.disconnect();
      if (context && context.state !== 'closed') {
        context.close().catch((closeError) => console.error('Speaking audio context cleanup failed:', closeError));
      }
      return undefined;
    }
  }, [stream]);

  return speaking;
}
