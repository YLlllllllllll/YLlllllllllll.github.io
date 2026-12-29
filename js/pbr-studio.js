/* PBR Studio — Procedural Multi-Channel PBR Textures (Albedo / Normal / Roughness / Metalness),
   Tailored HDR PMREM Environment Probes, Custom GLSL Shaders (Dusk Sky, Photoreal Earth + Rayleigh Limb,
   Volumetric Beams), and Real-Time 3D Shatter Fracture Physics. */

import * as THREE from "./vendor/three/three.module.min.js";

function hash2(x, y) {
  let h = (Math.imul((x * 131) | 0, 374761393) + Math.imul((y * 197) | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) * 2.3283064365386963e-10;
}

function smoothNoise(x, y, periodX = 256, periodY = 256) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const x0 = ((xi % periodX) + periodX) % periodX;
  const x1 = (x0 + 1) % periodX;
  const y0 = ((yi % periodY) + periodY) % periodY;
  const y1 = (y0 + 1) % periodY;
  const a = hash2(x0, y0);
  const b = hash2(x1, y0);
  const c = hash2(x0, y1);
  const d = hash2(x1, y1);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

function fbmTileable(u, v, baseFreq, octaves = 4) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = baseFreq;
  for (let o = 0; o < octaves; o++) {
    sum += smoothNoise(u * freq, v * freq, freq, freq) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

function heightToNormalTexture(heightData, size, strength = 2.4) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dx = (heightData[y * size + xp] - heightData[y * size + xm]) * strength;
      const dy = (heightData[yp * size + x] - heightData[ym * size + x]) * strength;
      let nx = -dx;
      let ny = -dy;
      let nz = 1.0;
      const inv = 1 / Math.hypot(nx, ny, nz);
      nx *= inv; ny *= inv; nz *= inv;
      const idx = (y * size + x) * 4;
      d[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeCanvasTex(canvas, srgb = true, repeatX = 1, repeatY = 1) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/* ---------------------------------------------------------------------------
   1. Wet Rain-Slicked Highway Asphalt (Albedo + Normal + Puddle Roughness)
   --------------------------------------------------------------------------- */
export function createWetAsphaltMaps() {
  const size = 256;
  const albCanvas = document.createElement("canvas");
  albCanvas.width = albCanvas.height = size;
  const albCtx = albCanvas.getContext("2d");
  const albImg = albCtx.createImageData(size, size);

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = roughCanvas.height = size;
  const roughCtx = roughCanvas.getContext("2d");
  const roughImg = roughCtx.createImageData(size, size);

  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const puddle = fbmTileable(u, v, 4, 4);
      const grain = hash2(x * 1.37, y * 1.37) * 0.65 + fbmTileable(u, v, 32, 2) * 0.35;
      // Tire wear tracks along 3 lanes (center of lanes at u ≈ 0.21, 0.50, 0.79)
      const laneDist = Math.min(
        Math.abs(u - 0.16), Math.abs(u - 0.26),
        Math.abs(u - 0.45), Math.abs(u - 0.55),
        Math.abs(u - 0.74), Math.abs(u - 0.84)
      );
      const tirePolish = Math.max(0, 1 - laneDist / 0.045) * 0.24;
      const wetFactor = THREE.MathUtils.smoothstep(puddle + tirePolish * 0.65, 0.46, 0.68);

      const idx = (y * size + x) * 4;
      const base = 17 + grain * 18 - wetFactor * 9;
      albImg.data[idx] = Math.max(6, Math.min(255, base * 0.94));
      albImg.data[idx + 1] = Math.max(8, Math.min(255, base * 1.0));
      albImg.data[idx + 2] = Math.max(12, Math.min(255, base * 1.15));
      albImg.data[idx + 3] = 255;

      // Mirror-slick puddles (roughness ~0.06) vs damp tarmac (~0.72)
      const roughVal = THREE.MathUtils.lerp(0.74 - tirePolish * 0.3, 0.055, wetFactor);
      const rByte = Math.round(Math.max(12, Math.min(245, roughVal * 255)));
      roughImg.data[idx] = rByte;
      roughImg.data[idx + 1] = rByte;
      roughImg.data[idx + 2] = rByte;
      roughImg.data[idx + 3] = 255;

      // Puddles flatten micro-gravel bumps!
      height[y * size + x] = grain * (1 - wetFactor * 0.85);
    }
  }
  albCtx.putImageData(albImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);

  // Crisp shoulder lines (warm reflective gold-amber) & dashed lane dividers (cool cyan-white)
  const sw = Math.max(3, Math.round(size * 0.014));
  albCtx.fillStyle = "rgba(244, 186, 82, 0.88)";
  albCtx.fillRect(Math.round(size * 0.045), 0, sw, size);
  albCtx.fillRect(Math.round(size * 0.955) - sw, 0, sw, size);

  albCtx.fillStyle = "rgba(218, 240, 255, 0.86)";
  const div1 = Math.round(size * 0.352);
  const div2 = Math.round(size * 0.648);
  const stepY = Math.round(size * 0.25);
  const dashH = Math.round(size * 0.12);
  for (let y = Math.round(size * 0.035); y < size; y += stepY) {
    albCtx.fillRect(div1 - 2, y, 4, dashH);
    albCtx.fillRect(div2 - 2, y, 4, dashH);
  }
  // Reflective paint has slightly lower roughness
  roughCtx.fillStyle = "rgb(75,75,75)";
  roughCtx.fillRect(Math.round(size * 0.045), 0, sw, size);
  roughCtx.fillRect(Math.round(size * 0.955) - sw, 0, sw, size);

  const map = makeCanvasTex(albCanvas, true, 1, 16);
  const roughnessMap = makeCanvasTex(roughCanvas, false, 1, 16);
  const normalMap = heightToNormalTexture(height, size, 3.2);
  normalMap.repeat.set(1, 16);
  return { map, roughnessMap, normalMap };
}

/* ---------------------------------------------------------------------------
   2. Brushed Aerospace Titanium Panels (Hull Plates, Seams, Rivets)
   --------------------------------------------------------------------------- */
export function createTitaniumPanelMaps() {
  const size = 256;
  const albC = document.createElement("canvas");
  albC.width = albC.height = size;
  const alb = albC.getContext("2d");

  const rghC = document.createElement("canvas");
  rghC.width = rghC.height = size;
  const rgh = rghC.getContext("2d");

  const height = new Float32Array(size * size);

  // Panel grid with slight per-panel albedo/roughness shift (huge anti-plastic cue!)
  const cols = 4, rows = 4;
  const pw = size / cols, ph = size / rows;
  for (let py = 0; py < rows; py++) {
    for (let px = 0; px < cols; px++) {
      const shade = 166 + Math.floor(hash2(px * 7.1, py * 13.3) * 34);
      alb.fillStyle = `rgb(${shade - 4}, ${shade}, ${shade + 10})`;
      alb.fillRect(px * pw, py * ph, pw, ph);
      const rVal = 64 + Math.floor(hash2(px * 19.7, py * 5.3) * 44);
      rgh.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
      rgh.fillRect(px * pw, py * ph, pw, ph);
    }
  }

  // Fine directional brushed streaks
  for (let i = 0; i < 650; i++) {
    const y = Math.random() * size;
    const x = Math.random() * size;
    const len = 14 + Math.random() * 45;
    const bright = Math.random() > 0.5;
    alb.fillStyle = bright ? "rgba(255,255,255,0.045)" : "rgba(15,22,35,0.055)";
    alb.fillRect(x, y, len, 1);
  }

  // Deep machined seams & rivets
  alb.strokeStyle = "rgba(18, 24, 34, 0.72)";
  alb.lineWidth = 1.4;
  rgh.strokeStyle = "rgb(190,190,190)";
  rgh.lineWidth = 2;
  for (let i = 0; i <= cols; i++) {
    alb.beginPath(); alb.moveTo(i * pw, 0); alb.lineTo(i * pw, size); alb.stroke();
    rgh.beginPath(); rgh.moveTo(i * pw, 0); rgh.lineTo(i * pw, size); rgh.stroke();
  }
  for (let j = 0; j <= rows; j++) {
    alb.beginPath(); alb.moveTo(0, j * ph); alb.lineTo(size, j * ph); alb.stroke();
    rgh.beginPath(); rgh.moveTo(0, j * ph); rgh.lineTo(size, j * ph); rgh.stroke();
  }
  // Rivets along panel corners
  alb.fillStyle = "rgba(32, 40, 52, 0.65)";
  for (let py = 0; py < rows; py++) {
    for (let px = 0; px < cols; px++) {
      const rx = px * pw, ry = py * ph;
      for (const [dx, dy] of [[6, 6], [pw - 6, 6], [6, ph - 6], [pw - 6, ph - 6], [pw * 0.5, 6], [pw * 0.5, ph - 6]]) {
        alb.beginPath(); alb.arc(rx + dx, ry + dy, 1.4, 0, Math.PI * 2); alb.fill();
      }
    }
  }

  // Height field for normal map (brushed micro-grain + recessed seams)
  for (let y = 0; y < size; y++) {
    const seamY = (y % ph < 2 || y % ph > ph - 2) ? 0.15 : 0.78;
    for (let x = 0; x < size; x++) {
      const seamX = (x % pw < 2 || x % pw > pw - 2) ? 0.15 : 0.78;
      const brush = smoothNoise(x * 0.04, y * 0.85, 32, 256) * 0.14;
      height[y * size + x] = Math.min(seamX, seamY) + brush;
    }
  }

  return {
    map: makeCanvasTex(albC, true, 2, 2),
    roughnessMap: makeCanvasTex(rghC, false, 2, 2),
    normalMap: (() => { const n = heightToNormalTexture(height, size, 2.6); n.repeat.set(2, 2); return n; })(),
  };
}

/* ---------------------------------------------------------------------------
   3. Crinkled Gold Kapton MLI Thermal Foil (Spacecraft Insulation)
   --------------------------------------------------------------------------- */
export function createGoldFoilMaps() {
  const size = 256;
  const albC = document.createElement("canvas");
  albC.width = albC.height = size;
  const alb = albC.getContext("2d");
  const img = alb.createImageData(size, size);
  const height = new Float32Array(size * size);

  // Multi-scale angular crinkle ridges (triangular/diamond folds)
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const n1 = Math.abs(fbmTileable(u, v, 8, 3) - 0.5) * 2.0;
      const n2 = Math.abs(fbmTileable(u + 0.37, v + 0.19, 16, 2) - 0.5) * 2.0;
      const ridge = 1.0 - (n1 * 0.65 + n2 * 0.35);
      height[y * size + x] = ridge;
      const idx = (y * size + x) * 4;
      const g = 0.62 + ridge * 0.38;
      img.data[idx] = Math.round(245 * g);
      img.data[idx + 1] = Math.round(182 * g);
      img.data[idx + 2] = Math.round(52 * g);
      img.data[idx + 3] = 255;
    }
  }
  alb.putImageData(img, 0, 0);
  return {
    map: makeCanvasTex(albC, true, 2, 2),
    normalMap: (() => { const n = heightToNormalTexture(height, size, 5.2); n.repeat.set(2, 2); return n; })(),
  };
}

