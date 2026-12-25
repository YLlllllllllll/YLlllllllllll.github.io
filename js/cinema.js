/**
 * AI Systems Cinema Studio — Zero-framework real-time WebGL 3D film engine.
 * Lazy-loaded on demand (0 KB on initial page load).
 *
 * Worlds:
 *   1. Inside Silicon  — Automotive SoC die, lifting IHS lid, 7x4K OpenCL canyon,
 *                        Shared ION Zero-Copy Vault, 70+ W4A8 Systolic NPU towers, 18 ms Gate.
 *   2. First Light     — Articulated 12-blade telescope iris, gold Kapton MLI bus,
 *                        unfolding solar wings, ion plasma plume, Rayleigh planetary limb.
 *   3. Event Horizon   — Relativistic Kerr black hole, Doppler accretion disk,
 *                        polar jets, and warped 3D spacetime geodesic funnel mesh.
 *
 * Interactive controls:
 *   Render | Mesh (hidden-line 3D wireframe) | Split Wipe (live GPU scissor compare)
 *   Interactive 3D camera orbit drag · Act chapters · Scrubber · Procedural Web Audio · Path-Traced HD MP4 toggle
 */
window.CinemaStudio = (() => {
  /* -----------------------------------------------------------------------
     Minimal Mat4 / Vec3 math (zero external deps)
     ----------------------------------------------------------------------- */
  function v3(x, y, z) { return [x, y, z]; }
  function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function mul(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function norm(a) { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function mix(a, b, t) { return a + (b - a) * t; }
  function smoothstep(e0, e1, x) { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); }

  function catmull3(p0, p1, p2, p3, u) {
    const u2 = u * u; const u3 = u2 * u;
    return [0, 1, 2].map((i) => 0.5 * (
      2 * p1[i]
      + (-p0[i] + p2[i]) * u
      + (2 * p0[i] - 5 * p1[i] + 4 * p2[i] - p3[i]) * u2
      + (-p0[i] + 3 * p1[i] - 3 * p2[i] + p3[i]) * u3
    ));
  }

  function mat4Perspective(fovDeg, aspect, near, far) {
    const f = 1 / Math.tan((fovDeg * Math.PI) / 360);
    const nf = 1 / (near - far);
    return new Float32Array([
      f / aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (far + near) * nf, -1,
      0, 0, 2 * far * near * nf, 0,
    ]);
  }

  function mat4LookAt(eye, target, up) {
    const z = norm(sub(eye, target));
    const x = norm(cross(up, z));
    const y = cross(z, x);
    return new Float32Array([
      x[0], y[0], z[0], 0,
      x[1], y[1], z[1], 0,
      x[2], y[2], z[2], 0,
      -dot(x, eye), -dot(y, eye), -dot(z, eye), 1,
    ]);
  }

  function mat4Mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) {
      for (let r = 0; r < 4; r++) {
        o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
      }
    }
    return o;
  }

  function mat4TRS(tx, ty, tz, rx, ry, rz, sx, sy, sz) {
    const cx = Math.cos(rx), sxr = Math.sin(rx);
    const cy = Math.cos(ry), syr = Math.sin(ry);
    const cz = Math.cos(rz), szr = Math.sin(rz);
    // R = Rz * Ry * Rx
    const r00 = cz * cy, r01 = cz * syr * sxr - szr * cx, r02 = cz * syr * cx + szr * sxr;
    const r10 = szr * cy, r11 = szr * syr * sxr + cz * cx, r12 = szr * syr * cx - cz * sxr;
    const r20 = -syr, r21 = cy * sxr, r22 = cy * cx;
    return new Float32Array([
      r00 * sx, r10 * sx, r20 * sx, 0,
      r01 * sy, r11 * sy, r21 * sy, 0,
      r02 * sz, r12 * sz, r22 * sz, 0,
      tx, ty, tz, 1,
    ]);
  }

  /* -----------------------------------------------------------------------
     Procedural 3D Geometry Builders (with exact triangle + wireframe edges)
     ----------------------------------------------------------------------- */
  function buildWireIndices(triIndices) {
    const edges = new Set();
    const out = [];
    for (let i = 0; i < triIndices.length; i += 3) {
      const a = triIndices[i], b = triIndices[i + 1], c = triIndices[i + 2];
      const pairs = [[a, b], [b, c], [c, a]];
      for (const [u, v] of pairs) {
        const k = u < v ? `${u}_${v}` : `${v}_${u}`;
        if (!edges.has(k)) {
          edges.add(k);
          out.push(u, v);
        }
      }
    }
    return new Uint16Array(out);
  }

  function createBoxGeo() {
    const pos = [], nrm = [], idx = [];
    const faces = [
      [[0, 0, 1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]],
      [[0, 0, -1], [1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]],
      [[0, 1, 0], [-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]],
      [[0, -1, 0], [-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]],
      [[1, 0, 0], [1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]],
      [[-1, 0, 0], [-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]],
    ];
    faces.forEach((f, fi) => {
      const [n, a, b, c, d] = f;
      const base = fi * 4;
      for (const p of [a, b, c, d]) {
        pos.push(p[0] * 0.5, p[1] * 0.5, p[2] * 0.5);
        nrm.push(n[0], n[1], n[2]);
      }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    });
    return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), idx: new Uint16Array(idx), wire: buildWireIndices(idx) };
  }

  function createCylinderGeo(segs = 28) {
    const pos = [], nrm = [], idx = [];
    // Side
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      pos.push(ca, -0.5, sa, ca, 0.5, sa);
      nrm.push(ca, 0, sa, ca, 0, sa);
    }
    for (let i = 0; i < segs; i++) {
      const k = i * 2;
      idx.push(k, k + 1, k + 3, k, k + 3, k + 2);
    }
    // Top & bottom caps
    const topCenter = pos.length / 3;
    pos.push(0, 0.5, 0); nrm.push(0, 1, 0);
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      pos.push(Math.cos(a), 0.5, Math.sin(a)); nrm.push(0, 1, 0);
    }
    for (let i = 0; i < segs; i++) idx.push(topCenter, topCenter + 1 + i + 1, topCenter + 1 + i);

    const botCenter = pos.length / 3;
    pos.push(0, -0.5, 0); nrm.push(0, -1, 0);
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      pos.push(Math.cos(a), -0.5, Math.sin(a)); nrm.push(0, -1, 0);
    }
    for (let i = 0; i < segs; i++) idx.push(botCenter, botCenter + 1 + i, botCenter + 1 + i + 1);

    return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), idx: new Uint16Array(idx), wire: buildWireIndices(idx) };
  }

  function createTorusGeo(R = 1.0, r = 0.08, segU = 44, segV = 14) {
    const pos = [], nrm = [], idx = [];
    for (let i = 0; i <= segU; i++) {
      const u = (i / segU) * Math.PI * 2;
      const cu = Math.cos(u), su = Math.sin(u);
      for (let j = 0; j <= segV; j++) {
        const v = (j / segV) * Math.PI * 2;
        const cv = Math.cos(v), sv = Math.sin(v);
        const rr = R + r * cv;
        pos.push(rr * cu, r * sv, rr * su);
        nrm.push(cv * cu, sv, cv * su);
      }
    }
    const stride = segV + 1;
    for (let i = 0; i < segU; i++) {
      for (let j = 0; j < segV; j++) {
        const a = i * stride + j;
        const b = (i + 1) * stride + j;
        idx.push(a, b, b + 1, a, b + 1, a + 1);
      }
    }
    return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), idx: new Uint16Array(idx), wire: buildWireIndices(idx) };
  }

  function createSphereGeo(segU = 32, segV = 20) {
    const pos = [], nrm = [], idx = [];
    for (let j = 0; j <= segV; j++) {
      const th = (j / segV) * Math.PI;
      const st = Math.sin(th), ct = Math.cos(th);
      for (let i = 0; i <= segU; i++) {
        const ph = (i / segU) * Math.PI * 2;
        const x = st * Math.cos(ph), y = ct, z = st * Math.sin(ph);
        pos.push(x, y, z);
        nrm.push(x, y, z);
      }
    }
    const stride = segU + 1;
    for (let j = 0; j < segV; j++) {
      for (let i = 0; i < segU; i++) {
        const a = j * stride + i;
        const b = a + stride;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), idx: new Uint16Array(idx), wire: buildWireIndices(idx) };
  }

  /** Warped 3D spacetime geodesic gravity funnel for Event Horizon */
  function createSpacetimeFunnelGeo(rings = 24, segs = 48) {
    const pos = [], nrm = [], idx = [];
    for (let j = 0; j <= rings; j++) {
      const f = j / rings;
      const r = 1.65 + f * f * 16.5;
      const y = -4.2 / Math.pow(r * 0.65, 1.18) + 0.25;
      const dyDr = (4.2 * 1.18 * 0.65) / Math.pow(r * 0.65, 2.18);
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        pos.push(r * ca, y, r * sa);
        const n = norm([-dyDr * ca, 1, -dyDr * sa]);
        nrm.push(n[0], n[1], n[2]);
      }
    }
    const stride = segs + 1;
    for (let j = 0; j < rings; j++) {
      for (let i = 0; i < segs; i++) {
        const a = j * stride + i;
        const b = a + stride;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), idx: new Uint16Array(idx), wire: buildWireIndices(idx) };
  }

  /** Flat annulus ring for accretion disk & orbital halos */
  function createDiskGeo(rIn = 1.6, rOut = 5.6, segs = 64, rings = 6) {
    const pos = [], nrm = [], idx = [];
    for (let j = 0; j <= rings; j++) {
      const r = mix(rIn, rOut, j / rings);
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        pos.push(r * Math.cos(a), 0, r * Math.sin(a));
        nrm.push(0, 1, 0);
      }
    }
    const stride = segs + 1;
    for (let j = 0; j < rings; j++) {
      for (let i = 0; i < segs; i++) {
        const a = j * stride + i;
        const b = a + stride;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), idx: new Uint16Array(idx), wire: buildWireIndices(idx) };
  }

  /* -----------------------------------------------------------------------
     WebGL Shaders (PBR Filmic Render Pass + Blueprint Wireframe Mesh Pass)
     ----------------------------------------------------------------------- */
  const VS_MAIN = `
    attribute vec3 aPos;
    attribute vec3 aNrm;
    uniform mat4 uProj;
    uniform mat4 uView;
    uniform mat4 uModel;
    varying vec3 vWorldPos;
    varying vec3 vWorldNrm;
    varying vec3 vLocalPos;
    void main() {
      vec4 wp = uModel * vec4(aPos, 1.0);
      vWorldPos = wp.xyz;
      vWorldNrm = normalize(mat3(uModel) * aNrm);
      vLocalPos = aPos;
      gl_Position = uProj * uView * wp;
    }
  `;

  const FS_PBR = `
    precision highp float;
    varying vec3 vWorldPos;
    varying vec3 vWorldNrm;
    varying vec3 vLocalPos;

    uniform vec3 uCamPos;
    uniform vec3 uAlbedo;
    uniform vec3 uEmissive;
    uniform float uMetallic;
    uniform float uRoughness;
    uniform float uPattern; // 0=none, 1=wafer grid, 2=kapton foil, 3=solar cells, 4=accretion doppler, 5=earth cloud, 6=spacetime
    uniform float uTime;
    uniform vec3 uLightPosA;
    uniform vec3 uLightColA;
    uniform vec3 uLightPosB;
    uniform vec3 uLightColB;
    uniform vec3 uKeyDir;
    uniform vec3 uKeyCol;

    float hash21(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }

    vec3 aces(vec3 x) {
      return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
    }

    vec3 pbrLight(vec3 N, vec3 V, vec3 L, vec3 lCol, vec3 albedo, float met, float rough) {
      float NdotL = max(dot(N, L), 0.0);
      if (NdotL <= 0.0001) return vec3(0.0);
      vec3 H = normalize(V + L);
      float NdotV = max(dot(N, V), 0.001);
      float NdotH = max(dot(N, H), 0.0);
      float HdotV = max(dot(H, V), 0.0);
      float a = rough * rough;
      float a2 = a * a;
      float d = NdotH * NdotH * (a2 - 1.0) + 1.0;
      float D = a2 / (3.14159265 * d * d + 0.0001);
      float k = (rough + 1.0) * (rough + 1.0) * 0.125;
      float G = (NdotV / (NdotV * (1.0 - k) + k)) * (NdotL / (NdotL * (1.0 - k) + k));
      vec3 F0 = mix(vec3(0.04), albedo, met);
      vec3 F = F0 + (1.0 - F0) * pow(1.0 - HdotV, 5.0);
      vec3 spec = (D * G / (4.0 * NdotV * NdotL + 0.001)) * F;
      vec3 diff = (1.0 - F) * (1.0 - met) * (albedo / 3.14159265);
      return (diff + spec) * lCol * NdotL;
    }

    void main() {
      vec3 N = normalize(vWorldNrm);
      if (!gl_FrontFacing) N = -N;
      vec3 V = normalize(uCamPos - vWorldPos);
      vec3 albedo = uAlbedo;
      vec3 emissive = uEmissive;
      float rough = uRoughness;
      float met = uMetallic;

      if (uPattern < -0.5) {
        // Pure relativistic Event Horizon void with razor-thin golden Einstein photon rim
        float rimBH = pow(1.0 - abs(dot(N, V)), 6.0);
        vec3 bhCol = vec3(2.2, 1.25, 0.42) * rimBH;
        gl_FragColor = vec4(pow(aces(bhCol), vec3(1.0 / 2.2)), 1.0);
        return;
      }

      if (uPattern > 0.5 && uPattern < 1.5) {
        // Silicon wafer lithographic grid + subtle rainbow thin-film sheen
        vec2 g = abs(fract(vWorldPos.xz * 0.85) - 0.5);
        float line = smoothstep(0.47, 0.5, max(g.x, g.y));
        float irid = 0.5 + 0.5 * sin(dot(N, V) * 12.0 + (vWorldPos.x + vWorldPos.z) * 1.1);
        albedo = mix(albedo, vec3(0.11, 0.24, 0.28), irid * 0.35);
        albedo = mix(albedo, vec3(0.28, 0.45, 0.52), line * 0.42);
        emissive += vec3(0.05, 0.22, 0.22) * line * 0.35;
      } else if (uPattern > 1.5 && uPattern < 2.5) {
        // Gold Kapton MLI thermal foil micro-crinkle facets
        vec2 p = floor(vLocalPos.xy * 18.0 + vLocalPos.z * 11.0);
        float c1 = hash21(p);
        float c2 = hash21(p + 17.3);
        N = normalize(N + vec3(c1 - 0.5, c2 - 0.5, (c1 - c2) * 0.5) * 0.38);
        rough = mix(0.14, 0.32, c1);
      } else if (uPattern > 2.5 && uPattern < 3.5) {
        // Photovoltaic solar array grid cells
        vec2 cell = abs(fract(vLocalPos.xz * vec2(12.0, 6.0)) - 0.5);
        float seam = smoothstep(0.43, 0.48, max(cell.x, cell.y));
        albedo = mix(vec3(0.06, 0.14, 0.32), vec3(0.75, 0.68, 0.48), seam * 0.65);
        rough = mix(0.12, 0.42, seam);
      } else if (uPattern > 3.5 && uPattern < 4.5) {
        // Relativistic Doppler-beamed accretion disk around Kerr black hole
        float r = length(vLocalPos.xz);
        float ang = atan(vLocalPos.z, vLocalPos.x);
        float swirl = sin(ang * 5.0 - uTime * 2.4 + r * 3.8) * 0.5 + 0.5;
        float swirl2 = sin(ang * 11.0 - uTime * 4.1 + r * 7.2) * 0.5 + 0.5;
        float radial = smoothstep(5.55, 2.5, r) * smoothstep(1.62, 2.05, r);
        float doppler = clamp(0.62 - 0.52 * (vLocalPos.x / max(1.0, r)), 0.14, 1.38);
        vec3 hotCol = mix(vec3(0.95, 0.28, 0.08), vec3(1.0, 0.84, 0.52), clamp(radial * doppler, 0.0, 1.0));
        hotCol = mix(hotCol, vec3(0.68, 0.90, 1.0), smoothstep(0.95, 1.32, doppler));
        vec3 diskCol = hotCol * radial * (0.55 + 0.65 * swirl + 0.3 * swirl2) * (1.15 + doppler * 1.35);
        gl_FragColor = vec4(pow(aces(diskCol), vec3(1.0 / 2.2)), 1.0);
        return;
      } else if (uPattern > 4.5 && uPattern < 5.5) {
        // Planetary Rayleigh limb + swirling cloud deck
        float lat = vLocalPos.y;
        float lon = atan(vLocalPos.z, vLocalPos.x) + uTime * 0.04;
        float bands = sin(lat * 18.0 + sin(lon * 4.0) * 1.4) * 0.5 + 0.5;
        float clouds = smoothstep(0.45, 0.82, bands * 0.7 + 0.3 * sin(lon * 9.0 - lat * 12.0));
        albedo = mix(vec3(0.05, 0.19, 0.38), vec3(0.86, 0.91, 0.96), clouds);
        float rim = pow(1.0 - max(dot(N, V), 0.0), 3.2);
        emissive += vec3(0.28, 0.68, 1.0) * rim * 1.35;
      } else if (uPattern > 5.5) {
        // Spacetime geodesic grid lines
        float r = length(vLocalPos.xz);
        float ang = atan(vLocalPos.z, vLocalPos.x);
        float gR = smoothstep(0.44, 0.5, abs(fract(r * 0.85) - 0.5));
        float gA = smoothstep(0.45, 0.5, abs(fract(ang * 3.8197) - 0.5));
        float line = max(gR, gA);
        float fade = smoothstep(18.0, 3.0, r);
        albedo = vec3(0.015, 0.025, 0.045);
        emissive = mix(vec3(0.20, 0.58, 0.82), vec3(0.98, 0.72, 0.32), smoothstep(6.0, 1.8, r)) * line * fade * 0.95;
      }

      vec3 col = emissive;
      col += pbrLight(N, V, normalize(uKeyDir), uKeyCol, albedo, met, rough);
      // Local point light A
      vec3 la = uLightPosA - vWorldPos;
      float da2 = dot(la, la) + 1.2;
      col += pbrLight(N, V, la / sqrt(da2), uLightColA * (14.0 / da2), albedo, met, rough);
      // Local point light B
      vec3 lb = uLightPosB - vWorldPos;
      float db2 = dot(lb, lb) + 1.6;
      col += pbrLight(N, V, lb / sqrt(db2), uLightColB * (16.0 / db2), albedo, met, rough);

      // Ambient sky reflection & Fresnel rim
      float rim = pow(1.0 - max(dot(N, V), 0.0), 3.6);
      vec3 hemi = mix(vec3(0.02, 0.04, 0.07), vec3(0.10, 0.16, 0.24), N.y * 0.5 + 0.5);
      col += albedo * hemi * (1.0 - met * 0.55);
      col += mix(vec3(0.18, 0.55, 0.65), vec3(0.95, 0.76, 0.42), met) * rim * 0.32;

      // Distance atmospheric perspective
      float dist = length(uCamPos - vWorldPos);
      float fog = clamp(1.0 - exp(-dist * dist * 0.00048), 0.0, 0.72);
      col = mix(col, vec3(0.015, 0.032, 0.056), fog);

      col = pow(aces(col * 1.08), vec3(1.0 / 2.2));
      gl_FragColor = vec4(col, 1.0);
    }
  `;

  const FS_WIRE_OCCLUDE = `
    precision mediump float;
    void main() { gl_FragColor = vec4(0.016, 0.030, 0.052, 1.0); }
  `;

  const FS_WIRE_LINE = `
    precision mediump float;
    uniform vec3 uWireCol;
    void main() { gl_FragColor = vec4(uWireCol, 0.92); }
  `;

  const VS_STARS = `
    attribute vec3 aPos;
    attribute vec3 aCol;
    attribute float aSize;
    uniform mat4 uProj;
    uniform mat4 uView;
    varying vec3 vCol;
    void main() {
      vCol = aCol;
      gl_Position = uProj * uView * vec4(aPos, 1.0);
      gl_PointSize = aSize;
    }
  `;

  const FS_STARS = `
    precision mediump float;
    varying vec3 vCol;
    void main() {
      float d = length(gl_PointCoord - vec2(0.5));
      if (d > 0.5) discard;
      float a = smoothstep(0.5, 0.05, d);
      gl_FragColor = vec4(vCol * a, a);
    }
  `;

  /* -----------------------------------------------------------------------
     Original Real-Time Procedural Web Audio Synth (0 KB external audio!)
     ----------------------------------------------------------------------- */
  class CinemaAudio {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.enabled = false;
      this.voices = [];
      this.lastBeat = -1;
    }

    toggle() {
      this.enabled = !this.enabled;
      if (this.enabled) this.start();
      else this.stop();
      return this.enabled;
    }

    start() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.0001;
        this.master.connect(this.ctx.destination);
      }
      if (this.ctx.state === "suspended") this.ctx.resume();
      this.rebuildDrone("silicon");
      this.master.gain.setTargetAtTime(0.22, this.ctx.currentTime, 0.25);
    }

    stop() {
      if (!this.ctx || !this.master) return;
      this.master.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.15);
    }

    rebuildDrone(filmId) {
      if (!this.ctx || !this.master) return;
      for (const v of this.voices) { try { v.stop(); } catch {} }
      this.voices = [];
      const freqs = filmId === "horizon"
        ? [46.25, 92.5, 138.59, 220.0]
        : (filmId === "firstlight" ? [65.41, 130.81, 196.0, 293.66] : [36.71, 73.42, 146.83, 220.0]);
      const filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = filmId === "horizon" ? 260 : 420;
      filter.connect(this.master);
      freqs.forEach((f, i) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = i < 2 ? "sine" : "triangle";
        osc.frequency.value = f * (1 + (i - 1.5) * 0.0025);
        g.gain.value = i === 0 ? 0.34 : (0.14 / (i + 1));
        osc.connect(g);
        g.connect(filter);
        osc.start();
        this.voices.push(osc);
      });
    }

    pulse(t, filmId, playing) {
      if (!this.enabled || !playing || !this.ctx || !this.master) return;
      const step = Math.floor(t / 0.28);
      if (step === this.lastBeat) return;
      this.lastBeat = step;
      if (filmId === "silicon" && t >= 4.2 && t <= 14.5) {
        const notes = [293.66, 329.63, 440.0, 523.25, 587.33, 659.25];
        this.pluck(notes[step % notes.length], 0.07, 0.24);
      } else if (filmId === "firstlight" && step % 3 === 0) {
        const notes = [261.63, 329.63, 392.0, 587.33];
        this.pluck(notes[Math.floor(step / 3) % notes.length], 0.06, 0.45);
      }
    }

    pluck(freq, vol, dur) {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(vol, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    }
  }

  /* -----------------------------------------------------------------------
     Film Definitions & Scene Assembly
     ----------------------------------------------------------------------- */
  const FILMS = {
    silicon: {
      id: "silicon",
      title: "Inside Silicon · 硅片深处",
      subtitle: "Automotive SoC Die · 7×4K OpenCL · Zero-Copy ION Vault · W4A8 Systolic NPU · 18 ms Horizon",
      duration: 18.0,
      hasHdVideo: true,
      chapters: [
        { t: 0.0, label: "I · IHS Opening" },
        { t: 4.8, label: "II · 7×4K Zero-Copy" },
        { t: 9.8, label: "III · Systolic W4A8" },
        { t: 14.4, label: "IV · 18 ms Horizon" },
      ],
    },
    firstlight: {
      id: "firstlight",
      title: "First Light · 第一束光 (Director's Cut)",
      subtitle: "12-Blade Aperture Iris · Gold Kapton MLI · Unfolding Solar Wings · Ion Plume · Rayleigh Limb",
      duration: 18.0,
      hasHdVideo: false,
      chapters: [
        { t: 0.0, label: "I · Aperture Iris" },
        { t: 4.5, label: "II · Optical Pullback" },
        { t: 9.0, label: "III · Solar Deploy" },
        { t: 13.5, label: "IV · Orbital Dawn" },
      ],
    },
    horizon: {
      id: "horizon",
      title: "Event Horizon · 视界",
      subtitle: "Kerr Black Hole · Doppler Accretion Disk · Relativistic Jets · Warped 3D Spacetime Geodesics",
      duration: 18.0,
      hasHdVideo: false,
      chapters: [
        { t: 0.0, label: "I · Geodesic Well" },
        { t: 4.5, label: "II · Photon Ring" },
        { t: 9.0, label: "III · Doppler Disk" },
        { t: 13.5, label: "IV · Orbital Sweep" },
      ],
    },
  };

  // Precomputed deterministic random heights for 70+ systolic towers
  const SYSTOLIC_TOWERS = [];
  for (let ix = -5; ix <= 5; ix++) {
    for (let iz = -3; iz <= 3; iz++) {
      const rx = ix * 1.25, rz = iz * 1.25;
      const rad = Math.hypot(rx, rz);
      if (rad <= 1.55) continue;
      const s = Math.sin((ix + 19) * 127.1 + (iz + 41) * 311.7) * 43758.5453;
      const rnd = s - Math.floor(s);
      SYSTOLIC_TOWERS.push({ rx, rz, rad, rnd });
    }
  }

  /* -----------------------------------------------------------------------
     Main Studio Controller
     ----------------------------------------------------------------------- */
  function mount(rootEl) {
    const canvas = rootEl.querySelector("#cinema-canvas");
    const hdVideo = rootEl.querySelector("#cinema-hd-video");
    const splitHandle = rootEl.querySelector("#cinema-split-handle");
    const playBtn = rootEl.querySelector("#cinema-play");
    const replayBtn = rootEl.querySelector("#cinema-replay");
    const audioBtn = rootEl.querySelector("#cinema-audio");
    const resetCamBtn = rootEl.querySelector("#cinema-reset-cam");
    const scrubInput = rootEl.querySelector("#cinema-scrub");
    const timeReadout = rootEl.querySelector("#cinema-time");
    const statsReadout = rootEl.querySelector("#cinema-stats");
    const titleEl = rootEl.querySelector("#cinema-film-title");
    const subEl = rootEl.querySelector("#cinema-film-sub");
    const chaptersEl = rootEl.querySelector("#cinema-chapters");
    const filmBtns = Array.from(rootEl.querySelectorAll("[data-cinema-film]"));
    const viewBtns = Array.from(rootEl.querySelectorAll("[data-cinema-view]"));
    const engineBtns = Array.from(rootEl.querySelectorAll("[data-cinema-engine]"));
    const stageEl = rootEl.querySelector(".cinema-stage");

    const gl = canvas.getContext("webgl", { antialias: true, alpha: false, powerPreference: "high-performance" });
    const audio = new CinemaAudio();

    let filmId = "silicon";
    let viewMode = "render"; // "render" | "mesh" | "split"
    let engineMode = gl ? "webgl" : "hd"; // "webgl" | "hd"
    let splitFrac = 0.52;
    let simTime = 0.0;
    let playing = true;
    let orbitYaw = 0;
    let orbitPitch = 0;
    let targetYaw = 0;
    let targetPitch = 0;
    let inView = true;
    let raf = 0;
    let lastTs = 0;
    let frameCount = 0;
    let fpsAccum = 0;
    let currentFps = 60;

    // WebGL setup
    let progPbr = null, progOcc = null, progWire = null, progStars = null;
    let meshes = null, starBuf = null;

    function compileShader(type, src) {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        throw new Error(gl.getShaderInfoLog(sh) || "shader compile error");
      }
      return sh;
    }

    function linkProgram(vs, fs) {
      const p = gl.createProgram();
      gl.attachShader(p, compileShader(gl.VERTEX_SHADER, vs));
      gl.attachShader(p, compileShader(gl.FRAGMENT_SHADER, fs));
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(p) || "program link error");
      }
      return p;
    }

    function uploadMesh(geo) {
      const vboPos = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vboPos);
      gl.bufferData(gl.ARRAY_BUFFER, geo.pos, gl.STATIC_DRAW);
      const vboNrm = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vboNrm);
      gl.bufferData(gl.ARRAY_BUFFER, geo.nrm, gl.STATIC_DRAW);
      const iboTri = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, iboTri);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geo.idx, gl.STATIC_DRAW);
      const iboWire = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, iboWire);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geo.wire, gl.STATIC_DRAW);
      return {
        vboPos, vboNrm, iboTri, iboWire,
        triCount: geo.idx.length,
        wireCount: geo.wire.length,
        vertCount: geo.pos.length / 3,
      };
    }

    if (gl) {
      progPbr = linkProgram(VS_MAIN, FS_PBR);
      progOcc = linkProgram(VS_MAIN, FS_WIRE_OCCLUDE);
      progWire = linkProgram(VS_MAIN, FS_WIRE_LINE);
      progStars = linkProgram(VS_STARS, FS_STARS);

      meshes = {
        box: uploadMesh(createBoxGeo()),
        cyl: uploadMesh(createCylinderGeo(28)),
        torusThin: uploadMesh(createTorusGeo(1.0, 0.045, 44, 12)),
        torusThick: uploadMesh(createTorusGeo(1.0, 0.095, 44, 14)),
        sphere: uploadMesh(createSphereGeo(32, 20)),
        funnel: uploadMesh(createSpacetimeFunnelGeo(22, 48)),
        disk: uploadMesh(createDiskGeo(1.6, 5.6, 64, 6)),
      };

      // 700 cosmic background stars on a large celestial sphere
      const sCount = 700;
      const sPos = new Float32Array(sCount * 3);
      const sCol = new Float32Array(sCount * 3);
      const sSize = new Float32Array(sCount);
      for (let i = 0; i < sCount; i++) {
        const u = ((i * 73.17) % 997) / 997;
        const v = ((i * 41.73 + 19) % 991) / 991;
        const th = u * Math.PI * 2;
        const ph = Math.acos(2 * v - 1);
        const R = 68;
        sPos[i * 3] = R * Math.sin(ph) * Math.cos(th);
        sPos[i * 3 + 1] = R * Math.cos(ph);
        sPos[i * 3 + 2] = R * Math.sin(ph) * Math.sin(th);
        const tint = (i * 19) % 10;
        if (tint > 7) { sCol[i * 3] = 1.0; sCol[i * 3 + 1] = 0.84; sCol[i * 3 + 2] = 0.56; }
        else if (tint > 4) { sCol[i * 3] = 0.72; sCol[i * 3 + 1] = 0.90; sCol[i * 3 + 2] = 1.0; }
        else { sCol[i * 3] = 0.96; sCol[i * 3 + 1] = 0.94; sCol[i * 3 + 2] = 0.88; }
        sSize[i] = 1.2 + ((i * 13) % 10) * 0.24;
      }
      starBuf = {
        pos: gl.createBuffer(), col: gl.createBuffer(), size: gl.createBuffer(), count: sCount,
      };
      gl.bindBuffer(gl.ARRAY_BUFFER, starBuf.pos); gl.bufferData(gl.ARRAY_BUFFER, sPos, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, starBuf.col); gl.bufferData(gl.ARRAY_BUFFER, sCol, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, starBuf.size); gl.bufferData(gl.ARRAY_BUFFER, sSize, gl.STATIC_DRAW);
    }

    function buildSceneItems(t) {
      const items = [];
      const push = (mesh, m, albedo, metallic, roughness, emissive = [0, 0, 0], pattern = 0, wireCol = [0.48, 0.90, 0.83]) => {
        items.push({ mesh, m, albedo, metallic, roughness, emissive, pattern, wireCol });
      };

      if (filmId === "silicon") {
        const lidT = smoothstep(0.25, 4.6, t);
        const lidLift = 0.25 + lidT * lidT * 15.0;
        const qT = clamp((t - 9.8) / 4.2, 0, 1);
        const quantWave = qT * 14.5;
        const quantPhase = smoothstep(9.6, 10.4, t) * (1 - 0.35 * smoothstep(14.5, 17.5, t));
        const gateGlow = 0.6 + 1.2 * smoothstep(13.2, 15.2, t);

        // Silicon die monolith & ceramic PCB
        push(meshes.box, mat4TRS(0, -0.55, -4.0, 0, 0, 0, 18.8, 1.1, 25.2), [0.05, 0.08, 0.13], 0.72, 0.12, [0, 0, 0], 1, [0.32, 0.75, 0.72]);
        push(meshes.box, mat4TRS(0, -1.35, -4.0, 0, 0, 0, 22.4, 0.65, 29.2), [0.03, 0.045, 0.06], 0.15, 0.55, [0, 0, 0], 0, [0.35, 0.45, 0.58]);

        // Gold package perimeter guard rails + 4 corner standoffs
        const gold = [0.98, 0.78, 0.34];
        push(meshes.box, mat4TRS(-9.4, 0.18, -4.0, 0, 0, 0, 0.45, 0.36, 25.6), gold, 1.0, 0.15, [0, 0, 0], 0, [0.95, 0.78, 0.43]);
        push(meshes.box, mat4TRS(9.4, 0.18, -4.0, 0, 0, 0, 0.45, 0.36, 25.6), gold, 1.0, 0.15, [0, 0, 0], 0, [0.95, 0.78, 0.43]);
        push(meshes.box, mat4TRS(0, 0.18, 8.6, 0, 0, 0, 19.2, 0.36, 0.45), gold, 1.0, 0.15, [0, 0, 0], 0, [0.95, 0.78, 0.43]);
        push(meshes.box, mat4TRS(0, 0.18, -16.6, 0, 0, 0, 19.2, 0.36, 0.45), gold, 1.0, 0.15, [0, 0, 0], 0, [0.95, 0.78, 0.43]);
        for (const sx of [-8.4, 8.4]) {
          for (const sz of [-15.4, 7.4]) {
            push(meshes.cyl, mat4TRS(sx, 0.65, sz, 0, 0, 0, 0.34, 1.3, 0.34), gold, 1.0, 0.14, [0, 0, 0], 0, [0.95, 0.78, 0.43]);
          }
        }

        // Levitating IHS Heat-Spreader Lid (opens in Act I!)
        if (lidLift < 13.5) {
          const ly = 1.65 + lidLift;
          push(meshes.box, mat4TRS(-6.5, ly, -1.5, 0, 0, 0, 4.4, 0.72, 20.5), [0.34, 0.38, 0.44], 0.92, 0.25, [0, 0, 0], 0, [0.55, 0.72, 0.91]);
          push(meshes.box, mat4TRS(6.5, ly, -1.5, 0, 0, 0, 4.4, 0.72, 20.5), [0.34, 0.38, 0.44], 0.92, 0.25, [0, 0, 0], 0, [0.55, 0.72, 0.91]);
          push(meshes.box, mat4TRS(0, ly, 6.2, 0, 0, 0, 9.2, 0.72, 5.2), [0.34, 0.38, 0.44], 0.92, 0.25, [0, 0, 0], 0, [0.55, 0.72, 0.91]);
          const glow = 2.0 * (1 - smoothstep(4.0, 10.0, lidLift));
          push(meshes.box, mat4TRS(0, ly - 0.36, 3.6, 0, 0, 0, 9.0, 0.08, 0.14), [0.48, 0.96, 0.86], 0.1, 0.2, [0.35 * glow, 0.95 * glow, 0.84 * glow], 0, [0.48, 0.96, 0.86]);
        }

        // Act II Canyon walls + 7x4K OpenCL Photonic Waveguide Rails
        const copper = [0.86, 0.47, 0.29];
        for (const side of [-1, 1]) {
          push(meshes.box, mat4TRS(side * 3.65, 0.85, 1.2, 0, 0, 0, 2.1, 1.7, 9.8), copper, 0.96, 0.22, [0, 0, 0], 0, [1.0, 0.56, 0.42]);
          push(meshes.box, mat4TRS(side * 4.85, 1.55, 1.2, 0, 0, 0, 1.8, 3.1, 9.2), [0.32, 0.36, 0.42], 0.9, 0.26, [0, 0, 0], 0, [0.55, 0.72, 0.91]);
          push(meshes.box, mat4TRS(side * 2.58, 0.72, 1.2, 0, 0, 0, 0.08, 0.09, 9.2), gold, 0.2, 0.2, [1.5, 1.15, 0.45], 0, [0.95, 0.78, 0.43]);
        }
        for (let lane = -3; lane <= 3; lane++) {
          const lx = lane * 0.52;
          push(meshes.box, mat4TRS(lx, 0.07, 2.4, 0, 0, 0, 0.16, 0.14, 8.4), copper, 0.95, 0.22, [0, 0, 0], 0, [0.86, 0.52, 0.36]);
          push(meshes.box, mat4TRS(lx, 0.16, 2.4, 0, 0, 0, 0.07, 0.05, 8.3), [0.48, 0.96, 0.86], 0.1, 0.2, [0.22, 0.65, 0.58], 0, [0.48, 0.96, 0.86]);
          // Racing 4K photonic packet bead
          const pz = 6.2 - (((t * 4.6 + (lane + 3) * 1.15) % 8.2));
          push(meshes.box, mat4TRS(lx, 0.21, pz, 0, 0, 0, 0.13, 0.09, 0.75), [0.7, 1, 0.95], 0.1, 0.1, [0.9, 2.6, 2.3], 0, [1.0, 0.95, 0.8]);
        }

        // Shared ION / DMA Zero-Copy Ring Vault at (0, 0, -2.8)
        push(meshes.torusThick, mat4TRS(0, 0.42, -2.8, 0, 0, 0, 1.95, 1.95, 1.95), gold, 1.0, 0.14, [0, 0, 0], 0, [0.95, 0.78, 0.43]);
        push(meshes.torusThin, mat4TRS(0, 0.86 + 0.08 * Math.sin(t * 2.2), -2.8, 0, t * 0.9, 0, 1.32, 1.32, 1.32), [0.48, 0.96, 0.86], 0.1, 0.2, [0.55, 1.85, 1.65], 0, [0.48, 0.96, 0.86]);
        push(meshes.torusThin, mat4TRS(0, 0.86, -2.8, 0.3, -t * 0.7, 0.12, 1.62, 1.62, 1.62), gold, 0.2, 0.2, [1.6, 1.2, 0.42], 0, [0.95, 0.78, 0.43]);
        push(meshes.cyl, mat4TRS(0, 0.45, -2.8, 0, 0, 0, 0.42, 0.9, 0.42), [0.06, 0.10, 0.16], 0.75, 0.12, [0, 0, 0], 1, [0.48, 0.90, 0.83]);
        for (let k = 0; k < 4; k++) {
          push(meshes.box, mat4TRS(0, 0.16, -2.8, 0, (k / 4) * Math.PI, 0, 3.6, 0.12, 0.14), gold, 1.0, 0.15, [0, 0, 0], 0, [0.95, 0.78, 0.43]);
        }

        // Act III — 70+ Systolic NPU Tensor Towers + Sovereign Core Spire at (0, 0, -10.5)
        push(meshes.cyl, mat4TRS(0, 0.35, -10.5, 0, 0, 0, 1.15, 0.7, 1.15), copper, 0.96, 0.2, [0, 0, 0], 0, [1.0, 0.56, 0.42]);
        push(meshes.cyl, mat4TRS(0, 1.55, -10.5, 0, 0, 0, 0.68, 2.9, 0.68), [0.05, 0.08, 0.14], 0.8, 0.12, [0, 0, 0], 1, [0.48, 0.90, 0.83]);
        for (let k = 0; k < 4; k++) {
          const isMint = k % 2 === 0;
          const em = isMint ? [0.55, 1.85, 1.65] : [1.75, 1.3, 0.48];
          push(meshes.torusThin, mat4TRS(0, 0.85 + k * 0.52, -10.5, 0, t * (k % 2 ? 0.6 : -0.6), 0, 0.84 - k * 0.06, 0.84 - k * 0.06, 0.84 - k * 0.06),
            isMint ? [0.48, 0.96, 0.86] : gold, 0.2, 0.2, em, 0, isMint ? [0.48, 0.96, 0.86] : [0.95, 0.78, 0.43]);
        }

        for (const tw of SYSTOLIC_TOWERS) {
          const wavePassed = smoothstep(tw.rad - 0.65, tw.rad + 0.65, quantWave) * quantPhase;
          const noisyH = 0.75 + tw.rnd * 2.1 + 0.24 * Math.sin(t * 3.0 + tw.rnd * 12.0) * (1 - wavePassed);
          const quantH = 0.85 + Math.floor(tw.rnd * 3) * 0.62 + 0.22 * Math.exp(-tw.rad * 0.12);
          const towerH = mix(noisyH, quantH, wavePassed);
          const isCopper = tw.rnd > 0.65;
          push(meshes.box, mat4TRS(tw.rx, towerH * 0.5, -10.5 + tw.rz, 0, 0, 0, 0.72, towerH, 0.72),
            isCopper ? copper : [0.06, 0.09, 0.15], isCopper ? 0.96 : 0.78, isCopper ? 0.22 : 0.14, [0, 0, 0], 0,
            isCopper ? [0.95, 0.62, 0.42] : [0.38, 0.72, 0.82]);
          const ringHit = Math.exp(-Math.pow(tw.rad - quantWave, 2) * 1.4) * quantPhase;
          const boost = 0.65 + 0.7 * wavePassed + 2.2 * ringHit;
          const em = wavePassed > 0.45 ? [0.28 * boost, 0.92 * boost, 0.82 * boost] : [0.95 * boost, 0.65 * boost, 0.25 * boost];
          push(meshes.box, mat4TRS(tw.rx, towerH + 0.045, -10.5 + tw.rz, 0, 0, 0, 0.62, 0.07, 0.62),
            [0.9, 0.98, 0.95], 0.1, 0.2, em, 0, wavePassed > 0.45 ? [0.48, 0.96, 0.86] : [0.95, 0.78, 0.43]);
        }

        // Expanding W4A8 Quantization Shockwave Torus
        if (quantPhase > 0.01 && quantWave > 0.3 && quantWave < 13.5) {
          const fade = quantPhase * (1 - quantWave / 14.5);
          push(meshes.torusThin, mat4TRS(0, 0.25, -10.5, 0, 0, 0, quantWave, 0.55, quantWave),
            [0.5, 1.0, 0.9], 0.1, 0.2, [0.9 * fade, 2.8 * fade, 2.4 * fade], 0, [0.48, 0.96, 0.86]);
        }

        // Act IV — 18 ms Optical Timing Gate Arch at z = -15.6
        push(meshes.box, mat4TRS(-4.15, 2.3, -15.6, 0, 0, 0, 0.95, 4.6, 0.65), [0.32, 0.36, 0.44], 0.92, 0.24, [0, 0, 0], 0, [0.55, 0.72, 0.91]);
        push(meshes.box, mat4TRS(4.15, 2.3, -15.6, 0, 0, 0, 0.95, 4.6, 0.65), [0.32, 0.36, 0.44], 0.92, 0.24, [0, 0, 0], 0, [0.55, 0.72, 0.91]);
        push(meshes.box, mat4TRS(0, 4.25, -15.6, 0, 0, 0, 9.25, 0.7, 0.65), [0.32, 0.36, 0.44], 0.92, 0.24, [0, 0, 0], 0, [0.55, 0.72, 0.91]);
        push(meshes.box, mat4TRS(0, 3.85, -15.6, 0, 0, 0, 7.4, 0.11, 0.22), [0.48, 0.96, 0.86], 0.1, 0.2, [0.45 * gateGlow, 1.65 * gateGlow, 1.48 * gateGlow], 0, [0.48, 0.96, 0.86]);

        // Camera choreography
        const posK = [
          [2.55, 1.35, 11.2], [1.15, 1.42, 6.2], [-0.65, 1.18, 1.2], [2.65, 2.65, -3.6],
          [-3.6, 4.15, -7.2], [4.4, 4.9, -13.6], [11.4, 8.9, 4.4],
        ];
        const tgtK = [
          [0, 0.75, -1.5], [0, 0.6, -2.5], [0, 0.55, -3.2], [0, 1.2, -10.5],
          [0, 1.1, -10.6], [0, 1.1, -8.8], [0, 0.55, -6.2],
        ];
        const segF = clamp(t / 3.0, 0, 5.9999);
        const i1 = Math.floor(segF), u = segF - i1;
        const eye = catmull3(posK[Math.max(0, i1 - 1)], posK[i1], posK[Math.min(6, i1 + 1)], posK[Math.min(6, i1 + 2)], u);
        const target = catmull3(tgtK[Math.max(0, i1 - 1)], tgtK[i1], tgtK[Math.min(6, i1 + 1)], tgtK[Math.min(6, i1 + 2)], u);
        return {
          items, eye, target, fov: mix(42, 50, smoothstep(12, 18, t)),
          lightPosA: [0, 1.2, -2.8], lightColA: [0.42, 1.0, 0.88],
          lightPosB: [0, 2.2, -10.5], lightColB: quantPhase > 0.3 ? [0.45, 0.98, 0.86] : [1.0, 0.72, 0.30],
          keyDir: [-0.55, 0.68, -0.48], keyCol: [2.4, 1.95, 1.45],
        };
      }

      if (filmId === "firstlight") {
        // Director's Cut: Orbital Telescope Aperture Opening -> Solar Deploy -> Planetary Dawn
        const irisOpen = smoothstep(0.4, 4.6, t);
        const wingDeploy = smoothstep(6.2, 12.2, t);
        const thrusterOn = smoothstep(10.5, 13.0, t);
        const satRoll = t * 0.08;

        // Primary optical telescope barrel (anodized titanium) & gold Kapton MLI bus
        push(meshes.cyl, mat4TRS(0, 0, 0, Math.PI * 0.5, 0, satRoll, 1.45, 3.6, 1.45), [0.24, 0.28, 0.34], 0.9, 0.28, [0, 0, 0], 0, [0.55, 0.72, 0.91]);
        push(meshes.cyl, mat4TRS(0, 0, -2.15, Math.PI * 0.5, 0, satRoll, 1.68, 2.1, 1.68), [0.96, 0.74, 0.24], 1.0, 0.2, [0, 0, 0], 2, [0.95, 0.78, 0.43]);
        // Optical front bezel ring + glowing sensor primary mirror deep inside
        push(meshes.torusThick, mat4TRS(0, 0, 1.82, Math.PI * 0.5, 0, 0, 1.48, 1.48, 1.48), [0.88, 0.70, 0.32], 1.0, 0.16, [0, 0, 0], 0, [0.95, 0.78, 0.43]);
        push(meshes.cyl, mat4TRS(0, 0, -0.8, Math.PI * 0.5, 0, 0, 1.18, 0.16, 1.18), [0.14, 0.38, 0.55], 0.95, 0.08, [0.16 * irisOpen, 0.52 * irisOpen, 0.65 * irisOpen], 1, [0.48, 0.96, 0.86]);

        // 12 Articulated Iris Aperture Blades opening outward!
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2 + irisOpen * 0.65;
          const rad = mix(0.45, 1.28, irisOpen);
          const bx = Math.cos(a) * rad, by = Math.sin(a) * rad;
          push(meshes.box, mat4TRS(bx, by, 1.72, 0, 0, a + 0.55 + irisOpen * 0.45, 0.92, 0.32, 0.07),
            [0.34, 0.38, 0.44], 0.92, 0.24, [0, 0, 0], 0, [0.48, 0.96, 0.86]);
        }

        // Twin articulated 3-segment photovoltaic solar array wings unfolding!
        for (const side of [-1, 1]) {
          // Support yoke
          push(meshes.cyl, mat4TRS(side * 1.95, 0, -1.9, 0, 0, Math.PI * 0.5, 0.12, 0.9, 0.12), [0.75, 0.78, 0.82], 0.95, 0.2, [0, 0, 0], 0, [0.85, 0.85, 0.85]);
          const wingPitch = 0.25 + Math.sin(t * 0.35) * 0.12;
          for (let seg = 0; seg < 3; seg++) {
            const fold = (1 - wingDeploy) * (seg % 2 === 0 ? 1.35 : -1.35);
            const dist = 2.4 + seg * mix(0.38, 2.05, wingDeploy);
            push(meshes.box, mat4TRS(side * dist, 0, -1.9 + (1 - wingDeploy) * seg * 0.25, wingPitch, fold, 0, 1.92, 0.06, 1.75),
              [0.08, 0.18, 0.38], 0.65, 0.16, [0, 0, 0], 3, [0.48, 0.84, 1.0]);
          }
        }

        // Aft ion thruster nozzle & glowing cyan plasma plume
        push(meshes.cyl, mat4TRS(0, 0, -3.55, Math.PI * 0.5, 0, 0, 0.52, 0.7, 0.52), [0.3, 0.34, 0.4], 0.95, 0.24, [0, 0, 0], 0, [0.55, 0.72, 0.91]);
        if (thrusterOn > 0.02) {
          const pl = 0.9 + 0.15 * Math.sin(t * 28);
          push(meshes.cyl, mat4TRS(0, 0, -4.65, Math.PI * 0.5, 0, 0, 0.34 * pl, 1.9 * thrusterOn, 0.34 * pl),
            [0.45, 0.95, 1.0], 0.1, 0.2, [0.5 * thrusterOn, 1.8 * thrusterOn, 2.4 * thrusterOn], 0, [0.48, 0.96, 0.86]);
        }

        // Huge curved planetary horizon below + rising golden star!
        push(meshes.sphere, mat4TRS(-4.5, -24.5, -14.0, 0, t * 0.02, 0.2, 22.0, 22.0, 22.0), [0.12, 0.32, 0.55], 0.1, 0.62, [0, 0, 0], 5, [0.35, 0.68, 0.95]);
        const starY = mix(-6.5, 5.2, smoothstep(8.0, 17.5, t));
        push(meshes.sphere, mat4TRS(18.0, starY, -34.0, 0, 0, 0, 2.4, 2.4, 2.4), [1.0, 0.9, 0.7], 0.0, 0.5, [2.8, 2.1, 1.2], 0, [1.0, 0.85, 0.5]);

        const posK = [
          [0.0, 0.0, 0.95], [0.25, 0.15, 3.6], [3.2, 1.5, 5.2], [7.2, 2.8, 4.4],
          [8.8, 3.4, -3.5], [4.5, 2.8, -9.2], [-6.8, 3.2, 7.6],
        ];
        const tgtK = [
          [0, 0, 2.6], [0, 0, 0.5], [0, 0, -0.5], [0, -0.2, -1.2],
          [0, -0.4, -1.5], [0, -0.6, -1.2], [1.2, -0.4, -2.0],
        ];
        const segF = clamp(t / 3.0, 0, 5.9999);
        const i1 = Math.floor(segF), u = segF - i1;
        const eye = catmull3(posK[Math.max(0, i1 - 1)], posK[i1], posK[Math.min(6, i1 + 1)], posK[Math.min(6, i1 + 2)], u);
        const target = catmull3(tgtK[Math.max(0, i1 - 1)], tgtK[i1], tgtK[Math.min(6, i1 + 1)], tgtK[Math.min(6, i1 + 2)], u);
        return {
          items, eye, target, fov: mix(52, 42, smoothstep(2.0, 14.0, t)),
          lightPosA: [18, starY, -34], lightColA: [2.8, 2.2, 1.5],
          lightPosB: [0, -10, -4], lightColB: [0.35, 0.72, 1.15],
          keyDir: [0.55, 0.25 + irisOpen * 0.25, -0.75], keyCol: [2.6, 2.15, 1.6],
        };
      }

      // Film 03: Event Horizon — Relativistic Black Hole + Warped 3D Spacetime Funnel
      push(meshes.sphere, mat4TRS(0, 0, 0, 0, 0, 0, 1.42, 1.42, 1.42), [0.0, 0.0, 0.0], 0.0, 1.0, [0, 0, 0], -1, [1.0, 0.45, 0.35]);
      // Blazing photon ring + secondary lensed halo ring (tilted vertical to mimic gravitational lensing!)
      push(meshes.torusThin, mat4TRS(0, 0, 0, 0, t * 0.5, 0.14, 1.56, 1.56, 1.56), [1, 0.9, 0.7], 0, 0.2, [2.6, 1.95, 0.95], 0, [0.98, 0.80, 0.44]);
      push(meshes.torusThin, mat4TRS(0, 0, 0, Math.PI * 0.5, t * 0.25, 0, 1.72, 1.72, 1.72), [1, 0.82, 0.52], 0, 0.2, [1.9, 1.25, 0.55], 0, [0.98, 0.80, 0.44]);
      // Tilted Doppler-shifted volumetric accretion disk (seamless single rich plane)
      push(meshes.disk, mat4TRS(0, 0, 0, 0.18, t * 0.35, -0.1, 1.08, 1, 1.08), [0, 0, 0], 0, 0.5, [0, 0, 0], 4, [1.0, 0.65, 0.38]);
      // Twin relativistic polar plasma jets
      push(meshes.cyl, mat4TRS(0, 4.8, 0, 0, 0, 0.1, 0.18, 7.6, 0.18), [0.6, 0.9, 1.0], 0, 0.2, [0.55, 1.45, 2.2], 0, [0.48, 0.96, 0.86]);
      push(meshes.cyl, mat4TRS(0, -4.8, 0, 0, 0, 0.1, 0.18, 7.6, 0.18), [0.6, 0.9, 1.0], 0, 0.2, [0.55, 1.45, 2.2], 0, [0.48, 0.96, 0.86]);
      // Warped 3D Spacetime Curvature Geodesic Funnel (unbelievable in Mesh / Split mode!)
      push(meshes.funnel, mat4TRS(0, -1.1, 0, 0, t * 0.06, 0, 1.0, 1.0, 1.0), [0.02, 0.03, 0.06], 0.3, 0.6, [0, 0, 0], 6, [0.48, 0.90, 0.83]);

      const ang = t * 0.26 - 0.6;
      const rad = mix(13.5, 6.4, smoothstep(0.0, 10.5, t)) + 4.5 * smoothstep(12.5, 18.0, t);
      const eyeY = mix(6.2, 1.25, smoothstep(0.0, 9.5, t)) + 3.8 * smoothstep(12.0, 18.0, t);
      return {
        items,
        eye: [Math.sin(ang) * rad, eyeY, Math.cos(ang) * rad],
        target: [0, -0.25, 0],
        fov: 46,
        lightPosA: [2.2, 0.6, 1.5], lightColA: [2.6, 1.55, 0.65],
        lightPosB: [-2.2, -0.4, -1.5], lightColB: [0.65, 1.25, 2.2],
        keyDir: [-0.4, 0.7, 0.5], keyCol: [1.5, 1.2, 0.9],
      };
    }

    function drawPass(items, proj, view, camPos, lightInfo, isMesh) {
      let totalTris = 0;
      let totalVerts = 0;

      if (!isMesh) {
        // Background starfield
        gl.useProgram(progStars);
        gl.uniformMatrix4fv(gl.getUniformLocation(progStars, "uProj"), false, proj);
        gl.uniformMatrix4fv(gl.getUniformLocation(progStars, "uView"), false, view);
        const aP = gl.getAttribLocation(progStars, "aPos");
        const aC = gl.getAttribLocation(progStars, "aCol");
        const aS = gl.getAttribLocation(progStars, "aSize");
        gl.bindBuffer(gl.ARRAY_BUFFER, starBuf.pos); gl.enableVertexAttribArray(aP); gl.vertexAttribPointer(aP, 3, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, starBuf.col); gl.enableVertexAttribArray(aC); gl.vertexAttribPointer(aC, 3, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, starBuf.size); gl.enableVertexAttribArray(aS); gl.vertexAttribPointer(aS, 1, gl.FLOAT, false, 0, 0);
        gl.drawArrays(gl.POINTS, 0, starBuf.count);
        gl.disableVertexAttribArray(aC);
        gl.disableVertexAttribArray(aS);

        // Full PBR pass
        gl.useProgram(progPbr);
        gl.uniformMatrix4fv(gl.getUniformLocation(progPbr, "uProj"), false, proj);
        gl.uniformMatrix4fv(gl.getUniformLocation(progPbr, "uView"), false, view);
        gl.uniform3fv(gl.getUniformLocation(progPbr, "uCamPos"), camPos);
        gl.uniform1f(gl.getUniformLocation(progPbr, "uTime"), simTime);
        gl.uniform3fv(gl.getUniformLocation(progPbr, "uLightPosA"), lightInfo.lightPosA);
        gl.uniform3fv(gl.getUniformLocation(progPbr, "uLightColA"), lightInfo.lightColA);
        gl.uniform3fv(gl.getUniformLocation(progPbr, "uLightPosB"), lightInfo.lightPosB);
        gl.uniform3fv(gl.getUniformLocation(progPbr, "uLightColB"), lightInfo.lightColB);
        gl.uniform3fv(gl.getUniformLocation(progPbr, "uKeyDir"), lightInfo.keyDir);
        gl.uniform3fv(gl.getUniformLocation(progPbr, "uKeyCol"), lightInfo.keyCol);

        const aPos = gl.getAttribLocation(progPbr, "aPos");
        const aNrm = gl.getAttribLocation(progPbr, "aNrm");
        const uModel = gl.getUniformLocation(progPbr, "uModel");
        const uAlbedo = gl.getUniformLocation(progPbr, "uAlbedo");
        const uEmissive = gl.getUniformLocation(progPbr, "uEmissive");
        const uMetallic = gl.getUniformLocation(progPbr, "uMetallic");
        const uRoughness = gl.getUniformLocation(progPbr, "uRoughness");
        const uPattern = gl.getUniformLocation(progPbr, "uPattern");

        for (const it of items) {
          gl.bindBuffer(gl.ARRAY_BUFFER, it.mesh.vboPos); gl.enableVertexAttribArray(aPos); gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 0, 0);
          gl.bindBuffer(gl.ARRAY_BUFFER, it.mesh.vboNrm); gl.enableVertexAttribArray(aNrm); gl.vertexAttribPointer(aNrm, 3, gl.FLOAT, false, 0, 0);
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, it.mesh.iboTri);
          gl.uniformMatrix4fv(uModel, false, it.m);
          gl.uniform3fv(uAlbedo, it.albedo);
          gl.uniform3fv(uEmissive, it.emissive);
          gl.uniform1f(uMetallic, it.metallic);
          gl.uniform1f(uRoughness, it.roughness);
          gl.uniform1f(uPattern, it.pattern);
          gl.drawElements(gl.TRIANGLES, it.mesh.triCount, gl.UNSIGNED_SHORT, 0);
          totalTris += it.mesh.triCount / 3;
          totalVerts += it.mesh.vertCount;
        }
        return { totalTris, totalVerts };
      }

      // MESH MODE: 2-pass hidden-line blueprint wireframe (polygon-offset solid occlusion + glowing edge lines!)
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(1.2, 1.5);
      gl.useProgram(progOcc);
      gl.uniformMatrix4fv(gl.getUniformLocation(progOcc, "uProj"), false, proj);
      gl.uniformMatrix4fv(gl.getUniformLocation(progOcc, "uView"), false, view);
      const aPosO = gl.getAttribLocation(progOcc, "aPos");
      const uModelO = gl.getUniformLocation(progOcc, "uModel");
      for (const it of items) {
        gl.bindBuffer(gl.ARRAY_BUFFER, it.mesh.vboPos); gl.enableVertexAttribArray(aPosO); gl.vertexAttribPointer(aPosO, 3, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, it.mesh.iboTri);
        gl.uniformMatrix4fv(uModelO, false, it.m);
        gl.drawElements(gl.TRIANGLES, it.mesh.triCount, gl.UNSIGNED_SHORT, 0);
      }
      gl.disable(gl.POLYGON_OFFSET_FILL);

      gl.useProgram(progWire);
      gl.uniformMatrix4fv(gl.getUniformLocation(progWire, "uProj"), false, proj);
      gl.uniformMatrix4fv(gl.getUniformLocation(progWire, "uView"), false, view);
      const aPosW = gl.getAttribLocation(progWire, "aPos");
      const uModelW = gl.getUniformLocation(progWire, "uModel");
      const uWireCol = gl.getUniformLocation(progWire, "uWireCol");
      for (const it of items) {
        gl.bindBuffer(gl.ARRAY_BUFFER, it.mesh.vboPos); gl.enableVertexAttribArray(aPosW); gl.vertexAttribPointer(aPosW, 3, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, it.mesh.iboWire);
        gl.uniformMatrix4fv(uModelW, false, it.m);
        gl.uniform3fv(uWireCol, it.wireCol);
        gl.drawElements(gl.LINES, it.mesh.wireCount, gl.UNSIGNED_SHORT, 0);
        totalTris += it.mesh.triCount / 3;
        totalVerts += it.mesh.vertCount;
      }
      return { totalTris, totalVerts };
    }

    function renderFrame() {
      if (!gl || engineMode !== "webgl") return;
      const w = canvas.width, h = canvas.height;
      if (!w || !h) return;

      orbitYaw += (targetYaw - orbitYaw) * 0.14;
      orbitPitch += (targetPitch - orbitPitch) * 0.14;

      const scene = buildSceneItems(simTime);
      // Apply interactive 3D orbit offset around scene target!
      const rel = sub(scene.eye, scene.target);
      const rDist = Math.hypot(rel[0], rel[1], rel[2]) || 1;
      const baseYaw = Math.atan2(rel[0], rel[2]) + orbitYaw;
      const basePitch = clamp(Math.asin(clamp(rel[1] / rDist, -0.98, 0.98)) + orbitPitch, -1.25, 1.35);
      const eye = [
        scene.target[0] + Math.sin(baseYaw) * Math.cos(basePitch) * rDist,
        scene.target[1] + Math.sin(basePitch) * rDist,
        scene.target[2] + Math.cos(baseYaw) * Math.cos(basePitch) * rDist,
      ];

      const proj = mat4Perspective(scene.fov, w / h, 0.15, 160);
      const view = mat4LookAt(eye, scene.target, [0, 1, 0]);

      gl.viewport(0, 0, w, h);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.clearColor(0.014, 0.024, 0.044, 1.0);

      let stats;
      if (viewMode === "split") {
        const cutX = Math.round(w * splitFrac);
        gl.enable(gl.SCISSOR_TEST);
        // Left: Full PBR Cinema Render
        gl.scissor(0, 0, cutX, h);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        stats = drawPass(scene.items, proj, view, eye, scene, false);
        // Right: Live 3D Wireframe Mesh
        gl.scissor(cutX, 0, w - cutX, h);
        gl.clearColor(0.012, 0.022, 0.040, 1.0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        drawPass(scene.items, proj, view, eye, scene, true);
        gl.disable(gl.SCISSOR_TEST);
      } else {
        gl.disable(gl.SCISSOR_TEST);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        stats = drawPass(scene.items, proj, view, eye, scene, viewMode === "mesh");
      }

      if (statsReadout) {
        const modeTag = viewMode === "split" ? "SPLIT RENDER | MESH" : (viewMode === "mesh" ? "3D WIREFRAME MESH" : "WEBGL PBR RENDER");
        statsReadout.textContent = `${modeTag} · ${Math.round(stats.totalTris).toLocaleString()} tris · ${Math.round(currentFps)} FPS`;
      }
    }

    function syncChapters() {
      const f = FILMS[filmId];
      if (!chaptersEl) return;
      chaptersEl.replaceChildren();
      f.chapters.forEach((ch, idx) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "chapter-btn";
        btn.textContent = ch.label;
        btn.dataset.chapterTime = String(ch.t);
        btn.addEventListener("click", () => {
          simTime = ch.t;
          if (engineMode === "hd" && hdVideo) hdVideo.currentTime = ch.t;
          syncTransportUi();
          renderFrame();
        });
        chaptersEl.append(btn);
      });
    }

    function syncTransportUi() {
      const f = FILMS[filmId];
      if (scrubInput) {
        scrubInput.max = String(f.duration);
        scrubInput.value = simTime.toFixed(2);
      }
      if (timeReadout) timeReadout.textContent = `${simTime.toFixed(1)}s / ${f.duration.toFixed(1)}s`;
      if (playBtn) {
        playBtn.textContent = playing ? "Pause" : "Play";
        playBtn.setAttribute("aria-pressed", String(playing));
      }
      if (chaptersEl) {
        const btns = Array.from(chaptersEl.querySelectorAll(".chapter-btn"));
        let activeIdx = 0;
        f.chapters.forEach((c, idx) => { if (simTime >= c.t - 0.05) activeIdx = idx; });
        btns.forEach((b, idx) => b.classList.toggle("is-active", idx === activeIdx));
      }
    }

    function applyEngineMode(nextEngine) {
      const f = FILMS[filmId];
      if (nextEngine === "hd" && !f.hasHdVideo) nextEngine = "webgl";
      if (nextEngine === "webgl" && !gl) nextEngine = "hd";
      engineMode = nextEngine;

      const isHd = engineMode === "hd";
      canvas.hidden = isHd;
      if (hdVideo) {
        hdVideo.hidden = !isHd;
        if (isHd) {
          hdVideo.preload = "auto";
          if (!hdVideo.getAttribute("src")) {
            hdVideo.src = "media/inside-silicon.mp4";
            hdVideo.load();
          }
          hdVideo.muted = !audio.enabled;
          if (hdVideo.readyState >= 1) hdVideo.currentTime = simTime;
          if (playing) hdVideo.play().catch(() => {});
          else hdVideo.pause();
          if (statsReadout) statsReadout.textContent = "PATH-TRACED HD · 1920×960 · 30 FPS · RAYTRACED GGX + VOLUMETRICS";
        } else {
          hdVideo.pause();
        }
      }
      if (splitHandle) splitHandle.hidden = isHd || viewMode !== "split";
      engineBtns.forEach((b) => {
        const m = b.dataset.cinemaEngine;
        b.classList.toggle("is-active", m === engineMode);
        b.disabled = m === "hd" && !f.hasHdVideo;
      });
      viewBtns.forEach((b) => { b.disabled = isHd; });
      if (!isHd) {
        resize();
        renderFrame();
      }
    }

    function selectFilm(id) {
      if (!FILMS[id]) return;
      filmId = id;
      simTime = 0;
      targetYaw = 0; targetPitch = 0; orbitYaw = 0; orbitPitch = 0;
      const f = FILMS[id];
      if (titleEl) titleEl.textContent = f.title;
      if (subEl) subEl.textContent = f.subtitle;
      filmBtns.forEach((b) => b.classList.toggle("is-active", b.dataset.cinemaFilm === id));
      syncChapters();
      if (audio.enabled) audio.rebuildDrone(id);
      if (engineMode === "hd" && !f.hasHdVideo) applyEngineMode("webgl");
      else applyEngineMode(engineMode);
      syncTransportUi();
      renderFrame();
    }

    function setViewMode(mode) {
      viewMode = mode;
      viewBtns.forEach((b) => {
        const active = b.dataset.cinemaView === mode;
        b.classList.toggle("is-active", active);
        b.setAttribute("aria-pressed", String(active));
      });
      if (splitHandle) {
        splitHandle.hidden = engineMode === "hd" || mode !== "split";
        splitHandle.style.left = `${(splitFrac * 100).toFixed(1)}%`;
      }
      renderFrame();
    }

    function resize() {
      if (!gl || engineMode !== "webgl") return;
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.max(2, Math.round(rect.width * dpr));
      canvas.height = Math.max(2, Math.round(rect.height * dpr));
      renderFrame();
    }

    function tick(ts) {
      if (!inView || document.hidden) { raf = 0; return; }
      if (!lastTs) lastTs = ts;
      const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
      lastTs = ts;
      fpsAccum += dt;
      frameCount += 1;
      if (fpsAccum >= 0.4) {
        currentFps = frameCount / fpsAccum;
        fpsAccum = 0;
        frameCount = 0;
      }

      if (engineMode === "webgl") {
        if (playing) {
          const dur = FILMS[filmId].duration;
          simTime = (simTime + dt) % dur;
          audio.pulse(simTime, filmId, true);
        }
        syncTransportUi();
        renderFrame();
      } else if (hdVideo && !hdVideo.paused) {
        simTime = hdVideo.currentTime || 0;
        syncTransportUi();
      }
      raf = requestAnimationFrame(tick);
    }

    function ensureLoop() {
      if (raf || !inView || document.hidden) return;
      lastTs = 0;
      raf = requestAnimationFrame(tick);
    }

    // Event bindings
    filmBtns.forEach((b) => b.addEventListener("click", () => selectFilm(b.dataset.cinemaFilm)));
    viewBtns.forEach((b) => b.addEventListener("click", () => {
      if (engineMode === "hd") applyEngineMode("webgl");
      setViewMode(b.dataset.cinemaView);
    }));
    engineBtns.forEach((b) => b.addEventListener("click", () => applyEngineMode(b.dataset.cinemaEngine)));

    playBtn?.addEventListener("click", () => {
      playing = !playing;
      if (engineMode === "hd" && hdVideo) {
        if (playing) hdVideo.play().catch(() => {});
        else hdVideo.pause();
      }
      syncTransportUi();
    });

    replayBtn?.addEventListener("click", () => {
      simTime = 0;
      playing = true;
      if (engineMode === "hd" && hdVideo) {
        hdVideo.currentTime = 0;
        hdVideo.play().catch(() => {});
      }
      syncTransportUi();
      renderFrame();
    });

    audioBtn?.addEventListener("click", () => {
      const on = audio.toggle();
      if (on) audio.rebuildDrone(filmId);
      if (hdVideo) hdVideo.muted = !on;
      audioBtn.textContent = on ? "Score: On" : "Score: Off";
      audioBtn.classList.toggle("is-active", on);
      audioBtn.setAttribute("aria-pressed", String(on));
    });

    resetCamBtn?.addEventListener("click", () => {
      targetYaw = 0; targetPitch = 0;
    });

    scrubInput?.addEventListener("input", () => {
      simTime = Number(scrubInput.value) || 0;
      if (engineMode === "hd" && hdVideo) hdVideo.currentTime = simTime;
      syncTransportUi();
      renderFrame();
    });

    // Interactive 3D Orbit Drag on canvas
    let draggingOrbit = false, draggingSplit = false, dragX = 0, dragY = 0;
    splitHandle?.addEventListener("pointerdown", (e) => {
      draggingSplit = true;
      splitHandle.setPointerCapture(e.pointerId);
      e.stopPropagation();
    });
    splitHandle?.addEventListener("pointermove", (e) => {
      if (!draggingSplit || !stageEl) return;
      const r = stageEl.getBoundingClientRect();
      splitFrac = clamp((e.clientX - r.left) / Math.max(1, r.width), 0.08, 0.92);
      splitHandle.style.left = `${(splitFrac * 100).toFixed(1)}%`;
      renderFrame();
    });
    splitHandle?.addEventListener("pointerup", () => { draggingSplit = false; });

    canvas.addEventListener("pointerdown", (e) => {
      if (engineMode !== "webgl") return;
      draggingOrbit = true;
      dragX = e.clientX; dragY = e.clientY;
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener("pointermove", (e) => {
      if (!draggingOrbit) return;
      targetYaw = clamp(targetYaw + (e.clientX - dragX) * 0.006, -1.6, 1.6);
      targetPitch = clamp(targetPitch + (e.clientY - dragY) * 0.0045, -0.75, 0.75);
      dragX = e.clientX; dragY = e.clientY;
      renderFrame();
    });
    canvas.addEventListener("pointerup", () => { draggingOrbit = false; });
    canvas.addEventListener("pointercancel", () => { draggingOrbit = false; });

    new ResizeObserver(resize).observe(canvas);
    new IntersectionObserver((entries) => {
      inView = entries.some((e) => e.isIntersecting);
      if (inView) ensureLoop();
      else {
        if (raf) { cancelAnimationFrame(raf); raf = 0; }
        if (hdVideo && !hdVideo.paused) hdVideo.pause();
      }
    }, { threshold: 0.05 }).observe(rootEl);

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        if (raf) { cancelAnimationFrame(raf); raf = 0; }
        if (hdVideo && !hdVideo.paused) hdVideo.pause();
      } else {
        ensureLoop();
      }
    });

    // Boot
    selectFilm("silicon");
    setViewMode("render");
    resize();
    ensureLoop();

    return { selectFilm, setViewMode, applyEngineMode };
  }

  return { mount };
})();
