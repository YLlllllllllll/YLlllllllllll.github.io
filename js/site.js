/* Yucheng Lu — Cosmic AI Systems Lab & Arcade controller
   Manages scroll progress, active nav, Career Galaxy waypoint locks,
   unified Systems Lab tabs, bottom 4-control film player, 44ms scale,
   expandable Work notes, and lazy Millennium reading watchlist. */
(() => {
  /* -----------------------------------------------------------------------
     1. Reading progress hairline & active nav highlight
     ----------------------------------------------------------------------- */
  const progressBar = document.getElementById("scroll-progress");
  const navLinks = Array.from(document.querySelectorAll(".site-nav a[href^='#']"));
  const navSections = navLinks
    .map((a) => ({ a, el: document.querySelector(a.getAttribute("href")), top: 0 }))
    .filter((item) => item.el);

  let scrollTick = false;
  let wasScrolled = false;
  let lastActiveNav = null;
  let cachedMaxScroll = 1;

  function refreshScrollMetrics() {
    const doc = document.documentElement;
    cachedMaxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
    for (const item of navSections) {
      item.top = item.el.offsetTop;
    }
  }

  function updateScrollUi() {
    scrollTick = false;
    const sy = window.scrollY;
    const ratio = Math.max(0, Math.min(1, sy / cachedMaxScroll));
    if (progressBar) {
      progressBar.style.transform = `scaleX(${ratio.toFixed(4)})`;
    }

    const scrolledPastHero = sy > Math.min(340, window.innerHeight * 0.4);
    if (scrolledPastHero !== wasScrolled) {
      wasScrolled = scrolledPastHero;
      document.body.classList.toggle("is-scrolled", scrolledPastHero);
    }

    const probe = sy + Math.min(200, window.innerHeight * 0.28);
    let current = null;
    for (const item of navSections) {
      if (item.top <= probe) current = item;
    }
    if (current !== lastActiveNav) {
      if (lastActiveNav) lastActiveNav.a.classList.remove("is-active");
      if (current) current.a.classList.add("is-active");
      lastActiveNav = current;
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
  window.addEventListener(
    "resize",
    () => {
      refreshScrollMetrics();
      updateScrollUi();
    },
    { passive: true }
  );
  window.addEventListener("load", () => {
    refreshScrollMetrics();
    updateScrollUi();
  });
  refreshScrollMetrics();
  updateScrollUi();

  /* -----------------------------------------------------------------------
     2. Cosmic Free Flight & Career Galaxy Waypoints
     ----------------------------------------------------------------------- */
  const heroFlightBtn = document.getElementById("hero-flight");
  const arcadeFlightBtn = document.getElementById("arcade-flight-btn");
  const flightExitBtn = document.getElementById("flight-exit");
  const flightResetBtn = document.getElementById("flight-reset");
  const deckResetBtn = document.getElementById("deck-reset");
  const wpBtns = Array.from(document.querySelectorAll(".wp-btn[data-body-id]"));
  const video = document.getElementById("film-video");

  function enterFreeFlight() {
    if (video && !video.paused) video.pause();
    window.SpaceFlight?.toggleFlightView?.(true);
  }

  heroFlightBtn?.addEventListener("click", enterFreeFlight);
  arcadeFlightBtn?.addEventListener("click", enterFreeFlight);
  flightExitBtn?.addEventListener("click", () => window.SpaceFlight?.toggleFlightView?.(false));
  flightResetBtn?.addEventListener("click", () => window.SpaceFlight?.resetCourse?.());
  deckResetBtn?.addEventListener("click", () => window.SpaceFlight?.resetCourse?.());

  wpBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.bodyId;
      if (!id) return;
      const already = btn.classList.contains("is-locked");
      window.SpaceFlight?.lockById?.(already ? null : id);
    });
  });

  window.addEventListener("spaceflight:lock", (e) => {
    const lockedId = e.detail?.id || null;
    wpBtns.forEach((btn) => {
      btn.classList.toggle("is-locked", Boolean(lockedId && btn.dataset.bodyId === lockedId));
    });
  });

  /* -----------------------------------------------------------------------
     3. Unified Systems & Math Lab Tabs (communicates with js/observatory.js)
     ----------------------------------------------------------------------- */
  const labTabs = Array.from(document.querySelectorAll("[data-lab-tab]"));
  let activeTab = "latency";

  window.AILab = {
    activeTab() {
      return activeTab;
    },
    selectTab(name) {
      selectLabTab(name);
    },
  };

  function selectLabTab(tabName) {
    activeTab = tabName;
    labTabs.forEach((btn) => {
      const on = btn.dataset.labTab === tabName;
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-selected", String(on));
      const panelId = btn.getAttribute("aria-controls");
      const panel = panelId ? document.getElementById(panelId) : null;
      if (panel) panel.hidden = !on;
    });
    window.dispatchEvent(new CustomEvent("lab:tabchange", { detail: { tab: tabName } }));
    requestAnimationFrame(refreshScrollMetrics);
  }

  labTabs.forEach((btn) => {
    btn.addEventListener("click", () => {
      selectLabTab(btn.dataset.labTab || "latency");
    });
  });

  /* -----------------------------------------------------------------------
     4. Minimalist 4-control player for "44 Milliseconds"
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
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
      else if (frame?.requestFullscreen) frame.requestFullscreen().catch(() => {});
      else if (video.webkitEnterFullscreen) video.webkitEnterFullscreen();
    });

    scrub?.addEventListener("pointerdown", () => { scrubbing = true; });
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
        video.addEventListener("loadedmetadata", () => { video.currentTime = target; syncPlayerUi(); }, { once: true });
        video.load();
      }
      scrubbing = false;
      syncPlayerUi();
    });
    window.addEventListener("pointerup", () => { scrubbing = false; });

    video.addEventListener("loadedmetadata", syncPlayerUi);
    video.addEventListener("timeupdate", syncPlayerUi);
    video.addEventListener("play", syncPlayerUi);
    video.addEventListener("pause", syncPlayerUi);
    video.addEventListener("ended", syncPlayerUi);
    video.addEventListener("volumechange", syncPlayerUi);
    syncPlayerUi();
  }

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

    document.querySelectorAll(".shot-jump").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!video) return;
        const sec = Number(btn.dataset.seek) || 0;
        const seekAndPlay = () => { video.currentTime = sec; startPlayback(); };
        if (video.readyState >= 1) seekAndPlay();
        else {
          video.preload = "auto";
          video.addEventListener("loadedmetadata", seekAndPlay, { once: true });
          video.load();
        }
        frame?.scrollIntoView({ behavior: "smooth", block: "center" });
      });
    });
  }

  /* -----------------------------------------------------------------------
     5. Highway Speed -> 44 ms Distance Scale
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

    if (speedOut) speedOut.textContent = `${kmh} km/h`;
    if (speedMpsEl) speedMpsEl.textContent = `${mps.toFixed(1)} m/s`;
    if (barBefore) barBefore.style.width = `${beforePct.toFixed(2)}%`;
    if (barAfter) barAfter.style.width = `${afterPct.toFixed(2)}%`;
    if (barSaved) {
      barSaved.style.left = `${afterPct.toFixed(2)}%`;
      barSaved.style.width = `${Math.max(0, beforePct - afterPct).toFixed(2)}%`;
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
     6. Expandable Work Notes + Lazy Millennium Reading Watchlist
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
      if (!shown.length) metaEl.textContent = "No recent entries in feed.";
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
      if (willOpen && btn.id === "reading-toggle") loadReadingNotes();
    });
  });
  /* -----------------------------------------------------------------------
     7. Cosmic Command Palette (Cmd/Ctrl + K or >_ trigger)
     ----------------------------------------------------------------------- */
  const cmdkOverlay = document.getElementById("cmdk-overlay");
  const cmdkInput = document.getElementById("cmdk-input");
  const cmdkList = document.getElementById("cmdk-list");
  const cmdkOpenBtn = document.getElementById("cmdk-open");
  const footerCmdkBtn = document.getElementById("footer-cmdk");
  const cmdkCloseBtn = document.getElementById("cmdk-close");

  const COMMANDS = [
    { cat: "LAB", title: "01 · Latency Comparator (62 → 18 ms)", run: () => { selectLabTab("latency"); document.getElementById("lab")?.scrollIntoView({ behavior: "smooth" }); } },
    { cat: "LAB", title: "02 · Qualcomm SoC Zero-Copy Cutaway", run: () => { selectLabTab("chip"); document.getElementById("lab")?.scrollIntoView({ behavior: "smooth" }); } },
    { cat: "LAB", title: "03 · Neural Quantization (FP16 / INT8 / W4A8 / INT4)", run: () => { selectLabTab("quant"); document.getElementById("lab")?.scrollIntoView({ behavior: "smooth" }); } },
    { cat: "LAB", title: "04 · 2D Matrix Transform & Eigenvalues", run: () => { selectLabTab("matrix"); document.getElementById("lab")?.scrollIntoView({ behavior: "smooth" }); } },
    { cat: "LAB", title: "05 · 3D BEV & Sparse 4D Perception", run: () => { selectLabTab("bev"); document.getElementById("lab")?.scrollIntoView({ behavior: "smooth" }); } },
    { cat: "LAB", title: "06 · 3D Lorenz Chaos, 3-Body Orbit & Gaussian PCA", run: () => { selectLabTab("chaos"); document.getElementById("lab")?.scrollIntoView({ behavior: "smooth" }); } },
    { cat: "ARCADE", title: "Play · Silicon Survivors (Wave Defense)", run: () => { window.CosmicArcade?.selectMode?.("survivors", true); document.getElementById("arcade")?.scrollIntoView({ behavior: "smooth" }); } },
    { cat: "ARCADE", title: "Play · Orbital Dock (SpaceX Zero-G Sim)", run: () => { window.CosmicArcade?.selectMode?.("dock", true); document.getElementById("arcade")?.scrollIntoView({ behavior: "smooth" }); } },
    { cat: "ARCADE", title: "Play · 18 ms Highway Run (18 ms vs 62 ms Reflex)", run: () => { window.CosmicArcade?.selectMode?.("highway", true); document.getElementById("arcade")?.scrollIntoView({ behavior: "smooth" }); } },
    { cat: "COSMOS", title: "Enter 3D Free Flight Mode", run: () => enterFreeFlight() },
    { cat: "COSMOS", title: "Orbit Lock · Eventide Black Hole", run: () => { window.scrollTo({ top: 0, behavior: "smooth" }); window.SpaceFlight?.lockById?.("bh-core"); } },
    { cat: "COSMOS", title: "Orbit Lock · Helios Dyson Sphere", run: () => { window.scrollTo({ top: 0, behavior: "smooth" }); window.SpaceFlight?.lockById?.("dyson"); } },
    { cat: "RESEARCH", title: "Millennium Prize Atlas & Live arXiv Wire", run: () => document.getElementById("research")?.scrollIntoView({ behavior: "smooth" }) },
    { cat: "FILM", title: "Watch 44 Milliseconds (22 s Short Film)", run: () => { document.getElementById("films")?.scrollIntoView({ behavior: "smooth" }); startPlayback(); } },
    { cat: "ABOUT", title: "Experience, Education & Contact", run: () => document.getElementById("experience")?.scrollIntoView({ behavior: "smooth" }) },
  ];

  let cmdFiltered = COMMANDS;
  let cmdIdx = 0;

  function renderCmdk() {
    if (!cmdkList) return;
    const q = (cmdkInput?.value || "").trim().toLowerCase();
    cmdFiltered = q
      ? COMMANDS.filter((c) => `${c.cat} ${c.title}`.toLowerCase().includes(q))
      : COMMANDS;
    if (cmdIdx >= cmdFiltered.length) cmdIdx = 0;
    cmdkList.textContent = "";
    cmdFiltered.forEach((cmd, idx) => {
      const li = document.createElement("li");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `cmdk-item${idx === cmdIdx ? " is-selected" : ""}`;
      btn.innerHTML = `<span>${cmd.title}</span><span class="cmdk-cat">${cmd.cat}</span>`;
      btn.addEventListener("click", () => {
        closeCmdk();
        cmd.run();
      });
      li.appendChild(btn);
      cmdkList.appendChild(li);
    });
  }

  function openCmdk() {
    if (!cmdkOverlay) return;
    cmdkOverlay.hidden = false;
    cmdIdx = 0;
    if (cmdkInput) { cmdkInput.value = ""; cmdkInput.focus(); }
    renderCmdk();
  }

  function closeCmdk() {
    if (!cmdkOverlay) return;
    cmdkOverlay.hidden = true;
  }

  cmdkOpenBtn?.addEventListener("click", openCmdk);
  footerCmdkBtn?.addEventListener("click", openCmdk);
  cmdkCloseBtn?.addEventListener("click", closeCmdk);
  cmdkOverlay?.addEventListener("click", (e) => {
    if (e.target === cmdkOverlay) closeCmdk();
  });
  cmdkInput?.addEventListener("input", () => {
    cmdIdx = 0;
    renderCmdk();
  });

  window.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      if (cmdkOverlay?.hidden) openCmdk();
      else closeCmdk();
      return;
    }
    if (!cmdkOverlay || cmdkOverlay.hidden) return;
    if (e.key === "Escape") { e.preventDefault(); closeCmdk(); }
    else if (e.key === "ArrowDown") {
      e.preventDefault();
      cmdIdx = (cmdIdx + 1) % Math.max(1, cmdFiltered.length);
      renderCmdk();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      cmdIdx = (cmdIdx - 1 + Math.max(1, cmdFiltered.length)) % Math.max(1, cmdFiltered.length);
      renderCmdk();
    } else if (e.key === "Enter" && cmdFiltered[cmdIdx]) {
      e.preventDefault();
      const target = cmdFiltered[cmdIdx];
      closeCmdk();
      target.run();
    }
  });
})();
