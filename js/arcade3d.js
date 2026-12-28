/* Cosmic Arcade 3D Engine — WebGL2 PBR + ACES Filmic + HDR UnrealBloom + Custom GLSL Shaders
   + Real-Time 3D Shatter Physics + Live Scene-Graph Render Inspector (PBR / Clay / Wireframe).
   Hosts three high-precision playable 3D games:
   1. 18 ms Highway Run (Wet rain-slicked dusk viaduct, sculpted EV coupe, 360° LiDAR, 18ms vs 62ms lag)
   2. Orbital Dock (Photoreal GLSL Earth + Rayleigh limb, ISS titanium/Kapton station, volumetric Draco RCS)
   3. Silicon Survivors (Qualcomm SoC 3D silicon die arena, Hexagon NPU drone, fracturing 3D Wave Boss) */

import * as THREE from "./vendor/three/three.module.min.js";
import { EffectComposer } from "./vendor/three/postprocessing/EffectComposer.js";
import { RenderPass } from "./vendor/three/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "./vendor/three/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "./vendor/three/postprocessing/OutputPass.js";
import { RoundedBoxGeometry } from "./vendor/three/geometries/RoundedBoxGeometry.js";

import {
  createWetAsphaltMaps,
  createTitaniumPanelMaps,
  createGoldFoilMaps,
  createSolarPanelMaps,
  createCarbonFiberMaps,
  createSiliconDieMaps,
  buildEnvironmentProbes,
  createDuskSkyMesh,
  createPhotorealEarth,
  FractureSystem,
} from "./pbr-studio.js";

import {
  createMaterialLibrary,
  buildAutonomousCoupe,
  buildTrafficVehicle,
  buildHighwayGantry,
  buildDockingStation,
  buildCrewCapsule,
  buildNpuDrone,
  buildSiliconEnemy,
} from "./arcade3d-models.js";

import { RARITY_META, rollUpgradeChoices } from "./roguelike-upgrades.js";

