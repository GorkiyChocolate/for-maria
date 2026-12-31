(function () {
  "use strict";

  window.NuraApp = window.NuraApp || {};

  const hasGSAP = () => typeof window.gsap !== "undefined";

  /**
   * GSAP Timeline for First Screen ("Да" pressed -> golden hearts -> "Я так и знал ❤️" ->
   * 1.7s pause -> card fade out -> main scene reveal -> garlands light -> header -> 1st photo glow)
   */
  function runIntroToSceneTimeline(opts) {
    const {
      introCardEl,
      onShowMainScene,
      getMainSceneEls,
      onLightFirstGarland,
      onHighlightFirstPhoto,
      onComplete,
    } = opts;

    if (!hasGSAP()) {
      onShowMainScene();
      onLightFirstGarland();
      onHighlightFirstPhoto();
      if (onComplete) onComplete();
      return;
    }

    const gsap = window.gsap;
    const tl = gsap.timeline({
      onComplete: () => {
        if (onComplete) onComplete();
      },
    });

    // Subtle joyous pulse on card as "Я так и знал ❤️" appears
    if (introCardEl) {
      tl.fromTo(
        introCardEl,
        { scale: 0.98 },
        { scale: 1, duration: 0.45, ease: "back.out(1.7)" }
      );
      // Hold 1.65s so Maria reads "Я так и знал ❤️", then fade card out smoothly
      tl.to(
        introCardEl,
        {
          opacity: 0,
          y: -14,
          scale: 0.96,
          duration: 0.65,
          ease: "power2.inOut",
        },
        "+=1.55"
      );
    }

    tl.add(() => {
      onShowMainScene();
    });

    // Allow Vue one frame to mount main scene DOM before animating its elements
    tl.add(() => {
      window.requestAnimationFrame(() => {
        const els = getMainSceneEls ? getMainSceneEls() : {};
        const revealTl = gsap.timeline({
          onComplete: () => {
            onHighlightFirstPhoto();
          },
        });

        if (els.sceneEl) {
          gsap.set(els.sceneEl, { opacity: 0 });
        }
        if (els.headerEl) {
          gsap.set(els.headerEl, { opacity: 0, y: -14 });
        }
        if (els.treeStageEl) {
          gsap.set(els.treeStageEl, { opacity: 0, scale: 0.965 });
        }

        if (els.sceneEl) {
          revealTl.to(els.sceneEl, { opacity: 1, duration: 0.55, ease: "power2.out" }, 0);
        }
        if (els.treeStageEl) {
          revealTl.to(
            els.treeStageEl,
            { opacity: 1, scale: 1, duration: 0.95, ease: "power2.out" },
            0.1
          );
        }
        revealTl.add(() => {
          onLightFirstGarland();
        }, 0.48);

        if (els.headerEl) {
          revealTl.to(
            els.headerEl,
            { opacity: 1, y: 0, duration: 0.75, ease: "power2.out" },
            0.62
          );
        }
      });
    });
  }

  /**
   * FLIP-style smooth animation from Polaroid branch position to screen center
   */
  function animatePhotoOpen(originRect, backdropEl, zoomCardEl, tiltDeg, onDone) {
    if (!hasGSAP() || !zoomCardEl) {
      if (onDone) onDone();
      return;
    }

    const gsap = window.gsap;
    const targetRect = zoomCardEl.getBoundingClientRect();

    let dx = 0;
    let dy = 0;
    let scale = 0.25;

    if (originRect && targetRect.width > 0) {
      const originCx = originRect.left + originRect.width / 2;
      const originCy = originRect.top + originRect.height / 2;
      const targetCx = targetRect.left + targetRect.width / 2;
      const targetCy = targetRect.top + targetRect.height / 2;
      dx = originCx - targetCx;
      dy = originCy - targetCy;
      scale = Math.max(0.14, originRect.width / targetRect.width);
    }

    const tl = gsap.timeline({
      onComplete: () => {
        if (onDone) onDone();
      },
    });

    if (backdropEl) {
      tl.fromTo(
        backdropEl,
        { opacity: 0 },
        { opacity: 1, duration: 0.36, ease: "power2.out" },
        0
      );
    }

    tl.fromTo(
      zoomCardEl,
      {
        x: dx,
        y: dy,
        scale,
        rotation: tiltDeg || 0,
        opacity: 0.85,
      },
      {
        x: 0,
        y: 0,
        scale: 1,
        rotation: 0,
        opacity: 1,
        duration: 0.52,
        ease: "power3.out",
      },
      0
    );
  }

  /**
   * Smoothly return zoomed Polaroid back to its exact branch spot
   */
  function animatePhotoClose(originRect, backdropEl, zoomCardEl, tiltDeg, onDone) {
    if (!hasGSAP() || !zoomCardEl) {
      if (onDone) onDone();
      return;
    }

    const gsap = window.gsap;
    const targetRect = zoomCardEl.getBoundingClientRect();

    let dx = 0;
    let dy = 20;
    let scale = 0.22;

    if (originRect && targetRect.width > 0) {
      const originCx = originRect.left + originRect.width / 2;
      const originCy = originRect.top + originRect.height / 2;
      const targetCx = targetRect.left + targetRect.width / 2;
      const targetCy = targetRect.top + targetRect.height / 2;
      dx = originCx - targetCx;
      dy = originCy - targetCy;
      scale = Math.max(0.14, originRect.width / targetRect.width);
    }

    const tl = gsap.timeline({
      onComplete: () => {
        if (onDone) onDone();
      },
    });

    tl.to(
      zoomCardEl,
      {
        x: dx,
        y: dy,
        scale,
        rotation: tiltDeg || 0,
        opacity: 0.4,
        duration: 0.42,
        ease: "power3.inOut",
      },
      0
    );

    if (backdropEl) {
      tl.to(
        backdropEl,
        {
          opacity: 0,
          duration: 0.38,
          ease: "power2.inOut",
        },
        0.05
      );
    }
  }

  /**
   * Animate a golden spark along SVG garland path `garland-path-{segmentId}`
   */
  function travelGarlandSpark(segmentId, sparkState, onMidway, onComplete) {
    const pathEl = document.getElementById(`garland-path-${segmentId}`);
    if (!pathEl || !hasGSAP() || typeof pathEl.getTotalLength !== "function") {
      if (onMidway) onMidway();
      if (onComplete) onComplete();
      return;
    }

    const totalLen = pathEl.getTotalLength();
    if (!totalLen || totalLen <= 0) {
      if (onMidway) onMidway();
      if (onComplete) onComplete();
      return;
    }

    const startPt = pathEl.getPointAtLength(0);
    sparkState.x = startPt.x;
    sparkState.y = startPt.y;
    sparkState.active = true;

    const proxy = { progress: 0 };
    let midwayFired = false;

    window.gsap.to(proxy, {
      progress: 1,
      duration: 0.88,
      ease: "power2.inOut",
      onUpdate: () => {
        const pt = pathEl.getPointAtLength(proxy.progress * totalLen);
        sparkState.x = pt.x;
        sparkState.y = pt.y;
        if (!midwayFired && proxy.progress >= 0.55) {
          midwayFired = true;
          if (onMidway) onMidway();
        }
      },
      onComplete: () => {
        sparkState.active = false;
        if (!midwayFired && onMidway) onMidway();
        if (onComplete) onComplete();
      },
    });
  }

  /**
   * Animate Infinity symbol scale + golden light ribbon trace
   */
  function animateInfinityTrace(btnEl, pathEl, onComplete) {
    if (!hasGSAP()) {
      if (onComplete) onComplete();
      return;
    }

    const gsap = window.gsap;
    const tl = gsap.timeline({
      onComplete: () => {
        if (onComplete) onComplete();
      },
    });

    if (btnEl) {
      tl.fromTo(
        btnEl,
        { scale: 1 },
        { scale: 1.24, duration: 0.34, yoyo: true, repeat: 1, ease: "sine.inOut" },
        0
      );
    }

    if (pathEl) {
      const len = typeof pathEl.getTotalLength === "function" ? pathEl.getTotalLength() : 155;
      gsap.set(pathEl, { strokeDasharray: len, strokeDashoffset: len, opacity: 1 });
      tl.to(
        pathEl,
        {
          strokeDashoffset: 0,
          duration: 0.78,
          ease: "power2.inOut",
        },
        0
      );
      tl.to(
        pathEl,
        {
          opacity: 0,
          duration: 0.3,
          ease: "power1.out",
        },
        0.72
      );
    }
  }

  window.NuraApp.Animations = {
    runIntroToSceneTimeline,
    animatePhotoOpen,
    animatePhotoClose,
    travelGarlandSpark,
    animateInfinityTrace,
  };
})();