/* ---------------------------------------------------------------------------
   4. Photovoltaic Solar Array Cells (Space Station Wings)
   --------------------------------------------------------------------------- */
export function createSolarPanelMaps() {
  const size = 256;
  const albC = document.createElement("canvas");
  albC.width = albC.height = size;
  const ctx = albC.getContext("2d");
  const height = new Float32Array(size * size);

  ctx.fillStyle = "#0a1732";
  ctx.fillRect(0, 0, size, size);

  const cellsX = 8, cellsY = 4;
  const cw = size / cellsX, ch = size / cellsY;
  for (let j = 0; j < cellsY; j++) {
    for (let i = 0; i < cellsX; i++) {
      const tint = Math.floor(hash2(i * 3.7, j * 9.1) * 16);
      ctx.fillStyle = `rgb(${12 + tint * 0.4}, ${30 + tint * 0.7}, ${74 + tint * 1.4})`;
      ctx.fillRect(i * cw + 2, j * ch + 2, cw - 4, ch - 4);
      // Fine silver busbars
      ctx.fillStyle = "rgba(198, 224, 255, 0.38)";
      ctx.fillRect(i * cw + cw * 0.32, j * ch + 2, 1.2, ch - 4);
      ctx.fillRect(i * cw + cw * 0.68, j * ch + 2, 1.2, ch - 4);
      // Micro grid lines
      ctx.fillStyle = "rgba(130, 175, 235, 0.16)";
      for (let k = 1; k < 6; k++) {
        ctx.fillRect(i * cw + 2, j * ch + (ch / 6) * k, cw - 4, 0.8);
      }
    }
  }
  for (let y = 0; y < size; y++) {
    const gy = (y % ch < 2 || y % ch > ch - 2) ? 0.2 : 0.8;
    for (let x = 0; x < size; x++) {
      const gx = (x % cw < 2 || x % cw > cw - 2) ? 0.2 : 0.8;
      height[y * size + x] = Math.min(gx, gy);
    }
  }

  return {
    map: makeCanvasTex(albC, true, 4, 2),
    normalMap: (() => { const n = heightToNormalTexture(height, size, 2.2); n.repeat.set(4, 2); return n; })(),
  };
}

