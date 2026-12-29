/* Extra Interactive Simulations for Systems & Math Lab:
   Tab 05: 3D BEV & Sparse 4D Perception Visualizer (Highway Sparse 4D + Parking AVM/IPM filter)
   Tab 06: 3D Dynamical Systems & Statistics Sandbox (Lorenz Chaos, 3-Body Figure-8, Gaussian PCA)
   Both gate their rAF loops strictly on active lab tab + IntersectionObserver + visibilitychange. */
(() => {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let activeLabTab = window.AILab ? window.AILab.activeTab() : "latency";
  const listeners = [];

  window.addEventListener("lab:tabchange", (e) => {
    activeLabTab = e.detail?.tab || "latency";
    for (const fn of listeners) fn(activeLabTab);
  });

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  /* =======================================================================
     TAB 05: 3D BEV & SPARSE 4D PERCEPTION SIMULATOR
     Drag to orbit 3D view; switch Highway Sparse 4D vs Parking AVM/IPM,
     and toggle Geometric Stitching Filter (-95% freespace errors).
     ======================================================================= */
  const bevCanvas = document.getElementById("bev-canvas");
  if (bevCanvas) {
    const ctx = bevCanvas.getContext("2d");
    const sceneBtns = Array.from(document.querySelectorAll("[data-bev-scene]"));
    const filterBtn = document.getElementById("bev-filter-toggle");
    const frustumBtn = document.getElementById("bev-frustum-toggle");
    const viewBtn = document.getElementById("bev-view-toggle");
    const mMode = document.getElementById("bev-m-mode");
    const mErr = document.getElementById("bev-m-err");
    const mAnchors = document.getElementById("bev-m-anchors");
    const mNote = document.getElementById("bev-note");

    let W = 600, H = 360, dpr = 1;
    let inView = false, raf = 0, lastTs = 0, simT = 0;
    let scene = "highway"; // "highway" | "parking"
    let geoFilter = true;
    let showFrustums = true;
    let topDown = false;

    let camYaw = -0.34;
    let camPitch = 0.62;
    let dragging = false, dragX = 0, dragY = 0;

    // 3D -> 2D projection around ego car at (0, 0, 0), +Z forward, +X right, +Y up
    function project(x, y, z) {
      const cy = Math.cos(camYaw), sy = Math.sin(camYaw);
      const x1 = x * cy - z * sy;
      const z1 = x * sy + z * cy;
      const cp = Math.cos(camPitch), sp = Math.sin(camPitch);
      const y2 = y * cp - z1 * sp;
      const z2 = y * sp + z1 * cp + 36;
      const f = Math.min(W, H) * 0.92;
      const scale = f / Math.max(6, z2);
      return {
        x: W * 0.5 + x1 * scale,
        y: H * 0.54 - y2 * scale,
        s: scale,
        z: z2,
      };
    }

    function line3(a, b, color, width = 1) {
      const pa = project(a[0], a[1], a[2]);
      const pb = project(b[0], b[1], b[2]);
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
      ctx.stroke();
    }

    function poly3(pts, fill, stroke, lw = 1) {
      const proj = pts.map((p) => project(p[0], p[1], p[2]));
      ctx.beginPath();
      proj.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.closePath();
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
    }

    function drawBox3(cx, cz, sx, sy, sz, color, label) {
      const hx = sx * 0.5, hz = sz * 0.5;
      const b0 = [cx - hx, 0, cz - hz], b1 = [cx + hx, 0, cz - hz];
      const b2 = [cx + hx, 0, cz + hz], b3 = [cx - hx, 0, cz + hz];
      const t0 = [cx - hx, sy, cz - hz], t1 = [cx + hx, sy, cz - hz];
      const t2 = [cx + hx, sy, cz + hz], t3 = [cx - hx, sy, cz + hz];
      poly3([b0, b1, b2, b3], `${color}22`, color, 1.2);
      poly3([t0, t1, t2, t3], `${color}16`, color, 1.3);
      line3(b0, t0, color, 1.1);
      line3(b1, t1, color, 1.1);
      line3(b2, t2, color, 1.1);
      line3(b3, t3, color, 1.1);
      if (label) {
        const pt = project(cx, sy + 0.7, cz);
        ctx.fillStyle = color;
        ctx.font = "500 10px ui-monospace, monospace";
        ctx.textAlign = "center";
        ctx.fillText(label, pt.x, pt.y);
      }
    }

    function draw7CameraFrustums() {
      const angles = [0, 0.58, -0.58, 1.35, -1.35, 2.55, -2.55];
      const ranges = [22, 16, 16, 11, 11, 13, 13];
      angles.forEach((ang, i) => {
        const r = ranges[i];
        const spread = i === 0 ? 0.24 : 0.34;
        const p0 = [0, 1.2, 0.4];
        const p1 = [Math.sin(ang - spread) * r, 0.05, Math.cos(ang - spread) * r];
        const p2 = [Math.sin(ang + spread) * r, 0.05, Math.cos(ang + spread) * r];
        poly3([p0, p1, p2], i === 0 ? "rgba(124,230,212,0.09)" : "rgba(141,185,232,0.055)", "rgba(124,230,212,0.22)", 0.8);
      });
    }

    function drawHighwayScene() {
      // Polar BEV distance rings around ego
      for (const rad of [8, 16, 24]) {
        ctx.beginPath();
        for (let k = 0; k <= 40; k++) {
          const a = (k / 40) * Math.PI * 2;
          const p = project(Math.cos(a) * rad, 0, Math.sin(a) * rad);
          if (k === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        }
        ctx.strokeStyle = "rgba(141, 185, 232, 0.14)";
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // Ground grid scrolling smoothly at highway speed
      const zOff = (simT * 9.5) % 4;
      for (let gx = -16; gx <= 16; gx += 4) {
        line3([gx, 0, -18], [gx, 0, 28], "rgba(196,214,242,0.07)", 1);
      }
      for (let gz = -16; gz <= 28; gz += 4) {
        line3([-16, 0, gz - zOff], [16, 0, gz - zOff], "rgba(196,214,242,0.07)", 1);
      }

      // 4D Sparse Lane Curves with temporal anchor points
      const lanes = [-5.4, -1.8, 1.8, 5.4];
      lanes.forEach((lx, li) => {
        const isEgo = li === 1 || li === 2;
        ctx.beginPath();
        for (let s = 0; s <= 24; s++) {
          const z = -10 + s * 1.6;
          const curve = 0.011 * z * z * Math.sin(simT * 0.35);
          const p = project(lx + curve, 0.06, z);
          if (s === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        }
        ctx.strokeStyle = isEgo ? "#7ce6d4" : "rgba(240,193,75,0.65)";
        ctx.lineWidth = isEgo ? 2.1 : 1.3;
        ctx.stroke();

        // Sparse 4D temporal query nodes along ego lane boundaries
        if (isEgo) {
          for (let s = 2; s <= 22; s += 4) {
            const z = -6 + ((s * 1.6 - (simT * 6.5) % 6.4 + 32) % 32);
            const curve = 0.011 * z * z * Math.sin(simT * 0.35);
            const p = project(lx + curve, 0.14, z);
            ctx.fillStyle = "#f0c14b";
            ctx.beginPath();
            ctx.arc(p.x, p.y, 2.8, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      });

      if (showFrustums) draw7CameraFrustums();

      // Ego vehicle (DD3D / Sparse 4D)
      drawBox3(0, 0, 2.1, 1.45, 4.6, "#7ce6d4", "EGO");

      // Detected 3D target vehicles (Anchor3D bounding boxes)
      const vehicles = [
        { lane: 0, z: 14 + Math.sin(simT * 0.7) * 3.5, sx: 2.0, sy: 1.5, sz: 4.5, tag: "SEDAN 14m" },
        { lane: -3.6, z: ((simT * 4.2 + 6) % 34) - 10, sx: 2.1, sy: 1.7, sz: 4.9, tag: "SUV" },
        { lane: 3.6, z: ((22 - simT * 3.0) % 34 + 34) % 34 - 10, sx: 2.4, sy: 2.6, sz: 7.2, tag: "TRUCK" },
      ];
      for (const v of vehicles) {
        const curve = 0.011 * v.z * v.z * Math.sin(simT * 0.35);
        drawBox3(v.lane + curve, v.z, v.sx, v.sy, v.sz, "#f0c14b", v.tag);
      }
    }

    function drawParkingScene() {
      // Underground parking bay grid
      for (let gx = -14; gx <= 14; gx += 3.5) {
        line3([gx, 0, -14], [gx, 0, 14], "rgba(196,214,242,0.08)", 1);
      }
      for (let gz = -14; gz <= 14; gz += 3.5) {
        line3([-14, 0, gz], [14, 0, gz], "rgba(196,214,242,0.08)", 1);
      }

      // Parking slots left & right
      for (let slot = -2; slot <= 2; slot++) {
        const z0 = slot * 3.4 - 1.5;
        const z1 = slot * 3.4 + 1.5;
        const isTarget = slot === 0;
        const stroke = isTarget ? "#7ce6d4" : "rgba(240,193,75,0.45)";
        const fill = isTarget ? "rgba(124,230,212,0.12)" : null;
        poly3([[4.2, 0.04, z0], [9.8, 0.04, z0], [9.8, 0.04, z1], [4.2, 0.04, z1]], fill, stroke, isTarget ? 2 : 1.1);
        poly3([[-9.8, 0.04, z0], [-4.2, 0.04, z0], [-4.2, 0.04, z1], [-9.8, 0.04, z1]], null, "rgba(240,193,75,0.35)", 1);
      }

      // Parked cars + structural concrete pillars
      drawBox3(7.0, -3.4, 4.4, 1.5, 2.0, "#8db9e8", "OCCUPIED");
      drawBox3(7.0, 3.4, 4.4, 1.5, 2.0, "#8db9e8", "OCCUPIED");
      drawBox3(-7.0, 0.0, 4.4, 1.5, 2.0, "#8db9e8", "");
      drawBox3(4.0, -5.6, 0.7, 2.8, 0.7, "#a7b3c9", "PILLAR");
      drawBox3(4.0, 5.6, 0.7, 2.8, 0.7, "#a7b3c9", "");

      // Drivable IPM freespace polygon
      if (geoFilter) {
        poly3([
          [-3.4, 0.06, -11], [3.4, 0.06, -11], [3.4, 0.06, -1.3],
          [9.4, 0.06, -1.3], [9.4, 0.06, 1.3], [3.4, 0.06, 1.3],
          [3.4, 0.06, 11], [-3.4, 0.06, 11],
        ], "rgba(124,230,212,0.12)", "#7ce6d4", 1.8);
      } else {
        // Unfiltered AVM seam artifacts: false phantom obstacles along camera stitch lines!
        poly3([
          [-3.4, 0.06, -11], [3.4, 0.06, -11], [3.4, 0.06, 11], [-3.4, 0.06, 11],
        ], "rgba(255,130,107,0.08)", "#ff826b", 1.4);
        const phantoms = [
          [2.4, 1.8], [3.1, -1.1], [5.8, 0.2], [-2.6, 2.4], [1.9, -3.2], [-1.8, -2.5], [4.5, 0.5],
        ];
        phantoms.forEach(([px, pz], idx) => {
          const jitter = Math.sin(simT * 5 + idx * 1.9) * 0.35;
          drawBox3(px + jitter, pz, 1.1, 0.85, 1.1, "#ff826b", idx === 2 ? "SEAM NOISE" : "");
        });
      }

      if (showFrustums) draw7CameraFrustums();
      drawBox3(0, -0.5 + Math.sin(simT * 0.6) * 0.8, 2.0, 1.45, 4.4, "#7ce6d4", "EGO · IPM");
    }

    function drawBev() {
      ctx.fillStyle = "#060913";
      ctx.fillRect(0, 0, W, H);
      if (scene === "highway") drawHighwayScene();
      else drawParkingScene();

      ctx.font = "500 10.5px ui-monospace, monospace";
      ctx.textAlign = "left";
      ctx.fillStyle = "rgba(238,242,250,0.72)";
      ctx.fillText(
        scene === "highway"
          ? "SPARSE 4D · 7×4K SURROUND · DRAG TO ORBIT"
          : `PARKING BEV3D + IPM · ${geoFilter ? "GEOMETRIC FILTER ON" : "RAW AVM STITCH"}`,
        12,
        20
      );
    }

    function syncBevCopy() {
      if (mMode) mMode.textContent = scene === "highway" ? "Sparse 4D · 18 ms" : "BEV3D + IPM";
      if (mErr) {
        mErr.textContent = scene === "highway" ? "~0.3% drift" : (geoFilter ? "−95% errors" : "Seam artifacts");
      }
      if (mAnchors) mAnchors.textContent = showFrustums ? "7×4K Active" : "BEV Only";
      if (mNote) {
        mNote.textContent = scene === "highway"
          ? "Sparse 4D temporal queries project directly into multi-camera features without building a dense 3D voxel grid."
          : geoFilter
            ? "Geometric consistency checks reject false-positive AVM seam artifacts at camera overlap boundaries (>95% error reduction)."
            : "Raw AVM stitching produces phantom obstacles along fisheye seam boundaries; toggle Geometric Filter to compare.";
      }
      if (filterBtn) {
        filterBtn.hidden = scene !== "parking";
        filterBtn.textContent = geoFilter ? "Geometric Filter: ON" : "Geometric Filter: OFF";
        filterBtn.classList.toggle("is-active", geoFilter);
      }
      if (frustumBtn) frustumBtn.classList.toggle("is-active", showFrustums);
      if (viewBtn) viewBtn.textContent = topDown ? "View: Top-Down BEV" : "View: 3D Orbit";
    }

    function resizeBev() {
      const r = bevCanvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = Math.max(1, r.width);
      H = Math.max(1, r.height);
      bevCanvas.width = Math.round(W * dpr);
      bevCanvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawBev();
    }

    function bevFrame(ts) {
      if (activeLabTab !== "bev" || !inView || document.hidden) { raf = 0; return; }
      if (!lastTs) lastTs = ts;
      const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
      lastTs = ts;
      if (!reducedMotion) simT += dt;
      drawBev();
      raf = requestAnimationFrame(bevFrame);
    }

    function ensureBevLoop() {
      if (activeLabTab !== "bev" || !inView || document.hidden || raf) return;
      lastTs = 0;
      raf = requestAnimationFrame(bevFrame);
    }

    sceneBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        scene = btn.dataset.bevScene || "highway";
        sceneBtns.forEach((b) => b.classList.toggle("is-active", b === btn));
        syncBevCopy();
        drawBev();
      });
    });

    filterBtn?.addEventListener("click", () => {
      geoFilter = !geoFilter;
      syncBevCopy();
      drawBev();
    });

    frustumBtn?.addEventListener("click", () => {
      showFrustums = !showFrustums;
      syncBevCopy();
      drawBev();
    });

    viewBtn?.addEventListener("click", () => {
      topDown = !topDown;
      camPitch = topDown ? 1.48 : 0.62;
      camYaw = topDown ? 0.0 : -0.34;
      syncBevCopy();
      drawBev();
    });

    bevCanvas.addEventListener("pointerdown", (e) => {
      dragging = true; dragX = e.clientX; dragY = e.clientY;
      bevCanvas.setPointerCapture?.(e.pointerId);
    });
    bevCanvas.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      camYaw += (e.clientX - dragX) * 0.008;
      camPitch = clamp(camPitch + (e.clientY - dragY) * 0.008, 0.22, 1.52);
      dragX = e.clientX; dragY = e.clientY;
      topDown = camPitch > 1.38;
      drawBev();
    });
    bevCanvas.addEventListener("pointerup", () => { dragging = false; });

    listeners.push((tab) => {
      if (tab === "bev") requestAnimationFrame(() => { resizeBev(); ensureBevLoop(); });
      else if (raf) { cancelAnimationFrame(raf); raf = 0; }
    });
    new ResizeObserver(resizeBev).observe(bevCanvas);
    new IntersectionObserver((entries) => {
      inView = entries.some((e) => e.isIntersecting);
      if (inView && activeLabTab === "bev") ensureBevLoop();
      else if (raf) { cancelAnimationFrame(raf); raf = 0; }
    }, { threshold: 0.22 }).observe(bevCanvas);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && raf) { cancelAnimationFrame(raf); raf = 0; }
      else ensureBevLoop();
    });

    syncBevCopy();
    resizeBev();
  }

  /* =======================================================================
     TAB 06: 3D CHAOS, N-BODY ORBITS & STATISTICS LAB
     Switch between Lorenz Strange Attractor (twin diverging trajectories),
     3-Body Figure-8 Choreography, and Bivariate Gaussian PCA Ellipsoids.
     ======================================================================= */
  const chaosCanvas = document.getElementById("chaos-canvas");
  if (chaosCanvas) {
    const ctx = chaosCanvas.getContext("2d");
    const modeBtns = Array.from(document.querySelectorAll("[data-chaos-mode]"));
    const paramSlider = document.getElementById("chaos-param");
    const paramLabel = document.getElementById("chaos-param-label");
    const paramOut = document.getElementById("chaos-param-out");
    const resetBtn = document.getElementById("chaos-reset");
    const perturbBtn = document.getElementById("chaos-perturb");
    const statA = document.getElementById("chaos-stat-a");
    const statB = document.getElementById("chaos-stat-b");
    const noteEl = document.getElementById("chaos-note");

    let W = 600, H = 360, dpr = 1;
    let inView = false, raf = 0, lastTs = 0;
    let mode = "lorenz"; // "lorenz" | "threebody" | "gaussian"
    let rotY = -0.68, rotX = 0.14;
    let dragging = false, dragX = 0, dragY = 0;

    // 1. Lorenz twin state (separated by epsilon = 1e-4!)
    let rho = 28.0;
    const sigma = 10.0, beta = 8.0 / 3.0;
    let lorA = [1.0, 1.0, 1.0], lorB = [1.0001, 1.0, 1.0];
    let trailA = [], trailB = [];
    let defaultLorenzSnap = null;
    let lastChaosStatTs = 0;
    let lastStatAText = "", lastStatBText = "";

    function writeChaosStats(aTxt, bTxt, force = false) {
      const now = performance.now();
      if (!force && now - lastChaosStatTs < 100) return;
      lastChaosStatTs = now;
      if (statA && aTxt !== lastStatAText) { lastStatAText = aTxt; statA.textContent = aTxt; }
      if (statB && bTxt !== lastStatBText) { lastStatBText = bTxt; statB.textContent = bTxt; }
    }

    // 2. 3-Body Figure-8 initial conditions (Chenciner & Montgomery 2000)
    let bodies = [];
    let bodyTrails = [[], [], []];

    // 3. Gaussian Monte Carlo sample (fixed seeded standard normals Z1, Z2)
    let corr = 0.72;
    const gaussZ = Array.from({ length: 360 }, (_, i) => {
      const u1 = Math.max(1e-6, ((Math.sin(i * 127.1 + 1.3) * 43758.5453) % 1 + 1) % 1);
      const u2 = ((Math.sin(i * 311.7 + 7.9) * 43758.5453) % 1 + 1) % 1;
      const r = Math.sqrt(-2 * Math.log(u1));
      return [r * Math.cos(2 * Math.PI * u2), r * Math.sin(2 * Math.PI * u2)];
    });

    function rk4LorStep(x, y, z, h, out) {
      const k1x = sigma * (y - x), k1y = x * (rho - z) - y, k1z = x * y - beta * z;
      const x2 = x + h * 0.5 * k1x, y2 = y + h * 0.5 * k1y, z2 = z + h * 0.5 * k1z;
      const k2x = sigma * (y2 - x2), k2y = x2 * (rho - z2) - y2, k2z = x2 * y2 - beta * z2;
      const x3 = x + h * 0.5 * k2x, y3 = y + h * 0.5 * k2y, z3 = z + h * 0.5 * k2z;
      const k3x = sigma * (y3 - x3), k3y = x3 * (rho - z3) - y3, k3z = x3 * y3 - beta * z3;
      const x4 = x + h * k3x, y4 = y + h * k3y, z4 = z + h * k3z;
      const k4x = sigma * (y4 - x4), k4y = x4 * (rho - z4) - y4, k4z = x4 * y4 - beta * z4;
      const s6 = h / 6;
      out[0] = x + s6 * (k1x + 2 * k2x + 2 * k3x + k4x);
      out[1] = y + s6 * (k1y + 2 * k2y + 2 * k3y + k4y);
      out[2] = z + s6 * (k1z + 2 * k2z + 2 * k3z + k4z);
    }

    function resetLorenz() {
      // Instant O(1) snapshot restore when at default rho=28 (zero sync compute on Reset click!)
      if (Math.abs(rho - 28.0) < 0.01 && defaultLorenzSnap) {
        lorA = defaultLorenzSnap.lorA.slice();
        lorB = defaultLorenzSnap.lorB.slice();
        trailA = defaultLorenzSnap.trailA.slice();
        trailB = defaultLorenzSnap.trailB.slice();
        return;
      }
      lorA = [1.0, 1.0, 20.0];
      lorB = [1.0001, 1.0, 20.0];
      trailA = [];
      trailB = [];
      // Zero-allocation scalar warm-up (1750 steps, keep final 750 points for vivid twin wings)
      let ax = 1.0, ay = 1.0, az = 20.0;
      let bx = 1.0001, by = 1.0, bz = 20.0;
      const tmp = [0, 0, 0];
      for (let i = 0; i < 1750; i++) {
        rk4LorStep(ax, ay, az, 0.0072, tmp); ax = tmp[0]; ay = tmp[1]; az = tmp[2];
        rk4LorStep(bx, by, bz, 0.0072, tmp); bx = tmp[0]; by = tmp[1]; bz = tmp[2];
        if (i >= 1000) {
          trailA.push([ax, ay, az]);
          trailB.push([bx, by, bz]);
        }
      }
      lorA = [ax, ay, az];
      lorB = [bx, by, bz];
      if (Math.abs(rho - 28.0) < 0.01 && !defaultLorenzSnap) {
        defaultLorenzSnap = { lorA: lorA.slice(), lorB: lorB.slice(), trailA: trailA.slice(), trailB: trailB.slice() };
      }
    }

    function stepLorenz(h) {
      const nextA = [0, 0, 0];
      const nextB = [0, 0, 0];
      rk4LorStep(lorA[0], lorA[1], lorA[2], h, nextA);
      rk4LorStep(lorB[0], lorB[1], lorB[2], h, nextB);
      lorA = nextA;
      lorB = nextB;
      trailA.push(lorA);
      trailB.push(lorB);
      if (trailA.length > 750) { trailA.shift(); trailB.shift(); }
    }

    function resetThreeBody(perturb = 0) {
      const vx3 = -0.93240737, vy3 = -0.86473146;
      bodies = [
        { x: 0.97000436, y: -0.24308753, vx: -vx3 * 0.5 + perturb, vy: -vy3 * 0.5, col: "#7ce6d4" },
        { x: -0.97000436, y: 0.24308753, vx: -vx3 * 0.5, vy: -vy3 * 0.5, col: "#f0c14b" },
        { x: 0, y: 0, vx: vx3, vy: vy3, col: "#ff826b" },
      ];
      bodyTrails = [[], [], []];
      for (let i = 0; i < 40; i++) stepThreeBody(0.01);
    }

    function stepThreeBody(h) {
      const acc = bodies.map(() => ({ ax: 0, ay: 0 }));
      for (let i = 0; i < 3; i++) {
        for (let j = i + 1; j < 3; j++) {
          const dx = bodies[j].x - bodies[i].x;
          const dy = bodies[j].y - bodies[i].y;
          const d2 = dx * dx + dy * dy + 0.004;
          const inv = 1 / (d2 * Math.sqrt(d2));
          acc[i].ax += dx * inv; acc[i].ay += dy * inv;
          acc[j].ax -= dx * inv; acc[j].ay -= dy * inv;
        }
      }
      for (let i = 0; i < 3; i++) {
        bodies[i].vx += acc[i].ax * h;
        bodies[i].vy += acc[i].ay * h;
        bodies[i].x += bodies[i].vx * h;
        bodies[i].y += bodies[i].vy * h;
        bodyTrails[i].push([bodies[i].x, bodies[i].y]);
        if (bodyTrails[i].length > 260) bodyTrails[i].shift();
      }
    }

    function project3(x, y, z) {
      const cy = Math.cos(rotY), sy = Math.sin(rotY);
      const x1 = x * cy - z * sy;
      const z1 = x * sy + z * cy;
      const cx = Math.cos(rotX), sx = Math.sin(rotX);
      const y2 = y * cx - z1 * sx;
      const z2 = y * sx + z1 * cx;
      const scale = Math.min(W, H) * 0.0215;
      return { x: W * 0.5 + x1 * scale, y: H * 0.53 - y2 * scale, z: z2 };
    }

    function drawChaos() {
      ctx.fillStyle = "#060913";
      ctx.fillRect(0, 0, W, H);

      if (mode === "lorenz") {
        const drawTrail = (tr, col) => {
          ctx.beginPath();
          tr.forEach((pt, idx) => {
            const p = project3(pt[0], pt[2] - 25, pt[1]);
            if (idx === 0) ctx.moveTo(p.x, p.y);
            else ctx.lineTo(p.x, p.y);
          });
          ctx.strokeStyle = col;
          ctx.lineWidth = 1.4;
          ctx.stroke();
        };
        drawTrail(trailA, "rgba(124,230,212,0.85)");
        drawTrail(trailB, "rgba(240,193,75,0.78)");
        const headA = project3(lorA[0], lorA[2] - 25, lorA[1]);
        const headB = project3(lorB[0], lorB[2] - 25, lorB[1]);
        ctx.fillStyle = "#7ce6d4"; ctx.beginPath(); ctx.arc(headA.x, headA.y, 4, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#f0c14b"; ctx.beginPath(); ctx.arc(headB.x, headB.y, 4, 0, Math.PI * 2); ctx.fill();

        const sep = Math.hypot(lorA[0] - lorB[0], lorA[1] - lorB[1], lorA[2] - lorB[2]);
        writeChaosStats(`Δ = ${sep.toFixed(2)}`, `ρ = ${rho.toFixed(1)}`);
        ctx.fillStyle = "rgba(238,242,250,0.68)";
        ctx.font = "500 10.5px ui-monospace, monospace";
        ctx.fillText("LORENZ ATTRACTOR · ε₀ = 10⁻⁴ · DRAG TO ROTATE 3D", 12, 20);
      } else if (mode === "threebody") {
        const scale = Math.min(W, H) * 0.34;
        const cx = W * 0.5, cy = H * 0.52;
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          bodyTrails[i].forEach((pt, idx) => {
            const px = cx + pt[0] * scale, py = cy - pt[1] * scale;
            if (idx === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
          });
          ctx.strokeStyle = `${bodies[i].col}88`;
          ctx.lineWidth = 1.6;
          ctx.stroke();
          const bx = cx + bodies[i].x * scale, by = cy - bodies[i].y * scale;
          ctx.fillStyle = bodies[i].col;
          ctx.beginPath(); ctx.arc(bx, by, 6, 0, Math.PI * 2); ctx.fill();
        }
        const ke = 0.5 * bodies.reduce((s, b) => s + b.vx * b.vx + b.vy * b.vy, 0);
        writeChaosStats(`KE = ${ke.toFixed(2)}`, "G = 1, m = 1");
        ctx.fillStyle = "rgba(238,242,250,0.68)";
        ctx.font = "500 10.5px ui-monospace, monospace";
        ctx.fillText("3-BODY FIGURE-8 ORBIT · CLICK PERTURB TO BREAK SYMMETRY", 12, 20);
      } else {
        // Bivariate Gaussian + 1σ / 2σ / 3σ covariance ellipses + PCA eigenvectors
        const cx = W * 0.5, cy = H * 0.52, sc = Math.min(W, H) * 0.125;
        ctx.strokeStyle = "rgba(196,214,242,0.12)";
        ctx.beginPath();
        ctx.moveTo(20, cy); ctx.lineTo(W - 20, cy);
        ctx.moveTo(cx, 20); ctx.lineTo(cx, H - 20);
        ctx.stroke();

        const sy = Math.sqrt(Math.max(0.01, 1 - corr * corr));
        for (const [z1, z2] of gaussZ) {
          const x = z1;
          const y = corr * z1 + sy * z2;
          ctx.fillStyle = "rgba(124,230,212,0.52)";
          ctx.beginPath();
          ctx.arc(cx + x * sc, cy - y * sc, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
        // Eigenvalues of [[1, r], [r, 1]] are 1+r (along 45°) and 1-r (along -45°)
        const l1 = Math.max(0.02, 1 + corr);
        const l2 = Math.max(0.02, 1 - corr);
        const r1 = Math.sqrt(l1), r2 = Math.sqrt(l2);
        [1, 2, 3].forEach((k) => {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(-Math.PI / 4);
          ctx.strokeStyle = k === 2 ? "#f0c14b" : "rgba(240,193,75,0.38)";
          ctx.lineWidth = k === 2 ? 1.8 : 1;
          ctx.beginPath();
          ctx.ellipse(0, 0, r1 * k * sc, r2 * k * sc, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        });
        // Principal component arrows
        const p1 = Math.sqrt(l1) * 2.2 * sc * Math.SQRT1_2;
        const p2 = Math.sqrt(l2) * 2.2 * sc * Math.SQRT1_2;
        ctx.strokeStyle = "#7ce6d4"; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + p1, cy - p1); ctx.stroke();
        ctx.strokeStyle = "#ff826b"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx - p2, cy - p2); ctx.stroke();

        writeChaosStats(`λ₁=${l1.toFixed(2)}, λ₂=${l2.toFixed(2)}`, `PC1 Var: ${((l1 / 2) * 100).toFixed(0)}%`, true);
        ctx.fillStyle = "rgba(238,242,250,0.68)";
        ctx.font = "500 10.5px ui-monospace, monospace";
        ctx.fillText("BIVARIATE GAUSSIAN · 1σ/2σ/3σ COVARIANCE & PCA AXES", 12, 20);
      }
    }

    function syncChaosUi() {
      if (mode === "lorenz") {
        if (paramLabel) paramLabel.textContent = "Rayleigh Parameter ρ";
        if (paramSlider) { paramSlider.min = "14"; paramSlider.max = "36"; paramSlider.step = "0.5"; paramSlider.value = String(rho); }
        if (paramOut) paramOut.textContent = rho.toFixed(1);
        if (perturbBtn) perturbBtn.hidden = true;
        if (noteEl) noteEl.textContent = "Two identical Lorenz systems start Δ = 10⁻⁴ apart (cyan vs gold) — watch Lyapunov exponential divergence tear them onto opposite wings.";
      } else if (mode === "threebody") {
        if (paramLabel) paramLabel.textContent = "Time Step Speed";
        if (paramSlider) { paramSlider.min = "0.4"; paramSlider.max = "2.2"; paramSlider.step = "0.1"; paramSlider.value = "1.0"; }
        if (paramOut) paramOut.textContent = "1.0×";
        if (perturbBtn) perturbBtn.hidden = false;
        if (noteEl) noteEl.textContent = "Chenciner–Montgomery periodic 3-body figure-8 orbit. Click Perturb +4% to inject a tiny velocity kick and watch chaos take over.";
      } else {
        if (paramLabel) paramLabel.textContent = "Correlation ρ (X, Y)";
        if (paramSlider) { paramSlider.min = "-0.95"; paramSlider.max = "0.95"; paramSlider.step = "0.05"; paramSlider.value = String(corr); }
        if (paramOut) paramOut.textContent = corr.toFixed(2);
        if (perturbBtn) perturbBtn.hidden = true;
        if (noteEl) noteEl.textContent = "360 Monte Carlo draws from N(0, Σ) showing 1σ/2σ/3σ Mahalanobis ellipses and principal component eigenvectors (cyan PC1, coral PC2).";
      }
    }

    function resizeChaos() {
      const r = chaosCanvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = Math.max(1, r.width);
      H = Math.max(1, r.height);
      chaosCanvas.width = Math.round(W * dpr);
      chaosCanvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawChaos();
    }

    function chaosFrame(ts) {
      if (activeLabTab !== "chaos" || !inView || document.hidden || mode === "gaussian") { raf = 0; return; }
      if (!lastTs) lastTs = ts;
      const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
      lastTs = ts;
      if (!reducedMotion) {
        if (mode === "lorenz") {
          for (let i = 0; i < 3; i++) stepLorenz(0.0065);
          if (!dragging) rotY += dt * 0.22;
        } else if (mode === "threebody") {
          const speed = Number(paramSlider?.value || 1);
          for (let i = 0; i < 4; i++) stepThreeBody(0.007 * speed);
        }
      }
      drawChaos();
      raf = requestAnimationFrame(chaosFrame);
    }

    function ensureChaosLoop() {
      if (activeLabTab !== "chaos" || !inView || document.hidden || mode === "gaussian" || raf) return;
      lastTs = 0;
      raf = requestAnimationFrame(chaosFrame);
    }

    modeBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        mode = btn.dataset.chaosMode || "lorenz";
        modeBtns.forEach((b) => b.classList.toggle("is-active", b === btn));
        syncChaosUi();
        if (mode === "lorenz" && !trailA.length) resetLorenz();
        if (mode === "threebody" && !bodies.length) resetThreeBody(0);
        drawChaos();
        ensureChaosLoop();
      });
    });

    paramSlider?.addEventListener("input", () => {
      const val = Number(paramSlider.value);
      if (mode === "lorenz") {
        rho = val;
        if (paramOut) paramOut.textContent = rho.toFixed(1);
      } else if (mode === "threebody") {
        if (paramOut) paramOut.textContent = `${val.toFixed(1)}×`;
      } else {
        corr = val;
        if (paramOut) paramOut.textContent = corr.toFixed(2);
        drawChaos();
      }
    });

    resetBtn?.addEventListener("click", () => {
      if (mode === "lorenz") resetLorenz();
      else if (mode === "threebody") resetThreeBody(0);
      else { corr = 0.72; syncChaosUi(); }
      drawChaos();
    });

    perturbBtn?.addEventListener("click", () => {
      if (mode === "threebody") resetThreeBody(0.055);
    });

    chaosCanvas.addEventListener("pointerdown", (e) => {
      dragging = true; dragX = e.clientX; dragY = e.clientY;
      chaosCanvas.setPointerCapture?.(e.pointerId);
    });
    chaosCanvas.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      rotY += (e.clientX - dragX) * 0.009;
      rotX = clamp(rotX + (e.clientY - dragY) * 0.009, -1.3, 1.3);
      dragX = e.clientX; dragY = e.clientY;
      drawChaos();
    });
    chaosCanvas.addEventListener("pointerup", () => { dragging = false; });

    listeners.push((tab) => {
      if (tab === "chaos") {
        if (!trailA.length) resetLorenz();
        if (!bodies.length) resetThreeBody(0);
        requestAnimationFrame(() => { resizeChaos(); ensureChaosLoop(); });
      } else if (raf) { cancelAnimationFrame(raf); raf = 0; }
    });
    new ResizeObserver(resizeChaos).observe(chaosCanvas);
    new IntersectionObserver((entries) => {
      inView = entries.some((e) => e.isIntersecting);
      if (inView && activeLabTab === "chaos") {
        if (!trailA.length) resetLorenz();
        if (!bodies.length) resetThreeBody(0);
        ensureChaosLoop();
      } else if (raf) { cancelAnimationFrame(raf); raf = 0; }
    }, { threshold: 0.22 }).observe(chaosCanvas);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && raf) { cancelAnimationFrame(raf); raf = 0; }
      else ensureChaosLoop();
    });

    syncChaosUi();
  }
})();
