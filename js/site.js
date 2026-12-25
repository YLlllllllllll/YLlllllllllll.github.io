/* Page orchestration: reading progress, snappy anchor scroll, Flight Deck, Lab tabs, and reveals. */
(() => {
  document.documentElement.classList.add("js");

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const progressBar = document.getElementById("scroll-progress-bar");
  const navLinks = Array.from(document.querySelectorAll(".nav a[href^='#']"));
  const watchedSections = navLinks
    .map((link) => document.querySelector(link.getAttribute("href")))
    .filter(Boolean);

  let lastProgress = -1;
  let lastActiveId = null;

  function updateScrollState() {
    const scrollable = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const progress = Math.min(1, Math.max(0, window.scrollY / scrollable));
    if (progressBar && Math.abs(progress - lastProgress) > 0.0005) {
      lastProgress = progress;
      progressBar.style.transform = `scaleX(${progress.toFixed(4)})`;
    }

    const probe = window.scrollY + window.innerHeight * 0.32;
    let activeId = "";
    for (const section of watchedSections) {
      if (section.offsetTop <= probe) activeId = section.id;
    }
    if (activeId !== lastActiveId) {
      lastActiveId = activeId;
      for (const link of navLinks) {
        link.classList.toggle("is-active", link.getAttribute("href") === `#${activeId}`);
      }
    }
  }

  let scrollTicking = false;
  window.addEventListener("scroll", () => {
    if (scrollTicking) return;
    scrollTicking = true;
    requestAnimationFrame(() => {
      updateScrollState();
      scrollTicking = false;
    });
  }, { passive: true });
  window.addEventListener("resize", updateScrollState, { passive: true });
  updateScrollState();

  /* Snappy bounded smooth-scroll (<= 340 ms) so long section jumps never lag >1.2 s */
  let scrollAnimRaf = 0;
  function smoothJumpTo(targetEl) {
    if (!targetEl) return;
    const headerOffset = 92;
    const targetY = Math.max(
      0,
      Math.min(
        document.documentElement.scrollHeight - window.innerHeight,
        targetEl.getBoundingClientRect().top + window.scrollY - headerOffset
      )
    );
    if (scrollAnimRaf) cancelAnimationFrame(scrollAnimRaf);

    if (reduced) {
      window.scrollTo(0, targetY);
      return;
    }

    const startY = window.scrollY;
    const delta = targetY - startY;
    if (Math.abs(delta) < 4) return;
    const duration = Math.min(340, Math.max(160, Math.abs(delta) * 0.085));
    const startTime = performance.now();

    function step(now) {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      window.scrollTo(0, startY + delta * eased);
      if (t < 1) {
        scrollAnimRaf = requestAnimationFrame(step);
      } else {
        scrollAnimRaf = 0;
      }
    }
    scrollAnimRaf = requestAnimationFrame(step);
  }

  /* Lab tab controller */
  const labTabs = Array.from(document.querySelectorAll("[data-lab-tab]"));
  const labPanels = {
    chip: document.getElementById("panel-lab-chip"),
    quant: document.getElementById("panel-lab-quant"),
    matrix: document.getElementById("panel-lab-matrix"),
    arena: document.getElementById("panel-lab-arena"),
  };
  let activeLabTab = "chip";

  function selectLabTab(name, focusTab = false) {
    if (!labPanels[name]) return;
    activeLabTab = name;
    for (const tab of labTabs) {
      const selected = tab.dataset.labTab === name;
      tab.classList.toggle("is-active", selected);
      tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = selected ? 0 : -1;
      if (selected && focusTab) tab.focus();
    }
    for (const [key, panel] of Object.entries(labPanels)) {
      if (panel) panel.hidden = key !== name;
    }
    window.dispatchEvent(new CustomEvent("lab:tabchange", { detail: { tab: name } }));
    updateScrollState();
  }

  labTabs.forEach((tab, index) => {
    tab.addEventListener("click", () => selectLabTab(tab.dataset.labTab));
    tab.addEventListener("keydown", (event) => {
      let next = null;
      if (event.key === "ArrowRight") next = (index + 1) % labTabs.length;
      if (event.key === "ArrowLeft") next = (index - 1 + labTabs.length) % labTabs.length;
      if (event.key === "Home") next = 0;
      if (event.key === "End") next = labTabs.length - 1;
      if (next === null) return;
      event.preventDefault();
      selectLabTab(labTabs[next].dataset.labTab, true);
    });
  });

  window.AILab = {
    openTab(name) {
      selectLabTab(name);
    },
    activeTab() {
      return activeLabTab;
    },
  };

  /* Intercept in-page anchor links for bounded smooth scroll + Lab tab deep-linking */
  document.addEventListener("click", (event) => {
    const anchor = event.target.closest("a[href^='#']");
    if (!anchor) return;
    const href = anchor.getAttribute("href");
    if (!href || href === "#") return;

    const openLab = anchor.dataset.openLab;
    if (openLab) selectLabTab(openLab);
    else if (href === "#matrix") selectLabTab("matrix");
    else if (href === "#arena") selectLabTab("arena");

    const target = (href === "#matrix" || href === "#arena")
      ? document.getElementById("lab-console")
      : document.querySelector(href);
    if (!target) return;
    event.preventDefault();
    if (window.SpaceFlight && window.SpaceFlight.isFlightView()) {
      window.SpaceFlight.toggleFlightView(false);
    }
    smoothJumpTo(target);
    try { history.replaceState(null, "", href); } catch {}
  });

  /* Support initial URL hash deep links (#matrix, #arena, #experience) */
  const initHash = window.location.hash;
  if (initHash === "#matrix") selectLabTab("matrix");
  else if (initHash === "#arena") selectLabTab("arena");

  /* Flight Deck & Clear Sky View controls */
  const flightToggle = document.getElementById("flight-toggle");
  const deckFlightBtn = document.getElementById("deck-flight-btn");
  const flightExitBtn = document.getElementById("flight-exit-btn");
  const deckResetBtn = document.getElementById("deck-reset-btn");
  const deckLockStatus = document.getElementById("deck-lock-status");
  const waypointBtns = Array.from(document.querySelectorAll(".waypoint-btn"));

  function syncFlightViewUi(active) {
    if (flightToggle) {
      flightToggle.setAttribute("aria-pressed", String(active));
      flightToggle.classList.toggle("is-active", active);
    }
    if (flightExitBtn) flightExitBtn.hidden = !active;
  }

  flightToggle?.addEventListener("click", () => window.SpaceFlight?.toggleFlightView());
  deckFlightBtn?.addEventListener("click", () => window.SpaceFlight?.toggleFlightView(true));
  flightExitBtn?.addEventListener("click", () => window.SpaceFlight?.toggleFlightView(false));
  deckResetBtn?.addEventListener("click", () => window.SpaceFlight?.resetCourse());

  waypointBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.bodyId;
      const already = btn.classList.contains("is-active");
      window.SpaceFlight?.lockById(already ? null : id);
    });
  });

  window.addEventListener("spaceflight:view", (e) => {
    syncFlightViewUi(Boolean(e.detail?.active));
  });

  window.addEventListener("spaceflight:lock", (e) => {
    const id = e.detail?.id || null;
    const label = e.detail?.label || null;
    waypointBtns.forEach((btn) => btn.classList.toggle("is-active", btn.dataset.bodyId === id));
    if (deckLockStatus) {
      deckLockStatus.textContent = label
        ? `Locked: ${label} · Hold Space to warp`
        : "Target: Free cruise · RMB drag to look";
    }
  });

  /* Research paper filters */
  const filterButtons = Array.from(document.querySelectorAll(".filter-chip"));
  const signalCards = Array.from(document.querySelectorAll(".signal-card"));
  filterButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const filter = button.dataset.filter || "all";
      filterButtons.forEach((item) => {
        const active = item === button;
        item.classList.toggle("is-active", active);
        item.setAttribute("aria-pressed", String(active));
      });
      signalCards.forEach((card) => {
        card.classList.toggle("is-filtered", filter !== "all" && card.dataset.field !== filter);
      });
      updateScrollState();
    });
  });

  /* Lazy-loader for 3D Cinema Studio (0 KB loaded until visitor interacts!) */
  const cinemaRoot = document.getElementById("cinema");
  let cinemaLoading = null;
  let cinemaApi = null;

  function bootCinemaStudio({ film = "silicon", engine = "webgl" } = {}) {
    if (!cinemaRoot) return Promise.resolve(null);
    const applyTarget = (api) => {
      if (!api) return null;
      api.selectFilm(film);
      if (engine === "hd") api.applyEngineMode("hd");
      else api.applyEngineMode("webgl");
      return api;
    };
    if (cinemaApi) return Promise.resolve(applyTarget(cinemaApi));
    if (cinemaLoading) return cinemaLoading.then(applyTarget);

    const launchBtn = document.getElementById("cinema-launch-3d");
    const hdBtn = document.getElementById("cinema-launch-hd");
    if (launchBtn) launchBtn.textContent = "Initializing 3D Engine…";
    if (hdBtn) hdBtn.disabled = true;

    cinemaLoading = new Promise((resolve) => {
      const finish = () => {
        const poster = document.getElementById("cinema-poster");
        const controls = document.getElementById("cinema-controls");
        const canvas = document.getElementById("cinema-canvas");
        const stats = document.getElementById("cinema-stats");
        if (poster) poster.hidden = true;
        if (controls) controls.hidden = false;
        if (canvas) canvas.hidden = false;
        if (stats) stats.hidden = false;
        cinemaRoot.dataset.cinemaMounted = "true";
        cinemaApi = window.CinemaStudio ? window.CinemaStudio.mount(cinemaRoot) : null;
        if (hdBtn) hdBtn.disabled = false;
        resolve(cinemaApi);
      };

      if (window.CinemaStudio) {
        finish();
        return;
      }
      const script = document.createElement("script");
      script.src = "js/cinema.js?v=20261225b";
      script.onload = finish;
      script.onerror = () => {
        // Automatic fallback to native HD MP4 if script load fails
        const poster = document.getElementById("cinema-poster");
        const vid = document.getElementById("cinema-hd-video");
        if (poster) poster.hidden = true;
        if (vid) {
          vid.hidden = false;
          vid.controls = true;
          vid.src = "media/inside-silicon.mp4";
          vid.play().catch(() => {});
        }
        resolve(null);
      };
      document.body.appendChild(script);
    });
    return cinemaLoading.then(applyTarget);
  }

  document.getElementById("cinema-launch-3d")?.addEventListener("click", () => {
    const active = cinemaRoot?.querySelector(".cinema-pill.is-active")?.dataset.cinemaFilm || "silicon";
    bootCinemaStudio({ film: active, engine: "webgl" });
  });
  document.getElementById("cinema-launch-hd")?.addEventListener("click", () => {
    bootCinemaStudio({ film: "silicon", engine: "hd" });
  });
  document.querySelectorAll("[data-cinema-film]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (cinemaRoot?.dataset.cinemaMounted !== "true") {
        bootCinemaStudio({ film: btn.dataset.cinemaFilm, engine: "webgl" });
      }
    });
  });
  document.querySelectorAll("[data-cinema-quick]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const f = btn.dataset.cinemaQuick || "silicon";
      bootCinemaStudio({ film: f, engine: "webgl" });
      smoothJumpTo(cinemaRoot);
    });
  });

  /* Section reveal */
  const revealTargets = [
    ...document.querySelectorAll(".section-head"),
    ...document.querySelectorAll(".work-card"),
    ...document.querySelectorAll(".cinema-studio"),
    ...document.querySelectorAll(".latency-lab"),
    ...document.querySelectorAll(".lab-workbench"),
    ...document.querySelectorAll(".signal-card"),
    ...document.querySelectorAll(".atlas-live"),
    ...document.querySelectorAll(".atlas-shell"),
    ...document.querySelectorAll(".timeline-item"),
    ...document.querySelectorAll(".profile-card"),
  ];

  if (reduced || !("IntersectionObserver" in window)) {
    revealTargets.forEach((el) => el.classList.add("reveal", "is-revealed"));
  } else {
    revealTargets.forEach((el) => el.classList.add("reveal"));
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add("is-revealed");
        observer.unobserve(entry.target);
      }
    }, { threshold: 0.06, rootMargin: "0px 0px -4% 0px" });
    revealTargets.forEach((el) => observer.observe(el));
  }
})();
