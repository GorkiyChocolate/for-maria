(function () {
  "use strict";

  window.NuraApp = window.NuraApp || {};

  /**
   * 8 Photo Positions inside the unified 400 x 610 tree container.
   * Unlocks strictly bottom-to-top, left-to-right:
   *   Level 1 (bottom): #1, #2, #3
   *   Level 2:          #4, #5
   *   Level 3:          #6, #7
   *   Level 4 (top):    #8 (directly beneath the crown golden star)
   */
  const TREE_PHOTO_LAYOUT = [
    { id: 1, cx: 98, cy: 424, tilt: 3.8 },
    { id: 2, cx: 200, cy: 434, tilt: -2.2 },
    { id: 3, cx: 302, cy: 424, tilt: -4.2 },
    { id: 4, cx: 132, cy: 326, tilt: -3.6 },
    { id: 5, cx: 266, cy: 324, tilt: 3.4 },
    { id: 6, cx: 152, cy: 228, tilt: 3.2 },
    { id: 7, cx: 248, cy: 230, tilt: -3.4 },
    { id: 8, cx: 200, cy: 136, tilt: -2.4 },
  ];

  /**
   * 9 Curved Garland Segments connecting Base -> #1 -> #2 -> ... -> #8 -> Star
   */
  const GARLAND_SEGMENTS = [
    {
      id: 1,
      d: "M 42 480 Q 68 458 98 424",
      bulbs: [
        { x: 48, y: 474 },
        { x: 66, y: 458 },
        { x: 84, y: 440 },
      ],
    },
    {
      id: 2,
      d: "M 98 424 Q 149 462 200 434",
      bulbs: [
        { x: 120, y: 438 },
        { x: 148, y: 447 },
        { x: 176, y: 444 },
      ],
    },
    {
      id: 3,
      d: "M 200 434 Q 251 462 302 424",
      bulbs: [
        { x: 224, y: 444 },
        { x: 252, y: 447 },
        { x: 280, y: 438 },
      ],
    },
    {
      id: 4,
      d: "M 302 424 C 254 396 184 366 132 326",
      bulbs: [
        { x: 272, y: 406 },
        { x: 234, y: 386 },
        { x: 194, y: 365 },
        { x: 158, y: 344 },
      ],
    },
    {
      id: 5,
      d: "M 132 326 Q 199 358 266 324",
      bulbs: [
        { x: 162, y: 338 },
        { x: 199, y: 342 },
        { x: 236, y: 337 },
      ],
    },
    {
      id: 6,
      d: "M 266 324 C 232 296 188 264 152 228",
      bulbs: [
        { x: 240, y: 302 },
        { x: 210, y: 278 },
        { x: 180, y: 253 },
      ],
    },
    {
      id: 7,
      d: "M 152 228 Q 200 254 248 230",
      bulbs: [
        { x: 176, y: 238 },
        { x: 200, y: 241 },
        { x: 224, y: 238 },
      ],
    },
    {
      id: 8,
      d: "M 248 230 Q 225 186 200 136",
      bulbs: [
        { x: 236, y: 206 },
        { x: 222, y: 180 },
        { x: 209, y: 154 },
      ],
    },
    {
      id: 9,
      d: "M 200 136 Q 186 94 200 54",
      bulbs: [
        { x: 194, y: 112 },
        { x: 193, y: 88 },
        { x: 197, y: 67 },
      ],
    },
  ];

  function buildPhotoSlots(serverPhotos) {
    return TREE_PHOTO_LAYOUT.map((coord, idx) => {
      const serverItem = (serverPhotos && serverPhotos[idx]) || {
        id: coord.id,
        isPlaceholder: true,
        url: null,
      };
      return {
        id: coord.id,
        isPlaceholder: Boolean(serverItem.isPlaceholder),
        url: serverItem.url || null,
        filename: serverItem.filename || null,
        leftPct: Number(((coord.cx / 400) * 100).toFixed(3)),
        topPct: Number(((coord.cy / 610) * 100).toFixed(3)),
        tilt: coord.tilt,
      };
    });
  }

  /**
   * 8 Pure Artistic Winter Night Placeholders (no people, no text, no numbers, no dates)
   */
  const PLACEHOLDER_MOTIFS = {
    1: `
      <rect width="100" height="100" fill="#0D1922"/>
      <circle cx="68" cy="28" r="13" fill="#FFE6A7" opacity="0.9"/>
      <circle cx="73" cy="25" r="11" fill="#0D1922"/>
      <circle cx="26" cy="22" r="1.3" fill="#FFF9EE"/>
      <circle cx="44" cy="18" r="1" fill="#FFE6A7"/>
      <path d="M0 82 Q28 68 54 76 T100 72 V100 H0 Z" fill="#153F30"/>
      <path d="M28 46 L14 78 H42 Z" fill="#20543D"/>
      <path d="M28 36 L17 62 H39 Z" fill="#2D6B4A"/>
      <path d="M72 52 L60 80 H84 Z" fill="#20543D"/>
      <path d="M0 86 Q45 76 100 84 V100 H0 Z" fill="#F6E9D6" opacity="0.88"/>
    `,
    2: `
      <rect width="100" height="100" fill="#101D19"/>
      <circle cx="50" cy="52" r="28" fill="#FFE6A7" opacity="0.14"/>
      <line x1="50" y1="12" x2="50" y2="28" stroke="#D9B575" stroke-width="1.5"/>
      <path d="M38 32 H62 L58 68 H42 Z" fill="#192D26" stroke="#D9B575" stroke-width="1.6"/>
      <path d="M42 32 Q50 22 58 32" stroke="#D9B575" stroke-width="1.6" fill="none"/>
      <ellipse cx="50" cy="52" rx="6" ry="9" fill="#FFE6A7"/>
      <ellipse cx="50" cy="53" rx="3" ry="5" fill="#FFF9EE"/>
      <rect x="39" y="68" width="22" height="4" rx="1.5" fill="#D9B575"/>
    `,
    3: `
      <rect width="100" height="100" fill="#16121A"/>
      <path d="M0 74 H100 V100 H0 Z" fill="#2A1B1E"/>
      <rect x="22" y="50" width="22" height="24" rx="4" fill="#651E30" stroke="#D9B575" stroke-width="1.2"/>
      <path d="M44 55 C49 55 49 67 44 67" stroke="#D9B575" stroke-width="1.5" fill="none"/>
      <rect x="54" y="50" width="22" height="24" rx="4" fill="#20543D" stroke="#F6E9D6" stroke-width="1.2"/>
      <path d="M76 55 C81 55 81 67 76 67" stroke="#F6E9D6" stroke-width="1.5" fill="none"/>
      <path d="M30 43 Q33 36 30 30 M37 44 Q40 37 37 31 M62 43 Q65 36 62 30 M69 44 Q72 37 69 31" stroke="#FFE6A7" stroke-width="1.3" stroke-linecap="round" opacity="0.7"/>
    `,
    4: `
      <rect width="100" height="100" fill="#080F19"/>
      <circle cx="22" cy="24" r="1.4" fill="#FFF9EE"/>
      <circle cx="48" cy="16" r="1.6" fill="#FFE6A7"/>
      <circle cx="78" cy="28" r="1.3" fill="#FFF9EE"/>
      <circle cx="64" cy="40" r="1.1" fill="#D9B575"/>
      <path d="M76 18 L34 46" stroke="#FFE6A7" stroke-width="1.6" stroke-linecap="round"/>
      <circle cx="34" cy="46" r="2.4" fill="#FFF9EE"/>
      <path d="M0 80 Q32 66 64 76 T100 72 V100 H0 Z" fill="#153F30"/>
      <path d="M0 87 Q50 77 100 88 V100 H0 Z" fill="#F6E9D6" opacity="0.85"/>
    `,
    5: `
      <rect width="100" height="100" fill="#0F1C18"/>
      <circle cx="50" cy="50" r="25" stroke="#2D6B4A" stroke-width="8"/>
      <circle cx="50" cy="50" r="25" stroke="#387B55" stroke-width="3" stroke-dasharray="5 6"/>
      <circle cx="50" cy="25" r="3" fill="#651E30"/>
      <circle cx="72" cy="40" r="2.5" fill="#D9B575"/>
      <circle cx="28" cy="42" r="2.5" fill="#D9B575"/>
      <circle cx="66" cy="68" r="2.8" fill="#651E30"/>
      <circle cx="34" cy="68" r="2.8" fill="#651E30"/>
      <path d="M50 73 C44 82 36 80 40 74 C42 71 47 72 50 73 Z" fill="#651E30"/>
      <path d="M50 73 C56 82 64 80 60 74 C58 71 53 72 50 73 Z" fill="#8A2B43"/>
    `,
    6: `
      <rect width="100" height="100" fill="#0B131E"/>
      <rect x="24" y="22" width="52" height="58" rx="26" fill="#162822" stroke="#D9B575" stroke-width="1.8"/>
      <rect x="28" y="26" width="44" height="50" rx="22" fill="#1F161B"/>
      <circle cx="50" cy="50" r="18" fill="#FFE6A7" opacity="0.22"/>
      <line x1="50" y1="26" x2="50" y2="76" stroke="#D9B575" stroke-width="1.4"/>
      <line x1="28" y1="51" x2="72" y2="51" stroke="#D9B575" stroke-width="1.4"/>
      <circle cx="40" cy="39" r="1.5" fill="#FFF9EE"/>
      <circle cx="61" cy="37" r="1.2" fill="#FFE6A7"/>
      <path d="M20 80 H80" stroke="#F6E9D6" stroke-width="3" stroke-linecap="round"/>
    `,
    7: `
      <rect width="100" height="100" fill="#0A141D"/>
      <path d="M0 72 Q50 56 100 72 V100 H0 Z" fill="#F6E9D6" opacity="0.9"/>
      <path d="M16 72 Q50 50 84 72" stroke="#D9B575" stroke-width="2.4" fill="none"/>
      <path d="M22 67 V75 M36 61 V72 M50 59 V71 M64 61 V72 M78 67 V75" stroke="#651E30" stroke-width="1.6"/>
      <circle cx="24" cy="36" r="3" fill="#FFE6A7" opacity="0.8"/>
      <circle cx="76" cy="36" r="3" fill="#FFE6A7" opacity="0.8"/>
      <line x1="24" y1="39" x2="24" y2="66" stroke="#D9B575" stroke-width="1.3"/>
      <line x1="76" y1="39" x2="76" y2="66" stroke="#D9B575" stroke-width="1.3"/>
    `,
    8: `
      <rect width="100" height="100" fill="#080F19"/>
      <circle cx="50" cy="50" r="28" fill="#FFE6A7" opacity="0.12"/>
      <path d="M50 72 C34 59 24 48 24 36 C24 28 30 23 37 23 C43 23 47 26 50 31 C53 26 57 23 63 23 C70 23 76 28 76 36 C76 48 66 59 50 72 Z"
            stroke="#D9B575" stroke-width="1.2" stroke-dasharray="3 3" fill="none"/>
      <circle cx="50" cy="31" r="2.2" fill="#FFF9EE"/>
      <circle cx="37" cy="23" r="2.2" fill="#FFE6A7"/>
      <circle cx="63" cy="23" r="2.2" fill="#FFE6A7"/>
      <circle cx="24" cy="36" r="2.2" fill="#FFF9EE"/>
      <circle cx="76" cy="36" r="2.2" fill="#FFF9EE"/>
      <circle cx="34" cy="54" r="2" fill="#FFE6A7"/>
      <circle cx="66" cy="54" r="2" fill="#FFE6A7"/>
      <circle cx="50" cy="72" r="2.6" fill="#FFF9EE"/>
    `,
  };

  function getPlaceholderSvgInner(slotId) {
    return PLACEHOLDER_MOTIFS[slotId] || PLACEHOLDER_MOTIFS[1];
  }

  /**
   * LocalStorage Progress Persistence & Validation
   */
  function createProgressStore(storageKey, totalPhotos) {
    function defaultState() {
      return {
        introAccepted: false,
        viewedIds: [],
        unlockedUpTo: 1,
        litSegments: [1],
        finaleUnlocked: false,
      };
    }

    function sanitize(raw) {
      if (!raw || typeof raw !== "object") {
        return defaultState();
      }
      const introAccepted = Boolean(raw.introAccepted);

      // Ensure viewedIds remain strictly sequential 1..k without gaps
      const rawViewed = Array.isArray(raw.viewedIds) ? raw.viewedIds : [];
      const set = new Set(rawViewed.map((n) => Number(n)));
      const viewedIds = [];
      for (let i = 1; i <= totalPhotos; i++) {
        if (set.has(i)) {
          viewedIds.push(i);
        } else {
          break;
        }
      }

      const unlockedUpTo = Math.min(totalPhotos, viewedIds.length + 1);
      const finaleUnlocked = viewedIds.length >= totalPhotos;

      const litSegments = [];
      const maxSeg = finaleUnlocked ? totalPhotos + 1 : unlockedUpTo;
      for (let s = 1; s <= maxSeg; s++) {
        litSegments.push(s);
      }

      return {
        introAccepted,
        viewedIds,
        unlockedUpTo,
        litSegments,
        finaleUnlocked,
      };
    }

    function load() {
      try {
        const str = window.localStorage.getItem(storageKey);
        if (!str) return defaultState();
        return sanitize(JSON.parse(str));
      } catch (_err) {
        return defaultState();
      }
    }

    function save(state) {
      try {
        const clean = sanitize(state);
        window.localStorage.setItem(storageKey, JSON.stringify(clean));
      } catch (_err) {
        // Ignore private mode quota errors gracefully
      }
    }

    function clear() {
      try {
        window.localStorage.removeItem(storageKey);
      } catch (_err) {
        // Ignore
      }
    }

    return {
      load,
      save,
      clear,
      defaultState,
    };
  }

  window.NuraApp.Gallery = {
    GARLAND_SEGMENTS,
    buildPhotoSlots,
    getPlaceholderSvgInner,
    createProgressStore,
  };
})();