/* ---------------------------------------------------------------------------
   5. Carbon Fiber 2x2 Twill Weave (EV Splitter / Spoiler / Spacecraft)
   --------------------------------------------------------------------------- */
export function createCarbonFiberMaps() {
  const size = 128;
  const albC = document.createElement("canvas");
  albC.width = albC.height = size;
  const ctx = albC.getContext("2d");
  const img = ctx.createImageData(size, size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tx = Math.floor(x / 4);
      const ty = Math.floor(y / 4);
      const diag = (tx + ty) % 4 < 2;
      const fx = (x % 4) / 4;
      const fy = (y % 4) / 4;
      const sheen = diag ? Math.sin(fx * Math.PI) : Math.sin(fy * Math.PI);
      const v = (diag ? 26 : 16) + sheen * 22;
      const idx = (y * size + x) * 4;
      img.data[idx] = v * 0.96;
      img.data[idx + 1] = v * 1.0;
      img.data[idx + 2] = v * 1.08;
      img.data[idx + 3] = 255;
      height[y * size + x] = 0.4 + sheen * 0.5;
    }
  }
  ctx.putImageData(img, 0, 0);
  return {
    map: makeCanvasTex(albC, true, 6, 6),
    normalMap: (() => { const n = heightToNormalTexture(height, size, 1.8); n.repeat.set(6, 6); return n; })(),
  };
}

