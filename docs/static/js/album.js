(function () {
  "use strict";

  window.NuraApp = window.NuraApp || {};

  /**
   * Build album pages list:
   * - Pages 1..8 correspond to photo slots 1..8 (only visible if viewedIds includes id!)
   * - Page 9 ("Здесь будет наша первая фотография 2027 года") appears ONLY after all 8 photos are viewed!
   */
  function buildAlbumPages(photoSlots, viewedIds, totalPhotos) {
    const viewedSet = new Set(viewedIds || []);
    const pages = photoSlots.map((slot) => ({
      pageNumber: slot.id,
      isFuturePage: false,
      isViewed: viewedSet.has(slot.id),
      slot,
    }));

    if (viewedSet.size >= totalPhotos) {
      pages.push({
        pageNumber: totalPhotos + 1,
        isFuturePage: true,
        isViewed: true,
        slot: null,
      });
    }

    return pages;
  }

  /**
   * Paginate open book steps:
   * - Step 0 is always the closed Burgundy Leather Cover
   * - Mobile (< 768px): 1 page per step
   * - Desktop (>= 768px): 2-page spread per step
   */
  function getPagesForStep(allPages, step, isDesktop) {
    if (step <= 0) return [];
    if (!isDesktop) {
      const idx = step - 1;
      return allPages[idx] ? [allPages[idx]] : [];
    }
    const startIdx = (step - 1) * 2;
    return allPages.slice(startIdx, startIdx + 2);
  }

  function getMaxAlbumStep(allPages, isDesktop) {
    if (!allPages.length) return 0;
    return isDesktop ? Math.ceil(allPages.length / 2) : allPages.length;
  }

  /**
   * Russian pluralization for calendar days: ['день', 'дня', 'дней']
   */
  function pluralizeRussianDays(count, units) {
    const forms = Array.isArray(units) && units.length === 3 ? units : ["день", "дня", "дней"];
    const abs = Math.abs(Math.trunc(count));
    const mod100 = abs % 100;
    const mod10 = abs % 10;

    if (mod100 >= 11 && mod100 <= 19) {
      return forms[2];
    }
    if (mod10 === 1) {
      return forms[0];
    }
    if (mod10 >= 2 && mod10 <= 4) {
      return forms[1];
    }
    return forms[2];
  }

  /**
   * Compute exact calendar days elapsed since meetingDateStr ("2026-06-17")
   * in the specified IANA timezone ("Asia/Almaty") without inventing an hour of meeting.
   */
  function calculateCalendarDaysSince(meetingDateStr, timeZone, units, nowDate) {
    const [mYear, mMonth, mDay] = String(meetingDateStr || "2026-06-17")
      .split("-")
      .map((v) => parseInt(v, 10));

    const refNow = nowDate instanceof Date ? nowDate : new Date();
    let curYear = refNow.getFullYear();
    let curMonth = refNow.getMonth() + 1;
    let curDay = refNow.getDate();

    try {
      const formatter = new Intl.DateTimeFormat("en-CA", {
        timeZone: timeZone || "Asia/Almaty",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      });
      const parts = formatter.formatToParts(refNow);
      const partMap = {};
      for (const p of parts) {
        partMap[p.type] = p.value;
      }
      if (partMap.year && partMap.month && partMap.day) {
        curYear = parseInt(partMap.year, 10);
        curMonth = parseInt(partMap.month, 10);
        curDay = parseInt(partMap.day, 10);
      }
    } catch (_err) {
      // Fallback to local calendar date if Intl timeZone unavailable
    }

    const startUtc = Date.UTC(mYear, mMonth - 1, mDay);
    const currentUtc = Date.UTC(curYear, curMonth - 1, curDay);
    const diffDays = Math.max(0, Math.round((currentUtc - startUtc) / 86400000));

    return {
      count: diffDays,
      unit: pluralizeRussianDays(diffDays, units),
    };
  }

  window.NuraApp.Album = {
    buildAlbumPages,
    getPagesForStep,
    getMaxAlbumStep,
    pluralizeRussianDays,
    calculateCalendarDaysSince,
  };
})();
