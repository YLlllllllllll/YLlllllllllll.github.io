/* Yucheng Lu — Sci-Fi Cosmic Tech controller
   Free Flight toggle, 4-control film player, 44ms highway distance scale,
   expandable work notes, lazy reading feed, and lazy Matrix / Dyson overlay. */
(() => {
  /* -----------------------------------------------------------------------
     1. Hairline reading progress & active nav section
     ----------------------------------------------------------------------- */
  const progressBar = document.getElementById("scroll-progress");
  const navLinks = Array.from(document.querySelectorAll(".site-nav a[href^='#']"));
  const navSections = navLinks
    .map((a) => ({ a, el: document.querySelector(a.getAttribute("href")) }))
    .filter((item) => item.el);

  let scrollTick = false;
  function updateScrollUi() {
    scrollTick = false;
    const doc = document.documentElement;
    const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
    const ratio = Math.max(0, Math.min(1, window.scrollY / maxScroll));
    if (progressBar) {
      progressBar.style.width = `${(ratio * 100).toFixed(2)}%`;
    }

    const probe = window.scrollY + Math.min(200, window.innerHeight * 0.28);
    let current = null;
    for (const item of navSections) {
      if (item.el.offsetTop <= probe) current = item;
    }
    for (const item of navSections) {
      item.a.classList.toggle("is-active", item === current);
    }
  }

  window.addEventListener(
    "scroll",
    () => {
      if (!scrollTick) {
        scrollTick = true;
        requestAnimationFrame(updateScrollUi);
      }
    },
    { passive: true }
  );
  window.addEventListener("resize", updateScrollUi, { passive: true });
  updateScrollUi();

  /* -----------------------------------------------------------------------
     2. Cosmic Free Flight controls (integrates with js/hyperspace.js)
     ----------------------------------------------------------------------- */
  const heroFlightBtn = document.getElementById("hero-flight");
  const flightExitBtn = document.getElementById("flight-exit");
  const flightResetBtn = document.getElementById("flight-reset");
  const video = document.getElementById("film-video");

  function enterFreeFlight() {
    if (video && !video.paused) video.pause();
    window.SpaceFlight?.toggleFlightView?.(true);
  }

  heroFlightBtn?.addEventListener("click", enterFreeFlight);
  flightExitBtn?.addEventListener("click", () => window.SpaceFlight?.toggleFlightView?.(false));
  flightResetBtn?.addEventListener("click", () => window.SpaceFlight?.resetCourse?.());

  /* -----------------------------------------------------------------------
     3. Minimalist 4-control player for "44 Milliseconds"
     ----------------------------------------------------------------------- */
  const frame = document.getElementById("cinema-frame");
  const stage = document.getElementById("cinema-stage");
  const overlayPlayBtn = document.getElementById("film-overlay-play");
  const toggleBtn = document.getElementById("film-toggle");
  const scrub = document.getElementById("film-scrub");
  const timeEl = document.getElementById("film-time");
  const muteBtn = document.getElementById("film-mute");
  const fsBtn = document.getElementById("film-fs");
  const btsToggle = document.getElementById("bts-toggle");
  const btsDrawer = document.getElementById("bts-drawer");
  const heroWatch = document.getElementById("hero-watch");

  const FALLBACK_DURATION = 22.0;
  let scrubbing = false;
  let btsLoaded = false;

  function fmtTime(sec) {
    const s = Math.max(0, Math.floor(Number.isFinite(sec) ? sec : 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${r < 10 ? "0" : ""}${r}`;
  }

  function syncPlayerUi() {
    if (!video || !frame) return;
    const playing = !video.paused && !video.ended;
    frame.classList.toggle("is-playing", playing);
    frame.classList.toggle("is-muted", video.muted);

    if (toggleBtn) toggleBtn.setAttribute("aria-label", playing ? "Pause" : "Play");
    if (muteBtn) {
      muteBtn.setAttribute("aria-label", video.muted ? "Unmute sound" : "Mute sound");
      muteBtn.setAttribute("aria-pressed", String(video.muted));
    }

    const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : FALLBACK_DURATION;
    if (scrub && !scrubbing) {
      scrub.max = dur.toFixed(2);
      scrub.value = Math.min(dur, video.currentTime || 0).toFixed(2);
    }
    if (timeEl) {
      timeEl.textContent = `${fmtTime(video.currentTime || 0)} / ${fmtTime(dur)}`;
    }
  }

  function startPlayback() {
    if (!video) return;
    if (video.preload === "none") video.preload = "auto";
    if (video.ended || (video.duration && video.currentTime >= video.duration - 0.1)) {
      video.currentTime = 0;
    }
    const attempt = video.play();
    if (attempt && typeof attempt.catch === "function") {
      attempt.catch(() => {
        video.muted = true;
        video.play().catch(() => {});
        syncPlayerUi();
      });
    }
  }

  function togglePlayback() {
    if (!video) return;
    if (video.paused || video.ended) startPlayback();
    else video.pause();
  }

  if (video) {
    heroWatch?.addEventListener("click", (e) => {
      e.preventDefault();
      frame?.scrollIntoView({ behavior: "smooth", block: "center" });
      startPlayback();
    });

    stage?.addEventListener("click", (e) => {
      if (e.target.closest(".film-bar")) return;
      togglePlayback();
    });

    overlayPlayBtn?.addEventListener("click", (e) => {
      e.stopPropagation();
      startPlayback();
    });

    toggleBtn?.addEventListener("click", togglePlayback);

    muteBtn?.addEventListener("click", () => {
      video.muted = !video.muted;
      syncPlayerUi();
    });

    fsBtn?.addEventListener("click", () => {
      if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      } else if (frame?.requestFullscreen) {
        frame.requestFullscreen().catch(() => {});
      } else if (video.webkitEnterFullscreen) {
        video.webkitEnterFullscreen();
      }
    });

    scrub?.addEventListener("pointerdown", () => {
      scrubbing = true;
    });
    scrub?.addEventListener("input", () => {
      const target = Number(scrub.value) || 0;
      if (video.readyState >= 1) video.currentTime = target;
      const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : FALLBACK_DURATION;
      if (timeEl) timeEl.textContent = `${fmtTime(target)} / ${fmtTime(dur)}`;
    });
    scrub?.addEventListener("change", () => {
      const target = Number(scrub.value) || 0;
      if (video.readyState >= 1) {
        video.currentTime = target;
      } else {
        video.preload = "auto";
        video.addEventListener(
          "loadedmetadata",
          () => {
            video.currentTime = target;
            syncPlayerUi();
          },
          { once: true }
        );
        video.load();
      }
      scrubbing = false;
      syncPlayerUi();
    });
    window.addEventListener("pointerup", () => {
      scrubbing = false;
    });

    video.addEventListener("loadedmetadata", syncPlayerUi);
    video.addEventListener("timeupdate", syncPlayerUi);
    video.addEventListener("play", syncPlayerUi);
    video.addEventListener("pause", syncPlayerUi);
    video.addEventListener("ended", syncPlayerUi);
    video.addEventListener("volumechange", syncPlayerUi);
    syncPlayerUi();
  }

  /* Behind the scenes drawer (lazy-loads production stills on first open) */
  if (btsToggle && btsDrawer) {
    btsToggle.addEventListener("click", () => {
      const willOpen = btsDrawer.hidden;
      btsDrawer.hidden = !willOpen;
      btsToggle.setAttribute("aria-expanded", String(willOpen));
      btsToggle.textContent = willOpen ? "Hide behind the scenes" : "Behind the scenes";
      if (willOpen && !btsLoaded) {
        btsLoaded = true;
        btsDrawer.querySelectorAll("img[data-src]").forEach((img) => {
          img.src = img.dataset.src;
          img.removeAttribute("data-src");
        });
      }
    });

    btsDrawer.querySelectorAll(".shot-jump").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!video) return;
        const sec = Number(btn.dataset.seek) || 0;
        const seekAndPlay = () => {
          video.currentTime = sec;
          startPlayback();
        };
        if (video.readyState >= 1) {
          seekAndPlay();
        } else {
          video.preload = "auto";
          video.addEventListener("loadedmetadata", seekAndPlay, { once: true });
          video.load();
        }
        frame?.scrollIntoView({ behavior: "smooth", block: "center" });
      });
    });
  }

  /* -----------------------------------------------------------------------
     4. Interactive 44 ms Highway Speed -> Distance Scale
     ----------------------------------------------------------------------- */
  const speedSlider = document.getElementById("speed-slider");
  const speedOut = document.getElementById("speed-readout");
  const speedMpsEl = document.getElementById("speed-mps");
  const barBefore = document.getElementById("bar-before");
  const barSaved = document.getElementById("bar-saved");
  const barAfter = document.getElementById("bar-after");
  const valBefore = document.getElementById("val-before");
  const valAfter = document.getElementById("val-after");
  const valSaved = document.getElementById("val-saved");
  const footSpeed = document.getElementById("foot-speed");
  const footSaved = document.getElementById("foot-saved");

  function updateDistanceScale() {
    if (!speedSlider) return;
    const kmh = Number(speedSlider.value) || 100;
    const mps = kmh / 3.6;
    const beforeM = mps * 0.062;
    const afterM = mps * 0.018;
    const savedM = mps * 0.044;

    const maxRefM = (140 / 3.6) * 0.062;
    const beforePct = (beforeM / maxRefM) * 100;
    const afterPct = (afterM / maxRefM) * 100;
    const savedPct = Math.max(0, beforePct - afterPct);

    if (speedOut) speedOut.textContent = `${kmh} km/h`;
    if (speedMpsEl) speedMpsEl.textContent = `${mps.toFixed(1)} m/s`;
    if (barBefore) barBefore.style.width = `${beforePct.toFixed(2)}%`;
    if (barAfter) barAfter.style.width = `${afterPct.toFixed(2)}%`;
    if (barSaved) {
      barSaved.style.left = `${afterPct.toFixed(2)}%`;
      barSaved.style.width = `${savedPct.toFixed(2)}%`;
    }
    if (valBefore) valBefore.textContent = `${beforeM.toFixed(2)} m`;
    if (valAfter) valAfter.textContent = `${afterM.toFixed(2)} m`;
    if (valSaved) valSaved.textContent = `${savedM.toFixed(2)} m`;
    if (footSpeed) footSpeed.textContent = `${kmh} km/h`;
    if (footSaved) footSaved.textContent = `${savedM.toFixed(2)}\u00a0m`;
  }

  if (speedSlider) {
    speedSlider.addEventListener("input", updateDistanceScale);
    updateDistanceScale();
  }

  /* -----------------------------------------------------------------------
     5. Expandable Work Notes + Lazy Reading Notes (data/millennium-feed.json)
     ----------------------------------------------------------------------- */
  let readingLoaded = false;

  async function loadReadingNotes() {
    if (readingLoaded) return;
    readingLoaded = true;
    const metaEl = document.getElementById("reading-meta");
    const listEl = document.getElementById("reading-list");
    if (!metaEl || !listEl) return;

    try {
      const res = await fetch("data/millennium-feed.json", { cache: "no-cache" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();

      const items = [];
      const problemMap = data.problems || {};
      for (const key of Object.keys(problemMap)) {
        const p = problemMap[key];
        const entries = Array.isArray(p?.items) ? p.items : [];
        for (const entry of entries.slice(0, 2)) {
          const cleanTitle = (entry.title || "Untitled preprint")
            .replace(/\$([^$]+)\$/g, "$1")
            .replace(/--/g, "\u2013")
            .replace(/\s+/g, " ")
            .trim();
          items.push({
            title: cleanTitle,
            url: entry.link || entry.url || "#",
            date: (entry.published || entry.updated || "").slice(0, 10),
            problem: p.title || key,
          });
        }
      }

      items.sort((a, b) => (b.date || "").localeCompare(a.date || ""));
      const shown = items.slice(0, 8);
      const updated = (data.generated_at || data.updated || "").slice(0, 10);
      metaEl.textContent = updated
        ? `Updated ${updated} · ${shown.length} recent arXiv entries`
        : `${shown.length} recent arXiv entries`;

      listEl.textContent = "";
      for (const item of shown) {
        const li = document.createElement("li");
        const link = document.createElement("a");
        link.href = item.url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = item.title;

        const date = document.createElement("span");
        date.className = "reading-date";
        date.textContent = item.date ? `${item.problem} · ${item.date}` : item.problem;

        li.appendChild(link);
        li.appendChild(date);
        listEl.appendChild(li);
      }
      if (!shown.length) {
        metaEl.textContent = "No recent entries in feed.";
      }
    } catch {
      metaEl.textContent = "Could not load local feed right now.";
    }
  }

  document.querySelectorAll(".work-toggle").forEach((btn) => {
    btn.addEventListener("click", () => {
      const panelId = btn.getAttribute("aria-controls");
      const panel = panelId ? document.getElementById(panelId) : null;
      if (!panel) return;
      const willOpen = panel.hidden;
      panel.hidden = !willOpen;
      btn.setAttribute("aria-expanded", String(willOpen));
      btn.textContent = willOpen ? "Close" : "Notes";
      if (willOpen && btn.id === "reading-toggle") {
        loadReadingNotes();
      }
    });
  });

  /* -----------------------------------------------------------------------
     6. Play Launcher (Space Flight -> Full-Screen Universe; Matrix/Arena -> Overlay)
     ----------------------------------------------------------------------- */
  const playOverlay = document.getElementById("play-overlay");
  const playCloseBtn = document.getElementById("play-close");
  const playTabs = Array.from(document.querySelectorAll("[data-play-tab]"));
  const playPanels = {
    matrix: document.getElementById("play-panel-matrix"),
    arena: document.getElementById("play-panel-arena"),
  };

  let activePlayMode = "closed";
  let lastTriggerEl = null;
  let observatoryPromise = null;

  window.AILab = {
    activeTab() {
      return activePlayMode;
    },
  };

  function loadObservatoryOnce() {
    if (observatoryPromise) return observatoryPromise;
    observatoryPromise = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "js/observatory.js";
      s.async = false;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error("Failed to load js/observatory.js"));
      document.body.appendChild(s);
    });
    return observatoryPromise;
  }

  async function selectOverlayTab(mode) {
    activePlayMode = mode;
    playTabs.forEach((tab) => {
      tab.setAttribute("aria-selected", String(tab.dataset.playTab === mode));
    });
    Object.entries(playPanels).forEach(([key, panel]) => {
      if (panel) panel.hidden = key !== mode;
    });
    try {
      await loadObservatoryOnce();
    } catch {
      return;
    }
    if (activePlayMode !== mode) return;
    window.dispatchEvent(new CustomEvent("lab:tabchange", { detail: { tab: mode } }));
  }

  function openPlayOverlay(mode, triggerEl) {
    if (mode === "space") {
      enterFreeFlight();
      return;
    }
    if (!playOverlay) return;
    lastTriggerEl = triggerEl || document.activeElement;
    if (video && !video.paused) video.pause();
    playOverlay.hidden = false;
    document.body.classList.add("is-play-open");
    selectOverlayTab(mode);
    playCloseBtn?.focus();
  }

  function closePlayOverlay() {
    if (!playOverlay || playOverlay.hidden) return;
    activePlayMode = "closed";
    window.dispatchEvent(new CustomEvent("lab:tabchange", { detail: { tab: "closed" } }));
    playOverlay.hidden = true;
    document.body.classList.remove("is-play-open");
    if (lastTriggerEl && typeof lastTriggerEl.focus === "function") {
      lastTriggerEl.focus();
    }
  }

  document.querySelectorAll("[data-launch-play]").forEach((btn) => {
    btn.addEventListener("click", () => {
      openPlayOverlay(btn.dataset.launchPlay || "space", btn);
    });
  });

  playTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      selectOverlayTab(tab.dataset.playTab || "matrix");
    });
  });

  playCloseBtn?.addEventListener("click", closePlayOverlay);

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && playOverlay && !playOverlay.hidden) {
      closePlayOverlay();
    }
  });
})();