/* ---------------------------------------------------------------------------
   6. Gothic-Arcane Stone & Bronze Runic Cathedral Floor (Vampire Survivors / Hades Mood)
   Rich weathered obsidian-indigo flagstones, deeply beveled mortar joints, antique bronze
   inlay medallions, and ultra-subtle low-glare arcane runes tiled across a huge 144m world.
   --------------------------------------------------------------------------- */
export function createSiliconDieMaps() {
  const size = 256;
  const albC = document.createElement("canvas");
  albC.width = albC.height = size;
  const alb = albC.getContext("2d");

  const rghC = document.createElement("canvas");
  rghC.width = rghC.height = size;
  const rgh = rghC.getContext("2d");

  const emC = document.createElement("canvas");
  emC.width = emC.height = size;
  const em = emC.getContext("2d");

  const height = new Float32Array(size * size);

  // Dark weathered stone base with organic mineral noise
  const albImg = alb.createImageData(size, size);
  const rghImg = rgh.createImageData(size, size);
  const rows = 4;
  const rowH = size / rows;
  const cols = 4;
  const colW = size / cols;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const row = Math.floor(y / rowH);
    const localY = y - row * rowH;
    const stagger = (row % 2) * (colW * 0.5);

    for (let x = 0; x < size; x++) {
      const u = x / size;
      const sx = (x + stagger) % size;
      const col = Math.floor(sx / colW);
      const localX = sx - col * colW;

      // Per-flagstone subtle color & weathering seed
      const stoneSeed = hash2(col * 7.3 + row * 19.1, row * 11.7 + 3.1);
      const stoneWarm = hash2(col * 13.1, row * 5.9);
      const macro = fbmTileable(u, v, 6, 3);
      const fine = fbmTileable(u + 0.21, v + 0.43, 18, 2);

      // Mortar seam + beveled stone edge profile
      const edgeX = Math.min(localX, colW - localX);
      const edgeY = Math.min(localY, rowH - localY);
      const edge = Math.min(edgeX, edgeY);
      const inMortar = edge < 3.5;
      const bevel = Math.min(1, Math.max(0, (edge - 3.5) / 7.5));

      // Subtle dark slate-indigo stone palette (high readability + rich gothic texture!)
      let r, g, b, rough, h;
      if (inMortar) {
        // Dark indigo-moss crevice mortar
        r = 12 + fine * 7;
        g = 15 + fine * 9;
        b = 22 + fine * 11;
        rough = 0.96;
        h = 0.14 + fine * 0.06;
      } else {
        const lum = (27 + stoneSeed * 15 + (macro - 0.5) * 14 + (fine - 0.5) * 8) * (0.78 + bevel * 0.22);
        const warmShift = (stoneWarm - 0.5) * 6;
        r = lum * 0.95 + warmShift;
        g = lum * 1.01 + warmShift * 0.4;
        b = lum * 1.24 - warmShift * 0.3;
        // Occasional subtle mossy-teal stone tint in recessed pockets
        if (macro > 0.66 && bevel < 0.7) {
          g += 5;
          b += 4;
        }
        rough = 0.72 + (1 - fine) * 0.2 - bevel * 0.06;
        h = 0.45 + bevel * 0.38 + (macro - 0.5) * 0.16 + (fine - 0.5) * 0.09;
      }

      const idx = (y * size + x) * 4;
      albImg.data[idx] = Math.max(0, Math.min(255, Math.round(r)));
      albImg.data[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      albImg.data[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
      albImg.data[idx + 3] = 255;

      const rv = Math.max(0, Math.min(255, Math.round(rough * 255)));
      rghImg.data[idx] = rv;
      rghImg.data[idx + 1] = rv;
      rghImg.data[idx + 2] = rv;
      rghImg.data[idx + 3] = 255;
      height[y * size + x] = h;
    }
  }
  alb.putImageData(albImg, 0, 0);
  rgh.putImageData(rghImg, 0, 0);

  // Subtle hand-carved cracks across random flagstones
  alb.strokeStyle = "rgba(8, 11, 18, 0.55)";
  alb.lineWidth = 1.2;
  for (let c = 0; c < 14; c++) {
    let cx = hash2(c * 3.1, 1.7) * size;
    let cy = hash2(2.9, c * 4.3) * size;
    alb.beginPath();
    alb.moveTo(cx, cy);
    for (let s = 0; s < 4; s++) {
      cx += (hash2(c + s * 2.1, s * 7.3) - 0.5) * (size * 0.055);
      cy += (hash2(s * 5.7, c + s * 3.3) - 0.5) * (size * 0.055);
      alb.lineTo(cx, cy);
    }
    alb.stroke();
  }

  // Tarnished antique bronze inlaid geometric cathedral border & runic diamond accents
  const pad = Math.round(size * 0.036);
  const rad = Math.round(size * 0.135);
  const dia = Math.round(size * 0.165);
  alb.strokeStyle = "rgba(182, 148, 86, 0.26)";
  alb.lineWidth = 1.6;
  alb.strokeRect(pad, pad, size - pad * 2, size - pad * 2);

  // Center antique bronze compass rosette inlaid in the stonework
  const mid = size * 0.5;
  alb.strokeStyle = "rgba(188, 152, 88, 0.22)";
  alb.lineWidth = 1.5;
  alb.beginPath();
  alb.arc(mid, mid, rad, 0, Math.PI * 2);
  alb.stroke();
  alb.beginPath();
  alb.moveTo(mid, mid - dia); alb.lineTo(mid + dia, mid);
  alb.lineTo(mid, mid + dia); alb.lineTo(mid - dia, mid);
  alb.closePath();
  alb.stroke();

  // Gentle, eye-comfortable arcane emissive inlay (barely glowing bronze-teal rune nodes)
  em.fillStyle = "#000000";
  em.fillRect(0, 0, size, size);
  em.strokeStyle = "rgba(110, 195, 185, 0.24)";
  em.lineWidth = 1.2;
  em.beginPath();
  em.arc(mid, mid, rad, 0, Math.PI * 2);
  em.stroke();
  em.fillStyle = "rgba(218, 178, 96, 0.34)";
  for (const [rx, ry] of [[mid, mid - dia], [mid + dia, mid], [mid, mid + dia], [mid - dia, mid], [pad, pad], [size - pad, pad], [pad, size - pad], [size - pad, size - pad]]) {
    em.beginPath();
    em.arc(rx, ry, 2.2, 0, Math.PI * 2);
    em.fill();
  }

  return {
    map: makeCanvasTex(albC, true, 16, 16),
    roughnessMap: makeCanvasTex(rghC, false, 16, 16),
    emissiveMap: makeCanvasTex(emC, true, 16, 16),
    normalMap: (() => { const n = heightToNormalTexture(height, size, 2.8); n.repeat.set(16, 16); return n; })(),
  };
}

/* ---------------------------------------------------------------------------
   7. Tailored HDR PMREM Environment Probes (On-Demand + Legacy Bundle)
   --------------------------------------------------------------------------- */
const PROBE_CONFIGS = {
  dusk: {
    bg: 0x090d1a,
    lights: [
      { p: [0, 2.2, -16], s: [24, 6], c: 0xff8644, i: 3.4, look: true },
      { p: [0, 5.8, -15], s: [22, 5], c: 0x3b68c8, i: 1.8, look: true },
      { p: [0, 14, 0], s: [20, 20], c: 0x264178, i: 1.3, look: true },
      { p: [-12, 6, 4], s: [12, 3], c: 0x7ce6d4, i: 1.7, look: true },
      { p: [12, 6, 4], s: [12, 3], c: 0xffb366, i: 2.0, look: true },
      { p: [0, -10, 0], s: [24, 24], c: 0x101829, i: 0.9, look: true },
    ],
  },
  orbit: {
    bg: 0x02040a,
    lights: [
      { p: [16, 9, 10], s: [3.2], c: 0xfff3dd, i: 7.5, sphere: true },
      { p: [0, -12, -2], s: [28, 28], c: 0x2a76d4, i: 2.2, look: true },
      { p: [-10, -8, -8], s: [16, 12], c: 0x7ce6d4, i: 1.4, look: true },
      { p: [-14, 10, -10], s: [10, 6], c: 0x2d436e, i: 0.7, look: true },
    ],
  },
  silicon: {
    bg: 0x111724,
    lights: [
      { p: [-10, 14, 10], s: [18, 5], c: 0x9fdcd4, i: 1.45, look: true },
      { p: [12, 12, -10], s: [18, 5], c: 0xe6cb8c, i: 1.5, look: true },
      { p: [0, 16, 0], s: [14, 14], c: 0xc8d6ec, i: 1.05, look: true },
      { p: [0, -12, 0], s: [20, 20], c: 0x1d283b, i: 0.85, look: true },
    ],
  },
};

const pmremCache = new WeakMap();
export function buildEnvironmentProbe(renderer, kind) {
  const panels = PROBE_CONFIGS[kind] || PROBE_CONFIGS.silicon;
  let pmrem = pmremCache.get(renderer);
  if (!pmrem) {
    pmrem = new THREE.PMREMGenerator(renderer);
    pmremCache.set(renderer, pmrem);
  }
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(panels.bg);
  for (const p of panels.lights) {
    const geo = p.sphere
      ? new THREE.SphereGeometry(p.s[0], 14, 10)
      : new THREE.PlaneGeometry(p.s[0], p.s[1]);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(p.c).multiplyScalar(p.i),
      side: THREE.DoubleSide,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(p.p[0], p.p[1], p.p[2]);
    if (p.look) m.lookAt(0, 0, 0);
    envScene.add(m);
  }
  const rt = pmrem.fromScene(envScene, 0.035);
  envScene.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) o.material.dispose();
  });
  return rt.texture;
}

