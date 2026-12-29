/**
 * DSP-inspired body textures — baked on demand in resumable 2–3.5 ms slices.
 * Zero startup warm-up, zero >50 ms long tasks, zero work under reduced motion.
 */
window.DSPTextures = (() => {
  const SIZE = 256;
  const cache = new Map();
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const stats = {
    bakedCount: 0,
    slicesRun: 0,
    totalMs: 0,
    maxSliceMs: 0,
  };

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function hash(x, y, z) {
    let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 1442695041)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) * 2.3283064365386963e-10;
  }

  function smoothNoise(x, y, z) {
    const x0 = Math.floor(x); const y0 = Math.floor(y); const z0 = Math.floor(z);
    const fx = x - x0; const fy = y - y0; const fz = z - z0;
    const u = fx * fx * (3 - 2 * fx);
    const v = fy * fy * (3 - 2 * fy);
    const w = fz * fz * (3 - 2 * fz);
    const n000 = hash(x0, y0, z0);
    const n100 = hash(x0 + 1, y0, z0);
    const n010 = hash(x0, y0 + 1, z0);
    const n110 = hash(x0 + 1, y0 + 1, z0);
    const n001 = hash(x0, y0, z0 + 1);
    const n101 = hash(x0 + 1, y0, z0 + 1);
    const n011 = hash(x0, y0 + 1, z0 + 1);
    const n111 = hash(x0 + 1, y0 + 1, z0 + 1);
    const x00 = n000 * (1 - u) + n100 * u;
    const x10 = n010 * (1 - u) + n110 * u;
    const x01 = n001 * (1 - u) + n101 * u;
    const x11 = n011 * (1 - u) + n111 * u;
    const y0v = x00 * (1 - v) + x10 * v;
    const y1v = x01 * (1 - v) + x11 * v;
    return y0v * (1 - w) + y1v * w;
  }

  function fbm(x, y, z, oct = 5) {
    let a = 0;
    let amp = 0.5;
    let f = 1;
    for (let i = 0; i < oct; i++) {
      a += amp * smoothNoise(x * f, y * f, z * f);
      f *= 2;
      amp *= 0.5;
    }
    return a;
  }

  function makeCanvas() {
    const c = document.createElement("canvas");
    c.width = SIZE;
    c.height = SIZE;
    return c;
  }

  function biomeColor(biome, n, h, lat) {
    switch (biome) {
      case "mediterranean": {
        if (h > 0.62) return [210, 215, 200];
        if (h > 0.48) return [70, 130, 75];
        if (h > 0.4) return [120, 150, 70];
        if (n < 0.42) return [35, 90, 160];
        return [194, 178, 128];
      }
      case "arid": {
        if (n < 0.38) return [40, 80, 120];
        if (h > 0.65) return [160, 140, 110];
        return [194, 150, 90];
      }
      case "ice": {
        if (Math.abs(lat) > 0.72 || h > 0.58) return [230, 240, 255];
        if (n < 0.45) return [60, 110, 170];
        return [180, 200, 210];
      }
      case "lava": {
        if (h > 0.7) return [40, 30, 30];
        if (h > 0.55) return [90, 40, 20];
        if (n > 0.62) return [255, 120, 40];
        return [180, 50, 20];
      }
      case "ocean": {
        if (n < 0.72) return [25, 80, 150];
        if (h > 0.55) return [60, 120, 70];
        return [200, 190, 140];
      }
      case "ashen": {
        if (n < 0.4) return [50, 70, 90];
        if (h > 0.6) return [90, 95, 100];
        return [120, 115, 105];
      }
      case "pandora": {
        if (n < 0.4) return [20, 60, 120];
        if (h > 0.55) return [40, 160, 120];
        return [80, 200, 160];
      }
      case "gas": {
        const band = Math.sin(lat * 14 + n * 3) * 0.5 + 0.5;
        return [210 * band + 180 * (1 - band), 160 * band + 140 * (1 - band), 100 * band + 160 * (1 - band)];
      }
      case "gas_blue": {
        const band = Math.sin(lat * 16 + n * 4) * 0.5 + 0.5;
        return [120 * band + 70 * (1 - band), 150 * band + 90 * (1 - band), 200 * band + 140 * (1 - band)];
      }
      case "gas_cream": {
        const band = Math.sin(lat * 12 + n * 5) * 0.5 + 0.5;
        return [230 * band + 190 * (1 - band), 210 * band + 150 * (1 - band), 170 * band + 110 * (1 - band)];
      }
      default: {
        if (n < 0.45) return [30, 90, 150];
        if (h > 0.55) return [70, 130, 70];
        return [160, 140, 100];
      }
    }
  }

  function makePlanetSampler(biome, seed) {
    const s = seed * 0.01;
    const polarBiome = biome === "mediterranean" || biome === "ocean" || biome === "pandora";
    const allowClouds = biome !== "lava" && !String(biome).startsWith("gas");
    return (nx, ny, nz) => {
      const lat = ny;
      const n = fbm(nx * 2.2 + s, ny * 2.2, nz * 2.2 + s, 4);
      const h = fbm(nx * 3.5 + 20 + s, ny * 3.5, nz * 3.5 + 9, 3);
      let col = biomeColor(biome, n, h, lat);

      if (polarBiome) {
        const absLat = Math.abs(lat);
        if (absLat > 0.78) {
          const edge = fbm(nx * 7 + s * 3, ny * 1.2 + 40, nz * 7, 3);
          const capLine = 0.90 + (edge - 0.5) * 0.10;
          if (absLat > capLine) {
            const crack = fbm(nx * 14 + 9, ny * 14, nz * 14 + s, 2);
            const t = clamp((absLat - capLine) / Math.max(1e-4, 1 - capLine), 0, 1);
            let ice = [
              200 + edge * 35 + crack * 10,
              215 + edge * 25,
              230 + (1 - edge) * 20,
            ];
            if (crack > 0.58) {
              ice = [ice[0] * 0.78, ice[1] * 0.84, ice[2] * 0.92];
            } else if (edge < 0.38) {
              ice = [ice[0] * 0.9, ice[1] * 0.92, ice[2] * 0.95];
            }
            const blend = Math.pow(t, 0.85) * (0.4 + edge * 0.55);
            col = [
              col[0] * (1 - blend) + ice[0] * blend,
              col[1] * (1 - blend) + ice[1] * blend,
              col[2] * (1 - blend) + ice[2] * blend,
            ];
          } else if (absLat > capLine - 0.06 && h > 0.52) {
            const frost = (edge - 0.55) * 2;
            if (frost > 0) {
              const k = clamp(frost, 0, 0.45);
              col = [
                col[0] * (1 - k) + 220 * k,
                col[1] * (1 - k) + 230 * k,
                col[2] * (1 - k) + 240 * k,
              ];
            }
          }
        }
      }

      if (allowClouds) {
        const clouds = fbm(nx * 4 + s * 2, ny * 2, nz * 4, 3);
        if (clouds > 0.62) {
          const k = (clouds - 0.62) / 0.38;
          col = [
            col[0] * (1 - k * 0.55) + 245 * k * 0.55,
            col[1] * (1 - k * 0.55) + 248 * k * 0.55,
            col[2] * (1 - k * 0.55) + 255 * k * 0.55,
          ];
        }
      }
      return col;
    };
  }

  function makeStarSampler(hue, seed) {
    const [hr, hg, hb] = hue;
    const s = seed * 0.02;
    return (nx, ny, nz) => {
      const gran = fbm(nx * 8 + s, ny * 8, nz * 8, 4);
      const spot = fbm(nx * 3 + 40, ny * 3, nz * 3 + s, 3);
      let r = hr; let g = hg; let b = hb;
      const gAmt = (gran - 0.45) * 40;
      r = clamp(r + gAmt, 0, 255);
      g = clamp(g + gAmt * 0.85, 0, 255);
      b = clamp(b + gAmt * 0.6, 0, 255);
      if (spot < 0.32) {
        const k = (0.32 - spot) / 0.32;
        r *= 1 - k * 0.55;
        g *= 1 - k * 0.6;
        b *= 1 - k * 0.5;
      }
      const core = Math.max(0, nz);
      r = clamp(r + core * 35, 0, 255);
      g = clamp(g + core * 28, 0, 255);
      b = clamp(b + core * 18, 0, 255);
      return [r, g, b];
    };
  }

  function makeBlackHoleSampler() {
    return (nx, ny, nz) => {
      const rim = Math.pow(1 - nz, 1.4);
      const glow = rim * 255;
      return [glow * 0.95, glow * 0.55, glow * 0.2];
    };
  }

  function finalizeSphereCanvas(c, g, img, isBlackHole) {
    g.putImageData(img, 0, 0);
    g.globalCompositeOperation = "destination-in";
    const edge = g.createRadialGradient(SIZE / 2, SIZE / 2, SIZE * 0.48, SIZE / 2, SIZE / 2, SIZE * 0.5);
    edge.addColorStop(0, "#fff");
    edge.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = edge;
    g.fillRect(0, 0, SIZE, SIZE);
    g.globalCompositeOperation = "source-over";

    if (isBlackHole) {
      g.globalCompositeOperation = "destination-out";
      g.beginPath();
      g.arc(SIZE / 2, SIZE / 2, SIZE * 0.28, 0, Math.PI * 2);
      g.fill();
      g.globalCompositeOperation = "source-over";
      g.fillStyle = "#000";
      g.beginPath();
      g.arc(SIZE / 2, SIZE / 2, SIZE * 0.28, 0, Math.PI * 2);
      g.fill();
    }
    return c;
  }

  function createBakeJob(key, sys, seed) {
    let sampleFn;
    let opts;
    let isBlackHole = false;

    if (sys.kind === "planet") {
      sampleFn = makePlanetSampler(sys.biome || "mediterranean", seed);
      opts = { ambient: 0.2, rim: 0.45 };
    } else if (sys.kind === "blackhole") {
      sampleFn = makeBlackHoleSampler();
      opts = { ambient: 0.05, rim: 0.9, emit: 0.05, light: { x: 0, y: 0, z: 1 } };
      isBlackHole = true;
    } else if (sys.kind === "neutron") {
      sampleFn = makeStarSampler([200, 220, 255], seed + 99);
      opts = { ambient: 0.55, rim: 0.15, emit: 0.75, light: { x: -0.2, y: -0.3, z: 1 } };
    } else {
      sampleFn = makeStarSampler(sys.hue || [255, 220, 150], seed);
      opts = { ambient: 0.55, rim: 0.15, emit: 0.75, light: { x: -0.2, y: -0.3, z: 1 } };
    }

    const c = makeCanvas();
    const g = c.getContext("2d");
    const img = g.createImageData(SIZE, SIZE);
    const light = opts.light || { x: -0.45, y: -0.55, z: 0.7 };
    const llen = Math.hypot(light.x, light.y, light.z) || 1;
    return {
      key,
      c,
      g,
      img,
      data: img.data,
      sampleFn,
      lx: light.x / llen,
      ly: light.y / llen,
      lz: light.z / llen,
      ambient: opts.ambient ?? 0.22,
      rim: opts.rim ?? 0.35,
      emit: opts.emit || 0,
      isBlackHole,
      row: 0,
    };
  }

  function bakeRow(job, py) {
    const inv = 2 / (SIZE - 1);
    const ny = py * inv - 1;
    const ny2 = ny * ny;
    if (ny2 > 1) return;
    const chord = Math.sqrt(1 - ny2);
    const pxStart = Math.max(0, Math.floor(((1 - chord) * 0.5) * (SIZE - 1)));
    const pxEnd = Math.min(SIZE - 1, Math.ceil(((1 + chord) * 0.5) * (SIZE - 1)));
    const { data, sampleFn, lx, ly, lz, ambient, rim, emit } = job;
    const rowOffset = py * SIZE;

    for (let px = pxStart; px <= pxEnd; px++) {
      const nx = px * inv - 1;
      const r2 = nx * nx + ny2;
      if (r2 > 1) continue;
      const nz = Math.sqrt(Math.max(0, 1 - r2));
      const col = sampleFn(nx, ny, nz);
      const ndotl = Math.max(0, nx * lx + ny * ly + nz * lz);
      const fresnel = (1 - nz) * (1 - nz) * rim;
      let shade = ambient + (1 - ambient) * ndotl + fresnel * 0.25;
      if (emit && shade < emit) shade = emit;
      const i = (rowOffset + px) * 4;
      data[i] = clamp(col[0] * shade, 0, 255);
      data[i + 1] = clamp(col[1] * shade, 0, 255);
      data[i + 2] = clamp(col[2] * shade, 0, 255);
      data[i + 3] = 255;
    }
  }

  function keyAndSeed(sys) {
    const seed = (sys.id || "x").split("").reduce((a, c) => a + c.charCodeAt(0), 0);
    let key;
    if (sys.kind === "planet") key = `planet:${sys.biome || "mediterranean"}:${seed}:v2`;
    else if (sys.kind === "blackhole") key = `bh:${seed}`;
    else if (sys.kind === "neutron") key = `ns:${seed}`;
    else key = `star:${(sys.hue || [255, 220, 150]).join(",")}:${seed}`;
    return { key, seed };
  }

  /** @type {{ key: string, sys: object, seed: number, priority: number }[]} */
  const queue = [];
  const queuedKeys = new Set();
  let activeJob = null;
  let scheduled = false;
  const startupReadyAt = performance.now() + 140;

  function scheduleSlice(delayMs = 0) {
    if (scheduled || reducedMotion || (!activeJob && !queue.length)) return;
    scheduled = true;
    const run = () => {
      const now = performance.now();
      const busyUntil = window.__DSP_BUSY_UNTIL || 0;
      const wait = Math.max(startupReadyAt - now, busyUntil - now);
      if (wait > 4) {
        scheduled = false;
        window.setTimeout(() => scheduleSlice(0), Math.min(180, Math.ceil(wait)));
        return;
      }

      if (window.requestIdleCallback) {
        window.requestIdleCallback((deadline) => {
          scheduled = false;
          const rem = typeof deadline.timeRemaining === "function" ? deadline.timeRemaining() : 3.2;
          // Strict 2–3.5 ms slice budget so texture work never creates a >50 ms long task.
          const budget = Math.min(3.5, Math.max(2.0, rem - 1.2));
          runSlice(budget);
        }, { timeout: 36 });
      } else {
        window.setTimeout(() => {
          scheduled = false;
          runSlice(3.0);
        }, 12);
      }
    };

    if (delayMs > 0) window.setTimeout(run, delayMs);
    else run();
  }

  function runSlice(budgetMs) {
    if (document.hidden || reducedMotion || window.__DSP_PAUSED) {
      if (activeJob || queue.length) scheduleSlice(260);
      return;
    }

    const t0 = performance.now();
    if (!activeJob && queue.length) {
      queue.sort((a, b) => b.priority - a.priority);
      const next = queue.shift();
      if (next && !cache.has(next.key)) {
        activeJob = createBakeJob(next.key, next.sys, next.seed);
      }
    }

    if (!activeJob) {
      if (queue.length) scheduleSlice(16);
      return;
    }

    // Bake 1–2 rows between clock checks so even under 4x CPU throttle each slice stays tiny.
    while (activeJob.row < SIZE) {
      bakeRow(activeJob, activeJob.row);
      activeJob.row += 1;
      if (performance.now() - t0 >= budgetMs) break;
    }

    if (activeJob.row >= SIZE) {
      const tex = finalizeSphereCanvas(activeJob.c, activeJob.g, activeJob.img, activeJob.isBlackHole);
      cache.set(activeJob.key, tex);
      queuedKeys.delete(activeJob.key);
      stats.bakedCount += 1;
      activeJob = null;
    }

    const elapsed = performance.now() - t0;
    stats.slicesRun += 1;
    stats.totalMs += elapsed;
    if (elapsed > stats.maxSliceMs) stats.maxSliceMs = elapsed;

    if (activeJob || queue.length) {
      scheduleSlice(0);
    }
  }

  function enqueue(sys, priority) {
    if (reducedMotion) return;
    const { key, seed } = keyAndSeed(sys);
    if (cache.has(key)) return;
    if (activeJob && activeJob.key === key) return;
    if (queuedKeys.has(key)) {
      const existing = queue.find((item) => item.key === key);
      if (existing && priority > existing.priority) existing.priority = priority;
      return;
    }
    queuedKeys.add(key);
    queue.push({ key, sys, seed, priority: priority || 0 });
    scheduleSlice(0);
  }

  function get(sys, opts = {}) {
    if (reducedMotion) return null;
    const { key, seed } = keyAndSeed(sys);
    if (cache.has(key)) return cache.get(key);

    if (opts.lazy !== false) {
      enqueue(sys, opts.priority || 0);
      return null;
    }

    // Synchronous fallback only when explicitly requested with { lazy: false }.
    const job = createBakeJob(key, sys, seed);
    for (let py = 0; py < SIZE; py++) bakeRow(job, py);
    const tex = finalizeSphereCanvas(job.c, job.g, job.img, job.isBlackHole);
    cache.set(key, tex);
    stats.bakedCount += 1;
    return tex;
  }

  /** No-op by design: full pre-warming caused startup stalls; on-demand slicing replaces it. */
  function warm() {}

  function getStats() {
    return {
      bakedCount: stats.bakedCount,
      queuedCount: queue.length + (activeJob ? 1 : 0),
      slicesRun: stats.slicesRun,
      totalMs: Math.round(stats.totalMs * 10) / 10,
      maxSliceMs: Math.round(stats.maxSliceMs * 10) / 10,
    };
  }

  return { get, warm, SIZE, getStats };
})();
