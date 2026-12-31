(function () {
  "use strict";

  window.NuraApp = window.NuraApp || {};

  /**
   * Web Audio API + GainNode controller (iOS Safari & static-server friendly)
   * Uses fetch() -> AudioBufferSourceNode -> GainNode (with Blob HTMLAudioElement fallback),
   * avoiding HTTP 206 Range failures on `python3 -m http.server` in Safari/WebKit
   * while unlocking AudioContext synchronously inside the user's "Да" gesture.
   */
  function createAudioController(audioConfig, onStateChange) {
    const fileAvailable = Boolean(audioConfig && audioConfig.available && audioConfig.url);
    const baseVolume = Number((audioConfig && audioConfig.initialVolume) || 0.13);
    const duckVolume = Number((audioConfig && audioConfig.duckedVolume) || 0.045);

    let audioCtx = null;
    let gainNode = null;
    let bufferSource = null;
    let decodedBuffer = null;
    let rawArrayBufferPromise = null;
    let blobUrl = null;
    let fallbackAudioEl = null;
    let fallbackFadeTimer = null;

    let isPlaying = false;
    let wantPlaying = false;
    let isDucked = false;
    let playbackOffset = 0;
    let playbackStartedAt = 0;

    function notify() {
      if (typeof onStateChange === "function") {
        onStateChange({
          playing: isPlaying,
          available: fileAvailable,
        });
      }
    }

    function prefetchAudioBytes() {
      if (!fileAvailable) return Promise.resolve(null);
      if (!rawArrayBufferPromise) {
        rawArrayBufferPromise = window
          .fetch(audioConfig.url)
          .then((res) => (res.ok ? res.arrayBuffer() : null))
          .catch(() => null);
      }
      return rawArrayBufferPromise;
    }

    // Begin warm background prefetch once controller is created
    if (fileAvailable) {
      prefetchAudioBytes();
    }

    function ensureAudioContextUnlocked() {
      const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextCtor) return null;
      try {
        if (!audioCtx) {
          audioCtx = new AudioContextCtor();
        }
        if (!gainNode) {
          gainNode = audioCtx.createGain();
          gainNode.gain.setValueAtTime(0.0001, audioCtx.currentTime);
          gainNode.connect(audioCtx.destination);
        }
        if (audioCtx.state === "suspended") {
          audioCtx.resume().catch(() => {});
        }
        return audioCtx;
      } catch (_err) {
        return null;
      }
    }

    function rampVolume(targetVol, durationSec) {
      if (fallbackFadeTimer) {
        window.clearInterval(fallbackFadeTimer);
        fallbackFadeTimer = null;
      }

      if (gainNode && audioCtx && bufferSource) {
        try {
          const now = audioCtx.currentTime;
          gainNode.gain.cancelScheduledValues(now);
          gainNode.gain.setValueAtTime(Math.max(0.0001, gainNode.gain.value), now);
          gainNode.gain.linearRampToValueAtTime(Math.max(0.0001, targetVol), now + durationSec);
          return;
        } catch (_err) {
          // fall through
        }
      }

      if (fallbackAudioEl) {
        const steps = 16;
        const stepMs = Math.max(20, (durationSec * 1000) / steps);
        const startVol = fallbackAudioEl.volume;
        let currentStep = 0;

        fallbackFadeTimer = window.setInterval(() => {
          currentStep += 1;
          const ratio = Math.min(1, currentStep / steps);
          try {
            fallbackAudioEl.volume = Math.max(0, Math.min(1, startVol + (targetVol - startVol) * ratio));
          } catch (_e) {
            window.clearInterval(fallbackFadeTimer);
            fallbackFadeTimer = null;
          }
          if (ratio >= 1) {
            window.clearInterval(fallbackFadeTimer);
            fallbackFadeTimer = null;
          }
        }, stepMs);
      }
    }

    function stopBufferSource() {
      if (bufferSource && audioCtx && decodedBuffer) {
        const elapsed = audioCtx.currentTime - playbackStartedAt;
        if (decodedBuffer.duration > 0) {
          playbackOffset = (playbackOffset + Math.max(0, elapsed)) % decodedBuffer.duration;
        }
        try {
          bufferSource.stop(0);
          bufferSource.disconnect();
        } catch (_err) {
          // Ignore already stopped source
        }
        bufferSource = null;
      }
    }

    async function startFallbackHtmlAudio(bytes, targetVol) {
      try {
        if (!fallbackAudioEl) {
          const el = new Audio();
          el.loop = true;
          el.playsInline = true;
          el.setAttribute("playsinline", "");
          if (bytes) {
            const blob = new Blob([bytes], { type: "audio/mpeg" });
            blobUrl = URL.createObjectURL(blob);
            el.src = blobUrl;
          } else {
            el.src = audioConfig.url;
          }
          fallbackAudioEl = el;
        }
        try {
          fallbackAudioEl.volume = 0.01;
        } catch (_e) {
          // iOS read-only volume
        }
        await fallbackAudioEl.play();
        if (!wantPlaying) {
          fallbackAudioEl.pause();
          return false;
        }
        isPlaying = true;
        rampVolume(targetVol, 1.8);
        notify();
        return true;
      } catch (_err) {
        isPlaying = false;
        notify();
        return false;
      }
    }

    async function startFromUserGesture() {
      if (!fileAvailable) {
        isPlaying = false;
        notify();
        return false;
      }

      wantPlaying = true;
      // Unlock AudioContext synchronously in the click stack (essential for iOS Safari)
      const ctx = ensureAudioContextUnlocked();
      const target = isDucked ? duckVolume : baseVolume;

      const bytes = await prefetchAudioBytes();
      if (!wantPlaying) return false;

      if (ctx && bytes) {
        try {
          if (!decodedBuffer) {
            // Slice buffer copy so bytes remain usable for fallback if decodeAudioData rejects
            decodedBuffer = await ctx.decodeAudioData(bytes.slice(0));
          }
          if (!wantPlaying) return false;

          stopBufferSource();
          const srcNode = ctx.createBufferSource();
          srcNode.buffer = decodedBuffer;
          srcNode.loop = true;
          srcNode.connect(gainNode);

          gainNode.gain.cancelScheduledValues(ctx.currentTime);
          gainNode.gain.setValueAtTime(0.001, ctx.currentTime);

          playbackStartedAt = ctx.currentTime;
          srcNode.start(0, playbackOffset);
          bufferSource = srcNode;

          isPlaying = true;
          rampVolume(target, 1.8);
          notify();
          return true;
        } catch (_decodeErr) {
          // Fall back to HTMLAudioElement if Web Audio MP3 decoder is unavailable
        }
      }

      return startFallbackHtmlAudio(bytes, target);
    }

    async function toggle() {
      if (!fileAvailable) {
        isPlaying = false;
        notify();
        return false;
      }

      if (isPlaying || wantPlaying) {
        wantPlaying = false;
        isPlaying = false;
        stopBufferSource();
        if (fallbackAudioEl) {
          fallbackAudioEl.pause();
        }
        notify();
        return false;
      }

      return startFromUserGesture();
    }

    function setDucked(ducked) {
      isDucked = Boolean(ducked);
      if (!isPlaying) return;
      rampVolume(isDucked ? duckVolume : baseVolume, 1.2);
    }

    return {
      isAvailable: () => fileAvailable,
      isPlaying: () => isPlaying,
      startFromUserGesture,
      toggle,
      setDucked,
      destroy() {
        wantPlaying = false;
        isPlaying = false;
        if (fallbackFadeTimer) {
          window.clearInterval(fallbackFadeTimer);
          fallbackFadeTimer = null;
        }
        stopBufferSource();
        if (fallbackAudioEl) {
          fallbackAudioEl.pause();
          fallbackAudioEl.src = "";
          fallbackAudioEl = null;
        }
        if (blobUrl) {
          URL.revokeObjectURL(blobUrl);
          blobUrl = null;
        }
        if (audioCtx && audioCtx.state !== "closed") {
          audioCtx.close().catch(() => {});
        }
      },
    };
  }

  window.NuraApp.createAudioController = createAudioController;
})();