export function buildEnvironmentProbes(renderer) {
  return {
    dusk: buildEnvironmentProbe(renderer, "dusk"),
    orbit: buildEnvironmentProbe(renderer, "orbit"),
    silicon: buildEnvironmentProbe(renderer, "silicon"),
  };
}

/* ---------------------------------------------------------------------------
   8. Custom GLSL Volumetric Dusk Coastal Sky Dome Shader
   --------------------------------------------------------------------------- */
export function createDuskSkyMesh() {
  const geo = new THREE.SphereGeometry(260, 48, 32);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(-0.34, 0.13, -0.93).normalize() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      varying vec3 vWorldDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0, a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.05;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vWorldDir);
        float h = clamp(d.y, -0.2, 1.0);

        // Twilight Rayleigh sky gradient
        vec3 zenith = vec3(0.025, 0.048, 0.115);
        vec3 midSky = vec3(0.095, 0.145, 0.275);
        vec3 horizon = vec3(0.72, 0.31, 0.15);
        vec3 below = vec3(0.025, 0.032, 0.055);

        vec3 col = mix(horizon, midSky, smoothstep(0.0, 0.24, h));
        col = mix(col, zenith, smoothstep(0.20, 0.72, h));
        col = mix(below, col, smoothstep(-0.04, 0.02, h));

        // Low dusk sun disc + Mie atmospheric aureole (cinema balanced, no flashbang clip)
        float sunCos = max(dot(d, uSunDir), 0.0);
        col += vec3(0.92, 0.36, 0.14) * pow(sunCos, 5.5) * 0.48;
        col += vec3(1.15, 0.62, 0.32) * pow(sunCos, 42.0) * 0.58;
        col += vec3(1.45, 1.05, 0.68) * smoothstep(0.9986, 0.9996, sunCos);

        // Layered twilight clouds illuminated from underneath by sun
        if (d.y > 0.015) {
          vec2 uv = d.xz / (d.y + 0.16) * 1.45 + vec2(uTime * 0.014, -uTime * 0.008);
          float c = fbm(uv * 2.1);
          float cloudMask = smoothstep(0.47, 0.76, c) * smoothstep(0.015, 0.16, d.y) * smoothstep(0.82, 0.18, d.y);
          vec3 cloudLit = mix(vec3(0.11, 0.14, 0.24), vec3(0.95, 0.46, 0.24), pow(sunCos, 2.5));
          col = mix(col, cloudLit, cloudMask * 0.68);
        }

        // Crisp high-altitude stars
        if (d.y > 0.22) {
          vec2 sUv = floor(d.xz / (d.y + 0.35) * 260.0);
          float st = hash(sUv);
          if (st > 0.9962) {
            float tw = 0.55 + 0.45 * sin(uTime * 2.4 + st * 90.0);
            col += vec3(0.75, 0.88, 1.0) * tw * smoothstep(0.22, 0.55, d.y) * 0.85;
          }
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return new THREE.Mesh(geo, mat);
}

