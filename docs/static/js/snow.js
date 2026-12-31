(function () {
  "use strict";

  window.NuraApp = window.NuraApp || {};

  function createSnowSystem(canvasId) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) {
      return {
        setSpeedMultiplier() {},
        spawnGoldenBurst() {},
        startAmbientGold() {},
        destroy() {},
      };
    }

    const ctx = canvas.getContext("2d", { alpha: true });
    const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let prefersReducedMotion = reducedMotionQuery.matches;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId = null;
    let isPaused = document.hidden;
    let speedMultiplier = 1;
    let targetSpeedMultiplier = 1;
    let ambientGoldUntil = 0;
    let lastTime = performance.now();

    const pointer = {
      x: -9999,
      y: -9999,
      active: false,
    };

    const flakes = [];
    const goldParticles = [];

    function isMobileViewport() {
      return window.innerWidth < 768;
    }

    function desiredFlakeCount() {
      if (prefersReducedMotion) {
        return isMobileViewport() ? 18 : 28;
      }
      return isMobileViewport() ? 52 : 90;
    }

    function makeFlake(randomY) {
      // 3 depth layers: 0 = far, 1 = mid, 2 = near
      const r = Math.random();
      const layer = r < 0.46 ? 0 : r < 0.82 ? 1 : 2;
      const radius =
        layer === 0
          ? 0.9 + Math.random() * 0.9
          : layer === 1
          ? 1.6 + Math.random() * 1.2
          : 2.5 + Math.random() * 1.5;

      const speedY =
        layer === 0
          ? 14 + Math.random() * 14
          : layer === 1
          ? 24 + Math.random() * 18
          : 36 + Math.random() * 22;

      return {
        x: Math.random() * Math.max(width, 320),
        y: randomY ? Math.random() * Math.max(height, 600) : -10 - Math.random() * 40,
        vx: 0,
        vy: 0,
        radius,
        speedY,
        swayAmp: 8 + Math.random() * 18,
        swayFreq: 0.4 + Math.random() * 0.9,
        phase: Math.random() * Math.PI * 2,
        alpha:
          layer === 0
            ? 0.25 + Math.random() * 0.22
            : layer === 1
            ? 0.45 + Math.random() * 0.28
            : 0.68 + Math.random() * 0.26,
        glow: layer === 2 && Math.random() < 0.45,
        warmTint: Math.random() < 0.2,
      };
    }

    function syncFlakePool() {
      const target = desiredFlakeCount();
      while (flakes.length < target) {
        flakes.push(makeFlake(true));
      }
      if (flakes.length > target) {
        flakes.length = target;
      }
    }

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      syncFlakePool();
    }

    function spawnGoldenBurst(x, y, count) {
      const maxParticles = isMobileViewport() ? 48 : 85;
      const n = prefersReducedMotion ? Math.min(6, count) : count;
      for (let i = 0; i < n; i++) {
        if (goldParticles.length >= maxParticles) {
          goldParticles.shift();
        }
        const angle = Math.random() * Math.PI * 2;
        const speed = 18 + Math.random() * 68;
        goldParticles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - (16 + Math.random() * 24),
          radius: 1.2 + Math.random() * 2.3,
          life: 0,
          maxLife: 0.85 + Math.random() * 0.75,
          warmWhite: Math.random() < 0.35,
        });
      }
    }

    function startAmbientGold(durationMs) {
      ambientGoldUntil = performance.now() + (durationMs || 4500);
    }

    function setSpeedMultiplier(mult) {
      targetSpeedMultiplier = Math.max(0.2, Math.min(2, mult));
    }

    function onMouseMove(e) {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
    }

    function onMouseLeave() {
      pointer.active = false;
      pointer.x = -9999;
      pointer.y = -9999;
    }

    function onPointerDown(e) {
      // On touch / free space tap, spawn delicate golden sparkles
      const target = e.target;
      if (!target) return;
      const interactive = target.closest(
        "button, a, article, .intro-card, .romantic-modal, .album-book-shell, .photo-zoom-polaroid, .handwritten-letter-card"
      );
      if (!interactive) {
        spawnGoldenBurst(e.clientX, e.clientY, isMobileViewport() ? 11 : 14);
      }
    }

    function tick(now) {
      if (isPaused) {
        rafId = null;
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      speedMultiplier += (targetSpeedMultiplier - speedMultiplier) * Math.min(1, dt * 2.6);

      ctx.clearRect(0, 0, width, height);

      const motionScale = prefersReducedMotion ? 0.35 : 1;
      const timeSec = now * 0.001;

      // Ambient rising golden dust during finale
      if (now < ambientGoldUntil && Math.random() < (isMobileViewport() ? 0.28 : 0.45)) {
        const gx = width * (0.15 + Math.random() * 0.7);
        const gy = height * (0.25 + Math.random() * 0.65);
        spawnGoldenBurst(gx, gy, 1);
      }

      // Draw & update snowflakes
      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        const sway = Math.sin(timeSec * f.swayFreq + f.phase) * f.swayAmp * dt;

        // Subtle cursor scatter
        if (pointer.active && !prefersReducedMotion) {
          const dx = f.x - pointer.x;
          const dy = f.y - pointer.y;
          const distSq = dx * dx + dy * dy;
          const influenceR = 78;
          if (distSq > 1 && distSq < influenceR * influenceR) {
            const dist = Math.sqrt(distSq);
            const force = (1 - dist / influenceR) * 65 * dt;
            f.vx += (dx / dist) * force;
            f.vy += (dy / dist) * force * 0.5;
          }
        }

        f.vx *= 0.93;
        f.vy *= 0.93;

        f.x += sway * motionScale + f.vx;
        f.y += (f.speedY * speedMultiplier * motionScale + f.vy) * dt + f.vy * 0.08;

        if (f.y > height + 12) {
          f.y = -8;
          f.x = Math.random() * width;
          f.vx = 0;
          f.vy = 0;
        } else if (f.x < -12) {
          f.x = width + 10;
        } else if (f.x > width + 12) {
          f.x = -10;
        }

        if (f.glow) {
          const grad = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.radius * 2.6);
          const colorRgb = f.warmTint ? "255, 230, 167" : "255, 249, 238";
          grad.addColorStop(0, `rgba(${colorRgb}, ${f.alpha})`);
          grad.addColorStop(0.45, `rgba(${colorRgb}, ${f.alpha * 0.42})`);
          grad.addColorStop(1, `rgba(${colorRgb}, 0)`);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.radius * 2.6, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = f.warmTint
            ? `rgba(246, 233, 214, ${f.alpha})`
            : `rgba(255, 249, 238, ${f.alpha})`;
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Draw & update golden stardust particles
      for (let j = goldParticles.length - 1; j >= 0; j--) {
        const p = goldParticles[j];
        p.life += dt;
        if (p.life >= p.maxLife) {
          goldParticles.splice(j, 1);
          continue;
        }

        p.vx *= 0.96;
        p.vy = p.vy * 0.96 - 10 * dt; // gently float upward
        p.x += p.vx * dt;
        p.y += p.vy * dt;

        const progress = p.life / p.maxLife;
        const alpha = Math.sin(progress * Math.PI) * 0.95;

        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.radius * 3.1);
        if (p.warmWhite) {
          g.addColorStop(0, `rgba(255, 249, 238, ${alpha})`);
        } else {
          g.addColorStop(0, `rgba(255, 230, 167, ${alpha})`);
        }
        g.addColorStop(0.45, `rgba(217, 181, 117, ${alpha * 0.5})`);
        g.addColorStop(1, "rgba(217, 181, 117, 0)");

        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius * 3.1, 0, Math.PI * 2);
        ctx.fill();
      }

      rafId = window.requestAnimationFrame(tick);
    }

    function onVisibilityChange() {
      if (document.hidden) {
        isPaused = true;
        if (rafId !== null) {
          window.cancelAnimationFrame(rafId);
          rafId = null;
        }
      } else {
        isPaused = false;
        lastTime = performance.now();
        if (rafId === null) {
          rafId = window.requestAnimationFrame(tick);
        }
      }
    }

    function onReducedMotionChange(e) {
      prefersReducedMotion = e.matches;
      syncFlakePool();
    }

    resize();
    window.addEventListener("resize", resize, { passive: true });
    window.addEventListener("mousemove", onMouseMove, { passive: true });
    window.addEventListener("mouseleave", onMouseLeave, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    document.addEventListener("visibilitychange", onVisibilityChange);
    if (reducedMotionQuery.addEventListener) {
      reducedMotionQuery.addEventListener("change", onReducedMotionChange);
    }

    if (!isPaused) {
      rafId = window.requestAnimationFrame(tick);
    }

    return {
      setSpeedMultiplier,
      spawnGoldenBurst,
      startAmbientGold,
      destroy() {
        isPaused = true;
        if (rafId !== null) {
          window.cancelAnimationFrame(rafId);
          rafId = null;
        }
        window.removeEventListener("resize", resize);
        window.removeEventListener("mousemove", onMouseMove);
        window.removeEventListener("mouseleave", onMouseLeave);
        window.removeEventListener("pointerdown", onPointerDown);
        document.removeEventListener("visibilitychange", onVisibilityChange);
        if (reducedMotionQuery.removeEventListener) {
          reducedMotionQuery.removeEventListener("change", onReducedMotionChange);
        }
      },
    };
  }

  window.NuraApp.createSnowSystem = createSnowSystem;
})();
