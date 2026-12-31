(function () {
  "use strict";

  window.NuraApp = window.NuraApp || {};

  function createAudioController(audioConfig, onStateChange) {
    const isAvailable = Boolean(audioConfig && audioConfig.available && audioConfig.url);
    const baseVolume = Number((audioConfig && audioConfig.initialVolume) || 0.13);
    const duckVolume = Number((audioConfig && audioConfig.duckedVolume) || 0.045);

    let audioEl = null;
    let audioCtx = null;
    let gainNode = null;
    let sourceConnected = false;
    let isPlaying = false;
    let isDucked = false;
    let hasErrored = false;
    let fallbackFadeTimer = null;

    function notify() {
      if (typeof onStateChange === "function") {
        onStateChange({
          playing: isPlaying,
          available: isAvailable && !hasErrored,
        });
      }
    }

    function ensureAudioElement() {
      if (!isAvailable || hasErrored) return null;
      if (audioEl) return audioEl;

      const el = new Audio();
      el.src = audioConfig.url;
      el.loop = true;
      el.preload = "auto";
      el.playsInline = true;
      el.setAttribute("playsinline", "");
      el.setAttribute("webkit-playsinline", "");

      el.addEventListener("error", () => {
        hasErrored = true;
        isPlaying = false;
        notify();
      });

      el.addEventListener("pause", () => {
        if (isPlaying && !el.ended) {
          isPlaying = false;
          notify();
        }
      });

      el.addEventListener("play", () => {
        isPlaying = true;
        notify();
      });

      audioEl = el;
      return audioEl;
    }

    function ensureWebAudioGraph(el) {
      if (!el) return false;
      const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextCtor) return false;

      try {
        if (!audioCtx) {
          audioCtx = new AudioContextCtor();
        }
        if (audioCtx.state === "suspended") {
          audioCtx.resume().catch(() => {});
        }
        if (!sourceConnected) {
          const mediaSource = audioCtx.createMediaElementSource(el);
          gainNode = audioCtx.createGain();
          gainNode.gain.setValueAtTime(0.0001, audioCtx.currentTime);
          mediaSource.connect(gainNode);
          gainNode.connect(audioCtx.destination);
          el.volume = 1.0; // GainNode controls exact volume on iOS Safari & desktop
          sourceConnected = true;
        }
        return true;
      } catch (_err) {
        return false;
      }
    }

    function rampVolume(targetVol, durationSec) {
      if (fallbackFadeTimer) {
        window.clearInterval(fallbackFadeTimer);
        fallbackFadeTimer = null;
      }

      if (gainNode && audioCtx) {
        try {
          const now = audioCtx.currentTime;
          gainNode.gain.cancelScheduledValues(now);
          gainNode.gain.setValueAtTime(gainNode.gain.value, now);
          gainNode.gain.linearRampToValueAtTime(Math.max(0.0001, targetVol), now + durationSec);
          return;
        } catch (_err) {
          // fall through to HTMLAudioElement fallback
        }
      }

      if (audioEl) {
        const steps = 16;
        const stepMs = Math.max(20, (durationSec * 1000) / steps);
        const startVol = audioEl.volume;
        let currentStep = 0;

        fallbackFadeTimer = window.setInterval(() => {
          currentStep += 1;
          const ratio = Math.min(1, currentStep / steps);
          try {
            audioEl.volume = Math.max(0, Math.min(1, startVol + (targetVol - startVol) * ratio));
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

    async function startFromUserGesture() {
      if (!isAvailable || hasErrored) {
        isPlaying = false;
        notify();
        return false;
      }

      const el = ensureAudioElement();
      if (!el) return false;

      const usedWebAudio = ensureWebAudioGraph(el);
      const target = isDucked ? duckVolume : baseVolume;

      if (!usedWebAudio) {
        try {
          el.volume = 0.01;
        } catch (_e) {
          // iOS read-only volume fallback
        }
      } else if (gainNode && audioCtx) {
        gainNode.gain.setValueAtTime(0.001, audioCtx.currentTime);
      }

      try {
        await el.play();
        isPlaying = true;
        rampVolume(target, 1.8);
        notify();
        return true;
      } catch (_playErr) {
        isPlaying = false;
        notify();
        return false;
      }
    }

    async function toggle() {
      if (!isAvailable || hasErrored) {
        isPlaying = false;
        notify();
        return false;
      }

      if (isPlaying && audioEl) {
        audioEl.pause();
        isPlaying = false;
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
      isAvailable: () => isAvailable && !hasErrored,
      isPlaying: () => isPlaying,
      startFromUserGesture,
      toggle,
      setDucked,
      destroy() {
        if (fallbackFadeTimer) {
          window.clearInterval(fallbackFadeTimer);
          fallbackFadeTimer = null;
        }
        if (audioEl) {
          audioEl.pause();
          audioEl.src = "";
          audioEl = null;
        }
        if (audioCtx && audioCtx.state !== "closed") {
          audioCtx.close().catch(() => {});
        }
      },
    };
  }

  window.NuraApp.createAudioController = createAudioController;
})();