/* ---------------------------------------------------------------------------
   9. Custom GLSL Photoreal Earth + Rayleigh Atmospheric Limb (Orbital Dock)
   --------------------------------------------------------------------------- */
export function createPhotorealEarth(radius = 36) {
  const group = new THREE.Group();
  const sunDir = new THREE.Vector3(0.76, 0.44, 0.48).normalize();

  const surfaceMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: sunDir },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vPosW;
      varying vec3 vObjPos;
      void main() {
        vObjPos = normalize(position);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vPosW = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      varying vec3 vNormalW;
      varying vec3 vPosW;
      varying vec3 vObjPos;

      float hash3(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }
      float noise3(vec3 x) {
        vec3 i = floor(x);
        vec3 f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(hash3(i + vec3(0,0,0)), hash3(i + vec3(1,0,0)), f.x),
              mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
          mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x),
              mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y),
          f.z
        );
      }
      float fbm3(vec3 p) {
        float v = 0.0, a = 0.5;
        for (int i = 0; i < 3; i++) {
          v += a * noise3(p);
          p *= 2.08;
          a *= 0.5;
        }
        return v * 1.142857;
      }

      void main() {
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(cameraPosition - vPosW);
        vec3 L = normalize(uSunDir);

        float rot = uTime * 0.012;
        mat2 R = mat2(cos(rot), -sin(rot), sin(rot), cos(rot));
        vec3 sp = vObjPos;
        sp.xz = R * sp.xz;

        float elev = fbm3(sp * 3.4);
        float landMask = smoothstep(0.51, 0.545, elev);
        float mountain = smoothstep(0.62, 0.78, elev);

        vec3 deepOcean = vec3(0.025, 0.09, 0.24);
        vec3 shallowOcean = vec3(0.04, 0.22, 0.38);
        vec3 oceanCol = mix(deepOcean, shallowOcean, smoothstep(0.36, 0.51, elev));

        vec3 forest = vec3(0.11, 0.22, 0.14);
        vec3 desert = vec3(0.46, 0.38, 0.26);
        vec3 landCol = mix(forest, desert, smoothstep(0.42, 0.65, fbm3(sp * 6.5 + 4.0)));
        landCol = mix(landCol, vec3(0.75, 0.78, 0.82), mountain * 0.7);
        vec3 surface = mix(oceanCol, landCol, landMask);

        // High-contrast swirling cyclonic cloud deck (fast 2-pass warp)
        vec3 cp = sp;
        cp.xz = mat2(cos(uTime * 0.008), -sin(uTime * 0.008), sin(uTime * 0.008), cos(uTime * 0.008)) * cp.xz;
        float warp = fbm3(cp * 3.1 + vec3(1.7, -0.9, 2.3));
        float swirl = fbm3(cp * 6.8 + vec3(warp * 1.55, -warp * 0.9, warp * 1.25));
        float clouds = smoothstep(0.49, 0.72, swirl);

        float ndl = dot(N, L);
        float day = smoothstep(-0.14, 0.16, ndl);
        float diff = max(ndl, 0.0);

        // Ocean sun-glint specular
        vec3 H = normalize(L + V);
        float oceanSpec = pow(max(dot(N, H), 0.0), 48.0) * (1.0 - landMask) * (1.0 - clouds * 0.9) * day;

        vec3 dayCol = surface * (0.05 + diff * 1.05) + vec3(1.05, 0.9, 0.72) * oceanSpec * 0.85;
        dayCol = mix(dayCol, vec3(0.92, 0.95, 1.0) * (0.11 + diff * 0.98), clouds * 0.88);

        // Sunset terminator warm scatter
        float term = exp(-pow(ndl * 6.5, 2.0));
        dayCol += vec3(0.95, 0.36, 0.12) * term * 0.28;

        // Golden night-side city lights on land (computed only on night side!)
        vec3 nightCol = vec3(0.01, 0.02, 0.05);
        if (day < 0.98 && landMask > 0.05) {
          float cityNoise = noise3(sp * 26.0) * 0.65 + noise3(sp * 52.0) * 0.35;
          float cities = smoothstep(0.66, 0.80, cityNoise) * landMask * (1.0 - clouds * 0.75) * (1.0 - day);
          nightCol += vec3(1.4, 0.95, 0.42) * cities * 1.3;
        }

        // Atmospheric Rayleigh Fresnel rim
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.4);
        vec3 atmo = vec3(0.24, 0.62, 1.25) * fresnel * (0.28 + 0.85 * day);

        vec3 finalCol = mix(nightCol, dayCol, day) + atmo;
        gl_FragColor = vec4(finalCol, 1.0);
      }
    `,
  });

  const earthMesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 36), surfaceMat);
  group.add(earthMesh);

  // Outer additive Rayleigh scattering halo shell
  const haloMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
    uniforms: { uSunDir: { value: sunDir } },
    vertexShader: /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vPosW;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vPosW = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      varying vec3 vNormalW;
      varying vec3 vPosW;
      void main() {
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(cameraPosition - vPosW);
        float rim = pow(clamp(0.66 - dot(N, V), 0.0, 1.0), 3.2);
        float sunSide = smoothstep(-0.35, 0.45, dot(-N, normalize(uSunDir)));
        vec3 col = mix(vec3(0.18, 0.55, 1.15), vec3(0.45, 0.82, 1.45), rim);
        gl_FragColor = vec4(col * rim * (0.25 + 0.95 * sunSide) * 1.35, 1.0);
      }
    `,
  });
  const haloMesh = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.055, 48, 36), haloMat);
  group.add(haloMesh);

  return { group, surfaceMat };
}

