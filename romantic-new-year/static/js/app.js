(function () {
  "use strict";

  const { createApp, ref, reactive, computed, onMounted, onBeforeUnmount, nextTick } = window.Vue;
  const { createSnowSystem, createAudioController, Animations, Gallery, Album } = window.NuraApp;

  function syncViewportHeight() {
    const vh = window.visualViewport ? window.visualViewport.height : window.innerHeight;
    if (vh && vh > 100) {
      document.documentElement.style.setProperty("--app-height", `${Math.round(vh)}px`);
    }
  }

  function parseInitialState() {
    const el = document.getElementById("initial-state");
    if (!el) throw new Error("Missing #initial-state payload");
    return JSON.parse(el.textContent);
  }

  const serverState = parseInitialState();
  const content = serverState.content;
  const totalPhotos = Number(content.meta.totalPhotos || 8);
  const progressStore = Gallery.createProgressStore(content.meta.storageKey, totalPhotos);

  // Expose helper for manual testing / resetting progress from browser console
  window.resetRomanticProgress = function () {
    progressStore.clear();
    window.location.reload();
  };

  syncViewportHeight();
  window.addEventListener("resize", syncViewportHeight, { passive: true });
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", syncViewportHeight, { passive: true });
  }

  const snow = createSnowSystem("snow-canvas");

  const app = createApp({
    compilerOptions: {
      delimiters: ["[[", "]]"],
    },
    setup() {
      const saved = progressStore.load();

      // Template refs
      const introOverlayRef = ref(null);
      const introCardRef = ref(null);
      const mainSceneRef = ref(null);
      const sceneHeaderRef = ref(null);
      const treeStageRef = ref(null);
      const infinityBtnRef = ref(null);
      const infinityPathRef = ref(null);
      const photoOverlayRef = ref(null);
      const zoomCardRef = ref(null);
      const secretWordRef = ref(null);

      const photoCardEls = new Map();
      function setPhotoCardRef(id, el) {
        if (el) {
          photoCardEls.set(id, el);
        } else {
          photoCardEls.delete(id);
        }
      }

      // Core scene & progression state
      const showIntro = ref(!saved.introAccepted);
      const introAnswered = ref(false);
      const sceneUnlocked = ref(saved.introAccepted);

      const viewedIds = ref([...saved.viewedIds]);
      const unlockedUpTo = ref(saved.unlockedUpTo);
      const litSegments = ref([...saved.litSegments]);
      const finaleUnlocked = ref(saved.finaleUnlocked);
      const finaleActive = ref(saved.finaleUnlocked);

      // Concurrency / double-tap lock
      const isBusy = ref(false);

      // Audio state
      const musicPlaying = ref(false);
      const audioAvailable = ref(Boolean(serverState.audio && serverState.audio.available));
      const audioCtrl = createAudioController(serverState.audio, (status) => {
        musicPlaying.value = status.playing;
        audioAvailable.value = status.available;
      });

      // Tree data
      const photoSlots = ref(Gallery.buildPhotoSlots(serverState.photos));
      const garlandSegments = Gallery.GARLAND_SEGMENTS;
      const sparkState = reactive({
        active: false,
        x: 98,
        y: 424,
      });

      // Interactive feedback on tree cards
      const shakingLockId = ref(null);
      const nudgedTargetId = ref(null);
      let shakeTimer = null;

      // Active zoomed photo state
      const activePhoto = ref(null);
      const zoomHiddenOnTree = ref(false);
      const swipeDragY = ref(0);
      const isDraggingPhoto = ref(false);
      let dragStartY = 0;
      let dragPointerId = null;

      // Infinity symbol state
      const infinityVisible = ref(false);
      const infinityAnimating = ref(false);
      let infinityHideTimer = null;

      // Interactive Album state
      const albumOpen = ref(false);
      const albumStep = ref(0);
      const albumFlipDirection = ref("page-flip-next");
      const isDesktopAlbum = ref(window.innerWidth >= 768);
      let albumSwipeStartX = 0;

      // Gift modals state (1, 2, 3)
      const openingGiftId = ref(null);
      const activeGiftModal = ref(null);
      const reasonIndex = ref(0);
      const reasonSlideDir = ref("slide-next");
      const wishIndex = ref(0);
      const wishSlideDir = ref("slide-next");
      let deckSwipeStartX = 0;

      // Days counter tick (refreshes every minute in case midnight in Asia/Almaty passes)
      const clockTick = ref(Date.now());
      let clockInterval = null;

      // Secret Star state
      const secretStarOpen = ref(false);
      const shootingStarActive = ref(false);
      const secretWordVisible = ref(false);
      let secretTimers = [];

      const secretStarsList = Array.from({ length: 42 }, (_, idx) => ({
        id: idx + 1,
        x: Number(((idx * 37 + 13) % 96 + 2).toFixed(1)),
        y: Number(((idx * 53 + 7) % 92 + 4).toFixed(1)),
        size: idx % 5 === 0 ? 2.6 : idx % 2 === 0 ? 1.8 : 1.3,
        delay: Number(((idx % 9) * 0.35).toFixed(2)),
      }));

      // Final Envelope & Letter state
      const envelopeModalOpen = ref(false);
      const envelopeUnsealing = ref(false);
      const letterOpened = ref(false);

      function persistProgress() {
        progressStore.save({
          introAccepted: sceneUnlocked.value,
          viewedIds: viewedIds.value,
          unlockedUpTo: unlockedUpTo.value,
          litSegments: litSegments.value,
          finaleUnlocked: finaleUnlocked.value,
        });
      }

      // =========================================================
      // 1. INTRO SCREEN ACCEPTANCE
      // =========================================================
      function handleIntroAccept(event) {
        if (isBusy.value || introAnswered.value) return;
        isBusy.value = true;
        introAnswered.value = true;

        // Spawn golden sparkles around clicked button
        if (event && typeof event.clientX === "number") {
          const cx = event.clientX || window.innerWidth / 2;
          const cy = event.clientY || window.innerHeight / 2;
          snow.spawnGoldenBurst(cx, cy, 24);
        } else {
          snow.spawnGoldenBurst(window.innerWidth / 2, window.innerHeight / 2, 24);
        }

        // Start music directly inside the synchronous user gesture (critical for iOS Safari)
        audioCtrl.startFromUserGesture();

        nextTick(() => {
          Animations.runIntroToSceneTimeline({
            introCardEl: introCardRef.value,
            onShowMainScene: () => {
              showIntro.value = false;
              sceneUnlocked.value = true;
              litSegments.value = [];
              persistProgress();
            },
            getMainSceneEls: () => ({
              sceneEl: mainSceneRef.value,
              headerEl: sceneHeaderRef.value,
              treeStageEl: treeStageRef.value,
            }),
            onLightFirstGarland: () => {
              if (!litSegments.value.includes(1)) {
                litSegments.value = [1];
              }
              persistProgress();
              isBusy.value = false;
            },
            onHighlightFirstPhoto: () => {
              nudgedTargetId.value = unlockedUpTo.value;
              window.setTimeout(() => {
                if (nudgedTargetId.value === unlockedUpTo.value) {
                  nudgedTargetId.value = null;
                }
              }, 1100);
            },
          });
        });
      }

      // =========================================================
      // 2. TREE PHOTO CARDS & SEQUENTIAL UNLOCKING
      // =========================================================
      function isPhotoUnlocked(id) {
        return id <= unlockedUpTo.value;
      }

      function isPhotoViewed(id) {
        return viewedIds.value.includes(id);
      }

      function isPhotoCurrentTarget(id) {
        return id === unlockedUpTo.value && !viewedIds.value.includes(id);
      }

      function isSegmentLit(segId) {
        return litSegments.value.includes(segId);
      }

      function handlePhotoCardClick(slot) {
        if (isBusy.value || activePhoto.value) return;

        // Locked card tapped -> wiggle padlock & pulse current available card
        if (!isPhotoUnlocked(slot.id)) {
          if (shakeTimer) window.clearTimeout(shakeTimer);
          shakingLockId.value = slot.id;
          nudgedTargetId.value = unlockedUpTo.value;
          shakeTimer = window.setTimeout(() => {
            shakingLockId.value = null;
            nudgedTargetId.value = null;
          }, 900);
          return;
        }

        // Open unlocked or previously viewed photo
        isBusy.value = true;
        const cardEl = photoCardEls.get(slot.id);
        const originRect = cardEl ? cardEl.getBoundingClientRect() : null;

        swipeDragY.value = 0;
        activePhoto.value = slot;

        nextTick(() => {
          zoomHiddenOnTree.value = true;
          Animations.animatePhotoOpen(
            originRect,
            photoOverlayRef.value,
            zoomCardRef.value,
            slot.tilt,
            () => {
              isBusy.value = false;
            }
          );
        });
      }

      function closeActivePhoto() {
        if (!activePhoto.value || isBusy.value) return;
        isBusy.value = true;

        const closingSlot = activePhoto.value;
        const wasFirstTimeView = !viewedIds.value.includes(closingSlot.id);
        const cardEl = photoCardEls.get(closingSlot.id);
        const originRect = cardEl ? cardEl.getBoundingClientRect() : null;

        Animations.animatePhotoClose(
          originRect,
          photoOverlayRef.value,
          zoomCardRef.value,
          closingSlot.tilt,
          () => {
            zoomHiddenOnTree.value = false;
            activePhoto.value = null;
            swipeDragY.value = 0;

            if (!wasFirstTimeView) {
              // Re-viewing an already opened photo never advances progress
              isBusy.value = false;
              return;
            }

            // Record newly viewed memory
            viewedIds.value = [...viewedIds.value, closingSlot.id];

            if (closingSlot.id < totalPhotos) {
              const nextId = closingSlot.id + 1;
              const nextSegmentId = nextId;

              // Persist progress immediately so page reload is always safe
              unlockedUpTo.value = nextId;
              if (!litSegments.value.includes(nextSegmentId)) {
                // Light segment visually as the golden spark travels along it
              }
              persistProgress();

              // Temporarily hold visual unlock until spark arrives
              unlockedUpTo.value = closingSlot.id;

              Animations.travelGarlandSpark(
                nextSegmentId,
                sparkState,
                () => {
                  if (!litSegments.value.includes(nextSegmentId)) {
                    litSegments.value = [...litSegments.value, nextSegmentId];
                  }
                },
                () => {
                  unlockedUpTo.value = nextId;
                  persistProgress();

                  const nextCardEl = photoCardEls.get(nextId);
                  if (nextCardEl) {
                    const r = nextCardEl.getBoundingClientRect();
                    snow.spawnGoldenBurst(r.left + r.width / 2, r.top + r.height / 2, 16);
                  }
                  isBusy.value = false;
                }
              );
            } else {
              // All 8 photos viewed! Trigger Final Envelope sequence!
              finaleUnlocked.value = true;
              const allSegs = [];
              for (let s = 1; s <= totalPhotos + 1; s++) allSegs.push(s);
              litSegments.value = allSegs;
              persistProgress();

              runFinaleSequence();
            }
          }
        );
      }

      // Swipe-down gesture to close zoomed photo
      const zoomDragStyle = computed(() => {
        if (!swipeDragY.value) return {};
        const opacity = Math.max(0.45, 1 - swipeDragY.value / 260);
        const scale = Math.max(0.86, 1 - swipeDragY.value / 900);
        return {
          transform: `translateY(${swipeDragY.value}px) scale(${scale})`,
          opacity,
          transition: isDraggingPhoto.value ? "none" : "transform 0.22s ease, opacity 0.22s ease",
        };
      });

      function onPhotoSwipeStart(e) {
        if (isBusy.value) return;
        isDraggingPhoto.value = true;
        dragStartY = e.clientY;
        dragPointerId = e.pointerId;
      }

      function onPhotoSwipeMove(e) {
        if (!isDraggingPhoto.value || e.pointerId !== dragPointerId) return;
        const deltaY = e.clientY - dragStartY;
        swipeDragY.value = deltaY > 0 ? deltaY : 0;
      }

      function onPhotoSwipeEnd(e) {
        if (!isDraggingPhoto.value) return;
        if (dragPointerId !== null && e.pointerId !== dragPointerId) return;
        isDraggingPhoto.value = false;
        dragPointerId = null;

        if (swipeDragY.value > 58) {
          closeActivePhoto();
        } else {
          swipeDragY.value = 0;
        }
      }

      // =========================================================
      // 3. FINAL ENVELOPE SEQUENCE (After 8th photo closes)
      // =========================================================
      function runFinaleSequence() {
        finaleActive.value = true;
        // 1. Spark up to crown star (segment 9) & ignite all garlands
        Animations.travelGarlandSpark(
          totalPhotos + 1,
          sparkState,
          () => {
            snow.setSpeedMultiplier(0.42);
            snow.startAmbientGold(7500);
            audioCtrl.setDucked(true);
          },
          () => {
            snow.spawnGoldenBurst(window.innerWidth / 2, window.innerHeight * 0.35, 28);
            window.setTimeout(() => {
              letterOpened.value = false;
              envelopeUnsealing.value = false;
              envelopeModalOpen.value = true;
              isBusy.value = false;
            }, 420);
          }
        );
      }

      function openLetterFromEnvelope() {
        if (envelopeUnsealing.value || letterOpened.value) return;
        envelopeUnsealing.value = true;
        snow.spawnGoldenBurst(window.innerWidth / 2, window.innerHeight / 2, 22);
        audioCtrl.setDucked(true);

        window.setTimeout(() => {
          letterOpened.value = true;
          envelopeUnsealing.value = false;
        }, 420);
      }

      function reopenFinalEnvelope() {
        if (isBusy.value) return;
        letterOpened.value = false;
        envelopeUnsealing.value = false;
        envelopeModalOpen.value = true;
        snow.setSpeedMultiplier(0.45);
        audioCtrl.setDucked(true);
      }

      function closeEnvelopeModal() {
        envelopeModalOpen.value = false;
        envelopeUnsealing.value = false;
        snow.setSpeedMultiplier(1);
        audioCtrl.setDucked(false);
      }

      // =========================================================
      // 4. INFINITY SYMBOL "2026 — ∞"
      // =========================================================
      function triggerInfinity(event) {
        if (infinityAnimating.value) return;
        infinityAnimating.value = true;

        if (event && typeof event.clientX === "number" && event.clientX > 0) {
          snow.spawnGoldenBurst(event.clientX, event.clientY, 16);
        } else if (infinityBtnRef.value) {
          const r = infinityBtnRef.value.getBoundingClientRect();
          snow.spawnGoldenBurst(r.left + r.width / 2, r.top + r.height / 2, 16);
        }

        Animations.animateInfinityTrace(
          infinityBtnRef.value,
          infinityPathRef.value,
          () => {
            infinityAnimating.value = false;
          }
        );

        infinityVisible.value = true;
        if (infinityHideTimer) window.clearTimeout(infinityHideTimer);
        infinityHideTimer = window.setTimeout(() => {
          infinityVisible.value = false;
        }, 5200);
      }

      // =========================================================
      // 5. SECRET CROWN GOLDEN STAR ("одна.")
      // =========================================================
      function clearSecretTimers() {
        for (const t of secretTimers) window.clearTimeout(t);
        secretTimers = [];
      }

      function openSecretStar() {
        if (isBusy.value || secretStarOpen.value) return;
        clearSecretTimers();
        secretWordVisible.value = false;
        shootingStarActive.value = false;
        secretStarOpen.value = true;

        secretTimers.push(
          window.setTimeout(() => {
            shootingStarActive.value = true;
          }, 320)
        );

        secretTimers.push(
          window.setTimeout(() => {
            secretWordVisible.value = true;
            nextTick(() => {
              if (window.gsap && secretWordRef.value) {
                window.gsap.fromTo(
                  secretWordRef.value,
                  { opacity: 0, scale: 0.9, y: 8 },
                  { opacity: 1, scale: 1, y: 0, duration: 1.1, ease: "power2.out" }
                );
              }
            });
          }, 980)
        );
      }

      function closeSecretStar() {
        clearSecretTimers();
        secretStarOpen.value = false;
        shootingStarActive.value = false;
        secretWordVisible.value = false;
      }

      // =========================================================
      // 6. THREE GIFTS UNDER THE TREE
      // =========================================================
      function openGift(giftId, event) {
        if (isBusy.value || openingGiftId.value !== null) return;
        openingGiftId.value = giftId;

        if (event && typeof event.clientX === "number" && event.clientX > 0) {
          snow.spawnGoldenBurst(event.clientX, event.clientY - 12, 20);
        } else {
          snow.spawnGoldenBurst(window.innerWidth / 2, window.innerHeight * 0.82, 20);
        }

        if (giftId === 1) reasonIndex.value = 0;
        if (giftId === 2) wishIndex.value = 0;
        if (giftId === 3) clockTick.value = Date.now();

        window.setTimeout(() => {
          activeGiftModal.value = giftId;
          openingGiftId.value = null;
        }, 340);
      }

      function closeGiftModal() {
        activeGiftModal.value = null;
      }

      function nextReason() {
        const max = content.gifts.reasons.items.length - 1;
        if (reasonIndex.value < max) {
          reasonSlideDir.value = "slide-next";
          reasonIndex.value += 1;
          if (reasonIndex.value === max) {
            snow.spawnGoldenBurst(window.innerWidth / 2, window.innerHeight / 2, 18);
          }
        }
      }

      function prevReason() {
        if (reasonIndex.value > 0) {
          reasonSlideDir.value = "slide-prev";
          reasonIndex.value -= 1;
        }
      }

      function nextWish() {
        const max = content.gifts.wishes2027.items.length - 1;
        if (wishIndex.value < max) {
          wishSlideDir.value = "slide-next";
          wishIndex.value += 1;
        }
      }

      function prevWish() {
        if (wishIndex.value > 0) {
          wishSlideDir.value = "slide-prev";
          wishIndex.value -= 1;
        }
      }

      function onDeckSwipeStart(e) {
        deckSwipeStartX = e.clientX;
      }

      function onDeckSwipeEnd(e, kind) {
        const dx = e.clientX - deckSwipeStartX;
        if (Math.abs(dx) < 42) return;
        if (kind === "reasons") {
          if (dx < 0) nextReason();
          else prevReason();
        } else if (kind === "wishes") {
          if (dx < 0) nextWish();
          else prevWish();
        }
      }

      const daysTogether = computed(() => {
        // Re-evaluates when clockTick updates
        void clockTick.value;
        return Album.calculateCalendarDaysSince(
          content.meta.meetingDate,
          content.meta.timezone,
          content.gifts.ourTime.units
        );
      });

      // =========================================================
      // 7. INTERACTIVE PHOTO ALBUM
      // =========================================================
      const allAlbumPages = computed(() =>
        Album.buildAlbumPages(photoSlots.value, viewedIds.value, totalPhotos)
      );

      const maxAlbumStep = computed(() =>
        Album.getMaxAlbumStep(allAlbumPages.value, isDesktopAlbum.value)
      );

      const currentAlbumPages = computed(() =>
        Album.getPagesForStep(allAlbumPages.value, albumStep.value, isDesktopAlbum.value)
      );

      function openAlbum() {
        if (isBusy.value) return;
        isDesktopAlbum.value = window.innerWidth >= 768;
        albumStep.value = 0; // Start on ornate burgundy cover
        albumFlipDirection.value = "page-flip-next";
        albumOpen.value = true;
      }

      function closeAlbum() {
        albumOpen.value = false;
      }

      function albumNext() {
        if (albumStep.value < maxAlbumStep.value) {
          albumFlipDirection.value = "page-flip-next";
          albumStep.value += 1;
        }
      }

      function albumPrev() {
        if (albumStep.value > 0) {
          albumFlipDirection.value = "page-flip-prev";
          albumStep.value -= 1;
        }
      }

      function onAlbumSwipeStart(e) {
        albumSwipeStartX = e.clientX;
      }

      function onAlbumSwipeEnd(e) {
        const dx = e.clientX - albumSwipeStartX;
        if (Math.abs(dx) < 42) return;
        if (dx < 0) albumNext();
        else albumPrev();
      }

      // =========================================================
      // 8. MUSIC TOGGLE & GLOBAL KEYBOARD / RESIZE LISTENERS
      // =========================================================
      function toggleMusic() {
        audioCtrl.toggle();
      }

      function onWindowResize() {
        const wasDesktop = isDesktopAlbum.value;
        const nowDesktop = window.innerWidth >= 768;
        if (wasDesktop !== nowDesktop) {
          isDesktopAlbum.value = nowDesktop;
          if (albumStep.value > maxAlbumStep.value) {
            albumStep.value = maxAlbumStep.value;
          }
        }
      }

      function onKeyDown(e) {
        if (e.key === "Escape") {
          if (activePhoto.value) {
            closeActivePhoto();
          } else if (secretStarOpen.value) {
            closeSecretStar();
          } else if (envelopeModalOpen.value) {
            closeEnvelopeModal();
          } else if (activeGiftModal.value !== null) {
            closeGiftModal();
          } else if (albumOpen.value) {
            closeAlbum();
          }
        } else if (e.key === "ArrowRight") {
          if (activeGiftModal.value === 1) nextReason();
          else if (activeGiftModal.value === 2) nextWish();
          else if (albumOpen.value) albumNext();
        } else if (e.key === "ArrowLeft") {
          if (activeGiftModal.value === 1) prevReason();
          else if (activeGiftModal.value === 2) prevWish();
          else if (albumOpen.value) albumPrev();
        }
      }

      onMounted(() => {
        window.addEventListener("keydown", onKeyDown);
        window.addEventListener("resize", onWindowResize, { passive: true });
        clockInterval = window.setInterval(() => {
          clockTick.value = Date.now();
        }, 60000);
      });

      onBeforeUnmount(() => {
        window.removeEventListener("keydown", onKeyDown);
        window.removeEventListener("resize", onWindowResize);
        if (clockInterval) window.clearInterval(clockInterval);
        clearSecretTimers();
        audioCtrl.destroy();
        snow.destroy();
      });

      return {
        content,
        // Refs
        introOverlayRef,
        introCardRef,
        mainSceneRef,
        sceneHeaderRef,
        treeStageRef,
        infinityBtnRef,
        infinityPathRef,
        photoOverlayRef,
        zoomCardRef,
        secretWordRef,
        setPhotoCardRef,
        // Intro & Scene
        showIntro,
        introAnswered,
        sceneUnlocked,
        handleIntroAccept,
        // Tree & Photos
        photoSlots,
        garlandSegments,
        sparkState,
        viewedIds,
        finaleUnlocked,
        finaleActive,
        shakingLockId,
        nudgedTargetId,
        activePhoto,
        zoomHiddenOnTree,
        zoomDragStyle,
        isPhotoUnlocked,
        isPhotoViewed,
        isPhotoCurrentTarget,
        isSegmentLit,
        handlePhotoCardClick,
        closeActivePhoto,
        onPhotoSwipeStart,
        onPhotoSwipeMove,
        onPhotoSwipeEnd,
        getPlaceholderSvgInner: Gallery.getPlaceholderSvgInner,
        // Infinity
        infinityVisible,
        infinityAnimating,
        triggerInfinity,
        // Secret Star
        secretStarOpen,
        shootingStarActive,
        secretWordVisible,
        secretStarsList,
        openSecretStar,
        closeSecretStar,
        // Gifts
        openingGiftId,
        activeGiftModal,
        reasonIndex,
        reasonSlideDir,
        wishIndex,
        wishSlideDir,
        daysTogether,
        openGift,
        closeGiftModal,
        nextReason,
        prevReason,
        nextWish,
        prevWish,
        onDeckSwipeStart,
        onDeckSwipeEnd,
        // Album
        albumOpen,
        albumStep,
        albumFlipDirection,
        isDesktopAlbum,
        maxAlbumStep,
        currentAlbumPages,
        openAlbum,
        closeAlbum,
        albumNext,
        albumPrev,
        onAlbumSwipeStart,
        onAlbumSwipeEnd,
        // Envelope
        envelopeModalOpen,
        envelopeUnsealing,
        letterOpened,
        openLetterFromEnvelope,
        reopenFinalEnvelope,
        closeEnvelopeModal,
        // Music
        musicPlaying,
        audioAvailable,
        toggleMusic,
      };
    },
  });

  app.mount("#app");
})();
