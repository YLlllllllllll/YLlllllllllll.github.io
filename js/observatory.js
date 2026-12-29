/* Interactive AI Systems Lab: Latency Lab, SoC Zero-Copy Cutaway, Quantization Lab, Matrix Lab (single-pass), Dyson Arena, and Millennium Atlas. */
(() => {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let currentLabTab = window.AILab ? window.AILab.activeTab() : "latency";
  const tabListeners = [];

  window.addEventListener("lab:tabchange", (e) => {
    currentLabTab = e.detail?.tab || "chip";
    for (const fn of tabListeners) fn(currentLabTab);
  });

  /* -----------------------------------------------------------------------
     1. Inference Latency Lab (62 ms vs 18 ms across 50 / 33.3 / 16.7 ms)
     ----------------------------------------------------------------------- */
  const latCanvas = document.getElementById("latency-canvas");
  if (latCanvas) {
    const lctx = latCanvas.getContext("2d");
    const budgetBtns = Array.from(document.querySelectorAll(".budget-btn"));
    const budgetRows = Array.from(document.querySelectorAll("[data-budget-row]"));
    const playBtn = document.getElementById("lat-play");
    const speedBtn = document.getElementById("lat-speed");
    const timeSlider = document.getElementById("lat-time");
    const timeOut = document.getElementById("lat-time-out");
    const statusBefore = document.getElementById("lat-status-before");
    const noteBefore = document.getElementById("lat-note-before");
    const statusAfter = document.getElementById("lat-status-after");
    const noteAfter = document.getElementById("lat-note-after");

    const BEFORE_MS = 62.0;
    const AFTER_MS = 18.0;
    const CYCLE_MS = 70.0;

    const beforeStages = [
      { label: "Graph/IO", ms: 7.5, color: "rgba(141,185,232,0.8)" },
      { label: "FP Backbone", ms: 34.0, color: "rgba(255,130,107,0.9)" },
      { label: "Sparse 4D", ms: 15.5, color: "rgba(242,198,109,0.85)" },
      { label: "Readback", ms: 5.0, color: "rgba(242,236,221,0.55)" },
    ];
    const afterStages = [
      { label: "Zero-Copy", ms: 1.6, color: "rgba(141,185,232,0.85)" },
      { label: "INT8 QNN", ms: 10.4, color: "rgba(124,230,212,0.92)" },
      { label: "Sparse 4D", ms: 4.8, color: "rgba(242,198,109,0.9)" },
      { label: "Sync", ms: 1.2, color: "rgba(242,236,221,0.65)" },
    ];

    let budgetMs = 33.3;
    let simMs = 18.0;
    let playing = !reducedMotion;
    let speedMul = 0.25; // 0.25x slow-mo so 18 ms vs 62 ms is visibly legible
    let width = 0;
    let height = 0;
    let latBgGrad = null;
    let lastSliderText = "";
    let lastSliderSyncTs = 0;
    let inView = false;
    let raf = 0;
    let lastTs = 0;

    function updateVerdicts() {
      const overBefore = BEFORE_MS - budgetMs;
      const diffAfter = AFTER_MS - budgetMs;

      if (statusBefore) {
        statusBefore.textContent = `TIMEOUT +${overBefore.toFixed(1)} ms`;
        statusBefore.className = "verdict-pill is-fail";
      }
      if (noteBefore) {
        noteBefore.textContent = `Exceeds ${budgetMs.toFixed(1)} ms budget by ${overBefore.toFixed(1)} ms; stalls downstream perception queue.`;
      }

      if (statusAfter && noteAfter) {
        if (diffAfter <= 0) {
          const margin = Math.abs(diffAfter);
          statusAfter.textContent = `PASS · ${margin.toFixed(1)} ms headroom`;
          statusAfter.className = "verdict-pill is-pass";
          noteAfter.textContent = `Clears ${budgetMs.toFixed(1)} ms budget with ${margin.toFixed(1)} ms margin for pre/post-processing (~0.3% metric loss).`;
        } else {
          statusAfter.textContent = `OVER +${diffAfter.toFixed(1)} ms`;
          statusAfter.className = "verdict-pill is-warn";
          noteAfter.textContent = `18.0 ms exceeds a 60 Hz (${budgetMs.toFixed(1)} ms) frame interval by ${diffAfter.toFixed(1)} ms — requires further pruning or pipelining.`;
        }
      }

      budgetBtns.forEach((btn) => {
        const active = Math.abs(Number(btn.dataset.budget) - budgetMs) < 0.05;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-pressed", String(active));
      });
      budgetRows.forEach((row) => {
        row.classList.toggle("is-selected", Math.abs(Number(row.dataset.budgetRow) - budgetMs) < 0.05);
      });
    }

    function syncSliderUi(force = false) {
      const txt = `${simMs.toFixed(1)} ms`;
      if (!force && txt === lastSliderText) return;
      lastSliderText = txt;
      if (timeSlider) timeSlider.value = simMs.toFixed(1);
      if (timeOut) timeOut.textContent = txt;
    }

    function drawOrbitPulse(cx, cy, radius, progress, color, done, exceeded) {
      const startA = -Math.PI / 2;
      const endA = startA + clamp01(progress) * Math.PI * 2;
      const activeCol = exceeded ? "#ff826b" : color;

      lctx.beginPath();
      lctx.arc(cx, cy, radius, 0, Math.PI * 2);
      lctx.strokeStyle = "rgba(242,236,221,0.11)";
      lctx.lineWidth = 6;
      lctx.stroke();

      lctx.beginPath();
      lctx.arc(cx, cy, radius, startA, endA);
      lctx.strokeStyle = activeCol;
      lctx.lineWidth = 6;
      lctx.lineCap = "round";
      lctx.stroke();

      const px = cx + Math.cos(endA) * radius;
      const py = cy + Math.sin(endA) * radius;
      // Fast layered glow ring (replaces expensive 2D canvas shadowBlur)
      lctx.globalAlpha = 0.24;
      lctx.fillStyle = activeCol;
      lctx.beginPath();
      lctx.arc(px, py, done ? 11 : 9.5, 0, Math.PI * 2);
      lctx.fill();
      lctx.globalAlpha = 1;
      lctx.fillStyle = done ? "#fff9eb" : color;
      lctx.beginPath();
      lctx.arc(px, py, done ? 5.2 : 4.5, 0, Math.PI * 2);
      lctx.fill();
    }

    function clamp01(v) {
      return Math.max(0, Math.min(1, v));
    }

    function drawPipelineTrack(x, y, trackW, trackH, stages, totalMs, label, accent) {
      const scaleX = trackW / CYCLE_MS;

      lctx.fillStyle = "rgba(242,236,221,0.75)";
      lctx.font = "500 11px 'IBM Plex Mono', monospace";
      lctx.textAlign = "left";
      lctx.fillText(label, x, y - 8);

      const done = simMs >= totalMs;
      const passed = totalMs <= budgetMs;
      const statusText = done
        ? (passed ? `DONE ${totalMs.toFixed(1)} ms` : `MISSED (+${(totalMs - budgetMs).toFixed(1)} ms)`)
        : `${Math.min(simMs, totalMs).toFixed(1)} / ${totalMs.toFixed(1)} ms`;
      lctx.textAlign = "right";
      lctx.fillStyle = done ? (passed ? "#7ce6d4" : "#ff826b") : accent;
      lctx.fillText(statusText, x + trackW, y - 8);

      // Track backdrop
      lctx.fillStyle = "rgba(242,236,221,0.06)";
      lctx.fillRect(x, y, trackW, trackH);

      // Segments clipped up to current simMs
      let cursorMs = 0;
      for (const st of stages) {
        const segStart = cursorMs;
        const segEnd = cursorMs + st.ms;
        cursorMs = segEnd;
        const visEnd = Math.min(simMs, segEnd);

        // Ghost outline of full planned stage
        lctx.fillStyle = st.color;
        lctx.globalAlpha = 0.16;
        lctx.fillRect(x + segStart * scaleX, y, Math.max(1, st.ms * scaleX - 1.5), trackH);
        lctx.globalAlpha = 1;

        if (visEnd > segStart) {
          lctx.fillStyle = st.color;
          lctx.fillRect(x + segStart * scaleX, y, Math.max(1, (visEnd - segStart) * scaleX - 1.5), trackH);
        }

        // Stage label if wide enough
        const segPx = st.ms * scaleX;
        if (segPx > 52) {
          lctx.fillStyle = "#060b13";
          lctx.font = "600 10px 'IBM Plex Mono', monospace";
          lctx.textAlign = "center";
          lctx.fillText(st.label, x + (segStart + st.ms * 0.5) * scaleX, y + trackH * 0.65);
        }
      }
    }

    function drawLatency() {
      if (!width || !height) return;
      lctx.fillStyle = latBgGrad || "#060c16";
      lctx.fillRect(0, 0, width, height);

      // Top zone: Dual orbital signal race around selected budget gate
      const orbitAreaH = height * 0.54;
      const cx = width * 0.5;
      const cy = orbitAreaH * 0.54;
      const outerR = Math.min(width * 0.25, orbitAreaH * 0.41, 96);
      const innerR = outerR * 0.68;

      // Radial deadline gate marker (1 full revolution = 70 ms cycle)
      const deadlineAngle = -Math.PI / 2 + (budgetMs / CYCLE_MS) * Math.PI * 2;
      lctx.save();
      lctx.setLineDash([4, 4]);
      lctx.strokeStyle = "rgba(242,198,109,0.78)";
      lctx.lineWidth = 1.4;
      lctx.beginPath();
      lctx.moveTo(cx, cy);
      lctx.lineTo(cx + Math.cos(deadlineAngle) * (outerR + 22), cy + Math.sin(deadlineAngle) * (outerR + 22));
      lctx.stroke();
      lctx.setLineDash([]);
      lctx.fillStyle = "#f2c66d";
      lctx.font = "500 11px 'IBM Plex Mono', monospace";
      const labelX = cx + Math.cos(deadlineAngle) * (outerR + 30);
      const labelY = cy + Math.sin(deadlineAngle) * (outerR + 30);
      lctx.textAlign = Math.cos(deadlineAngle) >= 0 ? "left" : "right";
      lctx.fillText(`BUDGET ${budgetMs.toFixed(1)} ms`, labelX, labelY + 4);
      lctx.restore();

      const beforeProg = Math.min(simMs, BEFORE_MS) / CYCLE_MS;
      const afterProg = Math.min(simMs, AFTER_MS) / CYCLE_MS;
      drawOrbitPulse(cx, cy, outerR, beforeProg, "#ff826b", simMs >= BEFORE_MS, simMs > budgetMs);
      drawOrbitPulse(cx, cy, innerR, afterProg, "#7ce6d4", simMs >= AFTER_MS, AFTER_MS > budgetMs && simMs > budgetMs);

      // Center digital clock
      lctx.textAlign = "center";
      lctx.fillStyle = "#fff9eb";
      lctx.font = "600 20px 'IBM Plex Mono', monospace";
      lctx.fillText(`${simMs.toFixed(1)}`, cx, cy + 4);
      lctx.fillStyle = "rgba(242,236,221,0.58)";
      lctx.font = "500 10px 'IBM Plex Mono', monospace";
      lctx.fillText("MS ELAPSED", cx, cy + 19);

      // Orbit legend top-left
      lctx.textAlign = "left";
      lctx.font = "500 11px 'IBM Plex Mono', monospace";
      lctx.fillStyle = "#ff826b";
      lctx.fillText("● OUTER: 62.0 ms BASELINE", 16, 22);
      lctx.fillStyle = "#7ce6d4";
      lctx.fillText("● INNER: 18.0 ms QNN/AIMET", 16, 40);

      // Bottom zone: synchronized timeline tracks
      const padX = 20;
      const trackW = width - padX * 2;
      const trackTop = orbitAreaH + 22;
      const trackH = 22;
      const trackGap = 48;

      drawPipelineTrack(padX, trackTop, trackW, trackH, beforeStages, BEFORE_MS, "BEFORE · UNOPTIMIZED ONNX", "#ff826b");
      drawPipelineTrack(padX, trackTop + trackGap, trackW, trackH, afterStages, AFTER_MS, "AFTER · AIMET + SNPE/QNN", "#7ce6d4");

      // Vertical budget gate line across both bars
      const budgetX = padX + (budgetMs / CYCLE_MS) * trackW;
      lctx.save();
      lctx.setLineDash([4, 4]);
      lctx.strokeStyle = "rgba(242,198,109,0.88)";
      lctx.lineWidth = 1.5;
      lctx.beginPath();
      lctx.moveTo(budgetX, trackTop - 16);
      lctx.lineTo(budgetX, trackTop + trackGap + trackH + 14);
      lctx.stroke();
      lctx.setLineDash([]);

      // Playhead cursor
      const curX = padX + (simMs / CYCLE_MS) * trackW;
      lctx.strokeStyle = "rgba(255,249,235,0.85)";
      lctx.lineWidth = 1.5;
      lctx.beginPath();
      lctx.moveTo(curX, trackTop - 14);
      lctx.lineTo(curX, trackTop + trackGap + trackH + 10);
      lctx.stroke();

      // Axis ticks
      lctx.fillStyle = "rgba(242,236,221,0.5)";
      lctx.font = "400 10px 'IBM Plex Mono', monospace";
      lctx.textAlign = "center";
      for (const tick of [0, 16.7, 33.3, 50, 62, 70]) {
        const tx = padX + (tick / CYCLE_MS) * trackW;
        lctx.fillText(`${tick}`, tx, trackTop + trackGap + trackH + 26);
      }
      lctx.restore();
    }

    function latFrame(ts) {
      if (!playing || !inView || currentLabTab !== "latency" || document.hidden) {
        raf = 0;
        return;
      }
      if (!lastTs) lastTs = ts;
      const dtMs = Math.min(50, Math.max(0, ts - lastTs));
      lastTs = ts;
      // 1x = 16 ms sim per real sec; 0.25x = slow-mo inspection
      const rate = speedMul === 1 ? 16 : 6;
      simMs = (simMs + (dtMs / 1000) * rate) % CYCLE_MS;
      if (ts - lastSliderSyncTs >= 85) {
        lastSliderSyncTs = ts;
        syncSliderUi();
      }
      drawLatency();
      raf = requestAnimationFrame(latFrame);
    }

    function ensureLatLoop() {
      if (!playing || !inView || currentLabTab !== "latency" || document.hidden || raf) return;
      lastTs = 0;
      raf = requestAnimationFrame(latFrame);
    }

    function resizeLat() {
      const rect = latCanvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      latCanvas.width = Math.round(width * dpr);
      latCanvas.height = Math.round(height * dpr);
      lctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      latBgGrad = lctx.createRadialGradient(width * 0.5, height * 0.34, 10, width * 0.5, height * 0.45, Math.max(width, height) * 0.75);
      latBgGrad.addColorStop(0, "#0c1927");
      latBgGrad.addColorStop(1, "#040810");
      drawLatency();
    }

    budgetBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        budgetMs = Number(btn.dataset.budget) || 33.3;
        updateVerdicts();
        drawLatency();
      });
    });

    budgetRows.forEach((row) => {
      row.addEventListener("click", () => {
        budgetMs = Number(row.dataset.budgetRow) || 33.3;
        updateVerdicts();
        drawLatency();
      });
    });

    playBtn?.addEventListener("click", () => {
      playing = !playing;
      playBtn.textContent = playing ? "Pause" : "Play";
      playBtn.setAttribute("aria-pressed", String(playing));
      if (playing) ensureLatLoop();
      else if (raf) { cancelAnimationFrame(raf); raf = 0; }
    });

    speedBtn?.addEventListener("click", () => {
      speedMul = speedMul === 0.25 ? 1 : 0.25;
      speedBtn.textContent = speedMul === 0.25 ? "0.25× Slow-Mo" : "1× Real-Pace";
    });

    timeSlider?.addEventListener("input", () => {
      playing = false;
      if (playBtn) {
        playBtn.textContent = "Play";
        playBtn.setAttribute("aria-pressed", "false");
      }
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      simMs = Number(timeSlider.value) || 0;
      syncSliderUi();
      drawLatency();
    });

    tabListeners.push((tab) => {
      if (tab === "latency") {
        requestAnimationFrame(() => {
          resizeLat();
          ensureLatLoop();
        });
      } else if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    });

    new ResizeObserver(resizeLat).observe(latCanvas);
    new IntersectionObserver((entries) => {
      inView = entries.some((e) => e.isIntersecting);
      if (inView && currentLabTab === "latency") {
        drawLatency();
        ensureLatLoop();
      } else if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    }, { threshold: 0.22 }).observe(latCanvas);

    document.addEventListener("visibilitychange", () => {
      if (document.hidden && raf) { cancelAnimationFrame(raf); raf = 0; }
      else ensureLatLoop();
    });

    if (playBtn) {
      playBtn.textContent = playing ? "Pause" : "Play";
      playBtn.setAttribute("aria-pressed", String(playing));
    }
    updateVerdicts();
    syncSliderUi();
    resizeLat();
  }

  /* -----------------------------------------------------------------------
     2. SoC Cross-Section & Zero-Copy Dataflow Explorer
     ----------------------------------------------------------------------- */
  const chipSvg = document.getElementById("chip-svg");
  if (chipSvg) {
    const explodeInput = document.getElementById("chip-explode");
    const explodeOut = document.getElementById("chip-explode-out");
    const modeBtns = Array.from(document.querySelectorAll("[data-chip-mode]"));
    const socBtns = Array.from(document.querySelectorAll("[data-soc]"));
    const layers = Array.from(chipSvg.querySelectorAll(".chip-layer"));
    const flowPrimary = document.getElementById("chip-flow-primary");
    const flowBounce = document.getElementById("chip-flow-bounce");
    const pulseA = document.getElementById("chip-pulse-a");
    const pulseB = document.getElementById("chip-pulse-b");
    const svgCpuLabel = document.getElementById("svg-cpu-label");
    const svgSocLabel = document.getElementById("svg-soc-label");
    const svgDmaLabel = document.getElementById("svg-dma-label");
    const mCpu = document.getElementById("chip-m-cpu");
    const mCpuSub = document.getElementById("chip-m-cpu-sub");
    const mCopy = document.getElementById("chip-m-copy");
    const mCopySub = document.getElementById("chip-m-copy-sub");
    const mSoc = document.getElementById("chip-m-soc");
    const mSocSub = document.getElementById("chip-m-soc-sub");
    const summaryEl = document.getElementById("chip-summary");

    const socProfiles = {
      "8155": { title: "SNPE / QNN · 8155", note: "Entry cockpit SoC · shared buffer + STR sleep" },
      "8255": { title: "QNN · 8255", note: "Mid-tier ADAS/cockpit · unified zero-copy graph" },
      "8295": { title: "QNN · 8295", note: "Flagship cockpit SoC · shared buffer + STR sleep" },
      "8775": { title: "QNN · 8775", note: "Cross-domain cockpit + driving · unified runtime" },
    };

    let explodePct = 65;
    let mode = "zerocopy";
    let soc = "8295";
    let inView = false;
    let raf = 0;
    let phase = 0;
    let cachedPathLen = 0;
    let lastChipTs = 0;

    function layerShiftY(idx) {
      // Spread around middle layer (idx=2); at 0% tightly stacked, at 100% fully exploded
      const factor = (explodePct - 55) / 100;
      return (idx - 2) * factor * 46;
    }

    function updateChipGeometry() {
      layers.forEach((g) => {
        const idx = Number(g.dataset.layerIdx) || 0;
        const dy = layerShiftY(idx);
        g.setAttribute("transform", `translate(0, ${dy.toFixed(1)})`);
      });

      const yIsp = 146 + layerShiftY(0);
      const yOcl = 190 + layerShiftY(1);
      const yDma = 234 + layerShiftY(2);
      const yNpu = 278 + layerShiftY(3);
      const yCpu = 322 + layerShiftY(4);

      if (mode === "zerocopy") {
        // Direct high-speed bus: ISP -> OpenCL -> Shared ION/DMA -> NPU (bypasses CPU data copy!)
        flowPrimary?.setAttribute("d", `M 255 ${yIsp} L 255 ${yOcl} L 285 ${yDma} L 320 ${yNpu}`);
        flowPrimary?.setAttribute("stroke", "#7ce6d4");
        flowBounce?.setAttribute("opacity", "0");
        if (pulseA) pulseA.setAttribute("fill", "#7ce6d4");
        if (pulseB) pulseB.setAttribute("fill", "#f2c66d");
      } else {
        // Legacy path: ISP -> OpenCL -> Host CPU memcpy bounce -> DRAM -> NPU
        flowPrimary?.setAttribute("d", `M 255 ${yIsp} L 255 ${yOcl} L 205 ${yCpu} L 320 ${yCpu} L 385 ${yDma} L 320 ${yNpu}`);
        flowPrimary?.setAttribute("stroke", "#ff826b");
        flowBounce?.setAttribute("d", `M 255 ${yOcl} C 155 ${(yOcl + yCpu) * 0.5} 155 ${yCpu} 205 ${yCpu}`);
        flowBounce?.setAttribute("opacity", "0.75");
        if (pulseA) pulseA.setAttribute("fill", "#ff826b");
        if (pulseB) pulseB.setAttribute("fill", "#ff826b");
      }
      cachedPathLen = flowPrimary ? flowPrimary.getTotalLength() : 0;
      positionPulses(phase);
    }

    function positionPulses(t) {
      if (!flowPrimary || !pulseA || !pulseB || !cachedPathLen) return;
      const p1 = flowPrimary.getPointAtLength((t % 1) * cachedPathLen);
      const p2 = flowPrimary.getPointAtLength(((t + 0.5) % 1) * cachedPathLen);
      pulseA.style.transform = `translate3d(${p1.x.toFixed(1)}px, ${p1.y.toFixed(1)}px, 0)`;
      pulseB.style.transform = `translate3d(${p2.x.toFixed(1)}px, ${p2.y.toFixed(1)}px, 0)`;
    }

    function updateChipCopy() {
      const sp = socProfiles[soc] || socProfiles["8295"];
      if (explodeOut) explodeOut.textContent = `${explodePct}%`;
      if (svgSocLabel) svgSocLabel.textContent = `Snapdragon ${soc}`;
      if (mSoc) mSoc.textContent = sp.title;
      if (mSocSub) mSocSub.textContent = sp.note;

      if (mode === "zerocopy") {
        if (svgCpuLabel) { svgCpuLabel.textContent = "~3% control only"; svgCpuLabel.setAttribute("fill", "#7ce6d4"); }
        if (svgDmaLabel) { svgDmaLabel.textContent = "0 host copies"; svgDmaLabel.setAttribute("fill", "#7ce6d4"); }
        if (mCpu) mCpu.textContent = "~3%";
        if (mCpuSub) mCpuSub.textContent = "Measured DD3D / Anchor3D pool";
        if (mCopy) mCopy.textContent = "0 copies";
        if (mCopySub) mCopySub.textContent = "Direct ION handle handoff";
        if (summaryEl) {
          summaryEl.textContent = "Zero-copy hands the OpenCL output DMA handle directly into QNN tensor memory — eliminating host DRAM bounce copies and keeping ARM CPU overhead near 3%.";
        }
      } else {
        if (svgCpuLabel) { svgCpuLabel.textContent = "High memcpy load"; svgCpuLabel.setAttribute("fill", "#ff826b"); }
        if (svgDmaLabel) { svgDmaLabel.textContent = "2× host bounce"; svgDmaLabel.setAttribute("fill", "#ff826b"); }
        if (mCpu) mCpu.textContent = "Copy-bound";
        if (mCpuSub) mCpuSub.textContent = "Illustrative host-staging path";
        if (mCopy) mCopy.textContent = "2+ copies";
        if (mCopySub) mCopySub.textContent = "GPU → CPU RAM → NPU tensor";
        if (summaryEl) {
          summaryEl.textContent = "Legacy host-copy bounces 7× 4K buffers through CPU RAM before NPU ingestion, saturating memory bandwidth and spiking host CPU load.";
        }
      }

      modeBtns.forEach((btn) => {
        const active = btn.dataset.chipMode === mode;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-pressed", String(active));
      });
      socBtns.forEach((btn) => {
        btn.classList.toggle("is-active", btn.dataset.soc === soc);
      });
    }

    function chipFrame(ts) {
      if (reducedMotion || !inView || currentLabTab !== "chip" || document.hidden) {
        raf = 0;
        return;
      }
      if (!lastChipTs || ts - lastChipTs >= 45) {
        const stepMul = lastChipTs ? Math.min(3.5, (ts - lastChipTs) / 16.67) : 1;
        lastChipTs = ts;
        phase = (phase + (mode === "zerocopy" ? 0.0085 : 0.0045) * stepMul) % 1;
        positionPulses(phase);
      }
      raf = requestAnimationFrame(chipFrame);
    }

    function ensureChipLoop() {
      if (reducedMotion || !inView || currentLabTab !== "chip" || document.hidden || raf) return;
      raf = requestAnimationFrame(chipFrame);
    }

    explodeInput?.addEventListener("input", () => {
      explodePct = Number(explodeInput.value) || 0;
      if (explodeOut) explodeOut.textContent = `${explodePct}%`;
      updateChipGeometry();
    });

    modeBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        mode = btn.dataset.chipMode || "zerocopy";
        updateChipCopy();
        updateChipGeometry();
      });
    });

    socBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        soc = btn.dataset.soc || "8295";
        updateChipCopy();
      });
    });

    tabListeners.push((tab) => {
      if (tab === "chip") {
        updateChipGeometry();
        ensureChipLoop();
      } else if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    });

    new IntersectionObserver((entries) => {
      inView = entries.some((e) => e.isIntersecting);
      if (inView && currentLabTab === "chip") ensureChipLoop();
      else if (raf) { cancelAnimationFrame(raf); raf = 0; }
    }, { threshold: 0.22 }).observe(chipSvg);

    document.addEventListener("visibilitychange", () => {
      if (document.hidden && raf) { cancelAnimationFrame(raf); raf = 0; }
      else ensureChipLoop();
    });

    updateChipCopy();
    updateChipGeometry();
  }

  /* -----------------------------------------------------------------------
     3. Neural Quantization Precision Lab (FP16 / INT8 / W4A8 / INT4)
     ----------------------------------------------------------------------- */
  const quantCanvas = document.getElementById("quant-canvas");
  if (quantCanvas) {
    const qctx = quantCanvas.getContext("2d");
    const qModeBtns = Array.from(document.querySelectorAll("[data-qmode]"));
    const outlierSlider = document.getElementById("quant-outlier");
    const outlierOut = document.getElementById("quant-outlier-out");
    const elSqnr = document.getElementById("q-sqnr");
    const elRel = document.getElementById("q-rel");
    const elMax = document.getElementById("q-max");
    const elMem = document.getElementById("q-mem");
    const elMemSub = document.getElementById("q-mem-sub");
    const elExplain = document.getElementById("q-explain");

    const CHANNELS = 64;
    const OUTLIER_IDX = new Set([11, 29, 47]);
    let qMode = "w4a8";
    let outlierScale = 6.5;
    let width = 0;
    let height = 0;

    // Deterministic representative channel activations (normal distribution + structured outlier channels)
    const baseSignal = Array.from({ length: CHANNELS }, (_, i) => {
      const wave = Math.sin(i * 0.27) * 0.55 + Math.cos(i * 0.61) * 0.32 + Math.sin(i * 1.37) * 0.14;
      return Number(wave.toFixed(4));
    });

    function quantizeUniform(vals, qmax) {
      let maxAbs = 1e-6;
      for (const v of vals) maxAbs = Math.max(maxAbs, Math.abs(v));
      const scale = maxAbs / qmax;
      return vals.map((v) => Math.max(-qmax, Math.min(qmax, Math.round(v / scale))) * scale);
    }

    function simulateQuant(mode, outlierMult) {
      const ref = baseSignal.map((v, i) => {
        if (!OUTLIER_IDX.has(i)) return v;
        const sign = i === 29 ? -1 : 1;
        return sign * (0.95 * outlierMult);
      });

      let recon;
      if (mode === "fp16") {
        // Simulated FP16 mantissa quantization (~10-bit significand)
        recon = ref.map((v) => {
          if (v === 0) return 0;
          const exp = Math.floor(Math.log2(Math.abs(v)));
          const step = Math.pow(2, exp - 10);
          return Math.round(v / step) * step;
        });
      } else if (mode === "int8") {
        // Per-tensor symmetric INT8 PTQ (global scale stretched by outliers)
        recon = quantizeUniform(ref, 127);
      } else if (mode === "w4a8") {
        // SmoothQuant migrates outlier difficulty per channel (s_j = |x_j|^0.55) + GPTQ 4-bit group compensation
        const scales = ref.map((v) => Math.pow(Math.max(1, Math.abs(v)), 0.55));
        const smoothed = ref.map((v, i) => v / scales[i]);
        const qSmooth = quantizeUniform(smoothed, 127);
        // Group-32 GPTQ weight quantization noise modeled as bounded low-variance residual
        recon = qSmooth.map((v, i) => {
          const restored = v * scales[i];
          const grpStep = (Math.abs(restored) * 0.018 + 0.012);
          const gptqErr = Math.sin(i * 2.1) * grpStep * 0.55;
          return restored + gptqErr;
        });
      } else {
        // Naive per-tensor INT4 RTN (qmax=7): outliers destroy normal channel resolution
        recon = quantizeUniform(ref, 7);
      }

      let sigSq = 0;
      let errSq = 0;
      let maxErr = 0;
      const errs = ref.map((v, i) => {
        const e = Math.abs(v - recon[i]);
        sigSq += v * v;
        errSq += e * e;
        if (e > maxErr) maxErr = e;
        return e;
      });
      const sqnr = errSq > 1e-12 ? 10 * Math.log10(sigSq / errSq) : 65;
      const relL2 = Math.sqrt(errSq / Math.max(1e-9, sigSq)) * 100;
      return { ref, recon, errs, sqnr, relL2, maxErr };
    }

    const modeMeta = {
      fp16: {
        mem: "26.0 GB",
        sub: "Baseline 16-bit weights",
        explain: "FP16 preserves fine signal detail (~60+ dB SQNR) but demands 26 GB for 13B weights alone, leaving memory bandwidth as the decode bottleneck.",
      },
      int8: {
        mem: "13.0 GB",
        sub: "−50% vs FP16",
        explain: "Per-tensor INT8 PTQ halves weight memory, but extreme activation outliers stretch the global scale factor and inject quantization noise across normal channels.",
      },
      w4a8: {
        mem: "7.1 GB",
        sub: "−73% vs FP16 (incl. scales)",
        explain: "SmoothQuant migrates channel-wise outlier difficulty into weights before GPTQ 4-bit quantization — keeping L2 error low even as outlier spikes scale up.",
      },
      int4: {
        mem: "6.5 GB",
        sub: "−75% vs FP16",
        explain: "Naive per-tensor INT4 RTN only has 15 discrete levels; once outlier spikes dominate the dynamic range, normal channels collapse to near-zero step artifacts.",
      },
    };

    function drawQuant() {
      if (!width || !height) return;
      const { ref, recon, errs, sqnr, relL2, maxErr } = simulateQuant(qMode, outlierScale);

      const meta = modeMeta[qMode];
      if (outlierOut) outlierOut.textContent = `${outlierScale.toFixed(1)}×`;
      if (elSqnr) elSqnr.textContent = `${sqnr.toFixed(1)} dB`;
      if (elRel) elRel.textContent = `${relL2.toFixed(2)}%`;
      if (elMax) elMax.textContent = `Max abs: ${maxErr.toFixed(3)}`;
      if (elMem) elMem.textContent = meta.mem;
      if (elMemSub) elMemSub.textContent = meta.sub;
      if (elExplain) elExplain.textContent = meta.explain;

      qctx.clearRect(0, 0, width, height);
      const bg = qctx.createLinearGradient(0, 0, 0, height);
      bg.addColorStop(0, "#0b1624");
      bg.addColorStop(1, "#040810");
      qctx.fillStyle = bg;
      qctx.fillRect(0, 0, width, height);

      const padL = 42;
      const padR = 16;
      const topH = height * 0.56;
      const botTop = height * 0.66;
      const botH = height * 0.25;
      const plotW = width - padL - padR;

      const maxVal = Math.max(1.5, outlierScale * 1.05);
      const midY = topH * 0.54;
      const ampY = topH * 0.39;

      // Top panel grid
      qctx.strokeStyle = "rgba(242,236,221,0.1)";
      qctx.lineWidth = 1;
      qctx.beginPath();
      qctx.moveTo(padL, midY);
      qctx.lineTo(padL + plotW, midY);
      qctx.stroke();

      qctx.fillStyle = "rgba(242,236,221,0.58)";
      qctx.font = "500 11px 'IBM Plex Mono', monospace";
      qctx.textAlign = "left";
      qctx.fillText("CHANNEL ACTIVATIONS · FP16 REF vs QUANTIZED", padL, 20);

      // Legend top-right
      qctx.textAlign = "right";
      qctx.fillStyle = "rgba(242,236,221,0.72)";
      qctx.fillText("— FP16 Ref", width - padR - 110, 20);
      qctx.fillStyle = qMode === "int4" ? "#ff826b" : "#7ce6d4";
      qctx.fillText(`● ${qMode.toUpperCase()} Recon`, width - padR, 20);

      // Highlight outlier columns
      for (const idx of OUTLIER_IDX) {
        const x = padL + (idx / (CHANNELS - 1)) * plotW;
        qctx.fillStyle = "rgba(242,198,109,0.09)";
        qctx.fillRect(x - 6, 30, 12, topH - 34);
      }

      // Reference curve
      qctx.beginPath();
      ref.forEach((v, i) => {
        const x = padL + (i / (CHANNELS - 1)) * plotW;
        const y = midY - (v / maxVal) * ampY;
        if (i === 0) qctx.moveTo(x, y);
        else qctx.lineTo(x, y);
      });
      qctx.strokeStyle = "rgba(242,236,221,0.58)";
      qctx.lineWidth = 1.5;
      qctx.stroke();

      // Quantized step curve
      qctx.beginPath();
      recon.forEach((v, i) => {
        const x = padL + (i / (CHANNELS - 1)) * plotW;
        const y = midY - (v / maxVal) * ampY;
        if (i === 0) qctx.moveTo(x, y);
        else qctx.lineTo(x, y);
      });
      qctx.strokeStyle = qMode === "int4" ? "#ff826b" : (qMode === "w4a8" ? "#7ce6d4" : "#f2c66d");
      qctx.lineWidth = 2;
      qctx.stroke();

      // Bottom panel: Error Residual |x - Q(x)|
      qctx.fillStyle = "rgba(242,236,221,0.58)";
      qctx.textAlign = "left";
      qctx.fillText("QUANTIZATION RESIDUAL |x − Q(x)|", padL, botTop - 10);

      qctx.strokeStyle = "rgba(242,236,221,0.12)";
      qctx.beginPath();
      qctx.moveTo(padL, botTop + botH);
      qctx.lineTo(padL + plotW, botTop + botH);
      qctx.stroke();

      const errScale = Math.max(0.25, maxErr * 1.15);
      const barW = Math.max(2, plotW / CHANNELS - 1.5);
      errs.forEach((e, i) => {
        const x = padL + (i / (CHANNELS - 1)) * plotW;
        const h = Math.min(botH, (e / errScale) * botH);
        qctx.fillStyle = e > 0.2 ? "rgba(255,130,107,0.88)" : "rgba(242,198,109,0.78)";
        qctx.fillRect(x - barW * 0.5, botTop + botH - h, barW, Math.max(1, h));
      });
    }

    function resizeQuant() {
      const rect = quantCanvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      quantCanvas.width = Math.round(width * dpr);
      quantCanvas.height = Math.round(height * dpr);
      qctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawQuant();
    }

    qModeBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        qMode = btn.dataset.qmode || "w4a8";
        qModeBtns.forEach((b) => b.classList.toggle("is-active", b === btn));
        drawQuant();
      });
    });

    outlierSlider?.addEventListener("input", () => {
      outlierScale = Number(outlierSlider.value) || 6.5;
      drawQuant();
    });

    tabListeners.push((tab) => {
      if (tab === "quant") requestAnimationFrame(resizeQuant);
    });
    new ResizeObserver(resizeQuant).observe(quantCanvas);
    resizeQuant();
  }

  /* -----------------------------------------------------------------------
     4. Matrix Lab (Unified single-pass scheduler: <= 1 full draw per frame)
     ----------------------------------------------------------------------- */
  const matrixCanvas = document.getElementById("matrix-canvas");
  if (matrixCanvas) {
    const ctx = matrixCanvas.getContext("2d");
    const matrix = { a: 1.15, b: 0.45, c: 0.15, d: 0.9 };
    const inputs = {
      a: document.getElementById("in-a"),
      b: document.getElementById("in-b"),
      c: document.getElementById("in-c"),
      d: document.getElementById("in-d"),
    };
    const outputs = {
      a: document.getElementById("out-a"),
      b: document.getElementById("out-b"),
      c: document.getElementById("out-c"),
      d: document.getElementById("out-d"),
    };
    const readout = {
      matrix: ["m-a", "m-b", "m-c", "m-d"].map((id) => document.getElementById(id)),
      det: document.getElementById("m-det"),
      area: document.getElementById("m-area"),
      trace: document.getElementById("m-trace"),
      eigen: document.getElementById("m-eigen"),
      kind: document.getElementById("m-kind"),
      eigenA: document.getElementById("eigen-point-a"),
      eigenB: document.getElementById("eigen-point-b"),
    };
    const presetButtons = Array.from(document.querySelectorAll(".preset"));
    const presets = {
      identity: { a: 1, b: 0, c: 0, d: 1 },
      rotate: { a: 0.87, b: -0.5, c: 0.5, d: 0.87 },
      shear: { a: 1, b: 1, c: 0, d: 1 },
      stretch: { a: 1.6, b: 0, c: 0, d: 0.6 },
      reflect: { a: 1, b: 0, c: 0, d: -1 },
      singular: { a: 1, b: 1, c: 2, d: 2 },
    };

    let width = 0;
    let height = 0;
    let matBgGrad = null;
    let lastMatDrawTs = 0;
    let scale = 52;
    let inView = false;
    let raf = 0;
    let dirty = true;
    let dragKey = null;
    /** Unified morph state executed INSIDE the single frame loop (no second rAF!) */
    let morph = null;

    function isMatrixActive() {
      return currentLabTab === "matrix" && inView && !document.hidden;
    }

    function scheduleMatrixFrame() {
      if (raf || !width || !height) return;
      if (!isMatrixActive() && !dirty) return;
      raf = requestAnimationFrame(matrixTick);
    }

    function syncInputsAndReadout(activePresetOverride) {
      for (const key of ["a", "b", "c", "d"]) {
        if (inputs[key]) inputs[key].value = matrix[key].toFixed(2);
        if (outputs[key]) outputs[key].textContent = matrix[key].toFixed(2);
      }

      const { a, b, c, d } = matrix;
      const det = a * d - b * c;
      const trace = a + d;
      const disc = trace * trace - 4 * det;
      const values = [a, b, c, d];
      readout.matrix.forEach((node, i) => { if (node) node.textContent = values[i].toFixed(2); });
      if (readout.det) readout.det.textContent = det.toFixed(3);
      if (readout.trace) readout.trace.textContent = trace.toFixed(3);
      if (readout.area) {
        if (Math.abs(det) < 0.005) readout.area.textContent = "area → 0 · collapsed";
        else if (det < 0) readout.area.textContent = `area ×${Math.abs(det).toFixed(3)} · flipped`;
        else readout.area.textContent = `area ×${det.toFixed(3)}`;
      }

      const clamp2 = (v) => Math.max(-2, Math.min(2, v));
      const placeEigen = (pt, re, im) => {
        if (!pt) return;
        pt.style.setProperty("--px", `${50 + (clamp2(re) / 2) * 40}%`);
        pt.style.setProperty("--py", `${50 - (clamp2(im) / 2) * 40}%`);
      };

      if (disc >= -0.0001) {
        const root = Math.sqrt(Math.max(0, disc));
        const l1 = (trace + root) / 2;
        const l2 = (trace - root) / 2;
        if (readout.eigen) readout.eigen.textContent = `${l1.toFixed(2)}, ${l2.toFixed(2)}`;
        if (readout.kind) readout.kind.textContent = root < 0.02 ? "real, repeated" : "real, distinct";
        placeEigen(readout.eigenA, l1, 0);
        placeEigen(readout.eigenB, l2, 0);
      } else {
        const real = trace / 2;
        const imag = Math.sqrt(-disc) / 2;
        if (readout.eigen) readout.eigen.textContent = `${real.toFixed(2)} ± ${imag.toFixed(2)}i`;
        if (readout.kind) readout.kind.textContent = "complex conjugate pair";
        placeEigen(readout.eigenA, real, imag);
        placeEigen(readout.eigenB, real, -imag);
      }

      let activePreset = activePresetOverride;
      if (activePreset === undefined) {
        activePreset = morph ? morph.preset : null;
        if (!activePreset) {
          for (const [name, value] of Object.entries(presets)) {
            if (["a", "b", "c", "d"].every((k) => Math.abs(matrix[k] - value[k]) < 0.012)) {
              activePreset = name;
              break;
            }
          }
        }
      }
      presetButtons.forEach((button) => button.classList.toggle("is-active", button.dataset.preset === activePreset));
    }

    function startMorph(next, presetName = null) {
      if (reducedMotion) {
        morph = null;
        Object.assign(matrix, next);
        syncInputsAndReadout(presetName);
        dirty = true;
        scheduleMatrixFrame();
        return;
      }
      morph = {
        from: { ...matrix },
        to: { ...next },
        start: performance.now(),
        duration: 540,
        preset: presetName,
      };
      dirty = true;
      scheduleMatrixFrame();
    }

    function project(x, y) { return { x: width / 2 + x * scale, y: height / 2 - y * scale }; }
    function unproject(x, y) { return { x: (x - width / 2) / scale, y: (height / 2 - y) / scale }; }
    function image(x, y) { return { x: matrix.a * x + matrix.b * y, y: matrix.c * x + matrix.d * y }; }

    function lineBetween(p1, p2) {
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
    }

    function drawArrow(tip, color, label) {
      const origin = project(0, 0);
      const head = project(tip.x, tip.y);
      const angle = Math.atan2(head.y - origin.y, head.x - origin.x);
      const headSize = Math.max(7, Math.min(14, Math.hypot(head.x - origin.x, head.y - origin.y) * 0.18));
      ctx.save();
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.22;
      ctx.lineWidth = 5;
      lineBetween(origin, head);
      ctx.globalAlpha = 1;
      ctx.lineWidth = 1.8;
      lineBetween(origin, head);
      ctx.beginPath();
      ctx.moveTo(head.x, head.y);
      ctx.lineTo(head.x - Math.cos(angle - 0.42) * headSize, head.y - Math.sin(angle - 0.42) * headSize);
      ctx.lineTo(head.x - Math.cos(angle + 0.42) * headSize, head.y - Math.sin(angle + 0.42) * headSize);
      ctx.closePath();
      ctx.fill();
      ctx.font = "500 11px 'IBM Plex Mono', monospace";
      ctx.fillText(label, head.x + Math.cos(angle) * 10 + 4, head.y + Math.sin(angle) * 10 + 4);
      ctx.restore();
    }

    function drawMatrix(now) {
      if (!width || !height) return;
      ctx.fillStyle = matBgGrad || "#050b14";
      ctx.fillRect(0, 0, width, height);

      // Reference grid
      const extent = 4.5;
      ctx.save();
      ctx.lineWidth = 1;
      for (let n = -4; n <= 4; n += 0.5) {
        if (Math.abs(n) < 0.001) continue;
        ctx.strokeStyle = Math.abs(n - Math.round(n)) < 0.001 ? "rgba(242,236,221,0.105)" : "rgba(242,236,221,0.045)";
        lineBetween(project(n, -extent), project(n, extent));
        lineBetween(project(-extent, n), project(extent, n));
      }
      ctx.strokeStyle = "rgba(242,236,221,0.28)";
      lineBetween(project(-extent, 0), project(extent, 0));
      lineBetween(project(0, -extent), project(0, extent));

      // Transformed grid
      for (let n = -4; n <= 4; n += 0.5) {
        const opacity = Math.abs(n - Math.round(n)) < 0.001 ? 0.19 : 0.075;
        ctx.strokeStyle = `rgba(242,198,109,${opacity})`;
        const v1 = image(n, -extent); const v2 = image(n, extent);
        const h1 = image(-extent, n); const h2 = image(extent, n);
        lineBetween(project(v1.x, v1.y), project(v2.x, v2.y));
        lineBetween(project(h1.x, h1.y), project(h2.x, h2.y));
      }

      // Eigenlines
      const { a, b, c, d } = matrix;
      const trace = a + d;
      const det = a * d - b * c;
      const disc = trace * trace - 4 * det;
      if (disc >= 0.001) {
        const root = Math.sqrt(disc);
        const eigenvalues = [(trace + root) / 2, (trace - root) / 2];
        ctx.setLineDash([2, 8]);
        eigenvalues.forEach((lambda, index) => {
          let vx = 1; let vy = 0;
          if (Math.abs(b) > 0.001) { vx = b; vy = lambda - a; }
          else if (Math.abs(c) > 0.001) { vx = lambda - d; vy = c; }
          const len = Math.hypot(vx, vy) || 1;
          vx /= len; vy /= len;
          ctx.strokeStyle = index === 0 ? "rgba(255,223,155,0.18)" : "rgba(124,230,212,0.15)";
          lineBetween(project(-vx * 5, -vy * 5), project(vx * 5, vy * 5));
        });
        ctx.setLineDash([]);
      }

      // Unit circle & gold image ellipse
      ctx.setLineDash([4, 7]);
      ctx.strokeStyle = "rgba(242,236,221,0.26)";
      ctx.beginPath();
      for (let i = 0; i <= 72; i++) {
        const ang = (i / 72) * Math.PI * 2;
        const pt = project(Math.cos(ang), Math.sin(ang));
        if (i === 0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.beginPath();
      for (let i = 0; i <= 96; i++) {
        const ang = (i / 96) * Math.PI * 2;
        const tr = image(Math.cos(ang), Math.sin(ang));
        const pt = project(tr.x, tr.y);
        if (i === 0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y);
      }
      ctx.closePath();
      ctx.fillStyle = "rgba(242,198,109,0.08)";
      ctx.fill();
      ctx.strokeStyle = "rgba(242,198,109,0.58)";
      ctx.lineWidth = 1.25;
      ctx.stroke();

      if (!reducedMotion) {
        const ang = (now * 0.00024) % (Math.PI * 2);
        const inp = { x: Math.cos(ang), y: Math.sin(ang) };
        const out = image(inp.x, inp.y);
        const p0 = project(inp.x, inp.y);
        const p1 = project(out.x, out.y);
        ctx.setLineDash([2, 5]);
        ctx.strokeStyle = "rgba(242,236,221,0.18)";
        lineBetween(p0, p1);
        ctx.setLineDash([]);
        ctx.fillStyle = "rgba(242,236,221,0.45)";
        ctx.beginPath();
        ctx.arc(p0.x, p0.y, 2.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(242,198,109,0.26)";
        ctx.beginPath();
        ctx.arc(p1.x, p1.y, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(242,198,109,0.95)";
        ctx.beginPath();
        ctx.arc(p1.x, p1.y, 3.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      drawArrow({ x: matrix.a, y: matrix.c }, "#7ce6d4", "e₁");
      drawArrow({ x: matrix.b, y: matrix.d }, "#ff826b", "e₂");
    }

    function matrixTick(now) {
      raf = 0;
      if (morph) {
        const progress = Math.min(1, (now - morph.start) / morph.duration);
        const eased = 1 - Math.pow(1 - progress, 3);
        for (const key of ["a", "b", "c", "d"]) {
          matrix[key] = morph.from[key] + (morph.to[key] - morph.from[key]) * eased;
        }
        const presetName = morph.preset;
        if (progress >= 1) {
          Object.assign(matrix, morph.to);
          morph = null;
        }
        syncInputsAndReadout(presetName);
        dirty = true;
      }

      const wantFrame = dirty || morph || dragKey || (!reducedMotion && isMatrixActive() && now - lastMatDrawTs >= 32);
      if (wantFrame) {
        lastMatDrawTs = now;
        drawMatrix(now);
        dirty = false;
      }

      if (morph || (!reducedMotion && isMatrixActive())) {
        raf = requestAnimationFrame(matrixTick);
      }
    }

    function resizeMatrix() {
      const rect = matrixCanvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      matrixCanvas.width = Math.round(width * dpr);
      matrixCanvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      matBgGrad = ctx.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, Math.max(width, height) * 0.65);
      matBgGrad.addColorStop(0, "rgba(13,26,38,0.92)");
      matBgGrad.addColorStop(1, "rgba(3,7,13,0.98)");
      scale = Math.min(width, height) / 8.8;
      dirty = true;
      scheduleMatrixFrame();
    }

    matrixCanvas.addEventListener("pointerdown", (event) => {
      morph = null;
      const rect = matrixCanvas.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      const e1 = project(matrix.a, matrix.c);
      const e2 = project(matrix.b, matrix.d);
      const d1 = Math.hypot(x - e1.x, y - e1.y);
      const d2 = Math.hypot(x - e2.x, y - e2.y);
      if (Math.min(d1, d2) > 28) return;
      dragKey = d1 <= d2 ? "e1" : "e2";
      matrixCanvas.classList.add("is-dragging");
      matrixCanvas.setPointerCapture(event.pointerId);
      event.preventDefault();
    });

    matrixCanvas.addEventListener("pointermove", (event) => {
      if (!dragKey) return;
      const rect = matrixCanvas.getBoundingClientRect();
      const math = unproject(event.clientX - rect.left, event.clientY - rect.top);
      const x = Math.max(-2, Math.min(2, math.x));
      const y = Math.max(-2, Math.min(2, math.y));
      if (dragKey === "e1") { matrix.a = x; matrix.c = y; }
      else { matrix.b = x; matrix.d = y; }
      syncInputsAndReadout(null);
      dirty = true;
      scheduleMatrixFrame();
    });

    function endDrag(event) {
      if (!dragKey) return;
      dragKey = null;
      matrixCanvas.classList.remove("is-dragging");
      if (matrixCanvas.hasPointerCapture(event.pointerId)) matrixCanvas.releasePointerCapture(event.pointerId);
    }
    matrixCanvas.addEventListener("pointerup", endDrag);
    matrixCanvas.addEventListener("pointercancel", endDrag);

    for (const key of ["a", "b", "c", "d"]) {
      inputs[key]?.addEventListener("input", () => {
        morph = null;
        matrix[key] = Number(inputs[key].value);
        syncInputsAndReadout(null);
        dirty = true;
        scheduleMatrixFrame();
      });
    }

    presetButtons.forEach((button) => {
      button.addEventListener("click", () => {
        const name = button.dataset.preset;
        if (name === "random") {
          const sample = () => Number((Math.random() * 3.2 - 1.6).toFixed(2));
          startMorph({ a: sample(), b: sample(), c: sample(), d: sample() }, "random");
          return;
        }
        const preset = presets[name];
        if (preset) startMorph(preset, name);
      });
    });

    tabListeners.push((tab) => {
      if (tab === "matrix") {
        requestAnimationFrame(() => {
          resizeMatrix();
          scheduleMatrixFrame();
        });
      } else if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    });

    new ResizeObserver(resizeMatrix).observe(matrixCanvas);
    new IntersectionObserver((entries) => {
      inView = entries.some((entry) => entry.isIntersecting);
      if (isMatrixActive()) scheduleMatrixFrame();
      else if (raf) { cancelAnimationFrame(raf); raf = 0; }
    }, { threshold: 0.22 }).observe(matrixCanvas);

    document.addEventListener("visibilitychange", () => {
      if (document.hidden && raf) { cancelAnimationFrame(raf); raf = 0; }
      else if (isMatrixActive()) scheduleMatrixFrame();
    });

    syncInputsAndReadout("identity");
    resizeMatrix();
  }

  /* -----------------------------------------------------------------------
     5. Dyson Arena Mini-Game (Auto-pauses when tab hidden or out of view)
     ----------------------------------------------------------------------- */
  const gameCanvas = document.getElementById("dyson-game");
  if (gameCanvas) {
    const gctx = gameCanvas.getContext("2d");
    const scoreEl = document.getElementById("game-score");
    const comboEl = document.getElementById("game-combo");
    const hullEl = document.getElementById("game-hull");
    const bestEl = document.getElementById("game-best");
    const overlay = document.getElementById("game-overlay");
    const overlayKicker = document.getElementById("game-overlay-kicker");
    const overlayTitle = document.getElementById("game-overlay-title");
    const overlayCopy = document.getElementById("game-overlay-copy");
    const startButton = document.getElementById("game-start");
    const resetButton = document.getElementById("game-reset");

    let gameWidth = 0;
    let gameHeight = 0;
    let center = { x: 0, y: 0 };
    let starRadius = 46;
    let orbitRadius = 140;
    let spawnRadius = 380;
    let collectorAngle = -Math.PI / 2;
    let running = false;
    let score = 0;
    let combo = 1;
    let hull = 3;
    let elapsed = 0;
    let spawnTimer = 0;
    let catchPulse = 0;
    let hurtPulse = 0;
    let pointerActive = false;
    let inView = false;
    let raf = 0;
    let lastTs = 0;
    const keys = { left: false, right: false };
    const fragments = [];
    let best = 0;

    try { best = Number(localStorage.getItem("dyson-arena-best") || 0) || 0; } catch {}
    const backgroundStars = Array.from({ length: 72 }, (_, i) => ({
      x: ((i * 73.17) % 997) / 997,
      y: ((i * 41.73 + 19) % 991) / 991,
      r: 0.4 + ((i * 17) % 10) / 12,
      a: 0.08 + ((i * 23) % 30) / 100,
    }));

    function angularDistance(a, b) {
      let diff = Math.abs(a - b) % (Math.PI * 2);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      return diff;
    }
    function formatScore(v) { return String(Math.max(0, v)).padStart(3, "0"); }
    function comboMultiplier() { return 1 + Math.floor(combo / 5) * 0.5; }

    function updateGameHud() {
      if (scoreEl) scoreEl.textContent = formatScore(score);
      if (comboEl) comboEl.textContent = `×${comboMultiplier().toFixed(1)}`;
      if (hullEl) {
        hullEl.textContent = `${"● ".repeat(hull)}${"○ ".repeat(3 - hull)}`.trim();
        hullEl.setAttribute("aria-label", `${hull} hull points remaining`);
      }
      if (bestEl) bestEl.textContent = formatScore(best);
    }

    function showOverlay(kicker, title, copy, buttonLabel) {
      if (overlayKicker) overlayKicker.textContent = kicker;
      if (overlayTitle) overlayTitle.textContent = title;
      if (overlayCopy) overlayCopy.textContent = copy;
      if (startButton) startButton.innerHTML = `${buttonLabel} <span aria-hidden="true">↘</span>`;
      overlay?.classList.remove("is-hidden");
    }

    function resetGame() {
      running = false;
      fragments.length = 0;
      score = 0; combo = 1; hull = 3; elapsed = 0; spawnTimer = 0;
      catchPulse = 0; hurtPulse = 0; collectorAngle = -Math.PI / 2;
      updateGameHud();
      showOverlay(
        "ORBITAL ALIGNMENT / 01",
        "The star is exposed.",
        "Align the collector with each incoming shard as it crosses the ring. Build a combo, protect the core.",
        "Start run"
      );
      drawGame(performance.now());
    }

    function startGame() {
      running = true;
      fragments.length = 0;
      score = 0; combo = 1; hull = 3; elapsed = 0; spawnTimer = 0.45;
      catchPulse = 0; hurtPulse = 0; collectorAngle = -Math.PI / 2;
      gameCanvas.focus({ preventScroll: true });
      updateGameHud();
      overlay?.classList.add("is-hidden");
      lastTs = 0;
      ensureGameLoop();
    }

    function endGame() {
      running = false;
      if (score > best) {
        best = score;
        try { localStorage.setItem("dyson-arena-best", String(best)); } catch {}
      }
      updateGameHud();
      showOverlay(
        "RUN COMPLETE / CORE BREACHED",
        "The swarm held the line.",
        `Final score: ${score}. Best: ${best}.`,
        "Run it again"
      );
    }

    function spawnFragment() {
      fragments.push({
        angle: Math.random() * Math.PI * 2,
        radius: spawnRadius,
        speed: 148 + elapsed * 3.4 + (Math.random() * 34 - 12),
        size: 5.5 + Math.random() * 4,
        spin: Math.random() * 4 - 2,
        checked: false,
        dead: false,
      });
    }

    function updateGame(dt) {
      if (!running) {
        if (!pointerActive) collectorAngle += dt * 0.16;
        catchPulse *= Math.pow(0.04, dt);
        hurtPulse *= Math.pow(0.02, dt);
        return;
      }
      elapsed += dt;
      const keyDir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      if (keyDir) collectorAngle += keyDir * 2.8 * dt;

      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        spawnFragment();
        if (elapsed > 24 && Math.random() < 0.22) spawnFragment();
        spawnTimer = Math.max(0.46, 1.18 - elapsed * 0.018);
      }

      for (const f of fragments) {
        f.radius -= f.speed * dt;
        f.angle += f.spin * dt * 0.012;
        if (!f.checked && f.radius <= orbitRadius) {
          f.checked = true;
          if (angularDistance(f.angle, collectorAngle) <= 0.205) {
            f.dead = true;
            score += Math.round(10 * comboMultiplier());
            combo += 1;
            catchPulse = 1;
            updateGameHud();
          }
        }
        if (!f.dead && f.radius <= starRadius + f.size) {
          f.dead = true;
          hull = Math.max(0, hull - 1);
          combo = 1;
          hurtPulse = 1;
          updateGameHud();
          if (hull <= 0) endGame();
        }
      }
      for (let i = fragments.length - 1; i >= 0; i--) {
        if (fragments[i].dead || fragments[i].radius < -80) fragments.splice(i, 1);
      }
      catchPulse *= Math.pow(0.02, dt);
      hurtPulse *= Math.pow(0.015, dt);
    }

    function drawGame(time) {
      if (!gameWidth || !gameHeight) return;
      const bg = gctx.createRadialGradient(center.x, center.y, 0, center.x, center.y, Math.max(gameWidth, gameHeight) * 0.68);
      bg.addColorStop(0, "rgba(13,24,33,0.96)");
      bg.addColorStop(0.6, "rgba(5,10,18,0.98)");
      bg.addColorStop(1, "#03060b");
      gctx.fillStyle = bg;
      gctx.fillRect(0, 0, gameWidth, gameHeight);

      for (const s of backgroundStars) {
        gctx.fillStyle = `rgba(242,236,221,${s.a})`;
        gctx.beginPath();
        gctx.arc(s.x * gameWidth, s.y * gameHeight, s.r, 0, Math.PI * 2);
        gctx.fill();
      }

      // Orbit ring
      gctx.save();
      gctx.setLineDash([2, 11]);
      gctx.lineDashOffset = -time * 0.012;
      gctx.strokeStyle = "rgba(124,230,212,0.28)";
      gctx.lineWidth = 1;
      gctx.beginPath();
      gctx.arc(center.x, center.y, orbitRadius, 0, Math.PI * 2);
      gctx.stroke();
      gctx.setLineDash([]);
      gctx.restore();

      // Star
      const radius = starRadius * (1 + Math.sin(time * 0.0022) * 0.025 + catchPulse * 0.13);
      const halo = gctx.createRadialGradient(center.x, center.y, radius * 0.4, center.x, center.y, radius * 2.8);
      halo.addColorStop(0, "rgba(255,220,140,0.36)");
      halo.addColorStop(0.4, "rgba(242,198,109,0.12)");
      halo.addColorStop(1, "rgba(242,198,109,0)");
      gctx.fillStyle = halo;
      gctx.beginPath();
      gctx.arc(center.x, center.y, radius * 2.8, 0, Math.PI * 2);
      gctx.fill();

      const disk = gctx.createRadialGradient(center.x - radius * 0.24, center.y - radius * 0.27, radius * 0.08, center.x, center.y, radius);
      disk.addColorStop(0, "#fff8d7");
      disk.addColorStop(0.35, "#ffd987");
      disk.addColorStop(0.7, "#ef9d38");
      disk.addColorStop(1, "#a84b18");
      gctx.fillStyle = disk;
      gctx.beginPath();
      gctx.arc(center.x, center.y, radius, 0, Math.PI * 2);
      gctx.fill();

      // Shards
      for (const f of fragments) {
        const x = center.x + Math.cos(f.angle) * f.radius;
        const y = center.y + Math.sin(f.angle) * f.radius;
        gctx.save();
        gctx.translate(x, y);
        gctx.rotate(f.angle);
        gctx.fillStyle = "#ff9a7b";
        gctx.shadowColor = "rgba(255,100,70,0.9)";
        gctx.shadowBlur = 12;
        gctx.beginPath();
        gctx.moveTo(f.size * 1.5, 0);
        gctx.lineTo(0, f.size * 0.55);
        gctx.lineTo(-f.size, 0);
        gctx.lineTo(0, -f.size * 0.55);
        gctx.closePath();
        gctx.fill();
        gctx.restore();
      }

      // Collector
      const cx0 = center.x + Math.cos(collectorAngle) * orbitRadius;
      const cy0 = center.y + Math.sin(collectorAngle) * orbitRadius;
      const cSize = 12 * (1 + catchPulse * 0.35);
      gctx.save();
      gctx.translate(cx0, cy0);
      gctx.rotate(collectorAngle + Math.PI / 2);
      gctx.fillStyle = "rgba(124,230,212,0.18)";
      gctx.strokeStyle = "#7ce6d4";
      gctx.lineWidth = 1.6;
      gctx.shadowColor = "rgba(124,230,212,0.85)";
      gctx.shadowBlur = 14;
      gctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        if (i === 0) gctx.moveTo(Math.cos(a) * cSize, Math.sin(a) * cSize);
        else gctx.lineTo(Math.cos(a) * cSize, Math.sin(a) * cSize);
      }
      gctx.closePath();
      gctx.fill();
      gctx.stroke();
      gctx.restore();

      if (hurtPulse > 0.02) {
        gctx.fillStyle = `rgba(255,45,35,${hurtPulse * 0.16})`;
        gctx.fillRect(0, 0, gameWidth, gameHeight);
      }
    }

    function gameFrame(time) {
      if (currentLabTab !== "arena" || !inView || document.hidden) {
        raf = 0;
        return;
      }
      if (!lastTs) lastTs = time;
      const dt = Math.min(0.05, Math.max(0, (time - lastTs) / 1000));
      lastTs = time;
      updateGame(dt);
      drawGame(time);
      raf = requestAnimationFrame(gameFrame);
    }

    function ensureGameLoop() {
      if (currentLabTab !== "arena" || !inView || document.hidden || raf) return;
      lastTs = 0;
      raf = requestAnimationFrame(gameFrame);
    }

    function resizeGame() {
      const rect = gameCanvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      gameWidth = rect.width;
      gameHeight = rect.height;
      gameCanvas.width = Math.round(gameWidth * dpr);
      gameCanvas.height = Math.round(gameHeight * dpr);
      gctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      center = { x: gameWidth / 2, y: gameHeight / 2 };
      const minSide = Math.min(gameWidth, gameHeight);
      starRadius = Math.max(28, minSide * 0.105);
      orbitRadius = Math.max(88, minSide * 0.325);
      spawnRadius = Math.hypot(gameWidth, gameHeight) * 0.53;
      drawGame(performance.now());
    }

    function pointerAngle(event) {
      const rect = gameCanvas.getBoundingClientRect();
      return Math.atan2(event.clientY - rect.top - center.y, event.clientX - rect.left - center.x);
    }

    gameCanvas.addEventListener("pointermove", (e) => {
      pointerActive = true;
      if (running) collectorAngle = pointerAngle(e);
    }, { passive: true });
    gameCanvas.addEventListener("pointerleave", () => { pointerActive = false; });
    gameCanvas.addEventListener("pointerdown", (e) => {
      if (!running) return;
      pointerActive = true;
      collectorAngle = pointerAngle(e);
      gameCanvas.focus({ preventScroll: true });
    });
    gameCanvas.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") { keys.left = true; e.preventDefault(); }
      if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") { keys.right = true; e.preventDefault(); }
    });
    gameCanvas.addEventListener("keyup", (e) => {
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") keys.left = false;
      if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") keys.right = false;
    });
    gameCanvas.addEventListener("blur", () => { keys.left = false; keys.right = false; });

    startButton?.addEventListener("click", startGame);
    resetButton?.addEventListener("click", resetGame);

    tabListeners.push((tab) => {
      if (tab === "arena") {
        requestAnimationFrame(() => {
          resizeGame();
          ensureGameLoop();
        });
      } else if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    });

    new ResizeObserver(resizeGame).observe(gameCanvas);
    new IntersectionObserver((entries) => {
      inView = entries.some((e) => e.isIntersecting);
      if (inView && currentLabTab === "arena") ensureGameLoop();
      else if (raf) { cancelAnimationFrame(raf); raf = 0; }
    }, { threshold: 0.06 }).observe(gameCanvas);

    document.addEventListener("visibilitychange", () => {
      if (document.hidden && raf) { cancelAnimationFrame(raf); raf = 0; }
      else ensureGameLoop();
    });

    updateGameHud();
    resizeGame();
  }

  /* -----------------------------------------------------------------------
     6. Millennium Atlas (100% compatible with data/millennium-feed.json)
     ----------------------------------------------------------------------- */
  const problems = {
    pnp: {
      index: "01",
      title: "P vs NP",
      image: "media/atlas/pnp.webp",
      alt: "P versus NP glass-and-brass combinatorial network sculpture with luminous verified path",
      caption: "01 · P VS NP · COMBINATORIAL SEARCH VS. VERIFICATION",
      question: "Can every problem whose solution is easy to verify also be solved efficiently?",
      body: "Fast checking versus fast finding — the boundary under cryptography and optimization.",
      field: "Computation",
      state: "Unresolved",
      status: "Open · $1M prize",
      ai: "SAT solvers and proof assistants can search; a machine-checkable separation is still a proof.",
      link: "https://www.claymath.org/millennium/p-vs-np/",
    },
    riemann: {
      index: "02",
      title: "Riemann Hypothesis",
      image: "media/atlas/riemann.webp",
      alt: "Riemann zeta smoked-glass wave landscape bisected by a brass critical line with glowing harmonic zero nodes",
      caption: "02 · RIEMANN HYPOTHESIS · CRITICAL LINE Re(s) = 1/2",
      question: "Do all non-trivial zeros of the Riemann zeta function lie on the critical line Re(s) = 1/2?",
      body: "The zeros of zeta encode the primes. A proof would expose arithmetic's deepest structure.",
      field: "Number theory",
      state: "Unresolved",
      status: "Open · $1M prize",
      ai: "ML can scan zeros and propose patterns. It cannot prove an infinite asymptotic.",
      link: "https://www.claymath.org/millennium/riemann-hypothesis/",
    },
    yangmills: {
      index: "03",
      title: "Yang–Mills & Mass Gap",
      image: "media/atlas/yangmills.webp",
      alt: "Interlocking smoked-glass quantum gauge flux tubes and brass rings suspending a luminous core above a mass gap",
      caption: "03 · YANG–MILLS · QUANTUM GAUGE FIELD & MASS GAP",
      question: "Can a four-dimensional quantum Yang–Mills theory be constructed rigorously, and does it have a positive mass gap?",
      body: "The Standard Model needs a rigorous four-dimensional construction — and a reason mass has a gap.",
      field: "Mathematical physics",
      state: "Unresolved",
      status: "Open · $1M prize",
      ai: "Lattice QCD supplies strong numerical evidence. The prize demands a proof.",
      link: "https://www.claymath.org/millennium/yang-mills-the-maths-gap/",
    },
    navier: {
      index: "04",
      title: "Navier–Stokes",
      image: "media/atlas/navier.webp",
      alt: "Frozen translucent smoked-glass turbulent fluid vortex ribbons traced by golden streamlines",
      caption: "04 · NAVIER–STOKES · 3D TURBULENT VORTEX REGULARITY",
      question: "Do smooth solutions to the three-dimensional incompressible Navier–Stokes equations always exist, or can finite-time singularities form?",
      body: "Smooth 3D fluid flow: does it always exist, or can it blow up in finite time?",
      field: "Fluid dynamics",
      state: "Unresolved",
      status: "Open · $1M prize",
      ai: "Neural PDEs guide intuition. Global regularity still needs analysis, not extrapolation.",
      link: "https://www.claymath.org/millennium/navier-stokes-equation/",
    },
    hodge: {
      index: "05",
      title: "Hodge Conjecture",
      image: "media/atlas/hodge.webp",
      alt: "Museum-grade smoked-glass complex projective manifold ringed with brushed-brass algebraic geodesic cycles",
      caption: "05 · HODGE CONJECTURE · ALGEBRAIC CYCLES ON COMPLEX MANIFOLDS",
      question: "On a projective algebraic variety, is every rational cohomology class of type (p,p) a rational combination of algebraic cycles?",
      body: "When does a cohomology class that looks geometric actually come from subvarieties?",
      field: "Algebraic geometry",
      state: "Unresolved",
      status: "Open · $1M prize",
      ai: "Computational algebra can test examples. A general proof across all varieties is the hard part.",
      link: "https://www.claymath.org/millennium/hodge-conjecture/",
    },
    bsd: {
      index: "06",
      title: "Birch–Swinnerton-Dyer",
      image: "media/atlas/bsd.webp",
      alt: "Smoked-glass mathematical torus intersected by a brushed-brass elliptic curve studded with glowing rational lattice pearls",
      caption: "06 · BIRCH–SWINNERTON-DYER · ELLIPTIC CURVE RATIONAL RANK",
      question: "For an elliptic curve over the rationals, does the rank of its Mordell–Weil group equal the order of vanishing of its L-function at s = 1?",
      body: "Rational points on elliptic curves versus the vanishing order of their L-function.",
      field: "Arithmetic geometry",
      state: "Unresolved",
      status: "Open · $1M prize",
      ai: "Large-scale rank and L-value computation is central. ML prioritizes curves; it does not prove the identity.",
      link: "https://www.claymath.org/millennium/birch-and-swinnerton-dyer-conjecture/",
    },
    poincare: {
      index: "07",
      title: "Poincaré Conjecture",
      image: "media/atlas/poincare.webp",
      alt: "Translucent smoked-glass topological sphere with brass Ricci-flow rings contracting a glowing teal loop to a golden point",
      caption: "07 · POINCARÉ CONJECTURE · RICCI FLOW TO S³ (SOLVED)",
      question: "Is every simply connected closed three-manifold homeomorphic to the three-sphere?",
      body: "Every simply connected closed three-manifold is the three-sphere. Perelman proved it; Clay verified in 2010.",
      field: "Topology",
      state: "Solved · 2002–03",
      status: "Solved · verified 2010",
      ai: "A formalization benchmark. Proof assistants verify the argument; the insight was human-led.",
      link: "https://www.claymath.org/millennium/poincare-conjecture/",
    },
  };

  const atlasTabs = Array.from(document.querySelectorAll(".atlas-tab"));
  const atlasPanel = document.getElementById("atlas-panel");
  const atlasFields = {
    image: document.getElementById("detail-image"),
    caption: document.getElementById("detail-caption"),
    index: document.getElementById("detail-index"),
    status: document.getElementById("detail-status"),
    title: document.getElementById("detail-title"),
    question: document.getElementById("detail-question"),
    body: document.getElementById("detail-body"),
    field: document.getElementById("detail-field"),
    state: document.getElementById("detail-state"),
    ai: document.getElementById("detail-ai"),
    link: document.getElementById("detail-link"),
  };
  const feedElements = {
    root: document.getElementById("atlas-live"),
    status: document.getElementById("feed-status"),
    updated: document.getElementById("feed-updated"),
    wire: document.getElementById("openai-wire"),
    refresh: document.getElementById("feed-refresh"),
    problemRoot: document.getElementById("problem-feed"),
    problemMeta: document.getElementById("problem-feed-meta"),
    problemList: document.getElementById("problem-feed-list"),
    problemEmpty: document.getElementById("problem-feed-empty"),
  };
  const feedState = { payload: null, loading: false, error: null, requestId: 0, loadedAt: 0 };
  const sourceNames = { openai: "OpenAI", clay: "Clay", arxiv: "arXiv" };
  const shortDate = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });
  const syncDate = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });

  function feedDate(value) {
    if (!value) return null;
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  function createSourceBadge(source) {
    const badge = document.createElement("span");
    badge.className = `feed-source is-${source || "other"}`;
    badge.textContent = sourceNames[source] || source || "Source";
    return badge;
  }

  function setFeedBusy(busy) {
    feedElements.root?.setAttribute("aria-busy", String(busy));
    feedElements.problemRoot?.setAttribute("aria-busy", String(busy));
    if (feedElements.refresh) {
      feedElements.refresh.disabled = busy;
      feedElements.refresh.classList.toggle("is-loading", busy);
    }
  }

  function updateFeedStatus() {
    if (feedElements.status) {
      if (feedState.loading && !feedState.payload) feedElements.status.textContent = "Syncing official research…";
      else if (feedState.error && feedState.payload) feedElements.status.textContent = "Cached snapshot · sync retrying";
      else if (feedState.error) feedElements.status.textContent = "Wire offline · static view";
      else if (feedState.payload) feedElements.status.textContent = "Auto-refreshed every 6h";
      else feedElements.status.textContent = "Connecting to the research wire…";
    }
    if (feedElements.updated) {
      const synced = feedDate(feedState.payload?.generated_at);
      if (synced) {
        feedElements.updated.dateTime = synced.toISOString();
        feedElements.updated.textContent = `Synced ${syncDate.format(synced)}`;
      } else {
        feedElements.updated.removeAttribute("datetime");
        feedElements.updated.textContent = feedState.error ? "Awaiting next sync" : "Waiting for sync";
      }
    }
  }

  function renderOpenAIWire() {
    if (!feedElements.wire) return;
    feedElements.wire.replaceChildren();
    const items = Array.isArray(feedState.payload?.wire) ? feedState.payload.wire.slice(0, 3) : [];
    if (!items.length) {
      const placeholder = document.createElement("span");
      placeholder.className = "wire-placeholder";
      placeholder.textContent = feedState.loading
        ? "Loading official OpenAI research signals…"
        : "OpenAI wire unavailable. Static atlas remains online.";
      feedElements.wire.append(placeholder);
      return;
    }
    for (const item of items) {
      const link = document.createElement("a");
      link.className = "wire-item";
      link.href = item.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";

      const meta = document.createElement("span");
      meta.className = "wire-meta";
      meta.append(createSourceBadge(item.source));
      if (item.topic) {
        const topic = document.createElement("span");
        topic.className = "wire-topic";
        topic.textContent = item.topic;
        meta.append(topic);
      }
      const title = document.createElement("strong");
      title.textContent = item.title || "Untitled signal";
      const time = document.createElement("time");
      const parsed = feedDate(item.published);
      time.textContent = parsed ? shortDate.format(parsed) : "Undated";
      if (parsed) time.dateTime = parsed.toISOString();
      link.append(meta, title, time);
      feedElements.wire.append(link);
    }
  }

  function renderProblemFeed(key) {
    if (!feedElements.problemList || !feedElements.problemEmpty) return;
    feedElements.problemList.replaceChildren();
    const problem = feedState.payload?.problems?.[key];
    const items = Array.isArray(problem?.items) ? problem.items : [];
    if (!items.length) {
      feedElements.problemEmpty.hidden = false;
      feedElements.problemEmpty.textContent = feedState.loading
        ? "Connecting to the research wire…"
        : feedState.error
          ? "Feed unavailable right now. The Clay Institute brief remains authoritative."
          : "No exact OpenAI or arXiv match has landed for this problem yet.";
      if (feedElements.problemMeta) {
        feedElements.problemMeta.textContent = feedState.loading ? "Syncing…" : (feedState.error ? "Offline" : "No signal");
      }
      return;
    }
    for (const item of items) {
      const link = document.createElement("a");
      link.className = `feed-item is-${item.source || "other"}`;
      link.href = item.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      const copy = document.createElement("span");
      copy.className = "feed-item-copy";
      const title = document.createElement("strong");
      title.textContent = item.title || "Untitled signal";
      copy.append(title);
      if (item.summary) {
        const summary = document.createElement("small");
        summary.textContent = item.summary;
        copy.append(summary);
      }
      const time = document.createElement("time");
      const parsed = feedDate(item.published);
      time.textContent = parsed ? shortDate.format(parsed) : "—";
      if (parsed) time.dateTime = parsed.toISOString();
      link.append(createSourceBadge(item.source), copy, time);
      feedElements.problemList.append(link);
    }
    feedElements.problemEmpty.hidden = true;
    if (feedElements.problemMeta) {
      const counts = problem.source_counts || {};
      const labels = [];
      if (counts.openai) labels.push(`OpenAI ${counts.openai}`);
      if (counts.clay) labels.push(`Clay ${counts.clay}`);
      if (counts.arxiv) labels.push(`arXiv ${counts.arxiv}`);
      feedElements.problemMeta.textContent = labels.join(" · ") || "Synced";
    }
  }

  async function loadMillenniumFeed() {
    if (feedState.loading) return;
    feedState.loading = true;
    feedState.requestId += 1;
    const requestId = feedState.requestId;
    setFeedBusy(true);
    updateFeedStatus();
    const controller = "AbortController" in window ? new AbortController() : null;
    const timeout = controller ? window.setTimeout(() => controller.abort(), 9000) : 0;
    try {
      const response = await fetch(`data/millennium-feed.json?v=${Date.now()}`, {
        cache: "no-store",
        signal: controller?.signal,
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const payload = await response.json();
      if (!payload || !payload.problems || !Array.isArray(payload.wire)) throw new Error("schema mismatch");
      if (requestId !== feedState.requestId) return;
      feedState.payload = payload;
      feedState.error = null;
      feedState.loadedAt = Date.now();
    } catch (error) {
      if (requestId !== feedState.requestId) return;
      feedState.error = error;
    } finally {
      if (timeout) window.clearTimeout(timeout);
      if (requestId === feedState.requestId) {
        feedState.loading = false;
        setFeedBusy(false);
        updateFeedStatus();
        renderOpenAIWire();
        renderProblemFeed(atlasPanel?.dataset.problem || "pnp");
      }
    }
  }

  const preloadedAtlasImgs = new Map();
  let atlasPreloadTriggered = false;
  function preloadAtlasSculptures() {
    if (atlasPreloadTriggered) return;
    atlasPreloadTriggered = true;
    for (const key of Object.keys(problems)) {
      const src = problems[key].image;
      if (!src || preloadedAtlasImgs.has(src)) continue;
      const im = new Image();
      im.decoding = "async";
      im.src = src;
      preloadedAtlasImgs.set(src, im);
      if (typeof im.decode === "function") im.decode().catch(() => {});
    }
  }
  if (atlasPanel && "IntersectionObserver" in window) {
    const atlasIo = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        atlasIo.disconnect();
        preloadAtlasSculptures();
      }
    }, { rootMargin: "420px 0px", threshold: 0.01 });
    atlasIo.observe(atlasPanel);
  }

  function selectProblem(key, focusTab = false) {
    const problem = problems[key];
    const tab = atlasTabs.find((item) => item.dataset.problem === key);
    if (!problem || !tab || !atlasPanel) return;
    preloadAtlasSculptures();
    atlasTabs.forEach((item) => {
      const selected = item === tab;
      item.classList.toggle("is-active", selected);
      item.setAttribute("aria-selected", String(selected));
      item.tabIndex = selected ? 0 : -1;
    });
    atlasPanel.setAttribute("aria-labelledby", tab.id);
    atlasPanel.dataset.problem = key;
    atlasPanel.classList.toggle("is-solved", key === "poincare");
    if (atlasFields.image && problem.image) {
      const cached = preloadedAtlasImgs.get(problem.image);
      const ready = Boolean(cached && cached.complete && cached.naturalWidth > 0);
      if (!ready) atlasFields.image.classList.add("is-swapping");
      atlasFields.image.src = problem.image;
      atlasFields.image.alt = problem.alt || problem.title;
      if (!ready) requestAnimationFrame(() => atlasFields.image?.classList.remove("is-swapping"));
    }
    if (atlasFields.caption && problem.caption) atlasFields.caption.textContent = problem.caption;
    if (atlasFields.index) atlasFields.index.textContent = `Problem ${problem.index} / 07`;
    if (atlasFields.status) atlasFields.status.textContent = problem.status;
    if (atlasFields.title) atlasFields.title.textContent = problem.title;
    if (atlasFields.question) atlasFields.question.textContent = problem.question;
    if (atlasFields.body) atlasFields.body.textContent = problem.body;
    if (atlasFields.field) atlasFields.field.textContent = problem.field;
    if (atlasFields.state) atlasFields.state.textContent = problem.state;
    if (atlasFields.ai) atlasFields.ai.textContent = problem.ai;
    if (atlasFields.link) atlasFields.link.href = problem.link;
    renderProblemFeed(key);
    if (focusTab) tab.focus();
  }

  atlasTabs.forEach((tab, index) => {
    tab.addEventListener("click", () => selectProblem(tab.dataset.problem));
    tab.addEventListener("keydown", (event) => {
      let next = null;
      if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (index + 1) % atlasTabs.length;
      if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = (index - 1 + atlasTabs.length) % atlasTabs.length;
      if (event.key === "Home") next = 0;
      if (event.key === "End") next = atlasTabs.length - 1;
      if (next === null) return;
      event.preventDefault();
      selectProblem(atlasTabs[next].dataset.problem, true);
    });
  });

  feedElements.refresh?.addEventListener("click", () => loadMillenniumFeed());
  updateFeedStatus();
  renderOpenAIWire();
  renderProblemFeed("pnp");
  loadMillenniumFeed();
  window.setInterval(() => {
    if (!document.hidden) loadMillenniumFeed();
  }, 6 * 60 * 60 * 1000);
})();