/* ---------------------------------------------------------------------------
   10. Real-Time 3D Shatter Fracture System (GPT-Ada "Bite Size Town" Inspired)
   Instanced physical metallic/emissive shards with gravity, spin & floor bounce.
   --------------------------------------------------------------------------- */
export class FractureSystem {
  constructor(scene, maxShards = 220) {
    this.max = maxShards;
    this.shards = [];
    this.dummy = new THREE.Object3D();
    this.tmpColor = new THREE.Color();

    const geo = new THREE.OctahedronGeometry(0.18, 0);
    // Flatten slightly into sharp metallic armor plates
    geo.scale(1.35, 0.45, 1.0);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 0.85,
      roughness: 0.24,
      emissive: new THREE.Color(0x222222),
      emissiveIntensity: 0.5,
    });

    this.mesh = new THREE.InstancedMesh(geo, mat, maxShards);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.count = 0;
    scene.add(this.mesh);
  }

  burst(pos, colorHex, count = 18, speed = 7.5, floorY = 0.06, gravity = 15) {
    for (let i = 0; i < count; i++) {
      if (this.shards.length >= this.max) this.shards.shift();
      const ang = Math.random() * Math.PI * 2;
      const elev = 0.25 + Math.random() * 0.95;
      const sp = speed * (0.45 + Math.random() * 0.85);
      this.shards.push({
        x: pos.x + (Math.random() - 0.5) * 0.5,
        y: pos.y + (Math.random() - 0.5) * 0.4,
        z: pos.z + (Math.random() - 0.5) * 0.5,
        vx: Math.cos(ang) * sp,
        vy: elev * sp,
        vz: Math.sin(ang) * sp,
        rx: Math.random() * 6.28,
        ry: Math.random() * 6.28,
        rz: Math.random() * 6.28,
        vrx: (Math.random() - 0.5) * 14,
        vry: (Math.random() - 0.5) * 14,
        vrz: (Math.random() - 0.5) * 14,
        scale: 0.55 + Math.random() * 1.05,
        life: 0.65 + Math.random() * 0.65,
        maxLife: 1.3,
        floorY,
        gravity,
        color: colorHex,
      });
    }
  }

  clear() {
    this.shards.length = 0;
    this.mesh.count = 0;
  }

  update(dt) {
    let alive = 0;
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const s = this.shards[i];
      s.life -= dt;
      if (s.life <= 0) {
        this.shards.splice(i, 1);
        continue;
      }
      s.vy -= s.gravity * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      if (s.y < s.floorY) {
        s.y = s.floorY;
        s.vy = Math.abs(s.vy) * 0.42;
        s.vx *= 0.72;
        s.vz *= 0.72;
      }
      s.rx += s.vrx * dt;
      s.ry += s.vry * dt;
      s.rz += s.vrz * dt;

      const fade = Math.min(1, s.life * 2.2) * s.scale;
      this.dummy.position.set(s.x, s.y, s.z);
      this.dummy.rotation.set(s.rx, s.ry, s.rz);
      this.dummy.scale.setScalar(fade);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(alive, this.dummy.matrix);
      this.tmpColor.setHex(s.color);
      this.mesh.setColorAt(alive, this.tmpColor);
      alive++;
    }
    this.mesh.count = alive;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}
