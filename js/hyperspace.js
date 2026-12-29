/**
 * Hybrid space backdrop & Career Galaxy flight engine:
 * - Click / Space = warp boost · RMB hold+drag = look (angle holds on release)
 * - RMB click = lock body · Ctrl = reverse thrust (flee black hole gravity)
 *
 * Performance architecture:
 * - Zero startup warm-up; on-demand texture requests only for visible bodies >= 5 px
 * - Single camera basis computation per frame
 * - Dirty-checked HUD writes, completely disabled on mobile (< 721 px)
 * - Auto-pauses when scrolled below Hero unless Flight View is active
 * - Zero procedural texture generation under prefers-reduced-motion
 */
(() => {
  const canvas = document.getElementById("hyperspace");
  if (!canvas) return;

  const ctx = canvas.getContext("2d", { alpha: false });
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const hudMq = window.matchMedia("(min-width: 721px)");
  const overlayMode = canvas.dataset.playMode === "overlay";
  let overlayActive = !overlayMode;

  const STAR_COUNT = 380;
  const DEPTH = 1000;
  const LY = 900;
  const R_SUN = LY * 0.022;
  const PICK_PAD = 34;
  const FOCAL_K = 1.05;
  const MAX_PITCH = 1.2;
  const LOOK_SENS = 0.0042;
  const CLICK_SLOP = 7;

  let W = 0;
  let H = 0;
  let dpr = 1;
  let cx = 0;
  let cy = 0;

  let speed = 0.55;
  let targetSpeed = 0.55;
  let boost = false;
  let brake = false;

  let camX = 0;
  let camY = 0;
  let camZ = 0;
  let yaw = 0;
  let pitch = 0;
  let time = 0;
  let raf = 0;
  let running = false;
  let pointerX = -9999;
  let pointerY = -9999;
  let pointerActive = false;
  let flightView = false;
  let heroVisible = true;
  let hudEnabled = hudMq.matches;
  let locked = null;

  let rmbHeld = false;
  let lookDragged = false;
  let lookStartX = 0;
  let lookStartY = 0;
  let lookLastX = 0;
  let lookLastY = 0;

  let stars = [];
  let systems = [];
  let frameBasis = null;

  const hudVel = document.getElementById("hud-vel");
  const hudRange = document.getElementById("hud-range");
  const hudEta = document.getElementById("hud-eta");
  const hudLock = document.getElementById("hud-lock");
  const bhCaptureEl = document.getElementById("bh-capture");
  let bhCaptured = false;

  const hudCache = {
    vel: "",
    range: "",
    eta: "",
    lock: "",
  };

  function rand(a, b) {
    return a + Math.random() * (b - a);
  }

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function map(v, a1, a2, b1, b2) {
    return b1 + ((v - a1) * (b2 - b1)) / (a2 - a1);
  }

  function hash01(n) {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  // 3 tint palettes x 3 depth buckets = 9 batched stroke calls instead of 380 per frame
  const STAR_PALETTES = [
    ["rgba(244,239,228,0.28)", "rgba(244,239,228,0.58)", "rgba(244,239,228,0.92)"],
    ["rgba(170,210,255,0.28)", "rgba(170,210,255,0.58)", "rgba(170,210,255,0.92)"],
    ["rgba(240,193,75,0.3)", "rgba(240,193,75,0.62)", "rgba(240,193,75,0.95)"],
  ];
  const BUCKET_WIDTHS = [0.8, 1.6, 2.5];
  const starBuckets = Array.from({ length: 9 }, () => []);

  function resetStar(star, randomZ) {
    star.x = (Math.random() - 0.5) * W * 1.5;
    star.y = (Math.random() - 0.5) * H * 1.5;
    star.z = randomZ ? Math.random() * DEPTH : DEPTH;
    star.pz = star.z;
    const tint = Math.random();
    if (tint > 0.82) {
      star.r = 240; star.g = 193; star.b = 75; star.pal = 2;
    } else if (tint > 0.65) {
      star.r = 170; star.g = 210; star.b = 255; star.pal = 1;
    } else {
      star.r = 244; star.g = 239; star.b = 228; star.pal = 0;
    }
  }

  function initStars() {
    stars = Array.from({ length: STAR_COUNT }, () => {
      const s = {};
      resetStar(s, true);
      return s;
    });
  }

  function dirFromAngles(th, ph) {
    return {
      x: Math.sin(th) * Math.cos(ph),
      y: Math.sin(ph),
      z: Math.cos(th) * Math.cos(ph),
    };
  }

  function placeSystem(opts) {
    const d = opts.distLy * LY;
    const dir = dirFromAngles(opts.th, opts.ph);
    const rSun = opts.rSun ?? 1;
    return {
      ...opts,
      x: dir.x * d,
      y: dir.y * d,
      z: dir.z * d + 40,
      radius: R_SUN * rSun,
    };
  }

  function initSystems() {
    if (systems.length) return;
    const catalog = [
      { id: "sol", label: "Sol · G2V", role: "62 → 18 ms Sparse 4D Lane", kind: "star", featured: true, th: 0.08, ph: -0.02, distLy: 2.5, rSun: 1.15, hue: [255, 214, 140] },
      { id: "redgiant", label: "Betel-X · Red Giant", role: "High-Throughput Compute", kind: "star", featured: true, th: -0.44, ph: 0.12, distLy: 3.9, rSun: 28, hue: [255, 95, 55] },
      { id: "supergiant", label: "UY-Analog · Supergiant", role: "Frontier Scale", kind: "star", featured: true, th: 0.72, ph: 0.08, distLy: 5.5, rSun: 42, hue: [255, 140, 110] },
      { id: "binary", label: "Sirius-pair · Binary", role: "GPTQ + SmoothQuant W4A8", kind: "binary", featured: true, th: 0.30, ph: -0.1, distLy: 2.8,
        rSun: 1.25, hue: [255, 235, 190], companionR: 1.05, companionHue: [140, 190, 255],
        orbitSpeed: 0.85 },
      { id: "bh-core", label: "Eventide · Black Hole", role: "Latency Trap · Ctrl to Flee", kind: "blackhole", featured: true, th: 0.95, ph: 0.04, distLy: 3.2, rSun: 5.2, hue: [255, 170, 70], spin: 0, mass: 48 },
      { id: "pulsar", label: "PSR-Δ · Neutron Star", role: "Zero-Copy OpenCL Pulse", kind: "neutron", featured: true, th: -0.78, ph: 0.16, distLy: 2.8, rSun: 0.045, spin: 0, spinRate: 0.22, hue: [210, 235, 255] },
      { id: "dyson", label: "Helios Cage · Dyson Sphere", role: "4-SoC Unified Runtime", kind: "dyson", featured: true, th: -0.22, ph: -0.06, distLy: 2.45, rSun: 1.2, hue: [255, 220, 150], shell: 2.55 },
      { id: "mega", label: "Titan-α · Terrestrial", role: "BEV3D / IPM Perception", kind: "planet", featured: true, biome: "mediterranean", th: 0.24, ph: 0.09, distLy: 1.32, rSun: 4.3 },
      { id: "gas-mega", label: "Leviathan · Gas Giant", role: "7× 4K Vision Ring", kind: "planet", featured: true, biome: "gas_cream", th: -0.34, ph: -0.04, distLy: 1.55, rSun: 9.0, rings: true },
      { id: "med", label: "Mediterranean", kind: "planet", biome: "mediterranean", th: 0.52, ph: -0.15, distLy: 2.3, rSun: 0.55 },
      { id: "lava", label: "Lava World", kind: "planet", biome: "lava", th: 0.65, ph: 0.12, distLy: 2.6, rSun: 0.6 },
      { id: "ice", label: "Ice World", kind: "planet", biome: "ice", th: -0.7, ph: 0.18, distLy: 2.9, rSun: 0.5, rings: true, ringTint: [180, 210, 255] },
    ];

    systems = catalog.map((opts) => {
      const body = placeSystem(opts);
      if (body.kind === "binary") {
        const r1 = body.radius;
        const r2 = R_SUN * (opts.companionR || 0.9);
        body.mass1 = Math.pow(opts.rSun || 1, 3);
        body.mass2 = Math.pow(opts.companionR || 0.9, 3);
        if (body.mass1 / body.mass2 > 2.2) {
          const mean = (body.mass1 + body.mass2) * 0.5;
          body.mass1 = mean * 1.15;
          body.mass2 = mean * 0.85;
        }
        body.sep = (r1 + r2) * 4.2;
        body.incl = 0.55;
        body.orbitA = 0;
        body.orbitSpeed = opts.orbitSpeed || 0.5;
        body.primary = {
          x: body.x, y: body.y, z: body.z,
          radius: r1,
          hue: body.hue || [255, 230, 180],
          kind: "star",
          id: `${body.id}-a`,
        };
        body.comp = {
          x: body.x, y: body.y, z: body.z,
          radius: r2,
          hue: opts.companionHue || [180, 210, 255],
          kind: "star",
          id: `${body.id}-b`,
        };
        updateBinaryPositions(body);
      }
      return body;
    });

    const biomes = ["mediterranean", "arid", "ice", "lava", "ocean", "ashen", "pandora", "gas_blue"];
    for (let i = 0; i < 10; i++) {
      const biome = biomes[i % biomes.length];
      systems.push(placeSystem({
        id: `p-${i}`,
        label: `${biome} #${i + 1}`,
        kind: "planet",
        biome,
        th: rand(-1.2, 1.2),
        ph: rand(-0.4, 0.4),
        distLy: rand(6, 35),
        rSun: String(biome).startsWith("gas") ? rand(2, 4) : rand(0.4, 0.8),
      }));
    }
    for (let i = 0; i < 8; i++) {
      systems.push(placeSystem({
        id: `s-${i}`,
        label: `Field star #${i + 1}`,
        kind: "star",
        th: rand(-1.3, 1.3),
        ph: rand(-0.45, 0.45),
        distLy: rand(10, 50),
        rSun: rand(0.7, 2.5),
        hue: [255, 220, 160].map((c) => clamp(c + rand(-40, 20), 100, 255)),
      }));
    }
    // Intentionally NO DSPTextures.warm(systems): textures bake lazily on demand only when visible.
  }

  function lerpAngle(a, b, t) {
    let d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return a + d * t;
  }

  function computeBasis() {
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const forward = { x: sy * cp, y: sp, z: cy * cp };
    let rx = -forward.z;
    let rz = forward.x;
    const rLen = Math.hypot(rx, rz) || 1;
    rx /= rLen;
    rz /= rLen;
    const right = { x: rx, y: 0, z: rz };
    const up = {
      x: right.y * forward.z - right.z * forward.y,
      y: right.z * forward.x - right.x * forward.z,
      z: right.x * forward.y - right.y * forward.x,
    };
    return { forward, right, up, focal: H * FOCAL_K };
  }

  function getBasis() {
    return frameBasis || computeBasis();
  }

  function anglesTo(wx, wy, wz) {
    const dx = wx - camX;
    const dy = wy - camY;
    const dz = wz - camZ;
    const dist = Math.hypot(dx, dy, dz) || 1;
    return {
      yaw: Math.atan2(dx, dz),
      pitch: Math.asin(clamp(dy / dist, -0.99, 0.99)),
      dist,
      dx,
      dy,
      dz,
    };
  }

  function faceWorld(wx, wy, wz, t) {
    const a = anglesTo(wx, wy, wz);
    if (t >= 1) {
      yaw = a.yaw;
      pitch = a.pitch;
    } else {
      yaw = lerpAngle(yaw, a.yaw, t);
      pitch += (a.pitch - pitch) * t;
    }
    pitch = clamp(pitch, -MAX_PITCH, MAX_PITCH);
    return a;
  }

  function warpProject(x, y, z) {
    const k = DEPTH / Math.max(z, 0.001);
    return { x: x * k + cx, y: y * k + cy };
  }

  function projectWorld(wx, wy, wz) {
    const dx = wx - camX;
    const dy = wy - camY;
    const dz = wz - camZ;
    const dist = Math.hypot(dx, dy, dz);
    const { forward, right, up, focal } = getBasis();
    const vx = dx * right.x + dy * right.y + dz * right.z;
    const vy = dx * up.x + dy * up.y + dz * up.z;
    const vz = dx * forward.x + dy * forward.y + dz * forward.z;
    if (vz <= 0.5) return { x: 0, y: 0, visible: false, depth: vz, dist };
    return {
      x: cx + (vx / vz) * focal,
      y: cy - (vy / vz) * focal,
      visible: true,
      depth: vz,
      dist,
    };
  }

  function applyLookDelta(dx, dy) {
    yaw += dx * LOOK_SENS;
    pitch = clamp(pitch - dy * LOOK_SENS, -MAX_PITCH, MAX_PITCH);
  }

  function screenRadius(radius, dist) {
    if (!(dist > radius * 1.002)) {
      return Math.max(W, H) * 1.8;
    }
    const chord = Math.sqrt(dist * dist - radius * radius);
    const raw = (H * FOCAL_K) * (radius / Math.max(chord, radius * 0.05));
    return Math.min(raw, Math.max(W, H) * 1.4);
  }

  function approachLimit(sys) {
    if (sys.kind === "binary") {
      const rMax = Math.max(sys.primary?.radius || sys.radius, sys.comp?.radius || 0);
      return (sys.sep || sys.radius * 2) * 0.5 + rMax * 1.05;
    }
    if (sys.kind === "blackhole") return sys.radius * 1.02;
    if (sys.kind === "neutron") return sys.radius * 1.35;
    if (sys.kind === "star" || sys.kind === "dyson") return sys.radius * 1.025;
    return sys.radius * 1.012;
  }

  function updateBinaryPositions(sys) {
    const m1 = sys.mass1 || 1;
    const m2 = sys.mass2 || 1;
    const a = sys.sep || sys.radius * 3;
    const r1 = a * (m2 / (m1 + m2));
    const r2 = a * (m1 / (m1 + m2));
    const ca = Math.cos(sys.orbitA || 0);
    const sa = Math.sin(sys.orbitA || 0);
    const incl = sys.incl || 0.4;
    const ci = Math.cos(incl);
    const si = Math.sin(incl);
    if (sys.primary) {
      sys.primary.x = sys.x + ca * r1;
      sys.primary.y = sys.y + sa * r1 * ci;
      sys.primary.z = sys.z + sa * r1 * si;
    }
    if (sys.comp) {
      sys.comp.x = sys.x - ca * r2;
      sys.comp.y = sys.y - sa * r2 * ci;
      sys.comp.z = sys.z - sa * r2 * si;
    }
  }

  function inViewport(x, y, size) {
    return x + size >= 0 && x - size <= W && y + size >= 0 && y - size <= H;
  }

  function drawVectorSphereFallback(x, y, size, rgb, isBlackHole) {
    if (isBlackHole) {
      ctx.fillStyle = "#000";
      ctx.beginPath();
      ctx.arc(x, y, size * 0.58, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    const [r, g, b] = rgb;
    const grad = ctx.createRadialGradient(
      x - size * 0.3, y - size * 0.32, size * 0.08,
      x, y, size
    );
    grad.addColorStop(0, `rgb(${Math.min(255, r + 35)},${Math.min(255, g + 35)},${Math.min(255, b + 35)})`);
    grad.addColorStop(0.65, `rgb(${r},${g},${b})`);
    grad.addColorStop(1, `rgb(${Math.round(r * 0.25)},${Math.round(g * 0.25)},${Math.round(b * 0.3)})`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawStarComponent(star, prox) {
    const p = projectWorld(star.x, star.y, star.z);
    if (!p.visible) return;
    const size = screenRadius(star.radius, p.dist);
    if (size < 0.4 || !inViewport(p.x, p.y, size * 3)) return;
    const hue = star.hue || [255, 220, 150];
    const [r, g, b] = hue;
    const tex = (!reduced && size >= 5 && window.DSPTextures)
      ? window.DSPTextures.get({ kind: "star", hue, id: star.id }, { lazy: true, priority: Math.floor(prox * 200 + size) })
      : null;

    const layers = 2 + Math.floor(prox * 2);
    for (let i = layers; i >= 1; i--) {
      const glowR = size * (1.2 + i * (0.5 + prox * 0.4));
      const alpha = (0.14 + prox * 0.25) / i;
      const glow = ctx.createRadialGradient(p.x, p.y, size * 0.8, p.x, p.y, glowR);
      glow.addColorStop(0, `rgba(${r},${g},${b},${alpha})`);
      glow.addColorStop(0.55, `rgba(${r},${g},${b},${alpha * 0.25})`);
      glow.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(p.x, p.y, glowR, 0, Math.PI * 2);
      ctx.fill();
    }
    if (tex) ctx.drawImage(tex, p.x - size, p.y - size, size * 2, size * 2);
    else drawVectorSphereFallback(p.x, p.y, size, hue, false);

    if (size < 16 && prox < 0.2) {
      const spike = size * 5;
      ctx.strokeStyle = `rgba(${r},${g},${b},0.28)`;
      ctx.lineWidth = Math.max(0.7, size * 0.05);
      ctx.beginPath();
      ctx.moveTo(p.x - spike, p.y); ctx.lineTo(p.x + spike, p.y);
      ctx.moveTo(p.x, p.y - spike * 0.65); ctx.lineTo(p.x, p.y + spike * 0.65);
      ctx.stroke();
    }
  }

  function proximityDetail(size) {
    return clamp((size - 8) / Math.max(100, Math.min(W, H) * 0.28), 0, 1);
  }

  function systemScreen(sys) {
    const p = projectWorld(sys.x, sys.y, sys.z);
    if (!p.visible) return { p, size: 0, dist: p.dist || 0 };
    let rad = sys.radius;
    if (sys.kind === "binary") {
      rad = (sys.sep || sys.radius * 2) * 0.5
        + Math.max(sys.primary?.radius || 0, sys.comp?.radius || 0);
    }
    return { p, size: screenRadius(rad, p.dist), dist: p.dist };
  }

  function pickSystem(mx, my) {
    let best = null;
    let bestScore = Infinity;
    for (const sys of systems) {
      const { p, size } = systemScreen(sys);
      if (!p.visible) continue;
      const d = Math.hypot(p.x - mx, p.y - my);
      if (d <= Math.max(PICK_PAD, size * 1.45, 20) && d < bestScore) {
        best = sys;
        bestScore = d;
      }
    }
    return best;
  }

  const glowSpriteCache = new Map();
  function getGlowSprite(r, g, b) {
    const key = `${r >> 3},${g >> 3},${b >> 3}`;
    let c = glowSpriteCache.get(key);
    if (c) return c;
    c = document.createElement("canvas");
    c.width = 64;
    c.height = 64;
    const gctx = c.getContext("2d");
    const grd = gctx.createRadialGradient(32, 32, 8, 32, 32, 32);
    grd.addColorStop(0, `rgba(${r},${g},${b},1)`);
    grd.addColorStop(0.5, `rgba(${r},${g},${b},0.28)`);
    grd.addColorStop(1, "rgba(0,0,0,0)");
    gctx.fillStyle = grd;
    gctx.fillRect(0, 0, 64, 64);
    glowSpriteCache.set(key, c);
    return c;
  }

  function resize() {
    dpr = flightView ? Math.min(window.devicePixelRatio || 1, 1.5) : 0.55;
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.max(1, Math.floor(W * dpr));
    canvas.height = Math.max(1, Math.floor(H * dpr));
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cx = W * 0.5;
    cy = H * 0.5;
    if (!stars.length) initStars();
    if (!systems.length) initSystems();
    updateHeroVisibility();
  }

  function drawWarpStars() {
    const reverse = speed < 0;
    ctx.fillStyle = `rgba(5, 8, 20, ${boost || reverse ? 0.26 : 0.42})`;
    ctx.fillRect(0, 0, W, H);

    for (let b = 0; b < 9; b++) starBuckets[b].length = 0;

    const zStep = Math.abs(speed) * (boost || reverse ? 18 : 7.5);
    for (let i = 0; i < stars.length; i++) {
      const star = stars[i];
      star.pz = star.z;
      star.z += reverse ? zStep : -zStep;

      if (star.z < 1 || star.z > DEPTH) {
        resetStar(star, false);
        if (reverse) star.z = 1 + Math.random() * 40;
        continue;
      }

      const p = warpProject(star.x, star.y, star.z);
      const pp = warpProject(star.x, star.y, star.pz);
      if (p.x < -50 || p.x > W + 50 || p.y < -50 || p.y > H + 50) {
        resetStar(star, false);
        continue;
      }

      const depthBin = star.z < 330 ? 2 : (star.z < 680 ? 1 : 0);
      const bucket = starBuckets[star.pal * 3 + depthBin];
      bucket.push(pp.x, pp.y, p.x, p.y);
    }

    ctx.lineCap = "round";
    for (let pal = 0; pal < 3; pal++) {
      for (let bin = 0; bin < 3; bin++) {
        const segs = starBuckets[pal * 3 + bin];
        if (!segs.length) continue;
        ctx.beginPath();
        for (let j = 0; j < segs.length; j += 4) {
          ctx.moveTo(segs[j], segs[j + 1]);
          ctx.lineTo(segs[j + 2], segs[j + 3]);
        }
        ctx.strokeStyle = STAR_PALETTES[pal][bin];
        ctx.lineWidth = BUCKET_WIDTHS[bin];
        ctx.stroke();
      }
    }
  }

  function drawStaticStars() {
    ctx.fillStyle = "#050814";
    ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < stars.length; i++) {
      const star = stars[i];
      const p = warpProject(star.x, star.y, star.z);
      if (p.x < 0 || p.x > W || p.y < 0 || p.y > H) continue;
      const size = Math.max(0.5, map(star.z, 0, DEPTH, 2.2, 0.45));
      const alpha = map(star.z, 0, DEPTH, 0.85, 0.16);
      ctx.fillStyle = `rgba(${star.r},${star.g},${star.b},${alpha})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function atmoColor(biome) {
    const colorMap = {
      mediterranean: [120, 180, 255],
      arid: [220, 180, 120],
      ice: [180, 210, 255],
      lava: [255, 100, 40],
      ocean: [80, 150, 255],
      ashen: [160, 170, 180],
      pandora: [80, 255, 200],
      gas: [255, 200, 140],
      gas_blue: [140, 180, 255],
      gas_cream: [255, 220, 160],
    };
    return colorMap[biome] || [140, 190, 255];
  }

  function isGasBiome(biome) {
    return biome === "gas" || String(biome || "").startsWith("gas_");
  }

  function drawPlanetRing(sys, p, size, prox, pass) {
    if (!sys.rings && !(isGasBiome(sys.biome) && (sys.featured || (sys.rSun || 0) > 3))) return;
    const tint = sys.ringTint || (isGasBiome(sys.biome) ? [230, 210, 170] : [200, 210, 230]);
    const [rr, gg, bb] = tint;
    const tilt = sys.ringTilt ?? 0.38;
    const outer = size * (sys.ringScale || 1.85);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(tilt);
    ctx.scale(1, 0.3);
    ctx.beginPath();
    if (pass === "back") ctx.rect(-outer * 3, -outer * 3, outer * 6, outer * 3);
    else ctx.rect(-outer * 3, 0, outer * 6, outer * 3);
    ctx.clip();

    const bands = [
      [1.18, 0.1, 0.22],
      [1.38, 0.14, 0.35],
      [1.58, 0.09, 0.18],
      [1.78, 0.06, 0.12],
    ];
    for (const [mul, w, a] of bands) {
      ctx.beginPath();
      ctx.arc(0, 0, size * mul, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(${rr},${gg},${bb},${(a + prox * 0.25) * (pass === "front" ? 1 : 0.75)})`;
      ctx.lineWidth = Math.max(1.2, size * w);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, 0, size * 1.48, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(5,8,20,${0.35 + prox * 0.2})`;
    ctx.lineWidth = Math.max(1.5, size * 0.07);
    ctx.stroke();
    ctx.restore();
  }

  function drawNearSurfaceDetail(sys, p, size, prox) {
    if (sys.kind !== "planet" || prox < 0.28 || size < 16) return;
    if (size > Math.min(W, H) * 0.7) return;
    ctx.save();
    ctx.beginPath();
    ctx.arc(p.x, p.y, size * 0.99, 0, Math.PI * 2);
    ctx.clip();

    if (isGasBiome(sys.biome)) {
      const [ar, ag, ab] = atmoColor(sys.biome);
      for (let i = 0; i < 6; i++) {
        const y = p.y - size + (i / 5) * size * 2 + Math.sin(time * 0.4 + i) * size * 0.02;
        const h = size * (0.06 + (i % 3) * 0.02);
        const drift = ((time * (8 + i) + i * 40) % (size * 2.4)) - size * 1.2;
        const g = ctx.createLinearGradient(p.x - size, y, p.x + size, y);
        g.addColorStop(0, "rgba(0,0,0,0)");
        g.addColorStop(0.35, `rgba(${ar},${ag},${ab},${0.04 + prox * 0.08})`);
        g.addColorStop(0.5, `rgba(255,255,255,${0.05 + prox * 0.1})`);
        g.addColorStop(0.65, `rgba(${ar},${ag},${ab},${0.04 + prox * 0.08})`);
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.fillRect(p.x - size + drift * 0.15, y - h / 2, size * 2, h);
      }
    } else if (sys.biome === "lava") {
      for (let i = 0; i < 8; i++) {
        const a = hash01(i * 11 + 2) * Math.PI * 2 + time * 0.35;
        const rad = size * (0.2 + hash01(i * 5) * 0.7);
        const px = p.x + Math.cos(a) * rad * 0.85;
        const py = p.y + Math.sin(a) * rad * 0.75;
        const glow = ctx.createRadialGradient(px, py, 0, px, py, size * 0.12);
        const pulse = 0.5 + 0.5 * Math.sin(time * 3 + i);
        glow.addColorStop(0, `rgba(255,200,80,${(0.25 + prox * 0.35) * pulse})`);
        glow.addColorStop(1, "rgba(255,60,0,0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(px, py, size * 0.12, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      const [ar, ag, ab] = atmoColor(sys.biome);
      for (let i = 0; i < 4; i++) {
        const base = hash01(i * 17 + (sys.id || "").length);
        const cx0 = p.x + (base - 0.5) * size * 1.4 + Math.sin(time * 0.25 + i) * size * 0.08;
        const cy0 = p.y + (hash01(i * 9) - 0.5) * size * 1.1;
        const rw = size * (0.28 + hash01(i * 3) * 0.25);
        const rh = size * (0.1 + hash01(i * 4) * 0.08);
        const cloud = ctx.createRadialGradient(cx0, cy0, 0, cx0, cy0, rw);
        cloud.addColorStop(0, `rgba(255,255,255,${0.1 + prox * 0.22})`);
        cloud.addColorStop(0.5, `rgba(${ar},${ag},${ab},${0.06 + prox * 0.1})`);
        cloud.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = cloud;
        ctx.beginPath();
        ctx.ellipse(cx0, cy0, rw, rh, base * 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawTerminator(p, size, prox) {
    if (size < 8) return;
    const g = ctx.createLinearGradient(p.x - size * 0.9, p.y - size * 0.3, p.x + size * 0.85, p.y + size * 0.2);
    g.addColorStop(0, `rgba(0,0,0,${0.22 + prox * 0.18})`);
    g.addColorStop(0.42, "rgba(0,0,0,0)");
    g.addColorStop(0.72, "rgba(255,255,255,0)");
    g.addColorStop(1, `rgba(255,255,255,${0.06 + prox * 0.08})`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, size * 0.995, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawRedGiantProminence(p, size, prox, hue) {
    const [r, g, b] = hue;
    for (let i = 0; i < 4; i++) {
      const a = time * 0.3 + i * 1.5;
      const len = size * (0.35 + 0.25 * Math.sin(time * 1.2 + i));
      const x0 = p.x + Math.cos(a) * size * 0.92;
      const y0 = p.y + Math.sin(a) * size * 0.92;
      const x1 = p.x + Math.cos(a) * (size + len);
      const y1 = p.y + Math.sin(a) * (size + len);
      const grd = ctx.createLinearGradient(x0, y0, x1, y1);
      grd.addColorStop(0, `rgba(${r},${g},${b},${0.32 + prox * 0.28})`);
      grd.addColorStop(1, "rgba(255,80,40,0)");
      ctx.strokeStyle = grd;
      ctx.lineWidth = Math.max(2, size * 0.04);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo(
        p.x + Math.cos(a + 0.4) * (size + len * 0.5),
        p.y + Math.sin(a + 0.4) * (size + len * 0.5),
        x1, y1
      );
      ctx.stroke();
    }
  }

  function drawBody(sys, p, size, prox, heavy) {
    if (sys.kind === "binary") {
      const d1 = sys.primary ? Math.hypot(sys.primary.x - camX, sys.primary.y - camY, sys.primary.z - camZ) : 0;
      const d2 = sys.comp ? Math.hypot(sys.comp.x - camX, sys.comp.y - camY, sys.comp.z - camZ) : 0;
      if (d1 >= d2) {
        if (sys.primary) drawStarComponent(sys.primary, prox);
        if (sys.comp) drawStarComponent(sys.comp, prox);
      } else {
        if (sys.comp) drawStarComponent(sys.comp, prox);
        if (sys.primary) drawStarComponent(sys.primary, prox);
      }
      return;
    }

    const canRequestTex = !reduced && size >= 5 && inViewport(p.x, p.y, size);
    const tex = (canRequestTex && window.DSPTextures)
      ? window.DSPTextures.get(sys, { lazy: true, priority: (sys.featured ? 120 : 0) + Math.floor(prox * 200 + size) })
      : null;
    const hue = sys.hue || atmoColor(sys.biome) || [255, 220, 150];
    const [r, g, b] = hue;
    const isGiant = sys.kind === "star" && (sys.rSun || 0) >= 8;

    if (sys.kind === "star" || sys.kind === "neutron" || sys.kind === "dyson") {
      const sprite = getGlowSprite(r, g, b);
      const glowR = size * (2.2 + prox * 1.4) * (isGiant ? 1.45 : 1);
      const prevAlpha = ctx.globalAlpha;
      ctx.globalAlpha = clamp((0.28 + prox * 0.36) * (isGiant ? 0.85 : 1), 0.08, 0.72);
      ctx.drawImage(sprite, p.x - glowR, p.y - glowR, glowR * 2, glowR * 2);
      ctx.globalAlpha = prevAlpha;
      if (isGiant && prox > 0.2 && !heavy && !reduced) drawRedGiantProminence(p, size, prox, hue);
    }

    if (sys.kind === "planet" && size > 6 && !heavy) {
      const [ar, ag, ab] = atmoColor(sys.biome);
      const sprite = getGlowSprite(ar, ag, ab);
      const atmoR = size * (1.28 + prox * 0.18 + ((sys.rSun || 1) > 3 ? 0.08 : 0));
      const prevAlpha = ctx.globalAlpha;
      ctx.globalAlpha = clamp(0.26 + prox * 0.34, 0.12, 0.65);
      ctx.drawImage(sprite, p.x - atmoR, p.y - atmoR, atmoR * 2, atmoR * 2);
      ctx.globalAlpha = prevAlpha;
    }

    if (sys.kind === "blackhole") {
      sys.spin = (sys.spin || 0) + 0.008 + speed * 0.002;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(sys.spin * 0.15);
      ctx.scale(1, 0.32);
      const disk = ctx.createRadialGradient(0, 0, size * 0.5, 0, 0, size * 3.0);
      disk.addColorStop(0, "rgba(255,210,120,0)");
      disk.addColorStop(0.28, `rgba(255,190,90,${0.5 + prox * 0.35})`);
      disk.addColorStop(0.45, `rgba(255,100,40,${0.4 + prox * 0.3})`);
      disk.addColorStop(0.7, "rgba(140,30,50,0.28)");
      disk.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = disk;
      ctx.beginPath();
      ctx.arc(0, 0, size * 3.0, 0, Math.PI * 2);
      ctx.fill();

      const dop = ctx.createRadialGradient(size * 1.1, 0, 0, size * 1.1, 0, size * 1.4);
      dop.addColorStop(0, `rgba(255,255,220,${0.45 + prox * 0.35})`);
      dop.addColorStop(1, "rgba(255,120,40,0)");
      ctx.fillStyle = dop;
      ctx.beginPath();
      ctx.arc(size * 1.1, 0, size * 1.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      const flicker = 0.7 + 0.3 * Math.sin(time * 11);
      ctx.strokeStyle = `rgba(255, 230, 180, ${(0.5 + prox * 0.4) * flicker})`;
      ctx.lineWidth = Math.max(1.4, size * 0.07);
      ctx.beginPath();
      ctx.arc(p.x, p.y, size * 1.08, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = `rgba(255, 160, 80, ${0.2 + prox * 0.2})`;
      ctx.lineWidth = Math.max(1, size * 0.03);
      ctx.beginPath();
      ctx.arc(p.x, p.y, size * 1.22, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (sys.kind === "neutron") {
      sys.spin = (sys.spin || 0) + (sys.spinRate || 0.06);
      const flowR = Math.max(size * 18, 36);
      const nFlow = heavy ? 6 : 12;
      for (let i = 0; i < nFlow; i++) {
        const phase = time * 1.8 + i * 0.55 + sys.spin;
        const lobe = (i % 2 === 0) ? 1 : -1;
        const t = (hash01(i * 9 + 1) + time * 0.35) % 1;
        const a = lobe * (0.35 + t * 1.1) + Math.sin(phase) * 0.15;
        const rad = flowR * (0.15 + t * 0.85);
        const px = p.x + Math.cos(a + sys.spin) * rad * 0.35;
        const py = p.y + Math.sin(sys.spin) * rad * lobe * 0.15 + Math.cos(a) * rad * 0.55 * lobe;
        const alpha = (1 - t) * (0.35 + prox * 0.4);
        ctx.fillStyle = `rgba(160, 210, 255, ${alpha})`;
        ctx.beginPath();
        ctx.arc(px, py, Math.max(0.7, size * 0.35 * (1 - t * 0.6)), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(sys.spin);
      const bh = Math.max(size * 55, 90);
      const beam = ctx.createLinearGradient(0, -bh, 0, bh);
      beam.addColorStop(0, "rgba(140,200,255,0)");
      beam.addColorStop(0.5, `rgba(255,255,255,${0.75 + prox * 0.25})`);
      beam.addColorStop(1, "rgba(140,200,255,0)");
      ctx.fillStyle = beam;
      ctx.fillRect(-Math.max(size * 0.55, 1.2), -bh, Math.max(size * 1.1, 2.2), bh * 2);
      ctx.restore();
    }

    if (sys.kind === "planet" && !heavy) drawPlanetRing(sys, p, size, prox, "back");

    if (tex) {
      ctx.drawImage(tex, p.x - size, p.y - size, size * 2, size * 2);
    } else {
      drawVectorSphereFallback(p.x, p.y, size, hue, sys.kind === "blackhole");
    }

    if (sys.kind === "planet" && !heavy) {
      drawTerminator(p, size, prox);
      if (!reduced) drawNearSurfaceDetail(sys, p, size, prox);
    }

    if (sys.kind === "planet" && !heavy) drawPlanetRing(sys, p, size, prox, "front");

    if (sys.kind === "dyson" && !heavy) {
      const shellR = size * (sys.shell || 2.2);
      ctx.save();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + time * 0.08;
        const pulse = 0.4 + 0.6 * Math.sin(time * 2.5 + i);
        ctx.strokeStyle = `rgba(120, 220, 255, ${(0.08 + prox * 0.18) * pulse})`;
        ctx.lineWidth = Math.max(1, size * 0.02);
        ctx.beginPath();
        ctx.moveTo(p.x + Math.cos(a) * size, p.y + Math.sin(a) * size);
        ctx.lineTo(p.x + Math.cos(a) * shellR, p.y + Math.sin(a) * shellR * 0.92);
        ctx.stroke();
      }
      ctx.strokeStyle = `rgba(255, 200, 120, ${0.42 + prox * 0.45})`;
      ctx.lineWidth = Math.max(1, size * 0.045);
      for (let i = -3; i <= 3; i++) {
        const k = i / 3.4;
        const ry = shellR * Math.sqrt(Math.max(0.04, 1 - k * k));
        ctx.beginPath();
        ctx.ellipse(p.x, p.y + k * shellR * 0.12, ry, ry * 0.26, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(p.x, p.y, shellR, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI + time * 0.07;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, shellR * Math.abs(Math.cos(a)), shellR, a, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(100, 210, 255, ${0.2 + prox * 0.32})`;
        ctx.stroke();
      }
      ctx.restore();
    }

    if (sys.kind === "star" && size < 18 && prox < 0.15) {
      const spike = size * 5;
      ctx.strokeStyle = `rgba(${r},${g},${b},0.3)`;
      ctx.lineWidth = Math.max(0.7, size * 0.05);
      ctx.beginPath();
      ctx.moveTo(p.x - spike, p.y); ctx.lineTo(p.x + spike, p.y);
      ctx.moveTo(p.x, p.y - spike * 0.65); ctx.lineTo(p.x, p.y + spike * 0.65);
      ctx.stroke();
    }
  }

  function drawLockReticle(x, y, size, sys) {
    const r = Math.max(16, size * 1.12 + 8);
    const t = 7;
    ctx.strokeStyle = "rgba(242,198,109,0.95)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x - r, y - r + t); ctx.lineTo(x - r, y - r); ctx.lineTo(x - r + t, y - r);
    ctx.moveTo(x + r - t, y - r); ctx.lineTo(x + r, y - r); ctx.lineTo(x + r, y - r + t);
    ctx.moveTo(x + r, y + r - t); ctx.lineTo(x + r, y + r); ctx.lineTo(x + r - t, y + r);
    ctx.moveTo(x - r + t, y + r); ctx.lineTo(x - r, y + r); ctx.lineTo(x - r, y + r - t);
    ctx.stroke();
    ctx.font = "500 12px 'IBM Plex Mono', monospace";
    ctx.fillStyle = "rgba(242,198,109,0.96)";
    ctx.textAlign = "center";
    ctx.fillText(`LOCK · ${sys.label}`, x, y - r - 12);
    if (sys.role) {
      ctx.font = "400 11px 'IBM Plex Sans', sans-serif";
      ctx.fillStyle = "rgba(124,230,212,0.9)";
      ctx.fillText(sys.role, x, y + r + 18);
    }
  }

  function formatDist(ly) {
    if (ly >= 0.1) return `${ly.toFixed(2)} ly`;
    const au = ly * 63241;
    if (au >= 1) return `${au.toFixed(1)} AU`;
    return `${(au * 149597870.7).toExponential(2)} km`;
  }

  function formatEta(sec) {
    if (!Number.isFinite(sec) || sec < 0) return "—";
    if (sec > 3600) return `${(sec / 3600).toFixed(1)} h`;
    if (sec > 60) return `${(sec / 60).toFixed(1)} min`;
    return `${sec.toFixed(1)} s`;
  }

  let bodySortTick = 0;
  let bodySortCache = [];

  function drawBodies(hovered) {
    if ((bodySortTick++ & 7) === 0 || bodySortCache.length !== systems.length) {
      bodySortCache = systems.slice().sort((a, b) => {
        const da = Math.hypot(a.x - camX, a.y - camY, a.z - camZ);
        const db = Math.hypot(b.x - camX, b.y - camY, b.z - camZ);
        return db - da;
      });
    }

    const fillCap = Math.min(W, H) * 0.55;
    for (const sys of bodySortCache) {
      const { p, size, dist } = systemScreen(sys);
      if (!p.visible || size < 0.5) continue;
      if (size < 3 && !sys.featured && (!locked || locked.id !== sys.id)) continue;
      if (dist < sys.radius * 0.96) continue;
      if (!inViewport(p.x, p.y, size * 3.2)) continue;

      const proxScreen = proximityDetail(size);
      const proxPhys = clamp(1 - (dist - sys.radius) / (sys.radius * 50), 0, 1);
      const prox = Math.max(proxScreen, proxPhys * 0.9);
      const heavy = size > fillCap;

      drawBody(sys, p, size, prox, heavy);

      if (heavy) continue;

      // Never draw floating labels over Hero editorial copy unless locked, hovered, or in Flight View.
      const isLocked = locked && locked.id === sys.id;
      const isHovered = hovered && hovered.id === sys.id;
      if (isLocked) {
        drawLockReticle(p.x, p.y, size, sys);
      } else if ((flightView || isHovered) && size < H * 0.42) {
        ctx.font = "500 11px 'IBM Plex Mono', monospace";
        ctx.fillStyle = isHovered ? "rgba(255,249,235,0.9)" : "rgba(220,230,245,0.62)";
        ctx.textAlign = "center";
        ctx.fillText(`${sys.label} · ${formatDist(dist / LY)}`, p.x, p.y + size + 16);
      }
    }
  }

  function collide() {
    for (const sys of systems) {
      if (sys.kind === "binary") {
        for (const star of [sys.primary, sys.comp]) {
          if (!star) continue;
          const dx = camX - star.x;
          const dy = camY - star.y;
          const dz = camZ - star.z;
          const dist = Math.hypot(dx, dy, dz);
          const minD = star.radius * 1.04;
          if (dist < minD && dist > 1e-6) {
            const n = minD / dist;
            camX = star.x + dx * n;
            camY = star.y + dy * n;
            camZ = star.z + dz * n;
            if (speed > 0.6) {
              targetSpeed = Math.min(targetSpeed, 0.35);
              speed = Math.min(speed, 0.35);
            }
          }
        }
        continue;
      }
      const dx = camX - sys.x;
      const dy = camY - sys.y;
      const dz = camZ - sys.z;
      const dist = Math.hypot(dx, dy, dz);
      const minD = approachLimit(sys);
      if (dist < minD && dist > 1e-6) {
        const n = minD / dist;
        camX = sys.x + dx * n;
        camY = sys.y + dy * n;
        camZ = sys.z + dz * n;
        if (speed > 0.6) {
          targetSpeed = Math.min(targetSpeed, 0.35);
          speed = Math.min(speed, 0.35);
        }
      }
    }
  }

  function isBlackHoleCaptured() {
    for (const sys of systems) {
      if (sys.kind !== "blackhole") continue;
      const dist = Math.hypot(sys.x - camX, sys.y - camY, sys.z - camZ);
      const stopAt = approachLimit(sys);
      if (dist <= stopAt * 1.12) return true;
      const near = clamp(1 - (dist - sys.radius) / (sys.radius * 28), 0, 1);
      if (near > 0.88 && Math.abs(speed) < 0.9) return true;
    }
    return false;
  }

  function updateBhCaptureWarning() {
    if (!bhCaptureEl) return;
    const trapped = isBlackHoleCaptured();
    if (trapped && !bhCaptured) {
      bhCaptured = true;
      bhCaptureEl.hidden = false;
    } else if (!trapped && bhCaptured) {
      let stillNear = false;
      for (const sys of systems) {
        if (sys.kind !== "blackhole") continue;
        const dist = Math.hypot(sys.x - camX, sys.y - camY, sys.z - camZ);
        if (dist < sys.radius * 40) {
          stillNear = true;
          break;
        }
      }
      if (!stillNear) {
        bhCaptured = false;
        bhCaptureEl.hidden = true;
      }
    }
  }

  function applyGravity(dt) {
    for (const sys of systems) {
      if (sys.kind !== "blackhole") continue;
      const dx = sys.x - camX;
      const dy = sys.y - camY;
      const dz = sys.z - camZ;
      const dist = Math.hypot(dx, dy, dz) || 1;
      const rs = sys.radius;
      const influence = rs * 90;
      if (dist > influence) continue;
      const stopAt = approachLimit(sys);
      if (dist <= stopAt) continue;
      const mass = sys.mass || 40;
      const soft = dist * dist + rs * rs * 4;
      let pull = (mass * rs * rs * LY * 0.0045 * dt * 60) / soft;
      const near = clamp(1 - (dist - rs) / (rs * 28), 0, 1);
      pull *= 0.55 + near * near * 3.2;
      const maxPull = 5.2 * LY * 0.0045 * dt * 60;
      const go = Math.min(pull, maxPull);
      camX += (dx / dist) * go;
      camY += (dy / dist) * go;
      camZ += (dz / dist) * go;
      if (near > 0.55 && speed > 0) {
        speed *= 1 - near * 0.04;
      }
    }
  }

  function aimAtLocked(t) {
    if (!locked) return null;
    return faceWorld(locked.x, locked.y, locked.z, t);
  }

  function fly(dt) {
    const signedStep = speed * (LY * 0.0045) * dt * 60;
    const reverse = speed < -0.05;

    if (locked && !rmbHeld) {
      const aim = aimAtLocked(boost || reverse ? 1 : 0.45);
      if (aim) {
        const dist = aim.dist || 1;
        const ux = aim.dx / dist;
        const uy = aim.dy / dist;
        const uz = aim.dz / dist;
        const stopAt = approachLimit(locked);

        if (boost && !brake) {
          if (dist > stopAt) {
            const go = Math.min(Math.abs(signedStep) * 1.6, dist - stopAt);
            camX += ux * go;
            camY += uy * go;
            camZ += uz * go;
          }
        } else if (reverse || brake) {
          const go = Math.abs(signedStep) * 1.45;
          camX -= ux * go;
          camY -= uy * go;
          camZ -= uz * go;
        }
      }
    } else {
      const { forward } = getBasis();
      let scale;
      if (boost && !brake) scale = 1.15;
      else if (reverse || brake) scale = 1.05;
      else scale = 0.12;
      const go = signedStep * scale;
      camX += forward.x * go;
      camY += forward.y * go;
      camZ += forward.z * go;
    }

    for (const sys of systems) {
      if (sys.kind !== "binary" || !sys.primary || !sys.comp) continue;
      sys.orbitA = (sys.orbitA || 0) + dt * (sys.orbitSpeed || 0.5);
      updateBinaryPositions(sys);
    }

    applyGravity(dt);
    collide();
  }

  function writeHudIfChanged(el, key, value) {
    if (!el || hudCache[key] === value) return;
    hudCache[key] = value;
    el.textContent = value;
  }

  function updateHud() {
    if (!hudEnabled) return;

    let velText;
    if (brake || speed < -0.05) {
      velText = `${(speed * 0.08).toFixed(2)} c · REV`;
    } else if (boost) {
      const warp = speed / 0.55;
      velText = `${Math.min(2, 0.4 + warp * 0.35).toFixed(2)} c · WARP`;
    } else {
      velText = `${(speed * 0.08).toFixed(2)} c`;
    }
    writeHudIfChanged(hudVel, "vel", velText);

    if (!locked) {
      writeHudIfChanged(hudLock, "lock", "—");
      writeHudIfChanged(hudRange, "range", "—");
      writeHudIfChanged(hudEta, "eta", "—");
      return;
    }

    const dist = Math.hypot(locked.x - camX, locked.y - camY, locked.z - camZ);
    const surface = Math.max(0, dist - approachLimit(locked));
    let closing;
    if (boost && !brake) {
      closing = Math.abs(speed) * LY * 0.0045 * 60 * 1.35;
    } else if (brake || speed < 0) {
      closing = -Math.abs(speed) * LY * 0.0045 * 60 * 1.45;
    } else {
      closing = speed * LY * 0.00055 * 60;
    }

    let etaText = "—";
    if (closing > 1e-6) etaText = formatEta(surface / closing);
    else if (closing < -1e-6) etaText = `flee ${formatEta(Math.abs(surface / closing))}`;

    writeHudIfChanged(hudLock, "lock", locked.label);
    writeHudIfChanged(hudRange, "range", formatDist(dist / LY));
    writeHudIfChanged(hudEta, "eta", etaText);
  }

  function shouldAnimate() {
    if (overlayMode) return !reduced && !document.hidden && overlayActive;
    return !reduced && !document.hidden && (heroVisible || flightView);
  }

  function ensureLoop() {
    if (running || !shouldAnimate()) return;
    running = true;
    frame._last = 0;
    raf = requestAnimationFrame(frame);
  }

  function stopLoop() {
    if (!running) return;
    running = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  let yieldUntil = 0;

  function frame(ts) {
    if (!shouldAnimate()) {
      stopLoop();
      return;
    }
    // Yield momentarily right on UI button clicks so clicks paint in <16ms with zero canvas contention
    if (performance.now() < yieldUntil && !flightView) {
      raf = requestAnimationFrame(frame);
      return;
    }
    // Gentle 30 FPS ambient starfield when passively behind Hero text; full 60 FPS in Flight/Warp/Drag
    const activeInteractive = flightView || boost || brake || rmbHeld;
    if (!activeInteractive && frame._last && ts - frame._last < 33) {
      raf = requestAnimationFrame(frame);
      return;
    }
    if (!frame._last) frame._last = ts;
    const dt = clamp((ts - frame._last) / 1000, 0, 0.05);
    frame._last = ts;
    time += dt;

    if (brake) targetSpeed = -2.4;
    else if (boost) targetSpeed = 2.8;
    else targetSpeed = 0.55;
    speed += (targetSpeed - speed) * (brake ? 0.14 : 0.08);

    frameBasis = computeBasis();
    fly(dt);
    frameBasis = computeBasis();

    const hovered = (pointerActive && (flightView || heroVisible))
      ? pickSystem(pointerX, pointerY)
      : null;

    drawWarpStars();
    drawBodies(hovered);
    updateHud();
    updateBhCaptureWarning();

    if (flightView || locked || boost || brake) {
      ctx.fillStyle = `rgba(240,200,100,${0.25 + (boost ? 0.35 : 0) + (locked ? 0.35 : 0) + (brake ? 0.2 : 0)})`;
      ctx.beginPath();
      ctx.arc(cx, cy, locked ? 3 : 2, 0, Math.PI * 2);
      ctx.fill();
    }

    if (hovered && (!locked || locked.id !== hovered.id)) {
      const { p, size } = systemScreen(hovered);
      ctx.strokeStyle = "rgba(220,230,245,0.38)";
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(12, size * 1.15 + 6), 0, Math.PI * 2);
      ctx.stroke();
    }

    raf = requestAnimationFrame(frame);
  }

  function renderReducedStatic() {
    frameBasis = computeBasis();
    drawStaticStars();
    drawBodies(null);
    updateHud();
  }

  function updateHeroVisibility() {
    heroVisible = window.scrollY < 140;
    document.body.classList.toggle("is-below-hero", !heroVisible);
    window.__DSP_PAUSED = !heroVisible && !flightView;
    if (shouldAnimate()) ensureLoop();
    else stopLoop();
  }

  function notifyLockChange() {
    window.dispatchEvent(new CustomEvent("spaceflight:lock", {
      detail: { id: locked ? locked.id : null, label: locked ? locked.label : null, role: locked ? locked.role : null },
    }));
  }

  function setLock(body) {
    locked = body;
    if (locked) faceWorld(locked.x, locked.y, locked.z, 1);
    updateHud();
    notifyLockChange();
    if (reduced) renderReducedStatic();
  }

  function setFlightView(active) {
    flightView = Boolean(active);
    document.body.classList.toggle("is-flight-view", flightView);
    window.__DSP_PAUSED = !heroVisible && !flightView;
    resize();
    window.dispatchEvent(new CustomEvent("spaceflight:view", { detail: { active: flightView } }));
    if (shouldAnimate()) ensureLoop();
    else if (reduced) renderReducedStatic();
  }

  hudMq.addEventListener("change", (e) => {
    hudEnabled = e.matches;
    if (hudEnabled) updateHud();
  });

  window.addEventListener("scroll", () => {
    window.__DSP_BUSY_UNTIL = performance.now() + 180;
    updateHeroVisibility();
  }, { passive: true });

  window.addEventListener("resize", () => {
    const keep = { stars, systems, locked, camX, camY, camZ, yaw, pitch };
    resize();
    stars = keep.stars.length ? keep.stars : stars;
    systems = keep.systems.length ? keep.systems : systems;
    camX = keep.camX; camY = keep.camY; camZ = keep.camZ;
    yaw = keep.yaw; pitch = keep.pitch;
    locked = keep.locked
      ? systems.find((s) => s.id === keep.locked.id) || null
      : null;
    if (reduced) renderReducedStatic();
  }, { passive: true });

  window.addEventListener("pointermove", (e) => {
    if (overlayMode && !overlayActive) return;
    pointerX = e.clientX;
    pointerY = e.clientY;
    pointerActive = true;
    if (!rmbHeld) return;
    const dx = e.clientX - lookLastX;
    const dy = e.clientY - lookLastY;
    lookLastX = e.clientX;
    lookLastY = e.clientY;
    const total = Math.hypot(e.clientX - lookStartX, e.clientY - lookStartY);
    if (!lookDragged && total > CLICK_SLOP) {
      lookDragged = true;
      if (locked) setLock(null);
      document.body.style.cursor = "grabbing";
    }
    if (lookDragged) applyLookDelta(dx, dy);
  }, { passive: true });

  window.addEventListener("pointerdown", (e) => {
    if (overlayMode && !overlayActive) return;
    if (e.target.closest("a, button, input, .play-topbar, .play-space-controls, .flight-exit-btn, .flight-bar")) {
      yieldUntil = performance.now() + 140;
      return;
    }
    if (!overlayMode && !flightView && e.target.closest(".site-header, .cinema-frame, .bts-drawer, .scale-strip, .section, .site-footer, .hero-actions, .hero-hud, .waypoint-deck, .lab-console, .arcade-console, .atlas-console, .cmdk-overlay")) return;
    if (e.button === 2) {
      rmbHeld = true;
      lookDragged = false;
      lookStartX = e.clientX;
      lookStartY = e.clientY;
      lookLastX = e.clientX;
      lookLastY = e.clientY;
      return;
    }
    if (e.button === 0) boost = true;
  });

  window.addEventListener("click", (e) => {
    if (e.target.closest("a, button")) {
      yieldUntil = performance.now() + 140;
    }
  }, { capture: true, passive: true });

  window.addEventListener("pointerup", (e) => {
    if (overlayMode && !overlayActive) return;
    if (e.button === 0) boost = false;
    if (e.button === 2 && rmbHeld) {
      if (!lookDragged) {
        const hit = pickSystem(e.clientX, e.clientY);
        if (hit && locked && locked.id === hit.id) setLock(null);
        else setLock(hit || null);
      }
      rmbHeld = false;
      lookDragged = false;
      document.body.style.cursor = "";
    }
  });

  window.addEventListener("pointercancel", () => {
    boost = false;
    rmbHeld = false;
    lookDragged = false;
    document.body.style.cursor = "";
  });

  window.addEventListener("contextmenu", (e) => {
    if (overlayMode) {
      if (overlayActive && !e.target.closest(".play-topbar, button, a, input")) e.preventDefault();
      return;
    }
    if (flightView || !e.target.closest("a, button, input, .site-header, .cinema-frame, .scale-strip, .section, .site-footer, .waypoint-deck, .lab-console, .arcade-console, .atlas-console, .cmdk-overlay")) {
      e.preventDefault();
    }
  });

  window.addEventListener("keydown", (e) => {
    if (overlayMode && !overlayActive) return;
    if (e.key === "Escape" && flightView) {
      setFlightView(false);
      return;
    }
    if (e.target.closest("input, textarea, a, button")) return;
    if (e.code === "Space" && (overlayMode || heroVisible || flightView)) {
      e.preventDefault();
      boost = true;
    }
    if (e.code === "ControlLeft" || e.code === "ControlRight") {
      if (overlayMode || heroVisible || flightView) {
        e.preventDefault();
        brake = true;
      }
    }
  });

  window.addEventListener("keyup", (e) => {
    if (e.code === "Space") boost = false;
    if (e.code === "ControlLeft" || e.code === "ControlRight") brake = false;
  });

  window.addEventListener("blur", () => {
    boost = false;
    brake = false;
    rmbHeld = false;
    lookDragged = false;
    document.body.style.cursor = "";
  });

  document.addEventListener("visibilitychange", () => {
    if (reduced) return;
    if (document.hidden) stopLoop();
    else ensureLoop();
  });

  window.SpaceFlight = {
    lockById(id) {
      if (!id) {
        setLock(null);
        return;
      }
      const target = systems.find((s) => s.id === id);
      if (target) setLock(target);
    },
    toggleFlightView(force) {
      setFlightView(typeof force === "boolean" ? force : !flightView);
    },
    resetCourse() {
      camX = 0; camY = 0; camZ = 0;
      yaw = 0; pitch = 0;
      speed = 0.55; targetSpeed = 0.55;
      setLock(null);
      if (bhCaptureEl) bhCaptureEl.hidden = true;
      bhCaptured = false;
    },
    isFlightView() {
      return flightView;
    },
    setOverlayActive(active) {
      overlayActive = Boolean(active);
      boost = false;
      brake = false;
      rmbHeld = false;
      if (overlayActive) {
        resize();
        if (reduced) renderReducedStatic();
        else ensureLoop();
      } else {
        stopLoop();
      }
    },
  };

  if (!overlayMode) {
    resize();
    if (reduced) {
      renderReducedStatic();
    } else {
      ensureLoop();
    }
  }
})();