export function initCosmicArcade3D() {
  const stage = document.querySelector(".arcade-stage");
  const webglCanvas = document.getElementById("arcade-canvas");
  const hudCanvas = document.getElementById("arcade-hud-canvas");
  if (!stage || !webglCanvas) return false;

  // Test WebGL2 capability before replacing fallback
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas: webglCanvas,
      antialias: true,
      powerPreference: "high-performance",
      alpha: false,
    });
  } catch {
    return false;
  }
  if (!renderer.capabilities.isWebGL2) {
    renderer.dispose();
    return false;
  }

  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

  const hudCtx = hudCanvas ? hudCanvas.getContext("2d") : null;

  /* -------------------------------------------------------------------------
     UI Handles
     ------------------------------------------------------------------------- */
  const modeBtns = Array.from(document.querySelectorAll("[data-arcade-mode]"));
  const startBtn = document.getElementById("arcade-start");
  const resetBtn = document.getElementById("arcade-reset");
  const sfxBtn = document.getElementById("arcade-sfx");
  const hwyLagBtn = document.getElementById("hwy-lag-toggle");
  const overlayEl = document.getElementById("arcade-overlay");
  const overlayKicker = document.getElementById("arcade-ov-kicker");
  const overlayTitle = document.getElementById("arcade-ov-title");
  const overlayCopy = document.getElementById("arcade-ov-copy");
  const upgradeModal = document.getElementById("arcade-upgrades");
  const upgradeKickerEl = document.getElementById("arcade-upg-kicker");
  const upgradeCardsEl = document.getElementById("arcade-upgrade-cards");
  const rerollBtn = document.getElementById("arcade-reroll");
  const buildStatsEl = document.getElementById("arcade-build-stats");
  const rcsPad = document.getElementById("dock-rcs-pad");
  const toastEl = document.getElementById("achievement-toast");

  const renderBtns = Array.from(document.querySelectorAll("[data-render-pass]"));
  const camBtns = Array.from(document.querySelectorAll("[data-cam-rig]"));
  const bloomBtn = document.getElementById("arcade-bloom-btn");
  const fpsBadge = document.getElementById("arcade-engine-badge");

  const stat1K = document.getElementById("arc-k1");
  const stat1V = document.getElementById("arc-v1");
  const stat2K = document.getElementById("arc-k2");
  const stat2V = document.getElementById("arc-v2");
  const stat3K = document.getElementById("arc-k3");
  const stat3V = document.getElementById("arc-v3");
  const stat4K = document.getElementById("arc-k4");
  const stat4V = document.getElementById("arc-v4");

  /* -------------------------------------------------------------------------
     Shared Procedural PBR Assets & Environment Probes
     ------------------------------------------------------------------------- */
  const maps = {
    asphalt: createWetAsphaltMaps(),
    titanium: createTitaniumPanelMaps(),
    goldFoil: createGoldFoilMaps(),
    solar: createSolarPanelMaps(),
    carbon: createCarbonFiberMaps(),
    silicon: createSiliconDieMaps(),
  };
  const mats = createMaterialLibrary(maps);
  const envProbes = buildEnvironmentProbes(renderer);

  // Scene-graph render pass override materials (GPT-Ada editable scene inspection!)
  const clayMat = new THREE.MeshStandardMaterial({
    color: 0xc8cfd9,
    roughness: 0.72,
    metalness: 0.04,
  });
  const wireMat = new THREE.MeshBasicMaterial({
    color: 0x7ce6d4,
    wireframe: true,
    transparent: true,
    opacity: 0.78,
  });

  /* -------------------------------------------------------------------------
     Shared Post-Processing Pipeline (RenderPass + Selective HDR UnrealBloom + Output)
     ------------------------------------------------------------------------- */
  let W = Math.max(1, stage.clientWidth || 960);
  let H = Math.max(1, stage.clientHeight || 540);
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  const camera = new THREE.PerspectiveCamera(54, W / H, 0.1, 420);
  const activeScenes = {};
  let mode = "highway"; // "highway" | "dock" | "survivors"
  let renderPassMode = "pbr"; // "pbr" | "clay" | "wire"
  let camRig = "chase"; // "chase" | "close" | "cinema"
  let bloomEnabled = true;

  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(new THREE.Scene(), camera);
  const bloomPass = new UnrealBloomPass(new THREE.Vector2(W, H), 0.34, 0.32, 0.96);
  const outputPass = new OutputPass();
  composer.addPass(renderPass);
  composer.addPass(bloomPass);
  composer.addPass(outputPass);

  /* -------------------------------------------------------------------------
     Shared State, Audio, Achievements & Input
     ------------------------------------------------------------------------- */
  let inView = true;
  let raf = 0;
  let lastTs = 0;
  let globalT = 0;
  let shakeMag = 0;
  let soundOn = true;
  let audioCtx = null;
  let fpsAccum = 0, fpsFrames = 0, lastFpsTs = 0;

  const keys = Object.create(null);
  const pointer = { nx: 0, ny: 0, active: false, down: false, dragStartX: 0 };
  const rcsHold = { up: false, down: false, left: false, right: false, rotL: false, rotR: false, brake: false, fwd: false, back: false };

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const PATCH_KEY = "yl_cosmic_patches_v1";
  let unlocked = {};
  try { unlocked = JSON.parse(localStorage.getItem(PATCH_KEY) || "{}") || {}; } catch { unlocked = {}; }
  let toastTimer = 0;

  function renderPatches() {
    document.querySelectorAll("[data-patch]").forEach((el) => {
      const id = el.dataset.patch;
      el.classList.toggle("is-unlocked", Boolean(id && unlocked[id]));
    });
  }

  function unlockPatch(id, label) {
    if (unlocked[id]) return;
    unlocked[id] = true;
    try { localStorage.setItem(PATCH_KEY, JSON.stringify(unlocked)); } catch {}
    renderPatches();
    if (toastEl) {
      toastEl.textContent = `MISSION PATCH UNLOCKED · ${label}`;
      toastEl.hidden = false;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { toastEl.hidden = true; }, 3200);
    }
    playTone(587.33, 0.14, "triangle", 0.06, 880);
  }

  window.addEventListener("spaceflight:lock", (e) => {
    if (e.detail?.id === "bh-core") unlockPatch("horizon", "Event Horizon Lock");
  });

  function playTone(freq, dur, type = "sine", gainVal = 0.05, slideTo = null) {
    if (!soundOn) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === "suspended") audioCtx.resume();
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), now + dur);
      gain.gain.setValueAtTime(gainVal, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + dur);
    } catch {}
  }

  function setHud(k1, v1, k2, v2, k3, v3, k4, v4) {
    if (stat1K) stat1K.textContent = k1;
    if (stat1V) stat1V.textContent = v1;
    if (stat2K) stat2K.textContent = k2;
    if (stat2V) stat2V.textContent = v2;
    if (stat3K) stat3K.textContent = k3;
    if (stat3V) stat3V.textContent = v3;
    if (stat4K) stat4K.textContent = k4;
    if (stat4V) stat4V.textContent = v4;
  }

  /* =========================================================================
     WORLD 1: 18 ms HIGHWAY RUN (Photoreal Wet Dusk Coastal Viaduct)
     ========================================================================= */
  const HWY_BEST_KEY = "yl_highway_best_v1";
  let hwyBest = Number(localStorage.getItem(HWY_BEST_KEY) || 0) || 0;

  const hwyScene = new THREE.Scene();
  hwyScene.environment = envProbes.dusk;
  hwyScene.fog = new THREE.FogExp2(0x131727, 0.0092);
  activeScenes.highway = hwyScene;

  const hwySky = createDuskSkyMesh();
  hwyScene.add(hwySky);

  // Twilight key sun (angled off-center for dramatic rim catchlights, zero glare blowout)
  const hwySun = new THREE.DirectionalLight(0xff9c5c, 1.95);
  hwySun.position.set(-22, 13, -44);
  hwySun.castShadow = true;
  hwySun.shadow.mapSize.set(1024, 1024);
  hwySun.shadow.camera.near = 2;
  hwySun.shadow.camera.far = 95;
  hwySun.shadow.camera.left = -16;
  hwySun.shadow.camera.right = 16;
  hwySun.shadow.camera.top = 18;
  hwySun.shadow.camera.bottom = -16;
  hwySun.shadow.bias = -0.0005;
  hwyScene.add(hwySun);

  const hwyHemi = new THREE.HemisphereLight(0x5278b8, 0x161b28, 1.05);
  hwyScene.add(hwyHemi);

  // Wet Rain-Slicked 3-Lane Asphalt Deck (fine-grained tarmac + mirror puddles!)
  const roadMat = new THREE.MeshStandardMaterial({
    map: maps.asphalt.map,
    roughnessMap: maps.asphalt.roughnessMap,
    normalMap: maps.asphalt.normalMap,
    normalScale: new THREE.Vector2(0.36, 0.36),
    metalness: 0.22,
    roughness: 1.0,
  });
  const roadMesh = new THREE.Mesh(new THREE.PlaneGeometry(14.6, 240), roadMat);
  roadMesh.rotation.x = -Math.PI / 2;
  roadMesh.position.set(0, 0, -90);
  roadMesh.receiveShadow = true;
  hwyScene.add(roadMesh);

  // Flanking coastal ocean/ground deck & Concrete Jersey Barriers
  const bayMat = new THREE.MeshStandardMaterial({
    color: 0x09111f,
    metalness: 0.65,
    roughness: 0.22,
    normalMap: maps.asphalt.normalMap,
    normalScale: new THREE.Vector2(0.18, 0.18),
  });
  const bayMesh = new THREE.Mesh(new THREE.PlaneGeometry(420, 320), bayMat);
  bayMesh.rotation.x = -Math.PI / 2;
  bayMesh.position.set(0, -1.2, -100);
  hwyScene.add(bayMesh);

  for (const sx of [-7.5, 7.5]) {
    const barrier = new THREE.Mesh(new RoundedBoxGeometry(0.65, 1.05, 240, 2, 0.08), mats.concrete);
    barrier.position.set(sx, 0.5, -90);
    barrier.receiveShadow = true;
    hwyScene.add(barrier);
    const guardRail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 240), mats.titanium);
    guardRail.position.set(sx - Math.sign(sx) * 0.36, 0.72, -90);
    hwyScene.add(guardRail);
  }

  // High-resolution FBM procedural coastal mountain ridges flanking viaduct (zero low-poly cones!)
  const buildRidgeSide = (sideSign) => {
    const geo = new THREE.PlaneGeometry(110, 260, 44, 68);
    geo.rotateX(-Math.PI / 2);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const lx = p.getX(i); // -55..+55
      const lz = p.getZ(i);
      const distFromRoad = Math.max(0, sideSign > 0 ? lx + 55 : 55 - lx); // 0 near viaduct -> 110 far out
      const ramp = Math.pow(Math.min(1, distFromRoad / 82), 1.35);
      const ridge1 = Math.sin(lz * 0.045 + sideSign * 1.3) * 0.5 + 0.5;
      const ridge2 = Math.cos(lx * 0.08 + lz * 0.075) * 0.5 + 0.5;
      const crag = Math.abs(Math.sin(lx * 0.16 - lz * 0.11)) * 0.35;
      const y = -1.6 + ramp * (14 + ridge1 * 18 + ridge2 * 9 + crag * 6);
      p.setY(i, y);
    }
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({
      color: 0x131a2a,
      roughness: 0.92,
      metalness: 0.06,
      flatShading: false,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(sideSign * 69, 0, -96);
    hwyScene.add(m);
  };
  buildRidgeSide(-1);
  buildRidgeSide(1);

  // Procedural illuminated distant coastal skyline facade texture (pushed back to horizon!)
  const cityCanvas = document.createElement("canvas");
  cityCanvas.width = 128; cityCanvas.height = 256;
  const cCtx = cityCanvas.getContext("2d");
  cCtx.fillStyle = "#0b111e";
  cCtx.fillRect(0, 0, 128, 256);
  for (let y = 10; y < 246; y += 10) {
    for (let x = 8; x < 120; x += 12) {
      if (Math.sin(x * 13.7 + y * 29.1) > 0.15) {
        cCtx.fillStyle = (x + y) % 3 === 0 ? "rgba(124,230,212,0.55)" : "rgba(255,204,132,0.68)";
        cCtx.fillRect(x, y, 7, 4);
      }
    }
  }
  const cityTex = new THREE.CanvasTexture(cityCanvas);
  cityTex.colorSpace = THREE.SRGBColorSpace;
  const towerMat = new THREE.MeshStandardMaterial({
    color: 0x151e30,
    emissive: 0xffffff,
    emissiveMap: cityTex,
    emissiveIntensity: 0.65,
    roughness: 0.42,
    metalness: 0.55,
  });
  for (let i = 0; i < 14; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const bh = 12 + (i * 9 % 24);
    const bw = 4.2 + (i % 3) * 1.8;
    const tower = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bw), towerMat);
    tower.position.set(side * (46 + (i % 4) * 12), bh * 0.5 - 2.0, -58 - i * 14);
    hwyScene.add(tower);
  }

  // Repeating Overhead Steel Highway Gantries + Soft Streetlight PointLight
  const gantries = [];
  for (let i = 0; i < 6; i++) {
    const g = buildHighwayGantry(mats);
    g.position.set(0, 0, -i * 36 - 14);
    hwyScene.add(g);
    gantries.push(g);
  }
  const overheadSweepLight = new THREE.PointLight(0xffb86b, 8.5, 28, 1.7);
  overheadSweepLight.position.set(0, 7.2, -8);
  hwyScene.add(overheadSweepLight);

  // 3D Rain Streak Particles slicing past the windshield!
  const rainCount = 320;
  const rainPos = new Float32Array(rainCount * 6);
  const rainDrops = [];
  for (let i = 0; i < rainCount; i++) {
    rainDrops.push({
      x: (Math.random() - 0.5) * 24,
      y: Math.random() * 11,
      z: -Math.random() * 65 + 10,
      vy: 14 + Math.random() * 6,
    });
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPos, 3));
  const rainLines = new THREE.LineSegments(
    rainGeo,
    new THREE.LineBasicMaterial({ color: 0xaad4f5, transparent: true, opacity: 0.28 })
  );
  hwyScene.add(rainLines);

  // Ego Autonomous EV Coupe + 3D Sparse-4D LiDAR Sweep Ring
  const ego = buildAutonomousCoupe(mats);
  hwyScene.add(ego.root);

  const lidarPulseGeo = new THREE.RingGeometry(0.95, 1.0, 48);
  lidarPulseGeo.rotateX(-Math.PI / 2);
  const lidarPulseMat = new THREE.MeshBasicMaterial({
    color: 0x7ce6d4,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const lidarPulse = new THREE.Mesh(lidarPulseGeo, lidarPulseMat);
  lidarPulse.position.y = 0.06;
  hwyScene.add(lidarPulse);

  const hwyFracture = new FractureSystem(hwyScene, 180);

  // Traffic & Golden ONNX Boost Gate pools
  const LANE_X = [-4.05, 0, 4.05];
  const hwy = {
    state: "ready",
    t: 0,
    score: 0,
    gates: 0,
    speedKmh: 148,
    carX: 0,
    targetX: 0,
    vx: 0,
    lagMode62: false,
    lagQueue: [],
    spawnCd: 0.65,
    gateCd: 1.4,
    cars: [],
    gateObjs: [],
    roadOffset: 0,
  };

  function spawnHwyTraffic() {
    const lane = Math.floor(Math.random() * 3);
    // Avoid blocking all 3 lanes at the same depth
    if (hwy.cars.some((c) => c.z < -105 && c.lane === lane)) return;
    const kinds = ["sedan", "suv", "sedan", "semi"];
    const kind = kinds[Math.floor(Math.random() * kinds.length)];
    const veh = buildTrafficVehicle(kind, mats);
    veh.root.position.set(LANE_X[lane], 0, -145);
    hwyScene.add(veh.root);
    hwy.cars.push({
      lane,
      x: LANE_X[lane],
      z: -145,
      relSpeed: kind === "semi" ? 24 : 18 + Math.random() * 8,
      veh,
      passed: false,
    });
  }

  function spawnHwyGate() {
    const lane = Math.floor(Math.random() * 3);
    // Avoid placing gate directly inside a car
    if (hwy.cars.some((c) => c.lane === lane && Math.abs(c.z + 142) < 16)) return;
    const g = new THREE.Group();
    const arch = new THREE.Mesh(new THREE.TorusGeometry(1.85, 0.085, 10, 6, Math.PI), mats.goldHDR);
    arch.position.y = 0.35;
    g.add(arch);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), mats.cyanHDR);
    core.position.y = 1.1;
    g.add(core);
    for (const sx of [-1.85, 1.85]) {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 0.5, 8), mats.titaniumDark);
      base.position.set(sx, 0.25, 0);
      g.add(base);
    }
    g.position.set(LANE_X[lane], 0, -142);
    hwyScene.add(g);
    hwy.gateObjs.push({ lane, x: LANE_X[lane], z: -142, group: g, core, taken: false });
  }

  function clearHwyEntities() {
    for (const c of hwy.cars) hwyScene.remove(c.veh.root);
    for (const g of hwy.gateObjs) hwyScene.remove(g.group);
    hwy.cars = [];
    hwy.gateObjs = [];
    hwyFracture.clear();
  }

  function syncHighwayHud() {
    setHud(
      "Score", String(Math.floor(hwy.score)),
      "Speed", `${Math.round(hwy.speedKmh)} km/h`,
      "Pipeline", hwy.lagMode62 ? "62 ms LAG" : "18 ms QNN",
      "Best", String(hwyBest)
    );
    if (hwyLagBtn) {
      hwyLagBtn.textContent = hwy.lagMode62 ? "Pipeline: 62 ms (Lag!)" : "Pipeline: 18 ms (Crisp)";
      hwyLagBtn.classList.toggle("is-warn", hwy.lagMode62);
    }
  }

  function resetHighway(autoStart = false) {
    clearHwyEntities();
    hwy.state = autoStart ? "playing" : "ready";
    hwy.t = 0;
    hwy.score = 0;
    hwy.gates = 0;
    hwy.speedKmh = 148;
    hwy.carX = 0;
    hwy.targetX = 0;
    hwy.vx = 0;
    hwy.lagQueue = [];
    hwy.spawnCd = 0.45;
    hwy.gateCd = 1.1;

    // Seed immediate live scene traffic so idle & first frame look cinematic!
    const seedConfigs = [
      { lane: 0, z: -34, kind: "suv" },
      { lane: 2, z: -62, kind: "semi" },
      { lane: 1, z: -96, kind: "sedan" },
    ];
    for (const sc of seedConfigs) {
      const veh = buildTrafficVehicle(sc.kind, mats);
      veh.root.position.set(LANE_X[sc.lane], 0, sc.z);
      hwyScene.add(veh.root);
      hwy.cars.push({ lane: sc.lane, x: LANE_X[sc.lane], z: sc.z, relSpeed: sc.kind === "semi" ? 22 : 19, veh, passed: false });
    }
    // Seed a golden ONNX gate visibly ahead
    spawnHwyGate();
    if (hwy.gateObjs[0]) {
      hwy.gateObjs[0].lane = 1;
      hwy.gateObjs[0].x = 0;
      hwy.gateObjs[0].z = -48;
      hwy.gateObjs[0].group.position.set(0, 0, -48);
    }

    if (upgradeModal) upgradeModal.hidden = true;
    if (rcsPad) rcsPad.hidden = true;
    if (hwyLagBtn) hwyLagBtn.hidden = false;

    if (autoStart) {
      overlayEl?.classList.add("is-hidden");
      playTone(220, 0.16, "sawtooth", 0.04, 480);
    } else {
      overlayEl?.classList.remove("is-hidden");
      if (overlayKicker) overlayKicker.textContent = "18 MS HIGHWAY RUN · WEBGL2 PBR · PRESS L FOR 62 MS LAG";
      if (overlayTitle) overlayTitle.textContent = "Feel 44 ms at 180 km/h";
      if (overlayCopy) {
        overlayCopy.textContent =
          "A/D, Arrows or drag to weave across wet dusk asphalt. Smash golden ONNX gates and toggle 18 ms QNN vs 62 ms lag mid-run to see BEV boxes ghost-lag.";
      }
      if (startBtn) startBtn.textContent = "Start Drive";
    }
    syncHighwayHud();
  }

  function updateHighway(dt) {
    hwySky.material.uniforms.uTime.value = globalT;
    hwyFracture.update(dt);

    const worldSpeed = hwy.state === "playing" ? (hwy.speedKmh / 3.6) * 1.18 : 26;
    hwy.roadOffset = (hwy.roadOffset + worldSpeed * dt * 0.055) % 1;
    maps.asphalt.map.offset.y = hwy.roadOffset;
    maps.asphalt.roughnessMap.offset.y = hwy.roadOffset;
    maps.asphalt.normalMap.offset.y = hwy.roadOffset;

    // Spin wheels & 360° LiDAR turret
    for (const w of ego.wheels) w.rotation.x -= worldSpeed * dt * 0.55;
    ego.lidarRotor.rotation.y += dt * 11.5;

    // Expanding ground LiDAR scan ring
    const scanPhase = (globalT * 0.72) % 1;
    const scanR = 2.2 + scanPhase * 42;
    lidarPulse.position.set(ego.root.position.x, 0.05, -scanPhase * 12);
    lidarPulse.scale.setScalar(scanR);
    lidarPulseMat.opacity = (1 - scanPhase) * (hwy.lagMode62 ? 0.28 : 0.45);
    lidarPulseMat.color.setHex(hwy.lagMode62 ? 0xff9a52 : 0x7ce6d4);

    // Move gantries & sweep overhead streetlamp light across car roof
    let nearestGantryZ = -999;
    for (const g of gantries) {
      g.position.z += worldSpeed * dt;
      if (g.position.z > 20) g.position.z -= 6 * 36;
      if (Math.abs(g.position.z) < Math.abs(nearestGantryZ)) nearestGantryZ = g.position.z;
    }
    overheadSweepLight.position.z = nearestGantryZ;

    // Update 3D Rain streaks
    const posArr = rainGeo.attributes.position.array;
    for (let i = 0; i < rainCount; i++) {
      const r = rainDrops[i];
      r.y -= r.vy * dt;
      r.z += worldSpeed * dt * 0.88;
      if (r.y < 0 || r.z > 14) {
        r.x = ego.root.position.x + (Math.random() - 0.5) * 24;
        r.y = 6 + Math.random() * 7;
        r.z = -Math.random() * 62;
      }
      const o = i * 6;
      posArr[o] = r.x; posArr[o + 1] = r.y; posArr[o + 2] = r.z;
      posArr[o + 3] = r.x; posArr[o + 4] = r.y + 0.55; posArr[o + 5] = r.z - 0.95;
    }
    rainGeo.attributes.position.needsUpdate = true;

    if (hwy.state === "playing") {
      hwy.t += dt;
      hwy.speedKmh = Math.min(246, 148 + hwy.t * 3.1 + hwy.gates * 2.4);
      hwy.score += dt * (hwy.speedKmh / 14);

      let steer = 0;
      if (keys.ArrowLeft || keys.KeyA) steer -= 1;
      if (keys.ArrowRight || keys.KeyD) steer += 1;
      if (pointer.down) steer = clamp(pointer.nx * 2.2 - hwy.carX * 0.18, -1, 1);

      // Authentic 18ms vs 62ms (+44ms delay queue!) steering response
      let effSteer = steer;
      if (hwy.lagMode62) {
        hwy.lagQueue.push({ at: hwy.t + 0.145, val: steer });
        while (hwy.lagQueue.length > 1 && hwy.lagQueue[0].at <= hwy.t) hwy.lagQueue.shift();
        effSteer = hwy.lagQueue[0] && hwy.lagQueue[0].at <= hwy.t ? hwy.lagQueue[0].val : 0;
      } else {
        hwy.lagQueue.length = 0;
      }

      const steerAccel = hwy.lagMode62 ? 26 : 58;
      const damp = hwy.lagMode62 ? 0.87 : 0.78;
      hwy.vx = hwy.vx * Math.pow(damp, dt * 60) + effSteer * steerAccel * dt;
      hwy.carX = clamp(hwy.carX + hwy.vx * dt, -5.2, 5.2);

      ego.root.position.set(hwy.carX, 0, 0);
      // Realistic suspension body roll + subtle yaw + brake light intensity
      ego.body.rotation.z = THREE.MathUtils.lerp(ego.body.rotation.z, -hwy.vx * 0.012, 0.18);
      ego.body.rotation.y = THREE.MathUtils.lerp(ego.body.rotation.y, -hwy.vx * 0.016, 0.2);
      ego.body.position.y = Math.sin(globalT * 26) * 0.008;
      ego.tailMat.emissiveIntensity = Math.abs(hwy.vx) > 2.2 ? 3.2 : 2.0;

      // Spawn waves of traffic & ONNX gates
      hwy.spawnCd -= dt;
      if (hwy.spawnCd <= 0) {
        spawnHwyTraffic();
        hwy.spawnCd = Math.max(0.46, 1.05 - hwy.t * 0.011);
      }
      hwy.gateCd -= dt;
      if (hwy.gateCd <= 0) {
        spawnHwyGate();
        hwy.gateCd = 1.65;
      }

      // Advance traffic & check collisions + 3D BEV perception box lag!
      for (let i = hwy.cars.length - 1; i >= 0; i--) {
        const c = hwy.cars[i];
        c.z += (worldSpeed - c.relSpeed * 0.38) * dt;
        c.veh.root.position.set(c.x, 0, c.z);
        // In 62ms Lag Mode, the 3D perception bounding box visibly lags ~2.8m behind the physical car!
        c.veh.cage.position.z = hwy.lagMode62 ? -2.9 : 0;
        c.veh.cageMat.color.setHex(hwy.lagMode62 ? 0xff9a52 : 0x7ce6d4);

        const dz = Math.abs(c.z);
        const dx = Math.abs(c.x - hwy.carX);
        if (dz < c.veh.halfLen + 1.95 && dx < c.veh.halfWid + 0.72) {
          // High-impact 3D metallic shatter collision!
          hwyFracture.burst(new THREE.Vector3(hwy.carX, 0.9, -1.6), 0xf0c14b, 32, 11, 0.08, 18);
          hwyFracture.burst(new THREE.Vector3(c.x, 1.0, c.z), 0xff5a42, 24, 10, 0.08, 18);
          shakeMag = 0.55;
          hwy.state = "gameover";
          if (Math.floor(hwy.score) > hwyBest) {
            hwyBest = Math.floor(hwy.score);
            localStorage.setItem(HWY_BEST_KEY, String(hwyBest));
          }
          playTone(115, 0.35, "sawtooth", 0.08, 42);
          overlayEl?.classList.remove("is-hidden");
          if (overlayKicker) overlayKicker.textContent = hwy.lagMode62 ? "COLLISION · 62 MS PIPELINE LAG" : "COLLISION · RUN COMPLETE";
          if (overlayTitle) overlayTitle.textContent = `Score ${Math.floor(hwy.score)} · ${hwy.gates} ONNX Gates`;
          if (overlayCopy) {
            overlayCopy.textContent = hwy.lagMode62
              ? "At 180 km/h, 44 ms of perception lag equals 2.2 meters of blind drift. Switch to 18 ms QNN and retry."
              : "Clean reflex run. Press L mid-drive to feel the 62 ms perception lag penalty firsthand.";
          }
          if (startBtn) startBtn.textContent = "Drive Again";
          break;
        }
        if (c.z > 24) {
          hwyScene.remove(c.veh.root);
          hwy.cars.splice(i, 1);
        }
      }

      // Advance golden ONNX gates
      for (let i = hwy.gateObjs.length - 1; i >= 0; i--) {
        const g = hwy.gateObjs[i];
        g.z += worldSpeed * dt;
        g.group.position.z = g.z;
        g.core.rotation.y += dt * 3.8;
        g.core.rotation.x += dt * 2.2;
        if (!g.taken && Math.abs(g.z) < 2.2 && Math.abs(g.x - hwy.carX) < 2.05) {
          g.taken = true;
          hwy.gates++;
          hwy.score += 45;
          hwyFracture.burst(new THREE.Vector3(g.x, 1.2, 0), 0xf0c14b, 20, 9.5, 0.08, 15);
          shakeMag = 0.14;
          playTone(620, 0.12, "triangle", 0.055, 980);
          if (hwy.gates >= 12) unlockPatch("reflex_18ms", "18 ms Reflex");
          hwyScene.remove(g.group);
          hwy.gateObjs.splice(i, 1);
          continue;
        }
        if (g.z > 18) {
          hwyScene.remove(g.group);
          hwy.gateObjs.splice(i, 1);
        }
      }

      if (Math.floor(hwy.score) > hwyBest) {
        hwyBest = Math.floor(hwy.score);
        localStorage.setItem(HWY_BEST_KEY, String(hwyBest));
      }
      syncHighwayHud();
    } else {
      // Live idle preview: smoothly glide lane-to-lane in dusk rain
      const idleX = Math.sin(globalT * 0.55) * 1.9;
      ego.root.position.set(idleX, 0, 0);
      ego.body.rotation.z = -Math.cos(globalT * 0.55) * 0.04;
      for (const c of hwy.cars) {
        c.z += 12 * dt;
        if (c.z > 18) c.z = -125;
        c.veh.root.position.set(c.x, 0, c.z);
      }
      for (const g of hwy.gateObjs) {
        g.z += 16 * dt;
        if (g.z > 14) g.z = -110;
        g.group.position.z = g.z;
        g.core.rotation.y += dt * 3;
      }
    }

    // Dynamic Camera Rig (Chase / Hood-LiDAR Close / Cinematic 3/4)
    const speedFov = hwy.state === "playing" ? 54 + (hwy.speedKmh - 140) * 0.12 : 52;
    camera.fov = THREE.MathUtils.lerp(camera.fov, camRig === "close" ? speedFov + 8 : speedFov, 0.1);
    camera.updateProjectionMatrix();

    const cx = ego.root.position.x;
    const shakeX = (Math.random() - 0.5) * shakeMag;
    const shakeY = (Math.random() - 0.5) * shakeMag * 0.6;

    if (camRig === "close") {
      // Hood / Roof-LiDAR close-up cam!
      camera.position.lerp(new THREE.Vector3(cx + shakeX * 0.3, 1.72 + shakeY * 0.3, -0.35), 0.25);
      camera.lookAt(cx * 0.85, 1.05, -28);
    } else if (camRig === "cinema") {
      const side = Math.sin(globalT * 0.32) * 3.8 + 4.4;
      camera.position.lerp(new THREE.Vector3(cx + side + shakeX, 2.35 + shakeY, 5.4), 0.08);
      camera.lookAt(cx, 0.9, -6);
    } else {
      // Low heroic GT chase camera
      camera.position.lerp(new THREE.Vector3(cx * 0.78 + shakeX, 2.48 + shakeY, 7.65), 0.16);
      camera.lookAt(cx * 0.68, 1.05, -18);
    }
  }

  /* =========================================================================
     WORLD 2: ORBITAL DOCK (Photoreal GLSL Earth + ISS Station + Draco RCS)
     ========================================================================= */
  const DOCK_BEST_KEY = "yl_orbital_dock_best_v1";
  let dockBest = Number(localStorage.getItem(DOCK_BEST_KEY) || 0) || 0;

  const dockScene = new THREE.Scene();
  dockScene.environment = envProbes.orbit;
  dockScene.background = new THREE.Color(0x02040a);
  activeScenes.dock = dockScene;

  // Blazing orbital sunlight + Sapphire Earth-albedo bounce from below!
  const orbitSun = new THREE.DirectionalLight(0xfff4e0, 3.8);
  orbitSun.position.set(24, 15, 16);
  orbitSun.castShadow = true;
  orbitSun.shadow.mapSize.set(1024, 1024);
  orbitSun.shadow.camera.near = 2;
  orbitSun.shadow.camera.far = 85;
  orbitSun.shadow.camera.left = -18;
  orbitSun.shadow.camera.right = 18;
  orbitSun.shadow.camera.top = 18;
  orbitSun.shadow.camera.bottom = -18;
  dockScene.add(orbitSun);

  const earthBounce = new THREE.DirectionalLight(0x3b8ce8, 1.35);
  earthBounce.position.set(-4, -18, 4);
  dockScene.add(earthBounce);

  // Crisp deep-space starfield points
  const starCount = 1200;
  const starArr = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const u = Math.random(), v = Math.random();
    const th = u * 6.28318, ph = Math.acos(2 * v - 1);
    const r = 160 + Math.random() * 50;
    starArr[i * 3] = r * Math.sin(ph) * Math.cos(th);
    starArr[i * 3 + 1] = r * Math.cos(ph);
    starArr[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute("position", new THREE.BufferAttribute(starArr, 3));
  dockScene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xdbe8ff, size: 0.45, sizeAttenuation: true })));

  // Curving Photoreal Earth below orbital plane!
  const earth = createPhotorealEarth(52);
  earth.group.position.set(-6, -56.5, -24);
  dockScene.add(earth.group);

  // High-Precision ISS Docking Station + Playable Crew Capsule
  const stationObj = buildDockingStation(mats);
  dockScene.add(stationObj.station);

  const capsuleObj = buildCrewCapsule(mats);
  dockScene.add(capsuleObj.craft);

  const dockFracture = new FractureSystem(dockScene, 90);

  const dock = {
    state: "ready",
    x: -3.2,
    y: 1.8,
    z: 16.5, // target port is at (0, 0, 3.65)
    vx: 0.14,
    vy: -0.08,
    vz: -0.55,
    roll: 0.16,
    vroll: 0,
    fuel: 100,
    t: 0,
  };

  function syncDockHud() {
    const range = Math.max(0, Math.hypot(dock.x, dock.y, dock.z - 3.65));
    const speed = Math.hypot(dock.vx, dock.vy, dock.vz);
    const deg = (dock.roll * 180) / Math.PI;
    setHud(
      "Range", `${range.toFixed(1)} m`,
      "Rate", `${speed.toFixed(2)} m/s`,
      "Roll", `${deg >= 0 ? "+" : ""}${deg.toFixed(1)}°`,
      "Fuel", `${Math.max(0, Math.round(dock.fuel))}%`
    );
  }

  function resetDock(autoStart = false) {
    dockFracture.clear();
    dock.state = autoStart ? "playing" : "ready";
    dock.x = (Math.random() > 0.5 ? 1 : -1) * (2.6 + Math.random() * 1.4);
    dock.y = (Math.random() - 0.5) * 2.8;
    dock.z = 16.5;
    dock.vx = -Math.sign(dock.x) * 0.12;
    dock.vy = 0.05;
    dock.vz = -0.45;
    dock.roll = (Math.random() > 0.5 ? 1 : -1) * 0.18;
    dock.vroll = 0;
    dock.fuel = 100;
    dock.t = 0;

    if (upgradeModal) upgradeModal.hidden = true;
    if (hwyLagBtn) hwyLagBtn.hidden = true;
    if (rcsPad) rcsPad.hidden = !autoStart;

    if (autoStart) {
      overlayEl?.classList.add("is-hidden");
      playTone(260, 0.14, "sine", 0.045, 520);
    } else {
      overlayEl?.classList.remove("is-hidden");
      if (overlayKicker) overlayKicker.textContent = "ORBITAL DOCK · WEBGL2 PBR · SPACEX ZERO-G";
      if (overlayTitle) overlayTitle.textContent = "Manual ISS Approach";
      if (overlayCopy) {
        overlayCopy.textContent =
          "Align the Crew Capsule with the titanium IDA docking collar over Earth. W/S/A/D translate, Q/E roll, Shift/Ctrl or Space stabilize. Switch Chase / Cockpit cam anytime.";
      }
      if (startBtn) startBtn.textContent = "Initiate Approach";
    }
    syncDockHud();
  }

  function updateDock(dt) {
    earth.surfaceMat.uniforms.uTime.value = globalT;
    dockFracture.update(dt);

    // Subtle orbital station alive animation
    stationObj.dishPivot.rotation.y = Math.sin(globalT * 0.6) * 0.55;
    const blink = Math.sin(globalT * 4.5) > 0.72;
    stationObj.strobeL.visible = blink;
    stationObj.strobeR.visible = !blink;

    // Reset all RCS plumes
    for (const arr of Object.values(capsuleObj.plumes)) for (const p of arr) p.visible = false;
    let rcsFiring = false;

    if (dock.state === "playing") {
      dock.t += dt;
      const thrust = 1.95;
      const rotThrust = 0.85;
      const hasFuel = dock.fuel > 0;

      const fire = (plumeKey, cost = 5.5) => {
        if (!hasFuel) return false;
        dock.fuel = Math.max(0, dock.fuel - cost * dt);
        if (plumeKey && capsuleObj.plumes[plumeKey]) {
          for (const p of capsuleObj.plumes[plumeKey]) {
            p.visible = true;
            p.scale.set(1, 0.85 + Math.random() * 0.35, 1);
          }
        }
        rcsFiring = true;
        return true;
      };

      if (keys.KeyA || keys.ArrowLeft || rcsHold.left) {
        if (fire("left")) dock.vx -= thrust * dt;
      }
      if (keys.KeyD || keys.ArrowRight || rcsHold.right) {
        if (fire("right")) dock.vx += thrust * dt;
      }
      if (keys.KeyW || keys.ArrowUp || rcsHold.up) {
        if (fire("up")) dock.vy += thrust * dt;
      }
      if (keys.KeyS || keys.ArrowDown || rcsHold.down) {
        if (fire("down")) dock.vy -= thrust * dt;
      }
      // Forward/aft approach control (Shift/Z/X or automatic steady closing rate)
      if (keys.ShiftLeft || keys.ShiftRight || keys.KeyF || rcsHold.fwd) {
        if (fire("fwd", 4.5)) dock.vz -= thrust * 0.85 * dt;
      } else if (keys.ControlLeft || keys.KeyR || rcsHold.back) {
        if (fire("back", 4.5)) dock.vz += thrust * 0.85 * dt;
      }
      if (keys.KeyQ || rcsHold.rotL) {
        if (fire("left", 3.5)) dock.vroll += rotThrust * dt;
      }
      if (keys.KeyE || rcsHold.rotR) {
        if (fire("right", 3.5)) dock.vroll -= rotThrust * dt;
      }
      if (keys.Space || rcsHold.brake) {
        if (fire("back", 6.5)) {
          dock.vx *= Math.pow(0.84, dt * 60);
          dock.vy *= Math.pow(0.84, dt * 60);
          dock.vz = THREE.MathUtils.lerp(dock.vz, -0.35, dt * 3.0);
          dock.vroll *= Math.pow(0.82, dt * 60);
        }
      }

      // Gentle auto closing drift if player hasn't backed away too far
      if (dock.vz > -0.22 && dock.z > 6) dock.vz -= 0.14 * dt;

      dock.x = clamp(dock.x + dock.vx * dt, -9, 9);
      dock.y = clamp(dock.y + dock.vy * dt, -6, 6);
      dock.z = clamp(dock.z + dock.vz * dt, 3.5, 24);
      dock.roll += dock.vroll * dt;

      // Guide ring color responds to alignment quality!
      const latErr = Math.hypot(dock.x, dock.y);
      const rate = Math.hypot(dock.vx, dock.vy, dock.vz);
      const degErr = Math.abs((dock.roll * 180) / Math.PI);
      const green = latErr < 0.85 && rate < 1.05 && degErr < 12;
      stationObj.ringGlowMat.emissive.setHex(green ? 0x45f298 : latErr < 1.8 ? 0xf0c14b : 0xff5a42);

      // Contact check at IDA docking plane (z <= 3.72)
      if (dock.z <= 3.72) {
        if (latErr < 0.92 && rate < 1.25 && degErr < 15) {
          dock.state = "docked";
          dock.x = 0; dock.y = 0; dock.z = 3.62; dock.roll = 0;
          dockFracture.burst(new THREE.Vector3(0, 0, 2.2), 0x7ce6d4, 24, 4.5, -20, 0);
          unlockPatch("soft_capture", "Soft Capture");
          const score = Math.round(dock.fuel * 10 + Math.max(0, 120 - dock.t * 3));
          if (score > dockBest) {
            dockBest = score;
            localStorage.setItem(DOCK_BEST_KEY, String(dockBest));
          }
          playTone(523, 0.18, "triangle", 0.06, 1046);
          if (rcsPad) rcsPad.hidden = true;
          overlayEl?.classList.remove("is-hidden");
          if (overlayKicker) overlayKicker.textContent = "SOFT CAPTURE CONFIRMED · 12 LATCHES LOCKED";
          if (overlayTitle) overlayTitle.textContent = `Hard Mate · ${Math.round(dock.fuel)}% Fuel`;
          if (overlayCopy) {
            overlayCopy.textContent = `Contact rate ${rate.toFixed(2)} m/s, roll ${degErr.toFixed(1)}°, elapsed ${dock.t.toFixed(1)} s.`;
          }
          if (startBtn) startBtn.textContent = "Fly Next Approach";
        } else {
          dock.state = "failed";
          shakeMag = 0.45;
          dockFracture.burst(new THREE.Vector3(dock.x, dock.y, 2.6), 0xff5a42, 28, 7.5, -20, 0);
          playTone(110, 0.32, "sawtooth", 0.07, 45);
          if (rcsPad) rcsPad.hidden = true;
          overlayEl?.classList.remove("is-hidden");
          if (overlayKicker) overlayKicker.textContent = "ABORT · COLLAR IMPACT";
          if (overlayTitle) overlayTitle.textContent = "Approach Envelope Exceeded";
          if (overlayCopy) {
            overlayCopy.textContent = `Offset ${latErr.toFixed(2)} m, rate ${rate.toFixed(2)} m/s, roll ${degErr.toFixed(1)}°. Use Space to stabilize before final contact.`;
          }
          if (startBtn) startBtn.textContent = "Retry Approach";
        }
      }
      syncDockHud();
    } else if (dock.state === "ready") {
      // Majestic idle orbital hover!
      dock.x = Math.sin(globalT * 0.42) * 1.4;
      dock.y = Math.cos(globalT * 0.35) * 0.65;
      dock.z = 11.2 + Math.sin(globalT * 0.28) * 1.1;
      dock.roll = Math.sin(globalT * 0.3) * 0.08;
    }

    capsuleObj.craft.position.set(dock.x, dock.y, dock.z);
    capsuleObj.craft.rotation.set(0, 0, dock.roll);
    capsuleObj.rcsLight.intensity = rcsFiring ? 12 + Math.random() * 5 : 0;

    // Camera rigs for Orbital Dock
    camera.fov = THREE.MathUtils.lerp(camera.fov, camRig === "close" ? 48 : 50, 0.12);
    camera.updateProjectionMatrix();
    const sx = (Math.random() - 0.5) * shakeMag;
    const sy = (Math.random() - 0.5) * shakeMag;

    if (camRig === "close") {
      // Authentic SpaceX first-person centerline cockpit camera!
      capsuleObj.craft.visible = false;
      camera.position.set(dock.x + sx * 0.2, dock.y + sy * 0.2, dock.z - 1.35);
      camera.lookAt(dock.x, dock.y, 0);
      camera.rotation.z = dock.roll;
    } else if (camRig === "cinema") {
      capsuleObj.craft.visible = true;
      const ang = globalT * 0.16;
      camera.position.lerp(new THREE.Vector3(Math.cos(ang) * 14 + sx, 4.2 + sy, 7 + Math.sin(ang) * 9), 0.06);
      camera.lookAt(0, -0.4, 2.5);
    } else {
      // Heroic 3rd-person Chase view cleanly framing Crew Capsule + ISS + Earth curvature!
      capsuleObj.craft.visible = true;
      camera.position.lerp(new THREE.Vector3(dock.x + 3.8 + sx, dock.y + 1.85 + sy, dock.z + 6.5), 0.18);
      camera.lookAt(dock.x * 0.4, dock.y * 0.4 - 0.25, dock.z * 0.25);
    }
  }

  /* =========================================================================
     WORLD 3: SILICON SURVIVORS (3D Qualcomm SoC Die Arena + Shattering Bosses)
     ========================================================================= */
  const SURV_BEST_KEY = "yl_silicon_survivors_best_v1";
  let survBest = Number(localStorage.getItem(SURV_BEST_KEY) || 0) || 0;

  const survScene = new THREE.Scene();
  survScene.environment = envProbes.silicon;
  survScene.background = new THREE.Color(0x040812);
  survScene.fog = new THREE.FogExp2(0x050a16, 0.015);
  activeScenes.survivors = survScene;

  const survKey = new THREE.DirectionalLight(0xdcf2ff, 2.4);
  survKey.position.set(16, 26, 14);
  survKey.castShadow = true;
  survKey.shadow.mapSize.set(1024, 1024);
  survKey.shadow.camera.near = 4;
  survKey.shadow.camera.far = 70;
  survKey.shadow.camera.left = -22;
  survKey.shadow.camera.right = 22;
  survKey.shadow.camera.top = 22;
  survKey.shadow.camera.bottom = -22;
  survScene.add(survKey);

  const survWarmRim = new THREE.DirectionalLight(0xf6b94c, 1.45);
  survWarmRim.position.set(-18, 12, -16);
  survScene.add(survWarmRim);
  survScene.add(new THREE.HemisphereLight(0x88b4e6, 0x101c2c, 0.95));

  // Photolithographic 3D Silicon Die Arena Floor
  const dieMat = new THREE.MeshStandardMaterial({
    map: maps.silicon.map,
    roughnessMap: maps.silicon.roughnessMap,
    normalMap: maps.silicon.normalMap,
    emissiveMap: maps.silicon.emissiveMap,
    emissive: new THREE.Color(0x5ae6d2),
    emissiveIntensity: 0.72,
    normalScale: new THREE.Vector2(0.8, 0.8),
    metalness: 0.62,
    roughness: 0.85,
  });
  const dieFloor = new THREE.Mesh(new THREE.PlaneGeometry(76, 76), dieMat);
  dieFloor.rotation.x = -Math.PI / 2;
  dieFloor.receiveShadow = true;
  survScene.add(dieFloor);

  // Towering 3D Perimeter SMD Capacitors & Copper Heat-Pipe Rails (tactile die-scale depth!)
  const ARENA_R = 17.5;
  const perimeterRing = new THREE.Mesh(new THREE.TorusGeometry(ARENA_R + 0.6, 0.14, 10, 64), mats.copper);
  perimeterRing.rotation.x = Math.PI / 2;
  perimeterRing.position.y = 0.16;
  survScene.add(perimeterRing);

  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2;
    const dist = ARENA_R + 2.8 + (i % 2) * 1.6;
    const capH = 1.6 + (i % 3) * 1.1;
    const smd = new THREE.Mesh(new RoundedBoxGeometry(2.1, capH, 1.3, 3, 0.08), i % 2 === 0 ? mats.titaniumDark : mats.carbon);
    smd.position.set(Math.cos(ang) * dist, capH * 0.5, Math.sin(ang) * dist);
    smd.rotation.y = -ang;
    smd.castShadow = true;
    smd.receiveShadow = true;
    survScene.add(smd);
    // Gold/silver end-caps
    const endCap = new THREE.Mesh(new THREE.BoxGeometry(2.16, capH * 0.22, 1.34), mats.goldTrim);
    endCap.position.set(Math.cos(ang) * dist, capH * 0.85, Math.sin(ang) * dist);
    endCap.rotation.y = -ang;
    survScene.add(endCap);
  }

  // Player Hexagon NPU Drone + 3D Firewall Energy Barrier Dome
  const drone = buildNpuDrone(mats);
  drone.root.position.y = 0.72;
  survScene.add(drone.root);

  const shieldDome = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.42, 1),
    new THREE.MeshBasicMaterial({ color: 0x7ce6d4, wireframe: true, transparent: true, opacity: 0.42 })
  );
  shieldDome.visible = false;
  drone.root.add(shieldDome);

  // Up to 6 Orbiting Autonomous Guard Nodes (Multi-Agent Orbit)
  const orbiterMeshes = [];
  for (let i = 0; i < 6; i++) {
    const om = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), mats.goldHDR);
    om.visible = false;
    survScene.add(om);
    orbiterMeshes.push(om);
  }

  const survFracture = new FractureSystem(survScene, 240);

  const boltGeo = new THREE.CapsuleGeometry(0.11, 0.55, 6, 10);
  boltGeo.rotateX(Math.PI / 2);
  const xpGeo = new THREE.OctahedronGeometry(0.26, 0);
  const beamGeo = new THREE.CylinderGeometry(0.22, 0.22, 28, 12);
  beamGeo.rotateZ(Math.PI / 2);
  const novaGeo = new THREE.TorusGeometry(1.0, 0.08, 8, 42);
  novaGeo.rotateX(Math.PI / 2);
  const blastGeo = new THREE.SphereGeometry(1.0, 14, 10);
  const projVec = new THREE.Vector3();

  const surv = {
    state: "ready",
    t: 0,
    score: 0,
    wave: 1,
    level: 1,
    xp: 0,
    xpNext: 6,
    hp: 4,
    maxHp: 4,
    invuln: 0,
    x: 0,
    z: 0,
    vx: 0,
    vz: 0,
    yaw: 0,
    speed: 11.2,
    fireRate: 3.1,
    fireCd: 0,
    multiShot: 1,
    boltSpeed: 26,
    boltDmg: 1.0,
    boltScale: 1.0,
    pierce: 0,
    bounces: 0,
    critChance: 0.08,
    critMult: 1.8,
    blastLevel: 0,
    chainJumps: 0,
    beamLevel: 0,
    beamCd: 2.4,
    novaLevel: 0,
    novaCd: 3.0,
    vortexLevel: 0,
    vortexCd: 3.6,
    turretCount: 0,
    turretFireMult: 1.0,
    orbiters: 1,
    orbitSpeed: 3.2,
    shieldLevel: 0,
    shieldReady: false,
    shieldCd: 0,
    lifestealLevel: 0,
    lifestealKills: 0,
    frostLevel: 0,
    xpMult: 1.0,
    scoreMult: 1.0,
    magnet: 4.8,
    evolvedVolley: false,
    evolvedStorm: false,
    evolvedSwarm: false,
    rerollsUsed: 0,
    stacks: {},
    spawnCd: 0.6,
    nextBossWave: 2,
    enemies: [],
    bolts: [],
    xps: [],
    turrets: [],
    beams: [],
    arcs: [],
    novas: [],
    vortices: [],
    blasts: [],
    floats: [],
    choices: [],
  };

  function addFloatText(x, y, z, text, color = "#eef2fa", size = 11) {
    if (surv.floats.length > 26) surv.floats.shift();
    surv.floats.push({ x, y, z, text, color, size, life: 0.78, maxLife: 0.78 });
  }

  function spawnMicroserviceTurret() {
    const idx = surv.turrets.length;
    const ang = (idx / 4) * Math.PI * 2 + Math.PI / 4;
    const tx = clamp(surv.x + Math.cos(ang) * 3.8, -ARENA_R + 3, ARENA_R - 3);
    const tz = clamp(surv.z + Math.sin(ang) * 3.8, -ARENA_R + 3, ARENA_R - 3);
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.62, 0.55, 8), mats.titaniumDark);
    base.position.y = 0.28;
    base.castShadow = true;
    g.add(base);
    const head = new THREE.Group();
    head.position.y = 0.66;
    const pod = new THREE.Mesh(new RoundedBoxGeometry(0.55, 0.34, 0.65, 2, 0.05), mats.titanium);
    head.add(pod);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.75, 8), mats.goldHDR);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.z = -0.45;
    head.add(barrel);
    g.add(head);
    g.position.set(tx, 0, tz);
    survScene.add(g);
    surv.turrets.push({ x: tx, z: tz, cd: 0.4, root: g, head });
  }

  function spawnShockwaveNova(x, z, maxR, dmg, knock) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xf0c14b, transparent: true, opacity: 0.88 });
    const mesh = new THREE.Mesh(novaGeo, mat);
    mesh.position.set(x, 0.38, z);
    survScene.add(mesh);
    surv.novas.push({ x, z, r: 0.6, maxR, life: 0.45, maxLife: 0.45, mesh, mat });
    for (let i = surv.enemies.length - 1; i >= 0; i--) {
      const e = surv.enemies[i];
      if (!e) continue;
      const dx = e.x - x, dz = e.z - z;
      const d = Math.hypot(dx, dz) || 0.01;
      if (d < maxR) {
        e.x += (dx / d) * knock;
        e.z += (dz / d) * knock;
        damageSurvEnemy(e, i, dmg, false);
      }
    }
    playTone(260, 0.16, "triangle", 0.05, 110);
  }

  function spawnLightningArc(x1, z1, x2, z2) {
    const mx = (x1 + x2) * 0.5 + (Math.random() - 0.5) * 1.1;
    const mz = (z1 + z2) * 0.5 + (Math.random() - 0.5) * 1.1;
    const pts = [
      new THREE.Vector3(x1, 0.85, z1),
      new THREE.Vector3(mx, 1.15, mz),
      new THREE.Vector3(x2, 0.85, z2),
    ];
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({ color: 0x7ce6d4, transparent: true, opacity: 0.95 });
    const line = new THREE.Line(geo, mat);
    survScene.add(line);
    surv.arcs.push({ line, geo, mat, life: 0.18, maxLife: 0.18 });
  }

  function spawnBlastSphere(x, z, radius, dmg) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xff7847, transparent: true, opacity: 0.55, wireframe: true });
    const mesh = new THREE.Mesh(blastGeo, mat);
    mesh.position.set(x, 0.72, z);
    mesh.scale.setScalar(0.4);
    survScene.add(mesh);
    surv.blasts.push({ mesh, mat, maxR: radius, life: 0.24, maxLife: 0.24 });
    for (let i = surv.enemies.length - 1; i >= 0; i--) {
      const e = surv.enemies[i];
      if (!e) continue;
      if (Math.hypot(e.x - x, e.z - z) < radius + e.radius) {
        damageSurvEnemy(e, i, dmg, false);
      }
    }
  }

  function clearSurvEntities() {
    for (const e of surv.enemies) survScene.remove(e.model.root);
    for (const b of surv.bolts) survScene.remove(b.mesh);
    for (const g of surv.xps) survScene.remove(g.mesh);
    for (const t of surv.turrets) survScene.remove(t.root);
    for (const bm of surv.beams) survScene.remove(bm.mesh);
    for (const a of surv.arcs) { survScene.remove(a.line); a.geo.dispose(); a.mat.dispose(); }
    for (const n of surv.novas) { survScene.remove(n.mesh); n.mat.dispose(); }
    for (const v of surv.vortices) survScene.remove(v.group);
    for (const bl of surv.blasts) { survScene.remove(bl.mesh); bl.mat.dispose(); }
    surv.enemies = [];
    surv.bolts = [];
    surv.xps = [];
    surv.turrets = [];
    surv.beams = [];
    surv.arcs = [];
    surv.novas = [];
    surv.vortices = [];
    surv.blasts = [];
    surv.floats = [];
    survFracture.clear();
  }

  function syncSurvHud() {
    const hullStr = "● ".repeat(Math.max(0, surv.hp)).trim() || "DEAD";
    const shieldIcon = surv.shieldReady ? " ◆" : "";
    setHud("Score", String(Math.floor(surv.score)), "Wave", `W${surv.wave} · Lv${surv.level}`, "Hull", hullStr + shieldIcon, "Best", String(Math.floor(survBest)));
  }

  function spawnSurvEnemy(kind = "spike") {
    const ang = Math.random() * Math.PI * 2;
    const rad = ARENA_R - 0.8;
    const ex = Math.cos(ang) * rad;
    const ez = Math.sin(ang) * rad;
    const model = buildSiliconEnemy(kind, mats);
    model.root.position.set(ex, kind === "boss" ? 1.05 : 0.72, ez);
    survScene.add(model.root);
    const hp = kind === "boss" ? 30 + surv.wave * 11 : kind === "heavy" ? 3.5 + surv.wave * 0.75 : 1.25 + surv.wave * 0.3;
    surv.enemies.push({
      kind,
      x: ex,
      z: ez,
      hp,
      maxHp: hp,
      radius: kind === "boss" ? 2.2 : kind === "heavy" ? 0.95 : 0.68,
      speed: kind === "boss" ? 2.8 : kind === "heavy" ? 3.2 : 4.6 + surv.wave * 0.25,
      chill: 0,
      model,
      platesBroken: 0,
    });
  }

  function renderUpgradeModal() {
    if (upgradeKickerEl) {
      upgradeKickerEl.textContent = `LEVEL ${surv.level} · CHOOSE 1 OF 3 (KEYS 1 / 2 / 3 · R TO REROLL)`;
    }
    if (rerollBtn) {
      const cost = surv.rerollsUsed === 0 ? 0 : surv.rerollsUsed * 25;
      rerollBtn.textContent = cost === 0 ? "Reroll [R] (Free)" : `Reroll [R] (−${cost} pts)`;
      rerollBtn.disabled = cost > 0 && surv.score < cost;
    }
    if (upgradeCardsEl) {
      upgradeCardsEl.innerHTML = surv.choices
        .map((u, idx) => {
          const meta = RARITY_META[u.rarity] || RARITY_META.common;
          const cur = surv.stacks[u.id] || 0;
          const lvLabel = u.rarity === "evolution" ? "SYNERGY UNLOCK" : cur === 0 ? "NEW MODULE" : `Lv ${cur} → ${cur + 1} / ${u.maxStacks}`;
          return (
            `<button type="button" class="upgrade-card rarity-${u.rarity}" data-upg-idx="${idx}">` +
              `<div class="upg-top">` +
                `<span class="upg-key">[${idx + 1}] ${u.tag}</span>` +
                `<span class="upg-tier" style="color:${meta.color}">${meta.label}</span>` +
              `</div>` +
              `<strong>${u.name}</strong>` +
              `<small>${u.desc}</small>` +
              `<span class="upg-lv">${lvLabel}</span>` +
            `</button>`
          );
        })
        .join("");
      upgradeCardsEl.querySelectorAll("[data-upg-idx]").forEach((btn) => {
        btn.addEventListener("click", () => pickUpgrade(Number(btn.dataset.upgIdx)));
      });
    }
    if (buildStatsEl) {
      const stats = [
        `Bolts <strong>×${surv.multiShot}</strong>`,
        `ROF <strong>${surv.fireRate.toFixed(1)}/s</strong>`,
        `DMG <strong>${surv.boltDmg.toFixed(1)}</strong>`,
        `Crit <strong>${Math.round(surv.critChance * 100)}%</strong>`,
        `Pierce <strong>+${surv.pierce}</strong>`,
        `Chain <strong>${surv.chainJumps}</strong>`,
        `Orbit <strong>${surv.orbiters}</strong>`,
        `Turrets <strong>${surv.turrets.length}</strong>`,
        `Hull <strong>${surv.hp}/${surv.maxHp}</strong>`,
      ];
      buildStatsEl.innerHTML = stats.map((s) => `<span>${s}</span>`).join("");
    }
  }

  function showUpgradeChoices() {
    surv.state = "upgrade";
    surv.rerollsUsed = 0;
    surv.choices = rollUpgradeChoices(surv, 3);
    renderUpgradeModal();
    if (upgradeModal) upgradeModal.hidden = false;
    playTone(520, 0.16, "triangle", 0.055, 780);
  }

  function rerollUpgradeChoices() {
    if (surv.state !== "upgrade") return;
    const cost = surv.rerollsUsed === 0 ? 0 : surv.rerollsUsed * 25;
    if (cost > 0 && surv.score < cost) return;
    surv.score = Math.max(0, surv.score - cost);
    surv.rerollsUsed += 1;
    surv.choices = rollUpgradeChoices(surv, 3);
    renderUpgradeModal();
    syncSurvHud();
    playTone(440, 0.09, "sine", 0.04, 620);
  }

  function pickUpgrade(idx) {
    if (surv.state !== "upgrade" || !surv.choices[idx]) return;
    const choice = surv.choices[idx];
    surv.stacks[choice.id] = (surv.stacks[choice.id] || 0) + 1;
    choice.apply(surv, {
      spawnTurret: spawnMicroserviceTurret,
      empPulse: () => spawnShockwaveNova(surv.x, surv.z, 8.5, surv.boltDmg * 1.4, 3.2),
    });
    if (choice.rarity === "evolution") {
      addFloatText(surv.x, 1.8, surv.z, `★ ${choice.name.toUpperCase()}!`, "#ffd86b", 13);
      playTone(523, 0.25, "triangle", 0.07, 1046);
    } else {
      playTone(660, 0.12, "triangle", 0.055, 990);
    }
    surv.state = "playing";
    if (upgradeModal) upgradeModal.hidden = true;
    syncSurvHud();
  }

  function resetSurvivors(autoStart = false) {
    clearSurvEntities();
    surv.state = autoStart ? "playing" : "ready";
    surv.t = 0;
    surv.score = 0;
    surv.wave = 1;
    surv.level = 1;
    surv.xp = 0;
    surv.xpNext = 6;
    surv.hp = 4;
    surv.maxHp = 4;
    surv.invuln = 0;
    surv.x = 0;
    surv.z = 0;
    surv.vx = 0;
    surv.vz = 0;
    surv.speed = 11.2;
    surv.fireRate = 3.1;
    surv.fireCd = 0.2;
    surv.multiShot = 1;
    surv.boltSpeed = 26;
    surv.boltDmg = 1.0;
    surv.boltScale = 1.0;
    surv.pierce = 0;
    surv.bounces = 0;
    surv.critChance = 0.08;
    surv.critMult = 1.8;
    surv.blastLevel = 0;
    surv.chainJumps = 0;
    surv.beamLevel = 0;
    surv.beamCd = 2.4;
    surv.novaLevel = 0;
    surv.novaCd = 2.8;
    surv.vortexLevel = 0;
    surv.vortexCd = 3.4;
    surv.turretCount = 0;
    surv.turretFireMult = 1.0;
    surv.orbiters = 1;
    surv.orbitSpeed = 3.2;
    surv.shieldLevel = 0;
    surv.shieldReady = false;
    surv.shieldCd = 0;
    surv.lifestealLevel = 0;
    surv.lifestealKills = 0;
    surv.frostLevel = 0;
    surv.xpMult = 1.0;
    surv.scoreMult = 1.0;
    surv.magnet = 4.8;
    surv.evolvedVolley = false;
    surv.evolvedStorm = false;
    surv.evolvedSwarm = false;
    surv.rerollsUsed = 0;
    surv.stacks = {};
    surv.spawnCd = 0.4;
    surv.nextBossWave = 2;

    // Seed immediate live Silicon Die action so enemies & shattering start right away!
    const seedCount = autoStart ? 5 : 6;
    for (let i = 0; i < seedCount; i++) {
      spawnSurvEnemy(i % 3 === 0 ? "heavy" : "spike");
      const e = surv.enemies[surv.enemies.length - 1];
      if (e) {
        const ang = (i / seedCount) * Math.PI * 2 + 0.4;
        const rad = autoStart ? 7.8 + (i % 2) * 2.4 : 9.2;
        e.x = Math.cos(ang) * rad;
        e.z = Math.sin(ang) * rad;
        e.model.root.position.set(e.x, 0.72, e.z);
      }
    }

    if (upgradeModal) upgradeModal.hidden = true;
    if (rcsPad) rcsPad.hidden = true;
    if (hwyLagBtn) hwyLagBtn.hidden = true;

    if (autoStart) {
      overlayEl?.classList.add("is-hidden");
      playTone(300, 0.14, "triangle", 0.05, 580);
    } else {
      overlayEl?.classList.remove("is-hidden");
      if (overlayKicker) overlayKicker.textContent = "SILICON SURVIVORS · 20 ROGUELIKE UPGRADES · 3 WEAPON EVOLUTIONS";
      if (overlayTitle) overlayTitle.textContent = "Hold the 18 ms perimeter";
      if (overlayCopy) {
        overlayCopy.textContent =
          "Brotato × Vampire Survivors on a 3D Qualcomm silicon die. Build synergies across 20 upgrades (Parallel Computing, FP4 Acceleration, Chain-of-Thought Arc, Microservice Turrets, Explosive Gradients) + 3 Weapon Evolutions.";
      }
      if (startBtn) startBtn.textContent = "Launch Run";
    }
    syncSurvHud();
  }

  function damageSurvEnemy(e, idx, rawDmg, allowCrit = true) {
    if (!e || surv.enemies[idx] !== e) {
      idx = surv.enemies.indexOf(e);
      if (idx < 0) return false;
    }
    let dmg = rawDmg;
    let isCrit = false;
    if (allowCrit && Math.random() < surv.critChance) {
      isCrit = true;
      dmg *= surv.critMult;
      survFracture.burst(new THREE.Vector3(e.x, 0.9, e.z), 0xf0c14b, 6, 6.2, 0.1, 14);
      addFloatText(e.x, 1.5, e.z, `CRIT ${dmg.toFixed(1)}!`, "#ffd86b", 12);
    }
    if (surv.frostLevel > 0) e.chill = 2.4;

    e.hp -= dmg;
    if (e.kind === "boss" && e.model.armorPlates.length) {
      const pctLost = 1 - Math.max(0, e.hp) / e.maxHp;
      const shouldBreak = Math.min(4, Math.floor(pctLost * 4));
      while (e.platesBroken < shouldBreak) {
        const plate = e.model.armorPlates[e.platesBroken];
        if (plate && plate.visible) {
          plate.visible = false;
          const wp = new THREE.Vector3();
          plate.getWorldPosition(wp);
          survFracture.burst(wp, 0x9ab0cc, 18, 9.5, 0.12, 16);
          shakeMag = Math.max(shakeMag, 0.25);
          playTone(190, 0.14, "sawtooth", 0.06, 90);
        }
        e.platesBroken++;
      }
    }
    if (e.hp <= 0) {
      const col = e.kind === "boss" ? 0xf0c14b : e.kind === "heavy" ? 0xffb84d : 0xff5242;
      survFracture.burst(new THREE.Vector3(e.x, 0.85, e.z), col, e.kind === "boss" ? 42 : 14, e.kind === "boss" ? 11 : 7.0, 0.1, 16);
      shakeMag = Math.max(shakeMag, e.kind === "boss" ? 0.42 : isCrit ? 0.14 : 0.08);
      playTone(e.kind === "boss" ? 140 : 420, 0.12, "triangle", 0.042, e.kind === "boss" ? 55 : 210);

      const drops = e.kind === "boss" ? 6 : e.kind === "heavy" ? 2 : 1;
      for (let d = 0; d < drops; d++) {
        const xm = new THREE.Mesh(xpGeo, mats.goldHDR);
        const ox = (Math.random() - 0.5) * 1.2;
        const oz = (Math.random() - 0.5) * 1.2;
        xm.position.set(e.x + ox, 0.55, e.z + oz);
        survScene.add(xm);
        surv.xps.push({ x: e.x + ox, z: e.z + oz, mesh: xm, val: e.kind === "boss" ? 3 : 1 });
      }

      if (surv.lifestealLevel > 0) {
        surv.lifestealKills += 1;
        const need = Math.max(8, 21 - surv.lifestealLevel * 3);
        if (surv.lifestealKills >= need) {
          surv.lifestealKills = 0;
          if (surv.hp < surv.maxHp) {
            surv.hp++;
            addFloatText(surv.x, 1.8, surv.z, "+1 HULL", "#4af298", 12);
          }
        }
      }

      const basePts = e.kind === "boss" ? 120 : e.kind === "heavy" ? 25 : 10;
      surv.score += Math.round(basePts * surv.scoreMult);
      if (surv.score >= 100) unlockPatch("first_run", "Perimeter Held");
      if (e.kind === "boss") unlockPatch("boss_clear", "Outlier Slayer");
      if (surv.score > survBest) {
        survBest = surv.score;
        localStorage.setItem(SURV_BEST_KEY, String(survBest));
      }

      survScene.remove(e.model.root);
      const curIdx = surv.enemies.indexOf(e);
      if (curIdx >= 0) surv.enemies.splice(curIdx, 1);
      syncSurvHud();
      return true;
    }
    return false;
  }

  function updateSurvivors(dt) {
    survFracture.update(dt);
    drone.gyroA.rotation.x += dt * 2.4;
    drone.gyroA.rotation.y += dt * 1.6;
    drone.gyroB.rotation.z -= dt * 3.1;
    drone.core.rotation.y += dt * 2.8;

    // Firewall Energy Barrier Dome visibility & subtle spin
    shieldDome.visible = surv.shieldReady;
    if (shieldDome.visible) {
      shieldDome.rotation.y += dt * 1.4;
      shieldDome.rotation.x = Math.sin(globalT * 2.2) * 0.25;
    }

    // Animate orbiting golden guard crystals (up to 6!)
    for (let i = 0; i < orbiterMeshes.length; i++) {
      const om = orbiterMeshes[i];
      om.visible = i < surv.orbiters;
      if (om.visible) {
        const ang = globalT * surv.orbitSpeed + (i / surv.orbiters) * Math.PI * 2;
        om.position.set(surv.x + Math.cos(ang) * 2.45, 0.78, surv.z + Math.sin(ang) * 2.45);
        om.rotation.y += dt * 4.5;
      }
    }

    // Decay transient 3D VFX (Attention Beams, Chain Lightning, Novas, Blasts, Floating Text)
    for (let i = surv.beams.length - 1; i >= 0; i--) {
      const b = surv.beams[i];
      b.life -= dt;
      b.mat.opacity = Math.max(0, b.life / b.maxLife);
      if (b.life <= 0) { survScene.remove(b.mesh); b.mat.dispose(); surv.beams.splice(i, 1); }
    }
    for (let i = surv.arcs.length - 1; i >= 0; i--) {
      const a = surv.arcs[i];
      a.life -= dt;
      a.mat.opacity = Math.max(0, a.life / a.maxLife);
      if (a.life <= 0) { survScene.remove(a.line); a.geo.dispose(); a.mat.dispose(); surv.arcs.splice(i, 1); }
    }
    for (let i = surv.novas.length - 1; i >= 0; i--) {
      const n = surv.novas[i];
      n.life -= dt;
      const prog = 1 - Math.max(0, n.life / n.maxLife);
      n.mesh.scale.setScalar(0.6 + prog * n.maxR);
      n.mat.opacity = Math.max(0, (1 - prog) * 0.85);
      if (n.life <= 0) { survScene.remove(n.mesh); n.mat.dispose(); surv.novas.splice(i, 1); }
    }
    for (let i = surv.blasts.length - 1; i >= 0; i--) {
      const bl = surv.blasts[i];
      bl.life -= dt;
      const prog = 1 - Math.max(0, bl.life / bl.maxLife);
      bl.mesh.scale.setScalar(0.35 + prog * bl.maxR);
      bl.mat.opacity = Math.max(0, (1 - prog) * 0.6);
      if (bl.life <= 0) { survScene.remove(bl.mesh); bl.mat.dispose(); surv.blasts.splice(i, 1); }
    }
    for (let i = surv.floats.length - 1; i >= 0; i--) {
      const f = surv.floats[i];
      f.life -= dt;
      f.y += dt * 1.4;
      if (f.life <= 0) surv.floats.splice(i, 1);
    }

    if (surv.state === "playing") {
      surv.t += dt;
      surv.invuln = Math.max(0, surv.invuln - dt);
      surv.wave = 1 + Math.floor(surv.t / 18);

      // Recharge Firewall Barrier shield
      if (surv.shieldLevel > 0 && !surv.shieldReady) {
        surv.shieldCd -= dt;
        if (surv.shieldCd <= 0) {
          surv.shieldReady = true;
          addFloatText(surv.x, 1.7, surv.z, "SHIELD READY", "#7ce6d4", 10);
          syncSurvHud();
        }
      }

      // Movement (WASD / Arrows / pointer drag)
      let mx = 0, mz = 0;
      if (keys.KeyA || keys.ArrowLeft) mx -= 1;
      if (keys.KeyD || keys.ArrowRight) mx += 1;
      if (keys.KeyW || keys.ArrowUp) mz -= 1;
      if (keys.KeyS || keys.ArrowDown) mz += 1;
      if (pointer.down) {
        mx = pointer.nx * 1.5;
        mz = pointer.ny * 1.5;
      }
      const mlen = Math.hypot(mx, mz);
      if (mlen > 0.01) {
        mx /= Math.max(1, mlen);
        mz /= Math.max(1, mlen);
      }
      surv.vx = THREE.MathUtils.lerp(surv.vx, mx * surv.speed, dt * 11);
      surv.vz = THREE.MathUtils.lerp(surv.vz, mz * surv.speed, dt * 11);
      surv.x += surv.vx * dt;
      surv.z += surv.vz * dt;
      const distR = Math.hypot(surv.x, surv.z);
      if (distR > ARENA_R - 1.1) {
        surv.x = (surv.x / distR) * (ARENA_R - 1.1);
        surv.z = (surv.z / distR) * (ARENA_R - 1.1);
      }

      drone.root.position.set(surv.x, 0.72 + Math.sin(globalT * 5.2) * 0.09, surv.z);
      drone.root.rotation.z = THREE.MathUtils.lerp(drone.root.rotation.z, -surv.vx * 0.028, 0.2);
      drone.root.rotation.x = THREE.MathUtils.lerp(drone.root.rotation.x, surv.vz * 0.025, 0.2);

      // Spawn enemies & Wave Boss
      surv.spawnCd -= dt;
      if (surv.spawnCd <= 0 && surv.enemies.length < 34) {
        const heavy = surv.wave >= 2 && Math.random() < 0.28;
        spawnSurvEnemy(heavy ? "heavy" : "spike");
        surv.spawnCd = Math.max(0.28, 0.92 - surv.wave * 0.08);
      }
      if (surv.wave >= surv.nextBossWave && !surv.enemies.some((e) => e.kind === "boss")) {
        spawnSurvEnemy("boss");
        surv.nextBossWave += 2;
      }

      // Auto-target nearest enemy & fire parallel railgun volley
      surv.fireCd -= dt;
      let nearest = null, bestD = Infinity;
      for (const e of surv.enemies) {
        const d = Math.hypot(e.x - surv.x, e.z - surv.z);
        if (d < bestD) { bestD = d; nearest = e; }
      }
      if (nearest) {
        drone.root.rotation.y = Math.atan2(surv.x - nearest.x, surv.z - nearest.z);
        if (surv.fireCd <= 0) {
          surv.fireCd = 1 / surv.fireRate;
          const baseAng = Math.atan2(nearest.z - surv.z, nearest.x - surv.x);
          const boltMat = surv.evolvedVolley ? mats.goldHDR : mats.cyanHDR;
          for (let s = 0; s < surv.multiShot; s++) {
            const spread = (s - (surv.multiShot - 1) * 0.5) * 0.13;
            const ang = baseAng + spread;
            const bm = new THREE.Mesh(boltGeo, boltMat);
            bm.position.set(surv.x, 0.78, surv.z);
            bm.rotation.y = -ang + Math.PI / 2;
            bm.scale.setScalar(surv.boltScale);
            survScene.add(bm);
            surv.bolts.push({
              x: surv.x, z: surv.z,
              vx: Math.cos(ang) * surv.boltSpeed, vz: Math.sin(ang) * surv.boltSpeed,
              life: 1.4, mesh: bm, dmg: surv.boltDmg,
              pierceLeft: surv.pierce, bouncesLeft: surv.bounces, hitSet: new Set(),
            });
          }
          playTone(760, 0.045, "sine", 0.02, 520);
        }
      }

      // Active Weapon: Attention Beam (Piercing 3D Golden Laser Ray!)
      if (surv.beamLevel > 0 && nearest) {
        surv.beamCd -= dt;
        if (surv.beamCd <= 0) {
          surv.beamCd = Math.max(1.3, 3.6 - surv.beamLevel * 0.42);
          const ang = Math.atan2(nearest.z - surv.z, nearest.x - surv.x);
          const bx = Math.cos(ang), bz = Math.sin(ang);
          const bMat = new THREE.MeshBasicMaterial({ color: surv.evolvedStorm ? 0xffd86b : 0xf0c14b, transparent: true, opacity: 0.92 });
          const bMesh = new THREE.Mesh(beamGeo, bMat);
          bMesh.position.set(surv.x + bx * 14, 0.85, surv.z + bz * 14);
          bMesh.rotation.y = -ang;
          bMesh.scale.set(1, surv.evolvedStorm ? 2.4 : 1.0 + surv.beamLevel * 0.22, surv.evolvedStorm ? 2.4 : 1.0 + surv.beamLevel * 0.22);
          survScene.add(bMesh);
          surv.beams.push({ mesh: bMesh, mat: bMat, life: 0.26, maxLife: 0.26 });
          const beamHalfW = surv.evolvedStorm ? 1.85 : 1.05;
          for (let j = surv.enemies.length - 1; j >= 0; j--) {
            const e = surv.enemies[j];
            if (!e) continue;
            const rx = e.x - surv.x, rz = e.z - surv.z;
            const along = rx * bx + rz * bz;
            const perp = Math.abs(-rx * bz + rz * bx);
            if (along > 0 && along < 28 && perp < e.radius + beamHalfW) {
              damageSurvEnemy(e, j, surv.boltDmg * (1.8 + surv.beamLevel * 0.65), true);
            }
          }
          shakeMag = Math.max(shakeMag, 0.12);
          playTone(320, 0.18, "sawtooth", 0.04, 880);
        }
      }

      // Active Weapon: Shockwave Broadcast Nova
      if (surv.novaLevel > 0) {
        surv.novaCd -= dt;
        if (surv.novaCd <= 0) {
          surv.novaCd = Math.max(1.8, 4.4 - surv.novaLevel * 0.5);
          spawnShockwaveNova(surv.x, surv.z, 5.4 + surv.novaLevel * 1.15, surv.boltDmg * (1.15 + surv.novaLevel * 0.45), 2.2);
        }
      }

      // Active Weapon: Thermal Singularity Gravity Vortex
      if (surv.vortexLevel > 0) {
        surv.vortexCd -= dt;
        if (surv.vortexCd <= 0 && nearest) {
          surv.vortexCd = Math.max(2.6, 5.2 - surv.vortexLevel * 0.65);
          const vg = new THREE.Group();
          const disc = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.14, 10, 32), mats.goldHDR);
          disc.rotation.x = Math.PI / 2;
          vg.add(disc);
          const hole = new THREE.Mesh(new THREE.SphereGeometry(0.65, 16, 12), mats.carbon);
          vg.add(hole);
          vg.position.set(nearest.x, 0.52, nearest.z);
          survScene.add(vg);
          surv.vortices.push({ x: nearest.x, z: nearest.z, life: 3.4, tick: 0, group: vg, disc });
        }
      }
      for (let i = surv.vortices.length - 1; i >= 0; i--) {
        const v = surv.vortices[i];
        v.life -= dt;
        v.tick += dt;
        v.disc.rotation.z += dt * 5.2;
        for (let j = surv.enemies.length - 1; j >= 0; j--) {
          const e = surv.enemies[j];
          if (!e) continue;
          const dx = v.x - e.x, dz = v.z - e.z;
          const d = Math.hypot(dx, dz) || 0.01;
          if (d < 6.4) {
            const pull = e.kind === "boss" ? 1.4 : 4.8;
            e.x += (dx / d) * pull * dt;
            e.z += (dz / d) * pull * dt;
            if (v.tick >= 0.25 && d < 3.6) {
              damageSurvEnemy(e, j, surv.boltDmg * (0.45 + surv.vortexLevel * 0.25), false);
            }
          }
        }
        if (v.tick >= 0.25) v.tick = 0;
        if (v.life <= 0) { survScene.remove(v.group); surv.vortices.splice(i, 1); }
      }

      // Active Weapon: Autonomous 3D Microservice Turrets
      for (const tur of surv.turrets) {
        tur.cd -= dt;
        let tNear = null, tDist = 14;
        for (const e of surv.enemies) {
          const d = Math.hypot(e.x - tur.x, e.z - tur.z);
          if (d < tDist) { tDist = d; tNear = e; }
        }
        if (tNear) {
          tur.head.rotation.y = Math.atan2(tur.x - tNear.x, tur.z - tNear.z);
          if (tur.cd <= 0) {
            tur.cd = 0.68 / surv.turretFireMult;
            const ang = Math.atan2(tNear.z - tur.z, tNear.x - tur.x);
            const bm = new THREE.Mesh(boltGeo, mats.goldHDR);
            bm.position.set(tur.x, 0.72, tur.z);
            bm.rotation.y = -ang + Math.PI / 2;
            bm.scale.setScalar(0.85);
            survScene.add(bm);
            surv.bolts.push({
              x: tur.x, z: tur.z, vx: Math.cos(ang) * 30, vz: Math.sin(ang) * 30,
              life: 1.0, mesh: bm, dmg: surv.boltDmg * 0.85,
              pierceLeft: 0, bouncesLeft: 0, hitSet: new Set(),
            });
          }
        }
      }

      // Update plasma bolts (with Sparse Pruning pierce, Recursive Reflection bounce, Chain Lightning & Explosive Gradient!)
      for (let i = surv.bolts.length - 1; i >= 0; i--) {
        const b = surv.bolts[i];
        b.x += b.vx * dt;
        b.z += b.vz * dt;
        b.life -= dt;
        b.mesh.position.set(b.x, 0.78, b.z);
        let removeBolt = false;

        for (let j = surv.enemies.length - 1; j >= 0; j--) {
          const e = surv.enemies[j];
          if (!e || b.hitSet.has(e)) continue;
          if (Math.hypot(e.x - b.x, e.z - b.z) < e.radius + 0.42) {
            b.hitSet.add(e);
            const hx = e.x, hz = e.z;
            damageSurvEnemy(e, j, b.dmg, true);

            // Explosive Gradient AoE Blast
            if (surv.blastLevel > 0) {
              spawnBlastSphere(hx, hz, 2.1 + surv.blastLevel * 0.55, b.dmg * (0.45 + surv.blastLevel * 0.2));
            }
            // Chain-of-Thought Lightning Arcs
            if (surv.chainJumps > 0) {
              let cx = hx, cz = hz;
              const visited = new Set([e]);
              for (let c = 0; c < surv.chainJumps; c++) {
                let nextE = null, bestC = 6.2;
                for (const cand of surv.enemies) {
                  if (visited.has(cand)) continue;
                  const dc = Math.hypot(cand.x - cx, cand.z - cz);
                  if (dc < bestC) { bestC = dc; nextE = cand; }
                }
                if (!nextE) break;
                visited.add(nextE);
                spawnLightningArc(cx, cz, nextE.x, nextE.z);
                cx = nextE.x; cz = nextE.z;
                damageSurvEnemy(nextE, surv.enemies.indexOf(nextE), b.dmg * 0.65, false);
              }
            }

            if (b.pierceLeft > 0) {
              b.pierceLeft--;
            } else if (b.bouncesLeft > 0) {
              b.bouncesLeft--;
              let nextT = null, bestB = 11;
              for (const cand of surv.enemies) {
                if (b.hitSet.has(cand)) continue;
                const db = Math.hypot(cand.x - b.x, cand.z - b.z);
                if (db < bestB) { bestB = db; nextT = cand; }
              }
              if (nextT) {
                const nang = Math.atan2(nextT.z - b.z, nextT.x - b.x);
                const sp = Math.hypot(b.vx, b.vz);
                b.vx = Math.cos(nang) * sp;
                b.vz = Math.sin(nang) * sp;
                b.mesh.rotation.y = -nang + Math.PI / 2;
              } else {
                removeBolt = true;
              }
            } else {
              removeBolt = true;
            }
            if (removeBolt) break;
          }
        }
        if (removeBolt || b.life <= 0) {
          survScene.remove(b.mesh);
          surv.bolts.splice(i, 1);
        }
      }

      // Update enemies + frost chill + orbiter shield damage + Firewall Barrier block
      for (let i = surv.enemies.length - 1; i >= 0; i--) {
        const e = surv.enemies[i];
        if (!e) continue;
        if (e.chill > 0) e.chill = Math.max(0, e.chill - dt);
        const effSpeed = e.chill > 0 ? e.speed * (1 - Math.min(0.58, 0.34 + surv.frostLevel * 0.08)) : e.speed;
        const dx = surv.x - e.x, dz = surv.z - e.z;
        const dist = Math.max(0.01, Math.hypot(dx, dz));
        e.x += (dx / dist) * effSpeed * dt;
        e.z += (dz / dist) * effSpeed * dt;
        e.model.root.position.set(e.x, e.kind === "boss" ? 1.05 : 0.72, e.z);
        if (e.model.spinPart) e.model.spinPart.rotation.y += dt * (e.kind === "boss" ? 1.2 : 3.2);

        for (let k = 0; k < surv.orbiters; k++) {
          const op = orbiterMeshes[k].position;
          if (Math.hypot(op.x - e.x, op.z - e.z) < e.radius + 0.48) {
            damageSurvEnemy(e, i, (2.2 + surv.orbiters * 0.35) * dt * 6, false);
            break;
          }
        }
        if (surv.enemies[i] !== e) continue;

        if (dist < e.radius + 0.85 && surv.invuln <= 0) {
          if (surv.shieldReady) {
            surv.shieldReady = false;
            surv.shieldCd = Math.max(4.5, 14 - surv.shieldLevel * 2);
            surv.invuln = 0.8;
            survFracture.burst(new THREE.Vector3(surv.x, 0.9, surv.z), 0x7ce6d4, 22, 9.5, 0.1, 15);
            addFloatText(surv.x, 1.8, surv.z, "FIREWALL BLOCK!", "#7ce6d4", 12);
            playTone(540, 0.14, "sine", 0.06, 260);
            syncSurvHud();
            continue;
          }
          surv.hp--;
          surv.invuln = 1.0;
          shakeMag = 0.4;
          survFracture.burst(new THREE.Vector3(surv.x, 0.9, surv.z), 0xff5a42, 18, 8.5, 0.1, 16);
          playTone(130, 0.25, "sawtooth", 0.075, 52);
          syncSurvHud();
          if (surv.hp <= 0) {
            surv.state = "gameover";
            overlayEl?.classList.remove("is-hidden");
            if (overlayKicker) overlayKicker.textContent = `THERMAL THROTTLE · WAVE ${surv.wave}`;
            if (overlayTitle) overlayTitle.textContent = `Final Score ${Math.floor(surv.score)}`;
            if (overlayCopy) overlayCopy.textContent = `Reached Level ${surv.level} on the Qualcomm silicon die. Best: ${Math.floor(survBest)}.`;
            if (startBtn) startBtn.textContent = "Relaunch Run";
            break;
          }
        }
      }

      // Magnetically vacuum golden XP crystals (scaled by Reinforcement Reward xpMult!)
      for (let i = surv.xps.length - 1; i >= 0; i--) {
        const g = surv.xps[i];
        g.mesh.rotation.y += dt * 4;
        const dx = surv.x - g.x, dz = surv.z - g.z;
        const d = Math.hypot(dx, dz);
        if (d < surv.magnet) {
          g.x += (dx / Math.max(0.05, d)) * 16.5 * dt;
          g.z += (dz / Math.max(0.05, d)) * 16.5 * dt;
          g.mesh.position.set(g.x, 0.55, g.z);
        }
        if (d < 1.15) {
          surv.xp += g.val * surv.xpMult;
          survScene.remove(g.mesh);
          surv.xps.splice(i, 1);
          playTone(880, 0.05, "sine", 0.025, 1180);
          if (surv.xp >= surv.xpNext) {
            surv.xp -= surv.xpNext;
            surv.level++;
            surv.xpNext = Math.round(surv.xpNext * 1.42 + 3);
            syncSurvHud();
            showUpgradeChoices();
            break;
          }
        }
      }
    } else if (surv.state === "ready") {
      // Gentle idle patrol over illuminated silicon die
      surv.x = Math.sin(globalT * 0.65) * 3.2;
      surv.z = Math.cos(globalT * 0.5) * 2.2;
      drone.root.position.set(surv.x, 0.72 + Math.sin(globalT * 4) * 0.08, surv.z);
      for (let i = 0; i < surv.enemies.length; i++) {
        const e = surv.enemies[i];
        const ang = globalT * 0.35 + (i / surv.enemies.length) * Math.PI * 2;
        e.x = Math.cos(ang) * 9.5;
        e.z = Math.sin(ang) * 9.5;
        e.model.root.position.set(e.x, 0.72, e.z);
        if (e.model.spinPart) e.model.spinPart.rotation.y += dt * 2.4;
      }
    }

    // Dynamic Isometric / Close / Cinematic Camera for Silicon Survivors
    camera.fov = THREE.MathUtils.lerp(camera.fov, 46, 0.12);
    camera.updateProjectionMatrix();
    const sx = (Math.random() - 0.5) * shakeMag;
    const sy = (Math.random() - 0.5) * shakeMag;

    if (camRig === "close") {
      camera.position.lerp(new THREE.Vector3(surv.x + sx, 9.2 + sy, surv.z + 9.4), 0.14);
      camera.lookAt(surv.x, 0.5, surv.z);
    } else if (camRig === "cinema") {
      const a = globalT * 0.24;
      camera.position.lerp(new THREE.Vector3(surv.x + Math.cos(a) * 16 + sx, 11.5 + sy, surv.z + Math.sin(a) * 16), 0.08);
      camera.lookAt(surv.x, 0.5, surv.z);
    } else {
      camera.position.lerp(new THREE.Vector3(surv.x * 0.72 + sx, 16.5 + sy, surv.z * 0.72 + 13.8), 0.12);
      camera.lookAt(surv.x * 0.85, 0.4, surv.z * 0.85);
    }
  }

  /* =========================================================================
     2D Crisp Vector HUD Overlay (Cockpit Crosshair / LiDAR Telemetry / Boss Bar)
     ========================================================================= */
  function drawHudOverlay() {
    if (!hudCtx) return;
    hudCtx.clearRect(0, 0, W, H);

    // Keep launch overlay crystal clean — only draw telemetry HUD during active gameplay or Cockpit cam
    const overlayOpen = overlayEl && !overlayEl.classList.contains("is-hidden");
    if (overlayOpen) return;

    // Subtle filmic corner bracket telemetry
    hudCtx.font = "500 10.5px ui-monospace, monospace";
    hudCtx.fillStyle = "rgba(232, 240, 252, 0.76)";

    if (mode === "highway") {
      const tag = hwy.lagMode62
        ? "62 MS LEGACY PIPELINE · +44 MS BLIND DRIFT ACTIVE (PRESS L FOR 18 MS)"
        : "18 MS QNN SPARSE 4D · WET ASPHALT PBR · PRESS L TO TEST 62 MS LAG";
      hudCtx.fillStyle = hwy.lagMode62 ? "#ff9e5e" : "rgba(124, 230, 212, 0.9)";
      hudCtx.fillText(tag, 14, 22);

      // Speedometer arc / gate counter top-right
      if (hwy.state === "playing") {
        hudCtx.textAlign = "right";
        hudCtx.fillStyle = "rgba(240, 193, 75, 0.92)";
        hudCtx.fillText(`ONNX GATES: ${hwy.gates} · ${(hwy.speedKmh * 0.044 / 3.6).toFixed(2)}m / 44ms`, W - 14, 22);
        hudCtx.textAlign = "left";
      }
    } else if (mode === "dock") {
      const latErr = Math.hypot(dock.x, dock.y);
      const rate = Math.hypot(dock.vx, dock.vy, dock.vz);
      const deg = (dock.roll * 180) / Math.PI;
      hudCtx.fillStyle = "rgba(124, 230, 212, 0.88)";
      hudCtx.fillText("ISS HARMONY IDA-2 · LEO 420 KM · DRACO RCS ACTIVE", 14, 22);

      // SpaceX-style crisp optical docking reticle when active or in Cockpit cam!
      if (dock.state === "playing" || camRig === "close") {
        const cx = W * 0.5, cy = H * 0.5;
        const ok = latErr < 0.85 && rate < 1.05 && Math.abs(deg) < 12;
        hudCtx.strokeStyle = ok ? "rgba(74, 242, 152, 0.75)" : "rgba(240, 193, 75, 0.65)";
        hudCtx.lineWidth = 1.25;
        hudCtx.beginPath();
        hudCtx.arc(cx, cy, 42, 0, Math.PI * 2);
        hudCtx.moveTo(cx - 56, cy); hudCtx.lineTo(cx - 18, cy);
        hudCtx.moveTo(cx + 18, cy); hudCtx.lineTo(cx + 56, cy);
        hudCtx.moveTo(cx, cy - 56); hudCtx.lineTo(cx, cy - 18);
        hudCtx.moveTo(cx, cy + 18); hudCtx.lineTo(cx, cy + 56);
        hudCtx.stroke();

        // Lateral offset diamond marker
        const ox = clamp(-dock.x * 14, -70, 70);
        const oy = clamp(dock.y * 14, -70, 70);
        hudCtx.strokeStyle = "#7ce6d4";
        hudCtx.beginPath();
        hudCtx.moveTo(cx + ox, cy + oy - 7);
        hudCtx.lineTo(cx + ox + 7, cy + oy);
        hudCtx.lineTo(cx + ox, cy + oy + 7);
        hudCtx.lineTo(cx + ox - 7, cy + oy);
        hudCtx.closePath();
        hudCtx.stroke();

        // Bottom-right SpaceX envelope readout
        hudCtx.textAlign = "right";
        hudCtx.fillStyle = ok ? "#4af298" : "#f0c14b";
        hudCtx.fillText(`X:${dock.x.toFixed(2)}m  Y:${dock.y.toFixed(2)}m  Z:${Math.max(0, dock.z - 3.65).toFixed(1)}m`, W - 14, 22);
        hudCtx.textAlign = "left";
      }
    } else {
      hudCtx.fillStyle = "rgba(124, 230, 212, 0.88)";
      hudCtx.fillText(`QUALCOMM 8295 SILICON DIE · WAVE ${surv.wave} · LV ${surv.level}`, 14, 22);

      // XP bar along top edge
      if (surv.state === "playing") {
        const xpPct = clamp(surv.xp / surv.xpNext, 0, 1);
        hudCtx.fillStyle = "rgba(196, 214, 242, 0.14)";
        hudCtx.fillRect(0, 0, W, 3);
        hudCtx.fillStyle = "#f0c14b";
        hudCtx.fillRect(0, 0, W * xpPct, 3);
      }

      // Projected 3D → 2D Floating Combat Callouts (Crits, Shield Blocks, Evolutions!)
      for (const f of surv.floats) {
        projVec.set(f.x, f.y, f.z).project(camera);
        if (projVec.z > 1) continue;
        const sx = (projVec.x * 0.5 + 0.5) * W;
        const sy = (-projVec.y * 0.5 + 0.5) * H;
        hudCtx.globalAlpha = clamp(f.life / f.maxLife, 0, 1);
        hudCtx.font = `600 ${f.size}px ui-monospace, monospace`;
        hudCtx.fillStyle = f.color;
        hudCtx.textAlign = "center";
        hudCtx.fillText(f.text, sx, sy);
      }
      hudCtx.globalAlpha = 1;
      hudCtx.textAlign = "left";

      // Boss armor HP bar when Wave Boss is on field!
      const boss = surv.enemies.find((e) => e.kind === "boss");
      if (boss) {
        const bw = Math.min(340, W * 0.45);
        const bx = (W - bw) * 0.5;
        hudCtx.fillStyle = "rgba(8, 12, 22, 0.78)";
        hudCtx.fillRect(bx, 14, bw, 12);
        hudCtx.fillStyle = "#ff5242";
        hudCtx.fillRect(bx + 2, 16, (bw - 4) * clamp(boss.hp / boss.maxHp, 0, 1), 8);
        hudCtx.fillStyle = "#eef2fa";
        hudCtx.textAlign = "center";
        hudCtx.fillText(`MEMORY BOTTLENECK TITAN · ARMOR ${4 - boss.platesBroken}/4`, W * 0.5, 40);
        hudCtx.textAlign = "left";
      }
    }
  }

  /* =========================================================================
     Render Pass Inspector & Loop Orchestration
     ========================================================================= */
  function applySceneRenderPass(scene) {
    if (renderPassMode === "clay") scene.overrideMaterial = clayMat;
    else if (renderPassMode === "wire") scene.overrideMaterial = wireMat;
    else scene.overrideMaterial = null;
  }

  function snapCameraForMode() {
    if (mode === "highway") {
      camera.fov = 54;
      camera.position.set(ego.root.position.x * 0.78, 2.48, 7.65);
      camera.lookAt(ego.root.position.x * 0.68, 1.05, -18);
    } else if (mode === "dock") {
      camera.fov = 50;
      capsuleObj.craft.visible = camRig !== "close";
      camera.position.set(dock.x + 3.8, dock.y + 1.85, dock.z + 6.5);
      camera.lookAt(dock.x * 0.4, dock.y * 0.4 - 0.25, dock.z * 0.25);
    } else {
      camera.fov = 46;
      camera.position.set(surv.x * 0.72, 16.5, surv.z * 0.72 + 13.8);
      camera.lookAt(surv.x * 0.85, 0.4, surv.z * 0.85);
    }
    camera.updateProjectionMatrix();
  }

  function switchArcadeMode(next) {
    mode = next;
    modeBtns.forEach((b) => {
      const on = b.dataset.arcadeMode === mode;
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-selected", String(on));
    });
    if (mode === "highway") resetHighway(false);
    else if (mode === "dock") resetDock(false);
    else resetSurvivors(false);
    snapCameraForMode();
    ensureLoop();
  }

  function resize() {
    const r = stage.getBoundingClientRect();
    W = Math.max(1, Math.round(r.width));
    H = Math.max(1, Math.round(r.height));
    dpr = Math.min(window.devicePixelRatio || 1, 2);

    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(dpr);
    renderer.setSize(W, H, false);
    composer.setPixelRatio(dpr);
    composer.setSize(W, H);
    bloomPass.resolution.set(W, H);

    if (hudCanvas && hudCtx) {
      hudCanvas.width = Math.round(W * dpr);
      hudCanvas.height = Math.round(H * dpr);
      hudCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  function frame(ts) {
    if (!inView || document.hidden) {
      raf = 0;
      return;
    }
    if (!lastTs) lastTs = ts;
    const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
    lastTs = ts;
    globalT += dt;
    shakeMag = Math.max(0, shakeMag - dt * 1.45);

    if (mode === "highway") updateHighway(dt);
    else if (mode === "dock") updateDock(dt);
    else updateSurvivors(dt);

    const sc = activeScenes[mode];
    applySceneRenderPass(sc);
    renderPass.scene = sc;
    bloomPass.enabled = bloomEnabled && renderPassMode === "pbr";
    composer.render();
    drawHudOverlay();

    // Throttled FPS / Engine telemetry (every 600ms, zero DOM churn)
    fpsFrames++;
    fpsAccum += dt;
    if (ts - lastFpsTs > 600 && fpsBadge) {
      const fps = Math.min(60, Math.round(fpsFrames / Math.max(0.001, fpsAccum)));
      const passTag = renderPassMode === "pbr" ? "ACES PBR" : renderPassMode === "clay" ? "CLAY MESH" : "WIREFRAME";
      fpsBadge.textContent = `WebGL2 · ${passTag} · ${fps} FPS`;
      fpsFrames = 0;
      fpsAccum = 0;
      lastFpsTs = ts;
    }

    raf = requestAnimationFrame(frame);
  }

  function ensureLoop() {
    if (!inView || document.hidden || raf) return;
    lastTs = 0;
    raf = requestAnimationFrame(frame);
  }

  /* -------------------------------------------------------------------------
     Bindings & Public API (100% compatible with Command Palette & Site)
     ------------------------------------------------------------------------- */
  window.CosmicArcade = {
    selectMode(m, autoStart = false) {
      switchArcadeMode(m);
      if (autoStart) {
        if (m === "highway") resetHighway(true);
        else if (m === "dock") resetDock(true);
        else resetSurvivors(true);
        snapCameraForMode();
      }
    },
    setRenderPass(pass) {
      renderPassMode = pass;
      renderBtns.forEach((b) => b.classList.toggle("is-active", b.dataset.renderPass === pass));
    },
    setCameraRig(rig) {
      camRig = rig;
      camBtns.forEach((b) => b.classList.toggle("is-active", b.dataset.camRig === rig));
    },
    debugOpenUpgrades() {
      if (mode !== "survivors") switchArcadeMode("survivors");
      if (surv.state !== "playing") resetSurvivors(true);
      showUpgradeChoices();
    },
  };

  rerollBtn?.addEventListener("click", rerollUpgradeChoices);

  modeBtns.forEach((btn) => {
    btn.addEventListener("click", () => switchArcadeMode(btn.dataset.arcadeMode || "highway"));
  });

  renderBtns.forEach((btn) => {
    btn.addEventListener("click", () => window.CosmicArcade.setRenderPass(btn.dataset.renderPass || "pbr"));
  });

  camBtns.forEach((btn) => {
    btn.addEventListener("click", () => window.CosmicArcade.setCameraRig(btn.dataset.camRig || "chase"));
  });

  bloomBtn?.addEventListener("click", () => {
    bloomEnabled = !bloomEnabled;
    bloomBtn.textContent = bloomEnabled ? "HDR Bloom: On" : "HDR Bloom: Off";
    bloomBtn.classList.toggle("is-active", bloomEnabled);
  });

  startBtn?.addEventListener("click", () => {
    if (mode === "highway") resetHighway(true);
    else if (mode === "dock") resetDock(true);
    else resetSurvivors(true);
    webglCanvas.focus({ preventScroll: true });
    ensureLoop();
  });

  resetBtn?.addEventListener("click", () => {
    if (mode === "highway") resetHighway(false);
    else if (mode === "dock") resetDock(false);
    else resetSurvivors(false);
  });

  sfxBtn?.addEventListener("click", () => {
    soundOn = !soundOn;
    sfxBtn.textContent = soundOn ? "SFX: On" : "SFX: Off";
    sfxBtn.setAttribute("aria-pressed", String(soundOn));
  });

  hwyLagBtn?.addEventListener("click", () => {
    hwy.lagMode62 = !hwy.lagMode62;
    syncHighwayHud();
  });

  webglCanvas.addEventListener("pointerdown", (e) => {
    const r = webglCanvas.getBoundingClientRect();
    pointer.nx = ((e.clientX - r.left) / Math.max(1, r.width)) * 2 - 1;
    pointer.ny = ((e.clientY - r.top) / Math.max(1, r.height)) * 2 - 1;
    pointer.active = true;
    pointer.down = true;
  });
  webglCanvas.addEventListener("pointermove", (e) => {
    const r = webglCanvas.getBoundingClientRect();
    pointer.nx = ((e.clientX - r.left) / Math.max(1, r.width)) * 2 - 1;
    pointer.ny = ((e.clientY - r.top) / Math.max(1, r.height)) * 2 - 1;
    pointer.active = true;
  });
  window.addEventListener("pointerup", () => { pointer.down = false; });

  document.querySelectorAll("[data-rcs]").forEach((btn) => {
    const dir = btn.dataset.rcs;
    const set = (v) => { if (dir in rcsHold) rcsHold[dir] = v; };
    btn.addEventListener("pointerdown", (e) => { e.preventDefault(); set(true); });
    btn.addEventListener("pointerup", () => set(false));
    btn.addEventListener("pointerleave", () => set(false));
    btn.addEventListener("pointercancel", () => set(false));
  });

  window.addEventListener("keydown", (e) => {
    if (e.target.closest("input, textarea")) return;
    if (surv.state === "upgrade") {
      if (e.key === "1") { e.preventDefault(); pickUpgrade(0); return; }
      if (e.key === "2") { e.preventDefault(); pickUpgrade(1); return; }
      if (e.key === "3") { e.preventDefault(); pickUpgrade(2); return; }
      if (e.key === "r" || e.key === "R") { e.preventDefault(); rerollUpgradeChoices(); return; }
    }
    if (mode === "highway" && (e.key === "l" || e.key === "L")) {
      hwy.lagMode62 = !hwy.lagMode62;
      syncHighwayHud();
      return;
    }
    const activePlay =
      (mode === "highway" && hwy.state === "playing") ||
      (mode === "dock" && dock.state === "playing") ||
      (mode === "survivors" && surv.state === "playing");
    if (activePlay && ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
      e.preventDefault();
    }
    keys[e.code] = true;
  });
  window.addEventListener("keyup", (e) => { keys[e.code] = false; });

  new ResizeObserver(resize).observe(stage);
  new IntersectionObserver((entries) => {
    inView = entries.some((e) => e.isIntersecting);
    if (inView) ensureLoop();
    else if (raf) { cancelAnimationFrame(raf); raf = 0; }
  }, { threshold: 0.04 }).observe(stage);

  document.addEventListener("visibilitychange", () => {
    if (document.hidden && raf) { cancelAnimationFrame(raf); raf = 0; }
    else ensureLoop();
  });

  renderPatches();
  resize();
  switchArcadeMode("highway");
  return true;
}
