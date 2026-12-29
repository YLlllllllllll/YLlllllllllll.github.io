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
  buildEnvironmentProbe,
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
} from "./arcade3d-models.js";

import { createBrotatoWorld } from "./brotato-world.js";
import { createSfxEngine } from "./sfx-engine.js";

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
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));

  const hudCtx = hudCanvas ? hudCanvas.getContext("2d") : null;

  /* -------------------------------------------------------------------------
     UI Handles
     ------------------------------------------------------------------------- */
  const modeBtns = Array.from(document.querySelectorAll("[data-arcade-mode]"));
  const startBtn = document.getElementById("arcade-start");
  const continueBtn = document.getElementById("arcade-continue");
  const chassisPickerEl = document.getElementById("chassis-picker");
  const weaponStarterPickerEl = document.getElementById("weapon-starter-picker");
  const arcadeConsole = document.querySelector(".arcade-console");
  const fsBtn = document.getElementById("arcade-fs-btn");
  const resetBtn = document.getElementById("arcade-reset");
  const sfxBtn = document.getElementById("arcade-sfx");
  const hwyLagBtn = document.getElementById("hwy-lag-toggle");
  const overlayEl = document.getElementById("arcade-overlay");
  const overlayKicker = document.getElementById("arcade-ov-kicker");
  const overlayTitle = document.getElementById("arcade-ov-title");
  const overlayCopy = document.getElementById("arcade-ov-copy");
  const upgradeModal = document.getElementById("arcade-upgrades");
  const upgradeKickerEl = document.getElementById("arcade-upg-kicker");
  const shopWalletEl = document.getElementById("arcade-shop-wallet");
  const upgradeCardsEl = document.getElementById("arcade-upgrade-cards");
  const rerollBtn = document.getElementById("arcade-reroll");
  const nextWaveBtn = document.getElementById("arcade-next-wave");
  const heroBadgeEl = document.getElementById("arcade-hero-badge");
  const wepSlotsEl = document.getElementById("arcade-weapon-slots");
  const wepCountEl = document.getElementById("arcade-wep-count");
  const wepMaxEl = document.getElementById("arcade-wep-max");
  const setBonusesEl = document.getElementById("arcade-set-bonuses");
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
     Shared Procedural PBR Assets & Lazy Environment Probes
     Only build core Silicon Survivors assets at boot; Highway & Orbital Dock
     maps/probes/scenes initialize lazily when their mode tab is opened!
     ------------------------------------------------------------------------- */
  const maps = {
    asphalt: null,
    titanium: createTitaniumPanelMaps(),
    goldFoil: createGoldFoilMaps(),
    solar: null,
    carbon: createCarbonFiberMaps(),
    silicon: createSiliconDieMaps(),
  };
  const mats = createMaterialLibrary(maps);
  const envProbes = {
    silicon: buildEnvironmentProbe(renderer, "silicon"),
    dusk: null,
    orbit: null,
  };
  const _camTarget = new THREE.Vector3();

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
  let dpr = Math.min(window.devicePixelRatio || 1, 1.5);

  const camera = new THREE.PerspectiveCamera(54, W / H, 0.1, 420);
  const activeScenes = {};
  let mode = "survivors"; // "highway" | "dock" | "survivors"
  let renderPassMode = "pbr"; // "pbr" | "clay" | "wire"
  let camRig = "chase"; // "chase" | "close" | "cinema"
  let bloomEnabled = true;

  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(new THREE.Scene(), camera);
  // Half-resolution HDR bloom (75% less GPU fill-rate, smoother filmic glow!)
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.max(1, Math.floor(W * 0.5)), Math.max(1, Math.floor(H * 0.5))),
    0.24,
    0.28,
    1.06
  );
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

  const sfx = createSfxEngine();
  function playTone(freq, dur, type = "sine", gainVal = 0.05, slideTo = null) {
    sfx.playTone(freq, dur, type, gainVal, slideTo);
  }

  const hudLast = ["", "", "", "", "", "", "", ""];
  function setHud(k1, v1, k2, v2, k3, v3, k4, v4) {
    if (stat1K && hudLast[0] !== k1) { hudLast[0] = k1; stat1K.textContent = k1; }
    if (stat1V && hudLast[1] !== v1) { hudLast[1] = v1; stat1V.textContent = v1; }
    if (stat2K && hudLast[2] !== k2) { hudLast[2] = k2; stat2K.textContent = k2; }
    if (stat2V && hudLast[3] !== v2) { hudLast[3] = v2; stat2V.textContent = v2; }
    if (stat3K && hudLast[4] !== k3) { hudLast[4] = k3; stat3K.textContent = k3; }
    if (stat3V && hudLast[5] !== v3) { hudLast[5] = v3; stat3V.textContent = v3; }
    if (stat4K && hudLast[6] !== k4) { hudLast[6] = k4; stat4K.textContent = k4; }
    if (stat4V && hudLast[7] !== v4) { hudLast[7] = v4; stat4V.textContent = v4; }
  }

  /* =========================================================================
     WORLD 1: 18 ms HIGHWAY RUN (Lazy-Initialized Wet Dusk Coastal Viaduct)
     ========================================================================= */
  const HWY_BEST_KEY = "yl_highway_best_v1";
  let hwyBest = Number(localStorage.getItem(HWY_BEST_KEY) || 0) || 0;

  let hwyScene = null;
  let hwySky = null;
  let gantries = [];
  let overheadSweepLight = null;
  const rainCount = 260;
  let rainDrops = [];
  let rainGeo = null;
  let ego = null;
  let lidarPulse = null;
  let lidarPulseMat = null;
  let hwyFracture = null;

  function ensureHighwayWorld() {
    if (hwyScene) return;
    maps.asphalt = createWetAsphaltMaps();
    envProbes.dusk = buildEnvironmentProbe(renderer, "dusk");

    hwyScene = new THREE.Scene();
    hwyScene.environment = envProbes.dusk;
    hwyScene.fog = new THREE.FogExp2(0x131727, 0.0092);
    activeScenes.highway = hwyScene;

    hwySky = createDuskSkyMesh();
    hwyScene.add(hwySky);

    // Twilight key sun (angled off-center for dramatic rim catchlights, zero glare blowout)
    const hwySun = new THREE.DirectionalLight(0xff9c5c, 1.95);
    hwySun.position.set(-22, 13, -44);
    hwySun.castShadow = true;
    hwySun.shadow.mapSize.set(512, 512);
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

    // Wet Rain-Slicked 3-Lane Asphalt Deck (silky glare-free road tarmac)
    const roadMat = new THREE.MeshStandardMaterial({
      map: maps.asphalt.map,
      roughnessMap: maps.asphalt.roughnessMap,
      normalMap: maps.asphalt.normalMap,
      normalScale: new THREE.Vector2(0.22, 0.22),
      metalness: 0.2,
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

    // Procedural coastal mountain ridges flanking viaduct
    const buildRidgeSide = (sideSign) => {
      const geo = new THREE.PlaneGeometry(110, 260, 32, 48);
      geo.rotateX(-Math.PI / 2);
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const lx = p.getX(i);
        const lz = p.getZ(i);
        const distFromRoad = Math.max(0, sideSign > 0 ? lx + 55 : 55 - lx);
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

    // Procedural illuminated distant coastal skyline facade texture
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
    gantries = [];
    for (let i = 0; i < 6; i++) {
      const g = buildHighwayGantry(mats);
      g.position.set(0, 0, -i * 36 - 14);
      hwyScene.add(g);
      gantries.push(g);
    }
    overheadSweepLight = new THREE.PointLight(0xffb86b, 8.5, 28, 1.7);
    overheadSweepLight.position.set(0, 7.2, -8);
    hwyScene.add(overheadSweepLight);

    // 3D Rain Streak Particles slicing past the windshield
    const rainPos = new Float32Array(rainCount * 6);
    rainDrops = [];
    for (let i = 0; i < rainCount; i++) {
      rainDrops.push({
        x: (Math.random() - 0.5) * 24,
        y: Math.random() * 11,
        z: -Math.random() * 65 + 10,
        vy: 14 + Math.random() * 6,
      });
    }
    rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPos, 3));
    const rainLines = new THREE.LineSegments(
      rainGeo,
      new THREE.LineBasicMaterial({ color: 0xaad4f5, transparent: true, opacity: 0.28 })
    );
    hwyScene.add(rainLines);

    // Ego Autonomous EV Coupe + 3D Sparse-4D LiDAR Sweep Ring
    ego = buildAutonomousCoupe(mats);
    hwyScene.add(ego.root);

    const lidarPulseGeo = new THREE.RingGeometry(0.95, 1.0, 48);
    lidarPulseGeo.rotateX(-Math.PI / 2);
    lidarPulseMat = new THREE.MeshBasicMaterial({
      color: 0x7ce6d4,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    lidarPulse = new THREE.Mesh(lidarPulseGeo, lidarPulseMat);
    lidarPulse.position.y = 0.06;
    hwyScene.add(lidarPulse);

    hwyFracture = new FractureSystem(hwyScene, 180);
  }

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
    shields: 3,
    maxShields: 3,
    invuln: 0,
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
    if (!hwyScene) return;
    for (const c of hwy.cars) hwyScene.remove(c.veh.root);
    for (const g of hwy.gateObjs) hwyScene.remove(g.group);
    hwy.cars = [];
    hwy.gateObjs = [];
    hwyFracture?.clear();
  }

  function syncHighwayHud() {
    const sh = "◆ ".repeat(Math.max(0, hwy.shields)).trim() || "0";
    setHud(
      "Score", String(Math.floor(hwy.score)),
      "Speed", `${Math.round(hwy.speedKmh)} km/h`,
      "Shields", `${sh} · ${hwy.lagMode62 ? "62ms" : "18ms"}`,
      "Best", String(hwyBest)
    );
    if (hwyLagBtn) {
      hwyLagBtn.textContent = hwy.lagMode62 ? "Pipeline: 62 ms (Lag!)" : "Pipeline: 18 ms (Crisp)";
      hwyLagBtn.classList.toggle("is-warn", hwy.lagMode62);
    }
  }

  function resetHighwayUi(autoStart = false) {
    overlayEl?.classList.remove("is-picker-mode");
    if (chassisPickerEl) chassisPickerEl.hidden = true;
    if (weaponStarterPickerEl) weaponStarterPickerEl.hidden = true;
    if (continueBtn) continueBtn.hidden = true;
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

  function resetHighway(autoStart = false, deferSceneBuild = false) {
    hwy.state = autoStart ? "playing" : "ready";
    hwy.t = 0;
    hwy.score = 0;
    hwy.gates = 0;
    hwy.speedKmh = 148;
    hwy.carX = 0;
    hwy.targetX = 0;
    hwy.vx = 0;
    hwy.shields = 3;
    hwy.invuln = 0;
    hwy.lagQueue = [];
    hwy.spawnCd = 0.55;
    hwy.gateCd = 1.05;
    resetHighwayUi(autoStart);

    if (deferSceneBuild && !autoStart && !hwyScene) return;

    ensureHighwayWorld();
    clearHwyEntities();
    ego.root.visible = true;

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
    spawnHwyGate();
    if (hwy.gateObjs[0]) {
      hwy.gateObjs[0].lane = 1;
      hwy.gateObjs[0].x = 0;
      hwy.gateObjs[0].z = -48;
      hwy.gateObjs[0].group.position.set(0, 0, -48);
    }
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

      if (hwy.invuln > 0) {
        hwy.invuln = Math.max(0, hwy.invuln - dt);
        ego.root.visible = Math.floor(hwy.invuln * 14) % 2 === 0;
      } else {
        ego.root.visible = true;
      }

      // Advance traffic & forgiving 3-Shield collision system!
      for (let i = hwy.cars.length - 1; i >= 0; i--) {
        const c = hwy.cars[i];
        c.z += (worldSpeed - c.relSpeed * 0.38) * dt;
        c.veh.root.position.set(c.x, 0, c.z);
        c.veh.cage.position.z = hwy.lagMode62 ? -2.9 : 0;
        c.veh.cageMat.color.setHex(hwy.lagMode62 ? 0xff9a52 : 0x6ecfc2);

        const dz = Math.abs(c.z);
        const dx = Math.abs(c.x - hwy.carX);
        if (hwy.invuln <= 0 && dz < c.veh.halfLen + 1.55 && dx < c.veh.halfWid + 0.56) {
          hwy.shields -= 1;
          hwyFracture.burst(new THREE.Vector3(hwy.carX, 0.9, -1.4), 0xdfc074, 24, 10, 0.08, 17);
          shakeMag = 0.42;
          if (hwy.shields > 0) {
            // Forgiving shield deflection + 1.6s i-frames!
            hwy.invuln = 1.6;
            hwy.vx = Math.sign(hwy.carX - c.x || 1) * 8;
            playTone(220, 0.2, "triangle", 0.06, 95);
            syncHighwayHud();
            continue;
          }
          hwy.state = "gameover";
          ego.root.visible = true;
          if (Math.floor(hwy.score) > hwyBest) {
            hwyBest = Math.floor(hwy.score);
            localStorage.setItem(HWY_BEST_KEY, String(hwyBest));
          }
          playTone(115, 0.35, "sawtooth", 0.075, 42);
          overlayEl?.classList.remove("is-hidden");
          if (overlayKicker) overlayKicker.textContent = hwy.lagMode62 ? "SHIELDS DEPLETED · 62 MS PIPELINE LAG" : "SHIELDS DEPLETED · RUN COMPLETE";
          if (overlayTitle) overlayTitle.textContent = `Score ${Math.floor(hwy.score)} · ${hwy.gates} ONNX Gates`;
          if (overlayCopy) {
            overlayCopy.textContent = hwy.lagMode62
              ? "At 180 km/h, 44 ms of perception lag equals 2.2 meters of blind drift. Switch to 18 ms QNN and retry."
              : "Every 5 ONNX gates recharges +1 Shield. Press L mid-drive to compare 18 ms QNN vs 62 ms lag.";
          }
          if (startBtn) startBtn.textContent = "Drive Again";
          break;
        }
        if (c.z > 24) {
          hwyScene.remove(c.veh.root);
          hwy.cars.splice(i, 1);
        }
      }

      // Advance golden ONNX gates (every 5 gates restores +1 Shield!)
      for (let i = hwy.gateObjs.length - 1; i >= 0; i--) {
        const g = hwy.gateObjs[i];
        g.z += worldSpeed * dt;
        g.group.position.z = g.z;
        g.core.rotation.y += dt * 3.8;
        g.core.rotation.x += dt * 2.2;
        if (!g.taken && Math.abs(g.z) < 2.25 && Math.abs(g.x - hwy.carX) < 2.15) {
          g.taken = true;
          hwy.gates++;
          hwy.score += 45;
          if (hwy.gates % 5 === 0 && hwy.shields < hwy.maxShields) hwy.shields++;
          hwyFracture.burst(new THREE.Vector3(g.x, 1.2, 0), 0xdfc074, 18, 9.0, 0.08, 15);
          shakeMag = 0.12;
          playTone(620, 0.12, "triangle", 0.05, 980);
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
    const targetFov = camRig === "close" ? speedFov + 8 : speedFov;
    if (Math.abs(camera.fov - targetFov) > 0.02) {
      camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, 0.1);
      camera.updateProjectionMatrix();
    }

    const cx = ego.root.position.x;
    const shakeX = (Math.random() - 0.5) * shakeMag;
    const shakeY = (Math.random() - 0.5) * shakeMag * 0.6;

    if (camRig === "close") {
      _camTarget.set(cx + shakeX * 0.3, 1.72 + shakeY * 0.3, -0.35);
      camera.position.lerp(_camTarget, 0.25);
      camera.lookAt(cx * 0.85, 1.05, -28);
    } else if (camRig === "cinema") {
      const side = Math.sin(globalT * 0.32) * 3.8 + 4.4;
      _camTarget.set(cx + side + shakeX, 2.35 + shakeY, 5.4);
      camera.position.lerp(_camTarget, 0.08);
      camera.lookAt(cx, 0.9, -6);
    } else {
      _camTarget.set(cx * 0.78 + shakeX, 2.48 + shakeY, 7.65);
      camera.position.lerp(_camTarget, 0.16);
      camera.lookAt(cx * 0.68, 1.05, -18);
    }
  }

  /* =========================================================================
     WORLD 2: ORBITAL DOCK (Lazy-Initialized Photoreal Earth + ISS + Draco RCS)
     ========================================================================= */
  const DOCK_BEST_KEY = "yl_orbital_dock_best_v1";
  let dockBest = Number(localStorage.getItem(DOCK_BEST_KEY) || 0) || 0;

  let dockScene = null;
  let earth = null;
  let stationObj = null;
  let capsuleObj = null;
  let dockFracture = null;

  function ensureDockWorld() {
    if (dockScene) return;
    maps.solar = createSolarPanelMaps();
    mats.solar = new THREE.MeshPhysicalMaterial({
      map: maps.solar.map,
      normalMap: maps.solar.normalMap,
      normalScale: new THREE.Vector2(0.4, 0.4),
      metalness: 0.45,
      roughness: 0.16,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
    });
    envProbes.orbit = buildEnvironmentProbe(renderer, "orbit");

    dockScene = new THREE.Scene();
    dockScene.environment = envProbes.orbit;
    dockScene.background = new THREE.Color(0x02040a);
    activeScenes.dock = dockScene;

    const orbitSun = new THREE.DirectionalLight(0xfff4e0, 3.8);
    orbitSun.position.set(24, 15, 16);
    orbitSun.castShadow = true;
    orbitSun.shadow.mapSize.set(512, 512);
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

    const starCount = 900;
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

    earth = createPhotorealEarth(52);
    earth.group.position.set(-6, -56.5, -24);
    dockScene.add(earth.group);

    stationObj = buildDockingStation(mats);
    dockScene.add(stationObj.station);

    capsuleObj = buildCrewCapsule(mats);
    dockScene.add(capsuleObj.craft);

    dockFracture = new FractureSystem(dockScene, 90);
  }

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

  function resetDock(autoStart = false, deferSceneBuild = false) {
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
    overlayEl?.classList.remove("is-picker-mode");
    if (chassisPickerEl) chassisPickerEl.hidden = true;
    if (weaponStarterPickerEl) weaponStarterPickerEl.hidden = true;
    if (continueBtn) continueBtn.hidden = true;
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

    if (deferSceneBuild && !autoStart && !dockScene) return;
    ensureDockWorld();
    dockFracture.clear();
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

      // Guide ring color responds to alignment quality (generous forgiving docking envelope!)
      const latErr = Math.hypot(dock.x, dock.y);
      const rate = Math.hypot(dock.vx, dock.vy, dock.vz);
      const degErr = Math.abs((dock.roll * 180) / Math.PI);
      const green = latErr < 1.25 && rate < 1.55 && degErr < 18;
      stationObj.ringGlowMat.emissive.setHex(green ? 0x45f298 : latErr < 2.1 ? 0xdfc074 : 0xe68674);

      // Contact check at IDA docking plane (z <= 3.72) with forgiving Soft Bumper Deflection!
      if (dock.z <= 3.72) {
        if (latErr < 1.25 && rate < 1.55 && degErr < 18) {
          dock.state = "docked";
          dock.x = 0; dock.y = 0; dock.z = 3.62; dock.roll = 0;
          dockFracture.burst(new THREE.Vector3(0, 0, 2.2), 0x6ecfc2, 24, 4.5, -20, 0);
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
        } else if (rate < 2.65 && dock.fuel > 15) {
          // Forgiving Soft Bumper Deflection — gently rebounds instead of instant Game Over!
          dock.z = 5.4;
          dock.vz = 0.65;
          dock.vx *= 0.4;
          dock.vy *= 0.4;
          dock.fuel = Math.max(5, dock.fuel - 15);
          shakeMag = 0.24;
          dockFracture.burst(new THREE.Vector3(dock.x, dock.y, 2.6), 0xdfc074, 14, 5.5, -20, 0);
          playTone(210, 0.18, "triangle", 0.055, 115);
        } else {
          dock.state = "failed";
          shakeMag = 0.45;
          dockFracture.burst(new THREE.Vector3(dock.x, dock.y, 2.6), 0xe68674, 24, 7.0, -20, 0);
          playTone(110, 0.32, "sawtooth", 0.07, 45);
          if (rcsPad) rcsPad.hidden = true;
          overlayEl?.classList.remove("is-hidden");
          if (overlayKicker) overlayKicker.textContent = "ABORT · HIGH-VELOCITY IMPACT";
          if (overlayTitle) overlayTitle.textContent = "Approach Envelope Exceeded";
          if (overlayCopy) {
            overlayCopy.textContent = `Offset ${latErr.toFixed(2)} m, rate ${rate.toFixed(2)} m/s, roll ${degErr.toFixed(1)}°. Hold Space to damp velocity before final contact.`;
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
    const targetDockFov = camRig === "close" ? 48 : 50;
    if (Math.abs(camera.fov - targetDockFov) > 0.02) {
      camera.fov = THREE.MathUtils.lerp(camera.fov, targetDockFov, 0.12);
      camera.updateProjectionMatrix();
    }
    const sx = (Math.random() - 0.5) * shakeMag;
    const sy = (Math.random() - 0.5) * shakeMag;

    if (camRig === "close") {
      capsuleObj.craft.visible = false;
      camera.position.set(dock.x + sx * 0.2, dock.y + sy * 0.2, dock.z - 1.35);
      camera.lookAt(dock.x, dock.y, 0);
      camera.rotation.z = dock.roll;
    } else if (camRig === "cinema") {
      capsuleObj.craft.visible = true;
      const ang = globalT * 0.16;
      _camTarget.set(Math.cos(ang) * 14 + sx, 4.2 + sy, 7 + Math.sin(ang) * 9);
      camera.position.lerp(_camTarget, 0.06);
      camera.lookAt(0, -0.4, 2.5);
    } else {
      capsuleObj.craft.visible = true;
      _camTarget.set(dock.x + 3.8 + sx, dock.y + 1.85 + sy, dock.z + 6.5);
      camera.position.lerp(_camTarget, 0.18);
      camera.lookAt(dock.x * 0.4, dock.y * 0.4 - 0.25, dock.z * 0.25);
    }
  }

  /* =========================================================================
     WORLD 3: SILICON SURVIVORS (Brotato Wave Shop + Auto-Save + Matte Arena)
     ========================================================================= */
  const brotato = createBrotatoWorld({
    maps,
    mats,
    envProbes,
    ui: {
      startBtn, continueBtn, chassisPickerEl, weaponStarterPickerEl, overlayEl, overlayKicker, overlayTitle, overlayCopy,
      upgradeModal, upgradeKickerEl, shopWalletEl, upgradeCardsEl, rerollBtn, nextWaveBtn,
      heroBadgeEl, wepSlotsEl, wepCountEl, wepMaxEl, setBonusesEl, buildStatsEl, rcsPad, hwyLagBtn,
    },
    helpers: {
      sfx,
      setHud,
      unlockPatch,
      addShake: (v) => { shakeMag = Math.max(shakeMag, v); },
      onUiStateChange: () => {
        if (mode === "survivors") {
          if (isActivePlay()) ensureLoop();
          else {
            stopLoop();
            scheduleStaticRender();
          }
        }
      },
    },
  });
  activeScenes.survivors = brotato.scene;
  const resetSurvivors = (autoStart = false) => brotato.reset(autoStart);
  const updateSurvivors = (dt) => brotato.update(dt, globalT, keys, pointer, camera, camRig, shakeMag);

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
      brotato.drawHud(hudCtx, W, H, camera);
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
      if (!ego) return;
      camera.fov = 54;
      camera.position.set(ego.root.position.x * 0.78, 2.48, 7.65);
      camera.lookAt(ego.root.position.x * 0.68, 1.05, -18);
    } else if (mode === "dock") {
      if (!capsuleObj) return;
      camera.fov = 50;
      capsuleObj.craft.visible = camRig !== "close";
      camera.position.set(dock.x + 3.8, dock.y + 1.85, dock.z + 6.5);
      camera.lookAt(dock.x * 0.4, dock.y * 0.4 - 0.25, dock.z * 0.25);
    } else {
      camera.fov = 48;
      const sp = brotato.getPos();
      camera.position.set(sp.x, 18.8, sp.z + 15.6);
      camera.lookAt(sp.x, 0.4, sp.z);
    }
    camera.updateProjectionMatrix();
  }

  let staticRenderTimer = 0;

  function isActivePlay() {
    if (mode === "highway") return hwy.state === "playing";
    if (mode === "dock") return dock.state === "playing";
    const st = brotato.getState();
    return st === "playing" || st === "waveclear";
  }

  function stopLoop() {
    if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  }

  let shadowTick = 0;

  function renderActiveScene(sc, forceShadow = false) {
    applySceneRenderPass(sc);
    if (forceShadow || (shadowTick++ & 1) === 0) {
      renderer.shadowMap.needsUpdate = true;
    }
    const useBloom = bloomEnabled && renderPassMode === "pbr";
    if (useBloom) {
      renderPass.scene = sc;
      bloomPass.enabled = true;
      composer.render();
    } else {
      renderer.render(sc, camera);
    }
  }

  function renderOneStaticFrame(force = false) {
    if (!inView || document.hidden) return;
    // Skip hidden 3D static render when opaque Brotato Shop modal or Hero Picker covers the stage!
    if (!force && mode === "survivors") {
      if (upgradeModal && !upgradeModal.hidden) return;
      if (overlayEl && !overlayEl.classList.contains("is-hidden") && overlayEl.classList.contains("is-picker-mode")) return;
    }
    if (mode === "highway") {
      if (!hwyScene) resetHighway(false, false);
      snapCameraForMode();
      updateHighway(0.016);
    } else if (mode === "dock") {
      if (!dockScene) resetDock(false, false);
      snapCameraForMode();
      updateDock(0.016);
    } else {
      snapCameraForMode();
      updateSurvivors(0.016);
    }
    const sc = activeScenes[mode];
    if (!sc) return;
    renderActiveScene(sc, true);
    drawHudOverlay();
    if (fpsBadge) {
      const passTag = renderPassMode === "pbr" ? "ACES PBR" : renderPassMode === "clay" ? "CLAY MESH" : "WIREFRAME";
      fpsBadge.textContent = `WebGL2 · ${passTag} · READY`;
    }
  }

  let staticRenderRaf = 0;
  function scheduleStaticRender(delayMs = 120, force = false) {
    if (staticRenderTimer) { clearTimeout(staticRenderTimer); staticRenderTimer = 0; }
    if (staticRenderRaf) { cancelAnimationFrame(staticRenderRaf); staticRenderRaf = 0; }
    // Wait until after the clicked UI button paints (2 rAFs) + brief settle before rendering the background 3D frame!
    staticRenderRaf = requestAnimationFrame(() => {
      staticRenderRaf = requestAnimationFrame(() => {
        staticRenderRaf = 0;
        staticRenderTimer = setTimeout(() => {
          staticRenderTimer = 0;
          if (!isActivePlay() && inView && !document.hidden) {
            renderOneStaticFrame(force);
          }
        }, delayMs);
      });
    });
  }

  function switchArcadeMode(next) {
    mode = next;
    stopLoop();
    if (staticRenderTimer) { clearTimeout(staticRenderTimer); staticRenderTimer = 0; }
    if (hudCtx) hudCtx.clearRect(0, 0, W, H);
    modeBtns.forEach((b) => {
      const on = b.dataset.arcadeMode === mode;
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-selected", String(on));
    });
    // Update UI & tab state instantaneously (<1ms); defer heavy lazy 3D scene build/render until after first paint!
    if (mode === "highway") resetHighway(false, true);
    else if (mode === "dock") resetDock(false, true);
    else resetSurvivors(false);
    scheduleStaticRender(45);
  }

  function resize() {
    const r = stage.getBoundingClientRect();
    W = Math.max(1, Math.round(r.width));
    H = Math.max(1, Math.round(r.height));
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(dpr);
    renderer.setSize(W, H, false);
    composer.setPixelRatio(dpr);
    composer.setSize(W, H);
    bloomPass.resolution.set(Math.max(1, Math.floor(W * 0.5)), Math.max(1, Math.floor(H * 0.5)));

    if (hudCanvas && hudCtx) {
      hudCanvas.width = Math.round(W * dpr);
      hudCanvas.height = Math.round(H * dpr);
      hudCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    if (!isActivePlay()) scheduleStaticRender(60);
  }

  function frame(ts) {
    if (!inView || document.hidden || !isActivePlay()) {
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
    if (!sc) { raf = 0; return; }
    renderActiveScene(sc, false);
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

    if (isActivePlay()) {
      raf = requestAnimationFrame(frame);
    } else {
      raf = 0;
    }
  }

  function ensureLoop() {
    if (!inView || document.hidden) return;
    if (!isActivePlay()) {
      stopLoop();
      scheduleStaticRender(40);
      return;
    }
    if (raf) return;
    if (staticRenderTimer) { clearTimeout(staticRenderTimer); staticRenderTimer = 0; }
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
        ensureLoop();
      }
    },
    setRenderPass(pass) {
      renderPassMode = pass;
      renderBtns.forEach((b) => b.classList.toggle("is-active", b.dataset.renderPass === pass));
      if (!isActivePlay()) scheduleStaticRender(35);
    },
    setCameraRig(rig) {
      camRig = rig;
      camBtns.forEach((b) => b.classList.toggle("is-active", b.dataset.camRig === rig));
      if (!isActivePlay()) scheduleStaticRender(35);
    },
    debugInspectBattlefield() {
      if (mode !== "survivors") switchArcadeMode("survivors");
      brotato.debugInspectBattlefield();
      snapCameraForMode();
    },
    debugOpenShop() {
      if (mode !== "survivors") switchArcadeMode("survivors");
      brotato.debugOpenShop();
    },
    debugOpenKeystone() {
      if (mode !== "survivors") switchArcadeMode("survivors");
      brotato.debugOpenKeystone();
    },
    debugOpenCrate() {
      if (mode !== "survivors") switchArcadeMode("survivors");
      brotato.debugOpenCrate();
    },
    debugVerifyMath() {
      return brotato.debugVerifyMath();
    },
  };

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
    if (!isActivePlay()) scheduleStaticRender(35);
  });

  startBtn?.addEventListener("click", () => {
    if (mode === "highway") resetHighway(true);
    else if (mode === "dock") resetDock(true);
    else resetSurvivors(true);
    snapCameraForMode();
    webglCanvas.focus({ preventScroll: true });
    ensureLoop();
  });

  resetBtn?.addEventListener("click", () => {
    stopLoop();
    if (mode === "highway") resetHighway(false, true);
    else if (mode === "dock") resetDock(false, true);
    else resetSurvivors(false);
    scheduleStaticRender(45);
  });

  fsBtn?.addEventListener("click", () => {
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    } else if (arcadeConsole?.requestFullscreen) {
      arcadeConsole.requestFullscreen().catch(() => {});
    }
  });
  document.addEventListener("fullscreenchange", () => {
    if (fsBtn) fsBtn.textContent = document.fullscreenElement ? "✕ Exit Full" : "⛶ Fullscreen";
    setTimeout(resize, 60);
  });

  sfxBtn?.addEventListener("click", () => {
    soundOn = !soundOn;
    sfx.setEnabled(soundOn);
    sfxBtn.textContent = soundOn ? "SFX: On" : "SFX: Off";
    sfxBtn.setAttribute("aria-pressed", String(soundOn));
    if (soundOn) sfx.play("shopLock", 1);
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
    if (mode === "survivors" && brotato.handleKeyDown(e, keys, pointer)) return;
    if (mode === "highway" && (e.key === "l" || e.key === "L")) {
      hwy.lagMode62 = !hwy.lagMode62;
      syncHighwayHud();
      return;
    }
    const activePlay =
      (mode === "highway" && hwy.state === "playing") ||
      (mode === "dock" && dock.state === "playing") ||
      (mode === "survivors" && brotato.getState() === "playing");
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
    else stopLoop();
  }, { threshold: 0.15 }).observe(stage);

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopLoop();
    else ensureLoop();
  });

  renderPatches();
  resize();
  switchArcadeMode("survivors");
  return true;
}
