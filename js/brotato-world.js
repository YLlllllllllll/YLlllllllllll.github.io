/* Vampire Survivors × Brotato 3D Gothic-Arcane Roguelike World (v4)
   - MASSIVE 96m × 96m Gothic-Arcane Cathedral Foundry (9× larger than v3!)
   - Weathered stone flagstone & inlaid antique bronze runic floor with normal/roughness PBR
   - 16 Carved Architectural Pillars with flickering animated Torch Braziers + 4 dynamic warm torch lights
   - 4 Interactive Runic Map Shrines (Frenzy / Midas / Frost / Aegis) with stand-to-charge Overdrive buffs
   - Destructible Gothic Candelabra dropping Medkits, Map-Wide Vacuum Magnets, Freeze Clocks & Treasure Chests
   - True Vampire Survivors Horde Events (Encirclement Rings, Flapping Wraith-Bat V-Flocks, Boss Meteor Runes)
   - Visible Orbiting 3D Equipped Weapons, 4-Tier Colored XP Gems, Kill Streak Combos & Tactical Minimap HUD
   - Full Brotato v3 Depth: 10 Heroes w/ 3D Portraits, 11 Weapons + 4 Set Bonuses, 10 Keystones, Linear XP */

import * as THREE from "./vendor/three/three.module.min.js";
import { RoundedBoxGeometry } from "./vendor/three/geometries/RoundedBoxGeometry.js";
import { FractureSystem } from "./pbr-studio.js";
import {
  buildNpuDrone,
  buildWeaponPodModel,
  buildSiliconEnemy,
  buildGothicPillar,
  buildMapShrine,
  buildBrazierProp,
  buildTreasureChest,
} from "./arcade3d-models.js";
import { renderWeaponIcon, renderKeystoneIcon, renderItemIcon, HERO_PORTRAITS } from "./arcade-icons.js";
import {
  MAX_CAMPAIGN_WAVES,
  TIER_META,
  xpNeededForLevel,
  waveDropMultiplier,
  WEAPON_SET_BONUSES,
  computeWeaponSetStats,
  STARTER_CHASSIS,
  WEAPONS_CATALOG,
  KEYSTONE_TALENTS,
  SHOP_ITEMS,
  rollLevelUpStats,
  rollKeystoneChoices,
  rollShopOffers,
  rollCrateItem,
  applyDiscount,
  getWeaponSellValue,
  tryEquipOrMergeWeapon,
  canAffordOrMergeWeapon,
  saveBrotatoRun,
  loadBrotatoRun,
  clearBrotatoRun,
} from "./roguelike-upgrades.js";

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const MILESTONE_WAVES = new Set([3, 6, 9, 12, 15]);
const ARENA_HALF = 46; // Massive 92m × 92m playable gothic cathedral expanse!

export function createBrotatoWorld({ maps, mats, envProbes, ui, helpers }) {
  const { sfx, setHud, unlockPatch, addShake, onUiStateChange } = helpers;
  const SURV_BEST_KEY = "yl_silicon_survivors_best_v1";
  let survBest = Number(localStorage.getItem(SURV_BEST_KEY) || 0) || 0;
  const _camTarget = new THREE.Vector3();
  const _burstPos = new THREE.Vector3();
  let lastPillarSortX = 1e9;
  let lastPillarSortZ = 1e9;
  let cachedNearestPillars = [];
  let cachedSetKey = "";
  let cachedSetStats = null;
  let persistTimer = 0;
  let chassisPickerBuilt = false;
  let weaponStarterBuilt = false;
  let lastSideHeroKey = "";

  /* -------------------------------------------------------------------------
     Sprawling Gothic-Arcane Cathedral Foundry Scene (Vampire Survivors Mood)
     ------------------------------------------------------------------------- */
  const scene = new THREE.Scene();
  scene.environment = envProbes.silicon;
  scene.background = new THREE.Color(0x0f1322);
  scene.fog = new THREE.FogExp2(0x0f1322, 0.0125);

  // Cool twilight moonlight shadow key light (tracks player smoothly across 96m world!)
  const keyLight = new THREE.DirectionalLight(0xcfe0ff, 1.55);
  keyLight.position.set(16, 30, 16);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(512, 512);
  keyLight.shadow.camera.near = 4;
  keyLight.shadow.camera.far = 75;
  keyLight.shadow.camera.left = -26;
  keyLight.shadow.camera.right = 26;
  keyLight.shadow.camera.top = 26;
  keyLight.shadow.camera.bottom = -26;
  keyLight.shadow.bias = -0.0005;
  scene.add(keyLight);
  scene.add(keyLight.target);

  // Subtle warm torch-amber rim & deep indigo hemisphere ambiance
  const rimLight = new THREE.DirectionalLight(0xe0a56c, 0.72);
  rimLight.position.set(-22, 14, -18);
  scene.add(rimLight);
  scene.add(new THREE.HemisphereLight(0x7c97c4, 0x15192a, 0.92));

  // 4 Dynamic Warm Flickering Torch PointLights that attach to the 4 nearest braziers!
  const torchLights = [];
  for (let i = 0; i < 4; i++) {
    const tl = new THREE.PointLight(0xff9642, 14, 24, 1.55);
    tl.position.set(0, 6.2, 0);
    scene.add(tl);
    torchLights.push(tl);
  }

  // Huge 144m × 144m Gothic Flagstone & Bronze Runic PBR Floor
  const floorMat = new THREE.MeshStandardMaterial({
    map: maps.silicon.map,
    roughnessMap: maps.silicon.roughnessMap,
    normalMap: maps.silicon.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    emissive: new THREE.Color(0xffffff),
    emissiveMap: maps.silicon.emissiveMap,
    emissiveIntensity: 0.42,
    metalness: 0.18,
    roughness: 0.86,
  });
  const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(148, 148), floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.receiveShadow = true;
  scene.add(floorMesh);

  // Central Sanctum Octagon Dais + 4 Carved Bronze Causeway Paths leading to Outer Shrines!
  const sanctumRing = new THREE.Mesh(
    new THREE.RingGeometry(5.6, 6.1, 8),
    new THREE.MeshBasicMaterial({ color: 0xc9a35b, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
  );
  sanctumRing.rotation.x = -Math.PI / 2;
  sanctumRing.position.y = 0.04;
  scene.add(sanctumRing);

  const innerRuneRing = new THREE.Mesh(
    new THREE.RingGeometry(3.2, 3.38, 32),
    new THREE.MeshBasicMaterial({ color: 0x6ecfc2, transparent: true, opacity: 0.3, side: THREE.DoubleSide })
  );
  innerRuneRing.rotation.x = -Math.PI / 2;
  innerRuneRing.position.y = 0.04;
  scene.add(innerRuneRing);

  const pathMat = new THREE.MeshStandardMaterial({ color: 0x252d42, metalness: 0.32, roughness: 0.72 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x9c7e47, metalness: 0.65, roughness: 0.4 });
  for (const [pw, pl, px, pz] of [
    [3.8, 56, 0, 0],
    [56, 3.8, 0, 0],
  ]) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(pw, 0.06, pl), pathMat);
    slab.position.set(px, 0.02, pz);
    slab.receiveShadow = true;
    scene.add(slab);
  }
  for (const sign of [-1, 1]) {
    const trimV = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 56), trimMat);
    trimV.position.set(sign * 1.95, 0.04, 0);
    scene.add(trimV);
    const trimH = new THREE.Mesh(new THREE.BoxGeometry(56, 0.08, 0.14), trimMat);
    trimH.position.set(0, 0.04, sign * 1.95);
    scene.add(trimH);
  }

  // Outer Gothic Battlement Perimeter Walls (±48m) framing the huge cathedral arena
  const wallH = 3.2;
  const wallSpan = (ARENA_HALF + 2) * 2;
  for (const [wx, wz, ww, wd] of [
    [0, -(ARENA_HALF + 2), wallSpan, 2.2],
    [0, ARENA_HALF + 2, wallSpan, 2.2],
    [-(ARENA_HALF + 2), 0, 2.2, wallSpan],
    [ARENA_HALF + 2, 0, 2.2, wallSpan],
  ]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(ww, wallH, wd), mats.titaniumDark);
    wall.position.set(wx, wallH * 0.5, wz);
    wall.receiveShadow = true;
    scene.add(wall);
    const coping = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.2, 0.24, wd + 0.2), mats.goldTrim);
    coping.position.set(wx, wallH + 0.12, wz);
    scene.add(coping);
  }

  // 16 Carved Gothic Cathedral Pillars with Animated Flickering Torch Braziers & Real Cover Collision!
  const pillars = [];
  const pillarCoords = [
    // 4 Inner Courtyard Torch Pillars
    [-12, -12], [12, -12], [-12, 12], [12, 12],
    // 8 Mid-Colonnade Pillars flanking the 4 Shrine Causeways
    [-26, -11], [-26, 11], [26, -11], [26, 11],
    [-11, -26], [11, -26], [-11, 26], [11, 26],
    // 4 Outer Corner Bastion Pillars
    [-34, -34], [34, -34], [-34, 34], [34, 34],
  ];
  for (const [px, pz] of pillarCoords) {
    const p = buildGothicPillar(mats, true);
    p.root.position.set(px, 0, pz);
    scene.add(p.root);
    pillars.push({ x: px, z: pz, radius: 1.72, ...p });
  }

  // 4 Interactive Runic Map Shrines at Compass Quadrants (N/E/S/W)
  const shrineConfigs = [
    { kind: "frenzy", name: "FRENZY OBELISK", x: 0, z: -28 },
    { kind: "midas", name: "MIDAS ALTAR", x: 28, z: 0 },
    { kind: "frost", name: "FROST MONOLITH", x: 0, z: 28 },
    { kind: "aegis", name: "AEGIS SANCTUM", x: -28, z: 0 },
  ];
  const shrines = shrineConfigs.map((cfg) => {
    const obj = buildMapShrine(cfg.kind, mats);
    obj.root.position.set(cfg.x, 0, cfg.z);
    scene.add(obj.root);
    return { ...cfg, ...obj, active: true, charge: 0 };
  });

  // 300 Drifting Atmospheric Ember & Moonlight Dust Motes across the Cathedral
  const moteCount = 300;
  const motePos = new Float32Array(moteCount * 3);
  const moteCol = new Float32Array(moteCount * 3);
  const moteSeeds = [];
  for (let i = 0; i < moteCount; i++) {
    const mx = (Math.random() - 0.5) * 90;
    const my = 0.6 + Math.random() * 8.5;
    const mz = (Math.random() - 0.5) * 90;
    motePos[i * 3] = mx;
    motePos[i * 3 + 1] = my;
    motePos[i * 3 + 2] = mz;
    const warm = Math.random() < 0.58;
    moteCol[i * 3] = warm ? 0.98 : 0.45;
    moteCol[i * 3 + 1] = warm ? 0.72 : 0.85;
    moteCol[i * 3 + 2] = warm ? 0.34 : 0.82;
    moteSeeds.push(0.5 + Math.random() * 1.1);
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute("position", new THREE.BufferAttribute(motePos, 3));
  moteGeo.setAttribute("color", new THREE.BufferAttribute(moteCol, 3));
  const motePoints = new THREE.Points(
    moteGeo,
    new THREE.PointsMaterial({ size: 0.24, vertexColors: true, transparent: true, opacity: 0.58, depthWrite: false })
  );
  scene.add(motePoints);

  // Hero Arcane Cyber-Valkyrie Rig + Firewall Shield + Orbital Blades
  const drone = buildNpuDrone(mats);
  drone.root.position.y = 0.78;
  scene.add(drone.root);

  const shieldDome = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.52, 1),
    new THREE.MeshBasicMaterial({ color: 0x6ecfc2, wireframe: true, transparent: true, opacity: 0.34 })
  );
  shieldDome.visible = false;
  drone.root.add(shieldDome);

  const orbitTrack = new THREE.Mesh(
    new THREE.TorusGeometry(2.9, 0.03, 8, 48),
    new THREE.MeshBasicMaterial({ color: 0xdfc074, transparent: true, opacity: 0.36 })
  );
  orbitTrack.rotation.x = Math.PI / 2;
  orbitTrack.position.y = 0.82;
  orbitTrack.visible = false;
  scene.add(orbitTrack);

  const orbiterMeshes = [];
  const bladeGeo = new THREE.OctahedronGeometry(0.45, 0);
  bladeGeo.scale(1.55, 0.42, 0.85);
  for (let i = 0; i < 8; i++) {
    const om = new THREE.Mesh(bladeGeo, mats.goldHDR);
    om.visible = false;
    scene.add(om);
    orbiterMeshes.push(om);
  }

  const fracture = new FractureSystem(scene, 340);

  // Shared Combat Geometries & Tiered XP Gem Materials
  const boltGeo = new THREE.CapsuleGeometry(0.14, 0.68, 6, 10);
  boltGeo.rotateX(Math.PI / 2);
  const pelletGeo = new THREE.SphereGeometry(0.17, 8, 8);
  const missileGeo = new THREE.ConeGeometry(0.19, 0.78, 8);
  missileGeo.rotateX(Math.PI / 2);
  const flameGeo = new THREE.SphereGeometry(0.34, 8, 8);
  const flameMatBase = new THREE.MeshStandardMaterial({
    color: 0xff9a44,
    emissive: 0xff5a1f,
    emissiveIntensity: 1.8,
    roughness: 0.35,
    transparent: true,
    opacity: 0.88,
  });
  const boomerRingGeo = new THREE.TorusGeometry(0.72, 0.11, 8, 24);
  boomerRingGeo.rotateX(Math.PI / 2);
  const boomerBladeGeo = new THREE.BoxGeometry(1.42, 0.08, 0.2);
  const enemyBulletGeo = new THREE.SphereGeometry(0.3, 10, 10);
  const enemyBulletMat = new THREE.MeshStandardMaterial({
    color: 0xff9f5a,
    emissive: 0xff4c24,
    emissiveIntensity: 2.2,
    roughness: 0.25,
  });

  // 4-Tier Vampire Survivors XP Gems (Sapphire -> Emerald -> Gold -> Ruby!)
  const xpGeo = new THREE.OctahedronGeometry(0.3, 0);
  xpGeo.scale(0.85, 1.35, 0.85);
  const gemMats = {
    blue: new THREE.MeshStandardMaterial({ color: 0x5ab8ff, emissive: 0x2f88ff, emissiveIntensity: 1.35, roughness: 0.2, metalness: 0.25 }),
    green: new THREE.MeshStandardMaterial({ color: 0x5ce8a2, emissive: 0x2fc77a, emissiveIntensity: 1.35, roughness: 0.2, metalness: 0.25 }),
    gold: mats.goldHDR,
    ruby: mats.crimsonHDR,
  };
  const magnetGeo = new THREE.TorusGeometry(0.42, 0.13, 8, 18, Math.PI * 1.25);
  const magnetMat = new THREE.MeshStandardMaterial({ color: 0x5cd8ff, emissive: 0x32a8ff, emissiveIntensity: 1.9, roughness: 0.2 });
  const clockGeo = new THREE.OctahedronGeometry(0.48, 1);
  const clockMat = new THREE.MeshStandardMaterial({ color: 0xaef6ff, emissive: 0x5ad8ff, emissiveIntensity: 1.85, roughness: 0.15 });
  const medGeo = new THREE.BoxGeometry(0.56, 0.28, 0.56);

  const beamCoreGeo = new THREE.CylinderGeometry(0.3, 0.3, 30, 12);
  beamCoreGeo.rotateZ(Math.PI / 2);
  const beamHaloGeo = new THREE.CylinderGeometry(0.68, 0.68, 30, 12);
  beamHaloGeo.rotateZ(Math.PI / 2);
  const novaGeo = new THREE.TorusGeometry(1.0, 0.12, 10, 48);
  novaGeo.rotateX(Math.PI / 2);
  const blastGeo = new THREE.SphereGeometry(1.0, 14, 10);
  const teleRingGeo = new THREE.RingGeometry(0.72, 0.92, 24);
  teleRingGeo.rotateX(-Math.PI / 2);
  const teleCrossGeo = new THREE.PlaneGeometry(1.18, 0.15);
  teleCrossGeo.rotateX(-Math.PI / 2);
  const meteorDiscGeo = new THREE.CircleGeometry(1.0, 28);
  meteorDiscGeo.rotateX(-Math.PI / 2);
  const projVec = new THREE.Vector3();

  function createBoomerangMesh(tier) {
    const g = new THREE.Group();
    const mat = tier >= 3 ? mats.goldHDR : mats.cyanHDR;
    g.add(new THREE.Mesh(boomerRingGeo, mat));
    const b1 = new THREE.Mesh(boomerBladeGeo, mats.titanium);
    const b2 = new THREE.Mesh(boomerBladeGeo, mats.titanium);
    b2.rotation.y = Math.PI / 2;
    g.add(b1, b2);
    return g;
  }

  function rebuildWeaponPods() {
    while (drone.weaponRing.children.length) drone.weaponRing.remove(drone.weaponRing.children[0]);
    const list = surv.weapons.slice(0, 6);
    list.forEach((w, idx) => {
      const ang = (idx / Math.max(1, list.length)) * Math.PI * 2;
      const pod = buildWeaponPodModel(w.id, w.tier, mats);
      pod.position.set(Math.cos(ang) * 1.48, 0.12, Math.sin(ang) * 1.48);
      pod.rotation.y = -ang + Math.PI / 2;
      drone.weaponRing.add(pod);
    });
  }

  /* -------------------------------------------------------------------------
     Full Run State (Brotato v3 + Vampire Survivors World Events & Buffs)
     ------------------------------------------------------------------------- */
  let selectedChassisId = "balanced";
  let selectedWeaponId = "railgun";

  const surv = {
    state: "ready",
    chassisId: "balanced",
    trait: "balanced",
    maxSlots: 6,
    wave: 1,
    waveDuration: 26,
    waveTimeLeft: 26,
    bannerTimer: 0,
    bannerText: "",
    bannerSub: "",
    waveClearTimer: 0,
    lastPayoutSummary: "",
    level: 1,
    xp: 0,
    xpNext: xpNeededForLevel(1),
    pendingKeystones: 0,
    pendingLevelUps: 0,
    pendingCrates: 0,
    activeCrateItem: null,
    keystoneChoices: [],
    keystonesOwned: {},
    credits: 0,
    score: 0,
    kills: 0,
    streak: 0,
    streakTimer: 0,
    hp: 24,
    maxHp: 24,
    armor: 6,
    dodge: 8,
    regen: 0.7,
    dmgPct: 5,
    aspdPct: 5,
    critPct: 12,
    critMult: 1.85,
    movePct: 5,
    harvesting: 12,
    interestPct: 0,
    xpGainPct: 20,
    luck: 12,
    discountPct: 0,
    recyclePct: 0,
    extraCaches: 0,
    bossDmgPct: 0,
    eliteBounty: 0,
    boltSpeed: 32,
    boltScale: 1.0,
    bonusParallel: 0,
    pierce: 0,
    bounces: 0,
    blastLevel: 0,
    frostLevel: 0,
    shieldLevel: 0,
    shieldReady: false,
    shieldCd: 0,
    lifestealLevel: 0,
    lifestealKills: 0,
    magnet: 6.4,
    dashCd: 0,
    dashCdMax: 1.85,
    dashTimer: 0,
    dashDirX: 0,
    dashDirZ: 0,
    invuln: 0,
    // Shrine & Vampire Survivors World Buff Timers
    frenzyTimer: 0,
    midasTimer: 0,
    globalFreezeTimer: 0,
    vacuumTimer: 0,
    hordeEventCd: 8.5,
    flockEventCd: 5.5,
    // Keystone & Character Passive Flags
    bloodPact: false,
    bloodKills: 0,
    demonKills: 0,
    resonanceNova: false,
    attackCounter: 0,
    dashBlackHole: false,
    setMastery: false,
    enemySpeedMult: 1.0,
    enemyHpMult: 1.0,
    spawnDensityMult: 1.0,
    creditGainPct: 0,
    rerollPenalty: 0,
    x: 0,
    z: 0,
    vx: 0,
    vz: 0,
    weapons: [],
    weaponCds: [],
    itemsOwned: {},
    shopOffers: [],
    shopRerolls: 0,
    levelChoices: [],
    spawnCd: 0.45,
    bossSpawnedThisWave: false,
    enemies: [],
    enemyBullets: [],
    meteorZones: [],
    caches: [], // Destructible Gothic Braziers / Candelabra
    telegraphs: [],
    bolts: [],
    flames: [],
    boomerangs: [],
    missiles: [],
    drops: [],
    specialDrops: [], // Vacuum Magnets & Freeze Clocks!
    medkits: [],
    crates: [], // Ornate Treasure Chests!
    turrets: [],
    beams: [],
    arcs: [],
    novas: [],
    vortices: [],
    blasts: [],
    floats: [],
  };

  function getEffectiveStats() {
    let wKey = surv.setMastery ? "M:" : ":";
    for (let i = 0; i < surv.weapons.length; i++) wKey += surv.weapons[i].id + ",";
    if (wKey !== cachedSetKey || !cachedSetStats) {
      cachedSetKey = wKey;
      cachedSetStats = computeWeaponSetStats(surv.weapons, surv.setMastery);
    }
    const setB = cachedSetStats;
    const frenzyAspd = surv.frenzyTimer > 0 ? 75 : 0;
    const frenzyMove = surv.frenzyTimer > 0 ? 30 : 0;
    const movePct = surv.movePct + setB.movePct + frenzyMove;
    const speedsterDmg = surv.trait === "speedster" ? Math.max(0, Math.round(movePct * 1.5)) : 0;
    return {
      setB,
      movePct,
      speedsterDmg,
      dmgPct: surv.dmgPct + setB.dmgPct + speedsterDmg,
      aspdPct: Math.max(-55, surv.aspdPct + setB.aspdPct + frenzyAspd),
      critPct: clamp(surv.critPct + setB.critPct, 0, 95),
      pierce: surv.pierce + setB.pierce,
      armor: clamp(surv.armor + setB.armor, -20, 78),
      dodge: clamp(surv.dodge + setB.dodge, 0, 70),
      xpGainPct: surv.xpGainPct + setB.xpGainPct,
      harvesting: surv.harvesting + setB.harvestingBonus,
      blastScale: 1 + setB.blastScale,
      regen: surv.trait === "demon" || surv.bloodPact ? 0 : surv.regen,
    };
  }

  /* Smooth circular obstacle sliding against the 16 Gothic Pillars */
  function resolvePillarCollision(entity, entR = 0.85) {
    for (const p of pillars) {
      const dx = entity.x - p.x;
      const dz = entity.z - p.z;
      const minD = p.radius + entR;
      const dSq = dx * dx + dz * dz;
      if (dSq < minD * minD && dSq > 0.0001) {
        const d = Math.sqrt(dSq);
        entity.x = p.x + (dx / d) * minD;
        entity.z = p.z + (dz / d) * minD;
      }
    }
    entity.x = clamp(entity.x, -ARENA_HALF + entR, ARENA_HALF - entR);
    entity.z = clamp(entity.z, -ARENA_HALF + entR, ARENA_HALF - entR);
  }

  function serializeRun() {
    return {
      chassisId: surv.chassisId,
      trait: surv.trait,
      maxSlots: surv.maxSlots,
      wave: surv.wave,
      level: surv.level,
      xp: surv.xp,
      xpNext: surv.xpNext,
      pendingKeystones: surv.pendingKeystones,
      pendingLevelUps: surv.pendingLevelUps,
      pendingCrates: surv.pendingCrates,
      keystonesOwned: { ...surv.keystonesOwned },
      credits: Math.floor(surv.credits),
      score: Math.floor(surv.score),
      maxHp: surv.maxHp,
      armor: surv.armor,
      dodge: surv.dodge,
      regen: surv.regen,
      dmgPct: surv.dmgPct,
      aspdPct: surv.aspdPct,
      critPct: surv.critPct,
      critMult: surv.critMult,
      movePct: surv.movePct,
      harvesting: surv.harvesting,
      interestPct: surv.interestPct,
      xpGainPct: surv.xpGainPct,
      luck: surv.luck,
      discountPct: surv.discountPct,
      recyclePct: surv.recyclePct,
      extraCaches: surv.extraCaches,
      bossDmgPct: surv.bossDmgPct,
      eliteBounty: surv.eliteBounty,
      boltSpeed: surv.boltSpeed,
      boltScale: surv.boltScale,
      bonusParallel: surv.bonusParallel,
      pierce: surv.pierce,
      bounces: surv.bounces,
      blastLevel: surv.blastLevel,
      frostLevel: surv.frostLevel,
      shieldLevel: surv.shieldLevel,
      lifestealLevel: surv.lifestealLevel,
      magnet: surv.magnet,
      dashCdMax: surv.dashCdMax,
      bloodPact: surv.bloodPact,
      resonanceNova: surv.resonanceNova,
      dashBlackHole: surv.dashBlackHole,
      setMastery: surv.setMastery,
      enemySpeedMult: surv.enemySpeedMult,
      enemyHpMult: surv.enemyHpMult,
      spawnDensityMult: surv.spawnDensityMult,
      creditGainPct: surv.creditGainPct,
      rerollPenalty: surv.rerollPenalty,
      weapons: surv.weapons.map((w) => ({ id: w.id, tier: w.tier })),
      itemsOwned: { ...surv.itemsOwned },
      shopOffers: surv.shopOffers.map((o) => ({ ...o })),
      shopRerolls: surv.shopRerolls,
      lastPayoutSummary: surv.lastPayoutSummary,
      inShop: surv.state === "shop" || surv.state === "levelup" || surv.state === "crate" || surv.state === "keystone",
    };
  }

  function persistRun() {
    if (persistTimer) return;
    persistTimer = setTimeout(() => {
      persistTimer = 0;
      saveBrotatoRun(serializeRun());
    }, 0);
  }

  function addFloatText(x, y, z, text, color = "#dde4ef", size = 11) {
    if (surv.floats.length > 36) surv.floats.shift();
    surv.floats.push({ x, y, z, text, color, size, life: 0.78, maxLife: 0.78 });
  }

  function removeEnemyAimLine(e) {
    if (e.aimLine) {
      scene.remove(e.aimLine);
      e.aimLine.geometry.dispose();
      e.aimLine.material.dispose();
      e.aimLine = null;
    }
  }

  function clearArenaEntities() {
    for (const e of surv.enemies) { removeEnemyAimLine(e); scene.remove(e.model.root); }
    for (const eb of surv.enemyBullets) scene.remove(eb.mesh);
    for (const mz of surv.meteorZones) { scene.remove(mz.mesh); mz.mat.dispose(); }
    for (const ca of surv.caches) scene.remove(ca.group);
    for (const tg of surv.telegraphs) { scene.remove(tg.group); tg.mat.dispose(); }
    for (const b of surv.bolts) scene.remove(b.mesh);
    for (const fl of surv.flames) { scene.remove(fl.mesh); fl.mat.dispose(); }
    for (const bm of surv.boomerangs) scene.remove(bm.mesh);
    for (const ms of surv.missiles) scene.remove(ms.mesh);
    for (const g of surv.drops) scene.remove(g.mesh);
    for (const sp of surv.specialDrops) scene.remove(sp.mesh);
    for (const m of surv.medkits) scene.remove(m.mesh);
    for (const cr of surv.crates) scene.remove(cr.mesh);
    for (const t of surv.turrets) scene.remove(t.root);
    for (const bm of surv.beams) { scene.remove(bm.group); bm.coreMat.dispose(); bm.haloMat.dispose(); }
    for (const a of surv.arcs) { scene.remove(a.line); a.geo.dispose(); a.mat.dispose(); }
    for (const n of surv.novas) { scene.remove(n.mesh); n.mat.dispose(); }
    for (const v of surv.vortices) scene.remove(v.group);
    for (const bl of surv.blasts) { scene.remove(bl.mesh); bl.mat.dispose(); }
    surv.enemies = [];
    surv.enemyBullets = [];
    surv.meteorZones = [];
    surv.caches = [];
    surv.telegraphs = [];
    surv.bolts = [];
    surv.flames = [];
    surv.boomerangs = [];
    surv.missiles = [];
    surv.drops = [];
    surv.specialDrops = [];
    surv.medkits = [];
    surv.crates = [];
    surv.turrets = [];
    surv.beams = [];
    surv.arcs = [];
    surv.novas = [];
    surv.vortices = [];
    surv.blasts = [];
    surv.floats = [];
    fracture.clear();
  }

  function resetShrinesForWave() {
    for (const sh of shrines) {
      sh.active = true;
      sh.charge = 0;
      sh.crystal.visible = true;
      sh.ringMat.opacity = 0.55;
      sh.progDisc.scale.setScalar(0.01);
    }
  }

  /* Destructible Gothic Braziers / Candelabra across the 96m Cathedral! */
  function spawnDataCaches(count) {
    for (let i = 0; i < count; i++) {
      let cx = 0, cz = 0;
      for (let tries = 0; tries < 10; tries++) {
        cx = (Math.random() - 0.5) * (ARENA_HALF * 1.75);
        cz = (Math.random() - 0.5) * (ARENA_HALF * 1.75);
        const farPlayer = Math.hypot(cx - surv.x, cz - surv.z) > 6.5;
        const farPillar = pillars.every((p) => Math.hypot(cx - p.x, cz - p.z) > 4.2);
        if (farPlayer && farPillar) break;
      }
      const prop = buildBrazierProp(mats);
      prop.root.position.set(cx, 0, cz);
      scene.add(prop.root);
      surv.caches.push({ x: cx, z: cz, hp: 3.0 + surv.wave * 0.55, radius: 0.85, group: prop.root, cap: prop.cap });
    }
  }

  function spawnSpecialDrop(x, z, kind) {
    const mesh = new THREE.Mesh(kind === "magnet" ? magnetGeo : clockGeo, kind === "magnet" ? magnetMat : clockMat);
    mesh.position.set(x, 0.72, z);
    scene.add(mesh);
    surv.specialDrops.push({ x, z, kind, mesh });
  }

  function rebuildTurretsForWave() {
    for (const t of surv.turrets) scene.remove(t.root);
    surv.turrets = [];
    const turretWeps = surv.weapons.filter((w) => w.id === "turret");
    turretWeps.forEach((w, idx) => {
      const ang = (idx / Math.max(1, turretWeps.length)) * Math.PI * 2 + Math.PI / 4;
      const dist = 5.5 + (idx % 2) * 2.4;
      const tx = clamp(surv.x + Math.cos(ang) * dist, -ARENA_HALF + 3, ARENA_HALF - 3);
      const tz = clamp(surv.z + Math.sin(ang) * dist, -ARENA_HALF + 3, ARENA_HALF - 3);
      const g = new THREE.Group();
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.68, 0.58, 8), mats.titaniumDark);
      base.position.y = 0.29;
      base.castShadow = true;
      g.add(base);
      const head = new THREE.Group();
      head.position.y = 0.7;
      head.add(new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.36, 0.72, 2, 0.06), mats.titanium));
      for (const sx of [-0.16, 0.16]) {
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.85, 8), w.tier >= 3 ? mats.goldHDR : mats.cyanHDR);
        barrel.rotation.x = Math.PI / 2;
        barrel.position.set(sx, 0.04, -0.5);
        head.add(barrel);
      }
      g.add(head);
      g.position.set(tx, 0, tz);
      scene.add(g);
      surv.turrets.push({ x: tx, z: tz, cd: 0.25, tier: w.tier, root: g, head });
    });
  }

  function getOrbitStats() {
    let count = 0;
    let power = 0;
    for (const w of surv.weapons) {
      if (w.id === "orbit") {
        count += 1 + Math.floor((w.tier + 1) * 0.65);
        power += (TIER_META[w.tier] || TIER_META[1]).powerMult;
      }
    }
    return { count: Math.min(8, count), power: Math.max(1, power) };
  }

  function syncHud() {
    const secs = Math.max(0, Math.ceil(surv.waveTimeLeft));
    setHud(
      "Credits", `◈ ${Math.floor(surv.credits)}`,
      "Round", `W${surv.wave}/${MAX_CAMPAIGN_WAVES} · ${secs}s`,
      "HP", `${Math.ceil(surv.hp)} / ${surv.maxHp}`,
      "Kills", `${surv.kills}`
    );
  }

  /* -------------------------------------------------------------------------
     Sprawling Viewport-Edge Spawner & Vampire Survivors Horde Formations!
     ------------------------------------------------------------------------- */
  function queueTelegraphedSpawn(kind = "spike", forcedX = null, forcedZ = null) {
    let ex = forcedX, ez = forcedZ;
    if (ex === null || ez === null) {
      for (let tries = 0; tries < 8; tries++) {
        const ang = Math.random() * Math.PI * 2;
        const rad = 14.5 + Math.random() * 11.5;
        ex = clamp(surv.x + Math.cos(ang) * rad, -ARENA_HALF + 2, ARENA_HALF - 2);
        ez = clamp(surv.z + Math.sin(ang) * rad, -ARENA_HALF + 2, ARENA_HALF - 2);
        if (Math.hypot(ex - surv.x, ez - surv.z) > 10.5) break;
      }
    }
    const group = new THREE.Group();
    const color = kind === "boss" ? 0xe8c266 : kind === "sniper" ? 0xffa652 : kind === "splitter" ? 0x76e0d4 : 0xe67262;
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.78, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(teleRingGeo, mat);
    const bar1 = new THREE.Mesh(teleCrossGeo, mat);
    bar1.rotation.y = Math.PI / 4;
    const bar2 = new THREE.Mesh(teleCrossGeo, mat);
    bar2.rotation.y = -Math.PI / 4;
    group.add(ring, bar1, bar2);
    group.position.set(ex, 0.07, ez);
    if (kind === "boss") group.scale.setScalar(2.2);
    else if (kind === "heavy" || kind === "charger") group.scale.setScalar(1.3);
    scene.add(group);
    surv.telegraphs.push({ x: ex, z: ez, kind, timer: 0.9, maxTimer: 0.9, group, mat });
  }

  function materializeEnemy(x, z, kind) {
    const model = buildSiliconEnemy(kind, mats);
    const yBase = kind === "boss" ? 1.15 : kind === "mini" ? 0.56 : kind === "spike" ? 0.92 : 0.78;
    model.root.position.set(x, yBase, z);
    scene.add(model.root);
    const scaleW = (1 + (surv.wave - 1) * 0.24) * surv.enemyHpMult;
    const baseHp =
      kind === "boss" ? 50 :
      kind === "heavy" ? 6.2 :
      kind === "splitter" ? 4.4 :
      kind === "charger" ? 4.2 :
      kind === "sniper" ? 3.0 :
      kind === "mini" ? 1.25 : 1.9;
    const hp = baseHp * scaleW;
    const baseSpeed =
      kind === "boss" ? 3.1 :
      kind === "heavy" ? 3.1 :
      kind === "sniper" ? 3.4 :
      kind === "charger" ? 3.7 :
      kind === "splitter" ? 3.5 :
      kind === "mini" ? Math.min(7.5, 5.4 + surv.wave * 0.18) :
      Math.min(6.6, 4.1 + surv.wave * 0.18);

    surv.enemies.push({
      kind,
      x: clamp(x, -ARENA_HALF + 2, ARENA_HALF - 2),
      z: clamp(z, -ARENA_HALF + 2, ARENA_HALF - 2),
      yBase,
      hp,
      maxHp: hp,
      contactDmg: kind === "boss" ? 6 : kind === "heavy" || kind === "charger" ? 4 : kind === "mini" ? 2 : 3,
      radius: kind === "boss" ? 2.3 : kind === "heavy" ? 1.05 : kind === "splitter" || kind === "charger" ? 0.9 : kind === "mini" ? 0.5 : 0.72,
      speed: baseSpeed * surv.enemySpeedMult,
      chill: 0,
      stun: 0,
      burn: 0,
      burnTick: 0,
      burnDps: 0,
      hitPunch: 0,
      wingPhase: Math.random() * Math.PI * 2,
      aiCd: kind === "sniper" ? 1.4 + Math.random() * 0.8 : kind === "charger" ? 1.6 + Math.random() * 0.7 : 2.6,
      aiPhase: "move",
      aiTimer: 0,
      aimDirX: 0,
      aimDirZ: 0,
      aimLine: null,
      model,
      platesBroken: 0,
    });
  }

  /* Vampire Survivors Signature Encirclement Ring Horde Event! */
  function spawnEncirclementRing() {
    const count = Math.min(20, 12 + Math.floor(surv.wave * 1.1));
    const rad = 16.5;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const ex = clamp(surv.x + Math.cos(a) * rad, -ARENA_HALF + 2, ARENA_HALF - 2);
      const ez = clamp(surv.z + Math.sin(a) * rad, -ARENA_HALF + 2, ARENA_HALF - 2);
      materializeEnemy(ex, ez, i % 4 === 0 && surv.wave >= 2 ? "heavy" : "spike");
    }
    surv.bannerText = "⚠ HORDE ENCIRCLEMENT!";
    surv.bannerSub = "Blast through the Nightwing ring to break out!";
    surv.bannerTimer = 1.6;
    sfx.play("enemyShot");
  }

  /* Vampire Survivors Bat/Wraith V-Flock Swoop Event! */
  function spawnWraithFlock() {
    const ang = Math.random() * Math.PI * 2;
    const cx = clamp(surv.x + Math.cos(ang) * 20, -ARENA_HALF + 4, ARENA_HALF - 4);
    const cz = clamp(surv.z + Math.sin(ang) * 20, -ARENA_HALF + 4, ARENA_HALF - 4);
    const perpX = -Math.sin(ang), perpZ = Math.cos(ang);
    for (let i = -4; i <= 4; i++) {
      const ox = perpX * i * 1.35 + Math.cos(ang) * Math.abs(i) * 0.9;
      const oz = perpZ * i * 1.35 + Math.sin(ang) * Math.abs(i) * 0.9;
      materializeEnemy(cx + ox, cz + oz, "spike");
    }
  }

  function spawnEnemyBullet(x, z, vx, vz, dmg) {
    const mesh = new THREE.Mesh(enemyBulletGeo, enemyBulletMat);
    mesh.position.set(x, 0.9, z);
    scene.add(mesh);
    surv.enemyBullets.push({ x, z, vx, vz, dmg, life: 3.6, mesh });
  }

  function spawnBossMeteorRune(x, z, radius = 3.2) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xff5a3c, transparent: true, opacity: 0.36, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(meteorDiscGeo, mat);
    mesh.position.set(x, 0.08, z);
    mesh.scale.setScalar(radius);
    scene.add(mesh);
    surv.meteorZones.push({ x, z, radius, timer: 1.15, maxTimer: 1.15, mesh, mat });
  }

  /* -------------------------------------------------------------------------
     Supercharged 3D Weapon FX & Combat Helpers
     ------------------------------------------------------------------------- */
  function spawnVortexAt(x, z, tier, pm, life = 3.2) {
    const vg = new THREE.Group();
    const disc = new THREE.Mesh(new THREE.TorusGeometry(2.5 + tier * 0.34, 0.16, 10, 36), mats.goldHDR);
    disc.rotation.x = Math.PI / 2;
    vg.add(disc);
    vg.add(new THREE.Mesh(new THREE.SphereGeometry(0.76, 16, 12), mats.carbon));
    vg.position.set(x, 0.58, z);
    scene.add(vg);
    surv.vortices.push({ x, z, life, tick: 0, dmg: 1.6 * pm, boomDmg: 4.5 * pm, group: vg, disc });
    sfx.play("vortexDrop");
  }

  function spawnShockwaveNova(x, z, maxR, dmg, knock) {
    const eff = getEffectiveStats();
    const scaledR = maxR * eff.blastScale;
    for (let rIdx = 0; rIdx < 2; rIdx++) {
      const mat = new THREE.MeshBasicMaterial({ color: rIdx === 0 ? 0xe8c266 : 0x6ecfc2, transparent: true, opacity: 0.9 - rIdx * 0.2 });
      const mesh = new THREE.Mesh(novaGeo, mat);
      mesh.position.set(x, 0.38 + rIdx * 0.12, z);
      scene.add(mesh);
      surv.novas.push({ x, z, maxR: scaledR * (1 - rIdx * 0.22), life: 0.44 + rIdx * 0.08, maxLife: 0.44 + rIdx * 0.08, mesh, mat });
    }
    for (let i = surv.enemies.length - 1; i >= 0; i--) {
      const e = surv.enemies[i];
      if (!e) continue;
      const dx = e.x - x, dz = e.z - z;
      const d = Math.hypot(dx, dz) || 0.01;
      if (d < scaledR) {
        const push = e.kind === "boss" ? knock * 0.35 : knock;
        e.x = clamp(e.x + (dx / d) * push, -ARENA_HALF + 2, ARENA_HALF - 2);
        e.z = clamp(e.z + (dz / d) * push, -ARENA_HALF + 2, ARENA_HALF - 2);
        damageEnemy(e, i, dmg, true);
      }
    }
    addShake(0.18);
    sfx.play("novaPulse");
  }

  function spawnLightningArc(x1, z1, x2, z2, colorHex = 0x7ef5e8) {
    const mx1 = x1 + (x2 - x1) * 0.33 + (Math.random() - 0.5) * 1.1;
    const mz1 = z1 + (z2 - z1) * 0.33 + (Math.random() - 0.5) * 1.1;
    const mx2 = x1 + (x2 - x1) * 0.67 + (Math.random() - 0.5) * 1.1;
    const mz2 = z1 + (z2 - z1) * 0.67 + (Math.random() - 0.5) * 1.1;
    const pts = [
      new THREE.Vector3(x1, 0.95, z1),
      new THREE.Vector3(mx1, 1.38, mz1),
      new THREE.Vector3(mx2, 1.15, mz2),
      new THREE.Vector3(x2, 0.95, z2),
    ];
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: 1.0 });
    const line = new THREE.Line(geo, mat);
    scene.add(line);
    surv.arcs.push({ line, geo, mat, life: 0.24, maxLife: 0.24 });
  }

  function spawnBlastSphere(x, z, radius, dmg, withSound = true) {
    const eff = getEffectiveStats();
    const scaledR = radius * eff.blastScale;
    const mat = new THREE.MeshBasicMaterial({ color: 0xf29a58, transparent: true, opacity: 0.65, wireframe: true });
    const mesh = new THREE.Mesh(blastGeo, mat);
    mesh.position.set(x, 0.78, z);
    mesh.scale.setScalar(0.5);
    scene.add(mesh);
    surv.blasts.push({ mesh, mat, maxR: scaledR, life: 0.28, maxLife: 0.28 });
    fracture.burst(new THREE.Vector3(x, 0.9, z), 0xf0b858, 12, 8.2, 0.1, 15);
    for (let i = surv.enemies.length - 1; i >= 0; i--) {
      const e = surv.enemies[i];
      if (!e) continue;
      if (Math.hypot(e.x - x, e.z - z) < scaledR + e.radius) damageEnemy(e, i, dmg, false);
    }
    if (withSound) sfx.play("explosion");
  }

  function fireAttentionBeam(ang, tier, pm) {
    const angles = tier >= 3 ? [ang - 0.16, ang + 0.16] : [ang];
    for (const a of angles) {
      const bx = Math.cos(a), bz = Math.sin(a);
      const group = new THREE.Group();
      const coreMat = new THREE.MeshBasicMaterial({ color: 0xfff4c2, transparent: true, opacity: 0.98 });
      const haloMat = new THREE.MeshBasicMaterial({ color: 0xdfc074, transparent: true, opacity: 0.45 });
      const core = new THREE.Mesh(beamCoreGeo, coreMat);
      const halo = new THREE.Mesh(beamHaloGeo, haloMat);
      group.add(core, halo);
      group.position.set(surv.x + bx * 15, 0.92, surv.z + bz * 15);
      group.rotation.y = -a;
      const thick = 1.0 + tier * 0.26;
      group.scale.set(1, thick, thick);
      scene.add(group);
      surv.beams.push({ group, coreMat, haloMat, life: 0.32, maxLife: 0.32 });

      for (let j = surv.enemies.length - 1; j >= 0; j--) {
        const e = surv.enemies[j];
        if (!e) continue;
        const rx = e.x - surv.x, rz = e.z - surv.z;
        const along = rx * bx + rz * bz;
        const perp = Math.abs(-rx * bz + rz * bx);
        if (along > 0 && along < 30 && perp < e.radius + 1.45 + tier * 0.22) {
          e.x = clamp(e.x + bx * 1.4, -ARENA_HALF + 2, ARENA_HALF - 2);
          e.z = clamp(e.z + bz * 1.4, -ARENA_HALF + 2, ARENA_HALF - 2);
          damageEnemy(e, j, 4.8 * pm, true);
        }
      }
    }
    addShake(0.16);
    sfx.play("shootLaser");
  }

  function spawnLootCrate(x, z) {
    if (surv.crates.length >= 6) return;
    const cm = buildTreasureChest(mats);
    cm.position.set(x, 0.05, z);
    scene.add(cm);
    surv.crates.push({ x, z, mesh: cm });
  }

  function damageDataCache(ca, idx, dmg) {
    ca.hp -= dmg;
    fracture.burst(new THREE.Vector3(ca.x, 1.1, ca.z), 0xe8c266, 6, 5.5, 0.1, 14);
    if (ca.hp <= 0) {
      fracture.burst(new THREE.Vector3(ca.x, 1.1, ca.z), 0xf0c14b, 18, 7.6, 0.1, 14);
      const roll = Math.random();
      if (roll < 0.24) {
        // Vampire Survivors Map-Wide Vacuum Magnet!
        spawnSpecialDrop(ca.x, ca.z, "magnet");
        addFloatText(ca.x, 2.0, ca.z, "★ VACUUM MAGNET!", "#6ee2ff", 12);
      } else if (roll < 0.42) {
        // Vampire Survivors Freeze Clock!
        spawnSpecialDrop(ca.x, ca.z, "clock");
        addFloatText(ca.x, 2.0, ca.z, "❄ FREEZE CLOCK!", "#aef6ff", 12);
      } else if (roll < Math.min(0.84, 0.62 + surv.luck * 0.005)) {
        spawnLootCrate(ca.x, ca.z);
        addFloatText(ca.x, 2.0, ca.z, "★ TREASURE CHEST!", "#e8c266", 12);
      } else {
        const mm = new THREE.Mesh(medGeo, mats.greenHDR);
        mm.position.set(ca.x, 0.52, ca.z);
        scene.add(mm);
        surv.medkits.push({ x: ca.x, z: ca.z, mesh: mm });
        addFloatText(ca.x, 1.8, ca.z, "+6 HP ROAST", "#7be0a8", 11);
      }
      sfx.play("enemyShatter");
      scene.remove(ca.group);
      surv.caches.splice(idx, 1);
    }
  }

  function triggerResonanceHook(target) {
    if (!surv.resonanceNova || !target) return;
    surv.attackCounter += 1;
    if (surv.attackCounter >= 4) {
      surv.attackCounter = 0;
      spawnBlastSphere(target.x, target.z, 5.5, 5.5, true);
      addFloatText(target.x, 1.85, target.z, "RESONANCE!", "#ff9b6a", 12);
    }
  }

  function spawnGemDrop(x, z, val) {
    if (surv.drops.length > 130) {
      // Merge into oldest drop to keep FPS rock-solid 60 even in huge hordes!
      surv.drops[0].val += val;
      return;
    }
    const gMat = val >= 14 ? gemMats.ruby : val >= 8 ? gemMats.gold : val >= 4 ? gemMats.green : gemMats.blue;
    const xm = new THREE.Mesh(xpGeo, gMat);
    xm.position.set(x, 0.52, z);
    if (val >= 14) xm.scale.setScalar(1.3);
    else if (val >= 8) xm.scale.setScalar(1.12);
    scene.add(xm);
    surv.drops.push({ x, z, mesh: xm, val });
  }

  function damageEnemy(e, idx, rawDmg, allowCrit = true, knockX = 0, knockZ = 0) {
    if (!e || surv.enemies[idx] !== e) {
      idx = surv.enemies.indexOf(e);
      if (idx < 0) return false;
    }
    const eff = getEffectiveStats();
    let dmg = rawDmg * Math.max(0.35, 1 + eff.dmgPct / 100);
    const isElite = e.kind === "heavy" || e.kind === "charger" || e.kind === "boss";
    if (isElite && surv.bossDmgPct > 0) dmg *= 1 + surv.bossDmgPct / 100;

    let isCrit = false;
    if (allowCrit && Math.random() < eff.critPct / 100) {
      isCrit = true;
      dmg *= surv.critMult;
      fracture.burst(new THREE.Vector3(e.x, 0.95, e.z), 0xdfc074, 7, 6.5, 0.1, 14);
      addFloatText(e.x, 1.65, e.z, `${Math.round(dmg * 10)}!`, "#f0c14b", 13);
      sfx.play("hitCrit");
    } else if (Math.random() < 0.34) {
      addFloatText(e.x, 1.45, e.z, `${Math.round(dmg * 10)}`, "#d4deec", 10);
    }

    e.hitPunch = 0.14;
    if (surv.frostLevel > 0) e.chill = 2.8;
    if (knockX || knockZ) {
      const kMult = e.kind === "boss" ? 0.16 : e.kind === "heavy" || e.kind === "charger" ? 0.45 : 1.0;
      e.x = clamp(e.x + knockX * kMult, -ARENA_HALF + 2, ARENA_HALF - 2);
      e.z = clamp(e.z + knockZ * kMult, -ARENA_HALF + 2, ARENA_HALF - 2);
    }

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
          fracture.burst(wp, 0x9ab0cc, 20, 9.2, 0.12, 16);
          addShake(0.24);
          sfx.play("explosion");
        }
        e.platesBroken++;
      }
    }

    if (e.hp <= 0) {
      surv.kills += 1;
      surv.streak += 1;
      surv.streakTimer = 2.8;
      if (surv.streak === 25 || surv.streak === 50 || surv.streak === 100) {
        addFloatText(surv.x, 2.5, surv.z, `🔥 ${surv.streak}× STREAK!`, "#ffaa5c", 14);
      }

      const col = e.kind === "boss" ? 0xdfc074 : e.kind === "splitter" ? 0x6ecfc2 : isElite ? 0xe8a866 : 0xe67262;
      fracture.burst(new THREE.Vector3(e.x, 0.9, e.z), col, e.kind === "boss" ? 46 : 12, e.kind === "boss" ? 11.5 : 7.0, 0.1, 16);
      addShake(e.kind === "boss" ? 0.36 : isCrit ? 0.1 : 0.04);
      sfx.play(e.kind === "boss" ? "explosion" : "enemyShatter");

      // Wave-Scaled 4-Tier XP Gem & Credit Drops!
      const dropScale = waveDropMultiplier(surv.wave);
      const dropCfg =
        e.kind === "boss" ? { count: 10, base: 6.0 } :
        e.kind === "heavy" ? { count: 3, base: 3.6 } :
        e.kind === "charger" || e.kind === "splitter" ? { count: 2, base: 2.8 } :
        e.kind === "mini" ? { count: 1, base: 1.6 } :
        { count: 1, base: 2.5 };
      const orbVal = Math.max(2, Math.round(dropCfg.base * dropScale));

      for (let d = 0; d < dropCfg.count; d++) {
        const ox = (Math.random() - 0.5) * 1.4;
        const oz = (Math.random() - 0.5) * 1.4;
        spawnGemDrop(e.x + ox, e.z + oz, orbVal);
      }

      if (isElite && surv.eliteBounty > 0) {
        surv.credits += surv.eliteBounty;
        addFloatText(e.x, 1.9, e.z, `+◈ ${surv.eliteBounty} BOUNTY`, "#e8c266", 11);
      }

      if (isElite && surv.dashBlackHole && surv.dashCd > 0) {
        surv.dashCd = 0;
        addFloatText(surv.x, 1.9, surv.z, "DASH RESET!", "#6ecfc2", 11);
      }

      if (e.kind === "splitter" && surv.enemies.length < 75) {
        for (let m = 0; m < 3; m++) {
          const ang = (m / 3) * Math.PI * 2 + Math.random() * 0.5;
          materializeEnemy(e.x + Math.cos(ang) * 1.2, e.z + Math.sin(ang) * 1.2, "mini");
        }
      }

      // Treasure Chests, Vacuum Magnets & Medkits!
      const luckBonus = surv.luck * 0.004;
      if (e.kind === "boss" || (isElite && Math.random() < Math.min(0.65, 0.24 + luckBonus))) {
        spawnLootCrate(e.x, e.z);
        addFloatText(e.x, 2.1, e.z, "★ TREASURE CHEST!", "#e8c266", 12);
      } else if (Math.random() < 0.018 && surv.specialDrops.length < 4) {
        spawnSpecialDrop(e.x, e.z, Math.random() < 0.65 ? "magnet" : "clock");
      } else if (Math.random() < Math.min(0.42, (isElite ? 0.34 : 0.065) + luckBonus) && surv.medkits.length < 8) {
        const mm = new THREE.Mesh(medGeo, mats.greenHDR);
        mm.position.set(e.x, 0.52, e.z);
        scene.add(mm);
        surv.medkits.push({ x: e.x, z: e.z, mesh: mm });
      }

      if (surv.trait === "demon") {
        surv.demonKills += 1;
        if (surv.demonKills >= 12) {
          surv.demonKills = 0;
          surv.maxHp += 1;
          surv.hp = Math.min(surv.maxHp, surv.hp + 1);
          addFloatText(surv.x, 2.0, surv.z, "+1 MAX HP!", "#ff8874", 12);
        }
      }

      if (surv.bloodPact) {
        surv.bloodKills += 1;
        if (surv.bloodKills >= 5) {
          surv.bloodKills = 0;
          surv.hp = Math.min(surv.maxHp, surv.hp + 3);
          surv.dmgPct += 1;
          addFloatText(surv.x, 2.1, surv.z, "+3 HP · +1% DMG", "#ff8874", 12);
        }
      }

      if (surv.lifestealLevel > 0) {
        surv.lifestealKills += 1;
        const need = Math.max(4, 9 - surv.lifestealLevel * 2);
        if (surv.lifestealKills >= need) {
          surv.lifestealKills = 0;
          if (surv.hp < surv.maxHp) {
            surv.hp = Math.min(surv.maxHp, surv.hp + 2);
            addFloatText(surv.x, 1.8, surv.z, "+2 HP", "#7be0a8", 12);
          }
        }
      }

      const pts = Math.round((e.kind === "boss" ? 220 : isElite ? 42 : 16) * dropScale);
      surv.score += pts;
      if (surv.score >= 100) unlockPatch("first_run", "Perimeter Held");
      if (e.kind === "boss") unlockPatch("boss_clear", "Outlier Slayer");
      if (surv.score > survBest) {
        survBest = surv.score;
        localStorage.setItem(SURV_BEST_KEY, String(Math.floor(survBest)));
      }

      removeEnemyAimLine(e);
      scene.remove(e.model.root);
      const curIdx = surv.enemies.indexOf(e);
      if (curIdx >= 0) surv.enemies.splice(curIdx, 1);
      syncHud();
      return true;
    }
    return false;
  }

  function applyPlayerHit(rawDmg) {
    if (surv.invuln > 0 || surv.state !== "playing") return false;
    const eff = getEffectiveStats();
    if (Math.random() < eff.dodge / 100) {
      surv.invuln = 0.65;
      addFloatText(surv.x, 1.85, surv.z, "DODGE!", "#6ecfc2", 12);
      sfx.play("dodge");
      return false;
    }
    if (surv.shieldReady) {
      surv.shieldReady = false;
      surv.shieldCd = Math.max(4.5, 10 - surv.shieldLevel * 1.5);
      surv.invuln = 0.9;
      fracture.burst(new THREE.Vector3(surv.x, 0.9, surv.z), 0x6ecfc2, 18, 8.5, 0.1, 15);
      addFloatText(surv.x, 1.85, surv.z, "SHIELD BLOCK!", "#6ecfc2", 12);
      sfx.play("shieldBlock");
      return false;
    }
    const dmgTaken = Math.max(1, Math.round(rawDmg * (1 - eff.armor / 100)));
    surv.hp = Math.max(0, surv.hp - dmgTaken);
    surv.invuln = 1.2;
    addShake(0.3);
    fracture.burst(new THREE.Vector3(surv.x, 0.9, surv.z), 0xe68674, 14, 7.5, 0.1, 16);
    addFloatText(surv.x, 1.85, surv.z, `−${dmgTaken} HP`, "#e68674", 12);
    sfx.play("playerHit");

    if (surv.trait === "bull") {
      spawnShockwaveNova(surv.x, surv.z, 9.5, 5.4 + surv.maxHp * 0.14, 5.5);
      addFloatText(surv.x, 2.25, surv.z, "COUNTER NOVA!", "#e8c266", 13);
    }

    syncHud();
    if (surv.hp <= 0) {
      surv.state = "gameover";
      clearBrotatoRun();
      if (ui.overlayEl) {
        ui.overlayEl.classList.remove("is-hidden");
        ui.overlayEl.classList.add("is-picker-mode");
      }
      if (ui.chassisPickerEl) { ui.chassisPickerEl.hidden = false; renderChassisPicker(); }
      if (ui.weaponStarterPickerEl) { ui.weaponStarterPickerEl.hidden = false; renderWeaponStarterPicker(); }
      if (ui.continueBtn) ui.continueBtn.hidden = true;
      if (ui.overlayKicker) ui.overlayKicker.textContent = `RUN ENDED · WAVE ${surv.wave} / ${MAX_CAMPAIGN_WAVES} · ${surv.kills} KILLS`;
      if (ui.overlayTitle) ui.overlayTitle.textContent = `Score ${Math.floor(surv.score)}`;
      if (ui.overlayCopy) ui.overlayCopy.textContent = `Claim Map Shrines (N/E/S/W) and smash Braziers for Vacuum Magnets & Freeze Clocks! Best: ${Math.floor(survBest)}.`;
      if (ui.startBtn) ui.startBtn.textContent = "Start New Run";
      onUiStateChange?.();
      return true;
    }
    return false;
  }

  /* -------------------------------------------------------------------------
     Wave Clear -> Keystone -> Crates -> Level-Up -> Brotato Shop!
     ------------------------------------------------------------------------- */
  function startWaveClearSequence() {
    surv.state = "waveclear";
    surv.waveClearTimer = 1.2;

    for (const e of surv.enemies) {
      removeEnemyAimLine(e);
      fracture.burst(new THREE.Vector3(e.x, 0.9, e.z), 0xdfc074, 8, 5.2, 0.1, 14);
      scene.remove(e.model.root);
    }
    surv.enemies = [];
    for (const eb of surv.enemyBullets) scene.remove(eb.mesh);
    surv.enemyBullets = [];
    for (const mz of surv.meteorZones) { scene.remove(mz.mesh); mz.mat.dispose(); }
    surv.meteorZones = [];
    for (const tg of surv.telegraphs) { scene.remove(tg.group); tg.mat.dispose(); }
    surv.telegraphs = [];

    const eff = getEffectiveStats();
    const waveBonus = 20 + surv.wave * 8;
    const harvestPay = Math.round(eff.harvesting);
    const interestPay = surv.interestPct > 0 ? Math.round(surv.credits * (surv.interestPct / 100)) : 0;

    if (surv.harvesting > 0) surv.harvesting = Math.round(surv.harvesting * 1.06 + 1);
    surv.credits += waveBonus + harvestPay + interestPay;
    grantXp(harvestPay * (1 + eff.xpGainPct / 100));

    const parts = [`Wave +◈${waveBonus}`];
    if (harvestPay > 0) parts.push(`Harvest +◈${harvestPay}`);
    if (interestPay > 0) parts.push(`Interest(${surv.interestPct}%) +◈${interestPay}`);

    if (surv.trait === "engineer" && surv.wave % 3 === 0) {
      const res = tryEquipOrMergeWeapon(surv.weapons, "turret", 1, surv.maxSlots);
      if (res.ok) parts.push(res.merged ? "Free Turret MERGE!" : "Free Turret!");
      else { surv.credits += 30; parts.push("Eng Bonus +◈30"); }
    }

    surv.lastPayoutSummary = parts.join(" · ");
    const isMilestone = MILESTONE_WAVES.has(surv.wave) || (surv.wave >= 20 && surv.wave % 5 === 0);
    surv.bannerText = surv.wave === MAX_CAMPAIGN_WAVES
      ? `CAMPAIGN VICTORY · WAVE 20!`
      : isMilestone
        ? `MILESTONE WAVE ${surv.wave} · KEYSTONE READY!`
        : `WAVE ${surv.wave} CLEARED!`;
    surv.bannerSub = surv.lastPayoutSummary;
    surv.bannerTimer = 1.3;

    sfx.play("waveClear");
    if (interestPay > 0) setTimeout(() => sfx.play("interestPayout", Math.min(6, Math.ceil(interestPay / 8))), 260);
    syncHud();
  }

  function finishWaveClearToIntermission() {
    const eff = getEffectiveStats();
    const midasMult = surv.midasTimer > 0 ? 2 : 1;
    for (const d of surv.drops) {
      surv.credits += Math.round(d.val * (1 + surv.creditGainPct / 100) * midasMult);
      grantXp(d.val * (1 + eff.xpGainPct / 100));
      scene.remove(d.mesh);
    }
    surv.drops = [];
    for (const sp of surv.specialDrops) scene.remove(sp.mesh);
    surv.specialDrops = [];
    for (const cr of surv.crates) {
      surv.pendingCrates += 1;
      scene.remove(cr.mesh);
    }
    surv.crates = [];
    for (const m of surv.medkits) scene.remove(m.mesh);
    surv.medkits = [];
    for (const ca of surv.caches) scene.remove(ca.group);
    surv.caches = [];

    if ((MILESTONE_WAVES.has(surv.wave) || (surv.wave >= 20 && surv.wave % 5 === 0)) && rollKeystoneChoices(surv.keystonesOwned, 1).length) {
      surv.pendingKeystones += 1;
    }

    surv.hp = surv.maxHp;
    surv.shopRerolls = 0;
    surv.shopOffers = rollShopOffers(surv.wave + 1, surv.shopOffers, surv.luck, surv.discountPct, surv.weapons, surv.keystonesOwned);

    advanceIntermissionPhase();
  }

  function advanceIntermissionPhase() {
    if (surv.pendingKeystones > 0) {
      const choices = rollKeystoneChoices(surv.keystonesOwned, 3);
      if (choices.length) {
        surv.state = "keystone";
        surv.keystoneChoices = choices;
      } else {
        surv.pendingKeystones = 0;
        return advanceIntermissionPhase();
      }
    } else if (surv.pendingCrates > 0) {
      surv.state = "crate";
      surv.activeCrateItem = rollCrateItem(surv.wave + 1, surv.luck);
    } else if (surv.pendingLevelUps > 0) {
      surv.state = "levelup";
      surv.levelChoices = rollLevelUpStats(4);
    } else {
      surv.state = "shop";
    }
    persistRun();
    renderIntermissionModal();
    if (ui.upgradeModal) ui.upgradeModal.hidden = false;
    syncHud();
    onUiStateChange?.();
  }

  function grantXp(amount) {
    surv.xp += amount;
    while (surv.xp >= surv.xpNext) {
      surv.xp -= surv.xpNext;
      surv.level += 1;
      surv.pendingLevelUps += 1;
      surv.xpNext = xpNeededForLevel(surv.level);
      addFloatText(surv.x, 2.2, surv.z, `★ LEVEL ${surv.level}!`, "#e8c266", 14);
      sfx.play("levelUp");
    }
  }

  /* -------------------------------------------------------------------------
     Brotato 2-Pane Intermission Modal (Hero Portrait, SVG Icons, Keystones, Shop)
     ------------------------------------------------------------------------- */
  function renderSidePanel() {
    const eff = getEffectiveStats();
    if (ui.heroBadgeEl) {
      const ch = STARTER_CHASSIS.find((c) => c.id === surv.chassisId) || STARTER_CHASSIS[0];
      const nextHeroKey = `${ch.id}_${surv.level}`;
      if (nextHeroKey !== lastSideHeroKey) {
        lastSideHeroKey = nextHeroKey;
        const portrait = HERO_PORTRAITS[ch.id] || HERO_PORTRAITS.balanced;
        ui.heroBadgeEl.innerHTML =
          `<img class="hero-side-avatar" src="${portrait}" alt="${ch.name}" width="38" height="38" decoding="async" />` +
          `<div class="hero-side-meta"><strong>${ch.name}</strong><span>${ch.tag} · LV ${surv.level}</span></div>`;
      }
    }
    if (ui.wepCountEl) ui.wepCountEl.textContent = String(surv.weapons.length);
    if (ui.wepMaxEl) ui.wepMaxEl.textContent = String(surv.maxSlots);

    if (ui.wepSlotsEl) {
      const counts = {};
      for (const w of surv.weapons) {
        if (w.tier < 4) {
          const k = `${w.id}_${w.tier}`;
          counts[k] = (counts[k] || 0) + 1;
        }
      }
      const html = [];
      for (let i = 0; i < surv.maxSlots; i++) {
        const w = surv.weapons[i];
        if (!w) {
          html.push(`<div class="wep-slot is-empty">Empty Slot</div>`);
          continue;
        }
        const meta = WEAPONS_CATALOG.find((x) => x.id === w.id);
        const tm = TIER_META[w.tier] || TIER_META[1];
        const canMerge = w.tier < 4 && counts[`${w.id}_${w.tier}`] >= 2;
        const sellVal = getWeaponSellValue(w.id, w.tier, surv.recyclePct);
        const canSell = surv.weapons.length > 1 && surv.state === "shop";
        html.push(
          `<div class="wep-slot ${canMerge ? "can-merge" : ""}" style="border-left:2px solid ${tm.color}">` +
            `<div class="wep-slot-head">${renderWeaponIcon(w.id, meta?.wClass || "BALLISTIC", 19)}<span>${meta?.name || w.id}</span></div>` +
            `<div class="wep-slot-foot">` +
              `<em style="color:${tm.color}">${tm.label}</em>` +
              (canMerge ? `<button type="button" class="slot-act-btn is-merge" data-merge-slot="${i}">Merge ↑</button>` : "") +
              (canSell ? `<button type="button" class="slot-act-btn is-sell" data-sell-slot="${i}">+◈${sellVal}</button>` : "") +
            `</div>` +
          `</div>`
        );
      }
      ui.wepSlotsEl.innerHTML = html.join("");
      ui.wepSlotsEl.querySelectorAll("[data-merge-slot]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const idx = Number(btn.dataset.mergeSlot);
          const w = surv.weapons[idx];
          if (!w || w.tier >= 4) return;
          const otherIdx = surv.weapons.findIndex((o, j) => j !== idx && o.id === w.id && o.tier === w.tier);
          if (otherIdx < 0) return;
          w.tier += 1;
          surv.weapons.splice(otherIdx, 1);
          sfx.play("shopMerge");
          persistRun();
          renderIntermissionModal();
        });
      });
      ui.wepSlotsEl.querySelectorAll("[data-sell-slot]").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (surv.weapons.length <= 1 || surv.state !== "shop") return;
          const idx = Number(btn.dataset.sellSlot);
          const w = surv.weapons[idx];
          if (!w) return;
          const val = getWeaponSellValue(w.id, w.tier, surv.recyclePct);
          surv.weapons.splice(idx, 1);
          surv.credits += val;
          sfx.play("shopSell");
          persistRun();
          renderIntermissionModal();
          syncHud();
        });
      });
    }

    if (ui.setBonusesEl) {
      const badges = [];
      for (const b of eff.setB.activeBadges) {
        const multTag = surv.setMastery ? " ×2" : "";
        badges.push(
          `<span class="set-badge" style="border-color:${b.color};color:${b.color}" title="${b.label}">` +
            `${b.name} (${b.count})${multTag}` +
          `</span>`
        );
      }
      for (const kid of Object.keys(surv.keystonesOwned)) {
        const ks = KEYSTONE_TALENTS.find((k) => k.id === kid);
        if (ks) badges.push(`<span class="set-badge is-keystone" title="${ks.pros.join(" · ")}">★ ${ks.name}</span>`);
      }
      ui.setBonusesEl.innerHTML = badges.length
        ? badges.join("")
        : `<span class="set-empty">Hold 2+ weapons of same class for Set Bonuses</span>`;
    }

    if (ui.buildStatsEl) {
      const ch = STARTER_CHASSIS.find((c) => c.id === surv.chassisId);
      const rows = [
        ["Hero", ch ? ch.name.split(" ")[0] : surv.chassisId],
        ["Max HP", `${surv.maxHp}`],
        ["Armor", `${eff.armor}%`],
        ["Dodge", `${eff.dodge}%`],
        ["Regen", `${eff.regen.toFixed(1)}/s`],
        ["Damage", `${eff.dmgPct >= 0 ? "+" : ""}${eff.dmgPct}%`],
        ["Atk Spd", `${eff.aspdPct >= 0 ? "+" : ""}${eff.aspdPct}%`],
        ["Crit", `${eff.critPct}%`],
        ["Speed", `${eff.movePct >= 0 ? "+" : ""}${eff.movePct}%`],
        ["Harvest", `${eff.harvesting}`],
        ["Interest", `${surv.interestPct}%`],
        ["XP Gain", `+${eff.xpGainPct}%`],
        ["Luck", `${surv.luck}`],
        ["Drop×", `${waveDropMultiplier(surv.wave).toFixed(1)}×`],
      ];
      ui.buildStatsEl.innerHTML = rows.map(([k, v]) => `<span>${k} <strong>${v}</strong></span>`).join("");
    }
  }

  function renderIntermissionModal() {
    renderSidePanel();
    if (ui.shopWalletEl) {
      const payNote = surv.lastPayoutSummary ? ` · ${surv.lastPayoutSummary}` : "";
      ui.shopWalletEl.textContent = `◈ ${Math.floor(surv.credits)} Credits${payNote}`;
    }

    if (surv.state === "keystone") {
      if (ui.upgradeKickerEl) ui.upgradeKickerEl.textContent = `★ MILESTONE WAVE ${surv.wave} · PICK 1 ULTRA-STRONG KEYSTONE TALENT (OR SKIP)`;
      if (ui.rerollBtn) ui.rerollBtn.hidden = true;
      if (ui.nextWaveBtn) ui.nextWaveBtn.hidden = true;
      if (ui.upgradeCardsEl) {
        ui.upgradeCardsEl.innerHTML =
          surv.keystoneChoices
            .map(
              (ks, idx) =>
                `<div class="upgrade-card rarity-keystone">` +
                  `<div class="upg-top"><span class="upg-key">[${idx + 1}] ${ks.tag}</span><span class="upg-tier" style="color:#ff9b7a">KEYSTONE</span></div>` +
                  `<div class="upg-title-row"><div class="upg-icon-box is-keystone">${renderKeystoneIcon(ks.id, 28)}</div><strong>${ks.name}</strong></div>` +
                  `<div class="upg-lines">` +
                    ks.pros.map((p) => `<span class="upg-pro">${p.startsWith("+") ? p : `+ ${p}`}</span>`).join("") +
                    ks.cons.map((c) => `<span class="upg-con">${c.startsWith("−") || c.startsWith("-") ? c : `− ${c}`}</span>`).join("") +
                  `</div>` +
                  `<div class="upg-foot"><button type="button" class="upg-buy-btn is-keystone-btn" data-ks-idx="${idx}">[${idx + 1}] Bind Keystone</button></div>` +
                `</div>`
            )
            .join("") +
          `<div class="upgrade-card rarity-common" style="justify-content:center">` +
            `<div class="upg-top"><span class="upg-key">[0] NO TRADE-OFF</span><span class="upg-tier">SAFE</span></div>` +
            `<div class="upg-title-row"><div class="upg-icon-box">${renderItemIcon("piggybank", "finance", "#dfc074", 26)}</div><strong>Decline Keystone</strong></div>` +
            `<small>Skip risky trade-offs and receive +◈ 35 Credits instead.</small>` +
            `<div class="upg-foot"><button type="button" class="upg-lock-btn" id="ks-skip-btn">[0] Take +◈ 35</button></div>` +
          `</div>`;
        ui.upgradeCardsEl.querySelectorAll("[data-ks-idx]").forEach((btn) => {
          btn.addEventListener("click", () => pickKeystone(Number(btn.dataset.ksIdx)));
        });
        document.getElementById("ks-skip-btn")?.addEventListener("click", () => pickKeystone(-1));
      }
      return;
    }

    if (surv.state === "crate" && surv.activeCrateItem) {
      const it = surv.activeCrateItem;
      const tm = TIER_META[it.tier] || TIER_META[1];
      const recVal = Math.round(it.price * 0.65 * (1 + surv.recyclePct / 100));
      if (ui.upgradeKickerEl) ui.upgradeKickerEl.textContent = `TREASURE CHEST (${surv.pendingCrates} LEFT) · TAKE FREE ITEM OR RECYCLE`;
      if (ui.rerollBtn) ui.rerollBtn.hidden = true;
      if (ui.nextWaveBtn) ui.nextWaveBtn.hidden = true;
      if (ui.upgradeCardsEl) {
        ui.upgradeCardsEl.innerHTML =
          `<div class="upgrade-card rarity-${tm.name}" style="grid-column: 1 / -1">` +
            `<div class="upg-top"><span class="upg-key">★ TREASURE CHEST · ${it.tag}</span><span class="upg-tier" style="color:${tm.color}">${tm.label}</span></div>` +
            `<div class="upg-title-row"><div class="upg-icon-box" style="border-color:${tm.color}">${renderItemIcon(it.id, it.tag, tm.color, 30)}</div><strong>${it.name}</strong></div>` +
            `<div class="upg-lines">` +
              (it.pros || []).map((p) => `<span class="upg-pro">${p}</span>`).join("") +
              (it.cons || []).map((c) => `<span class="upg-con">${c}</span>`).join("") +
            `</div>` +
            `<div class="upg-foot">` +
              `<button type="button" class="upg-buy-btn" id="crate-take-btn">[1] Take Free Item</button>` +
              `<button type="button" class="upg-lock-btn is-locked" id="crate-recycle-btn">[2] Recycle (+◈ ${recVal})</button>` +
            `</div>` +
          `</div>`;
        document.getElementById("crate-take-btn")?.addEventListener("click", () => resolveCrate(true));
        document.getElementById("crate-recycle-btn")?.addEventListener("click", () => resolveCrate(false));
      }
      return;
    }

    if (surv.state === "levelup") {
      if (ui.upgradeKickerEl) ui.upgradeKickerEl.textContent = `LEVEL ${surv.level} UPGRADE (${surv.pendingLevelUps} LEFT) · PICK 1 FREE STAT (KEYS 1–4)`;
      if (ui.rerollBtn) ui.rerollBtn.hidden = true;
      if (ui.nextWaveBtn) ui.nextWaveBtn.hidden = true;
      if (ui.upgradeCardsEl) {
        ui.upgradeCardsEl.innerHTML = surv.levelChoices
          .map((c, idx) => {
            const tm = TIER_META[c.tier] || TIER_META[1];
            return (
              `<button type="button" class="upgrade-card rarity-${tm.name}" data-lvl-idx="${idx}">` +
                `<div class="upg-top"><span class="upg-key">[${idx + 1}] ${c.tag}</span><span class="upg-tier" style="color:${tm.color}">FREE STAT</span></div>` +
                `<div class="upg-title-row"><div class="upg-icon-box" style="border-color:${tm.color}">${renderItemIcon(c.id, c.tag, tm.color, 26)}</div><strong>${c.name}</strong></div>` +
                `<small>${c.desc}</small>` +
              `</button>`
            );
          })
          .join("");
        ui.upgradeCardsEl.querySelectorAll("[data-lvl-idx]").forEach((btn) => {
          btn.addEventListener("click", () => pickLevelStat(Number(btn.dataset.lvlIdx)));
        });
      }
      return;
    }

    if (ui.upgradeKickerEl) ui.upgradeKickerEl.textContent = `WAVE ${surv.wave} / ${MAX_CAMPAIGN_WAVES} CLEARED · BROTATO SHOP · AUTO-SAVED ✓`;
    const rawReroll = Math.round((6 + surv.shopRerolls * 4 + surv.wave * 2) * (1 + surv.rerollPenalty));
    const rerollCost = applyDiscount(rawReroll, surv.discountPct);
    if (ui.rerollBtn) {
      ui.rerollBtn.hidden = false;
      ui.rerollBtn.textContent = `Reroll [R] (◈ ${rerollCost})`;
      ui.rerollBtn.disabled = surv.credits < rerollCost;
    }
    if (ui.nextWaveBtn) {
      ui.nextWaveBtn.hidden = false;
      ui.nextWaveBtn.textContent = surv.wave >= MAX_CAMPAIGN_WAVES ? `Endless · Wave ${surv.wave + 1} →` : `Go · Wave ${surv.wave + 1} →`;
    }

    if (ui.upgradeCardsEl) {
      ui.upgradeCardsEl.innerHTML = surv.shopOffers
        .map((offer, idx) => {
          const tm = TIER_META[offer.tier] || TIER_META[1];
          const isWeapon = offer.kind === "weapon";
          const isKeystone = offer.kind === "keystone";
          const canSlot = !isWeapon || canAffordOrMergeWeapon(surv.weapons, offer.id, offer.tier, surv.maxSlots);
          const canBuy = !offer.bought && surv.credits >= offer.price && canSlot;
          const willMerge = isWeapon && surv.weapons.length >= surv.maxSlots && canSlot;
          const rarityClass = isKeystone ? "rarity-keystone" : `rarity-${tm.name}`;
          const bodyHtml = isWeapon
            ? `<small>${offer.desc}</small>`
            : `<div class="upg-lines">` +
                (offer.pros || []).map((p) => `<span class="upg-pro">${p}</span>`).join("") +
                (offer.cons || []).map((c) => `<span class="upg-con">${c}</span>`).join("") +
              `</div>`;
          const iconHtml = isWeapon
            ? renderWeaponIcon(offer.id, offer.wClass || "BALLISTIC", 28)
            : isKeystone
              ? renderKeystoneIcon(offer.id, 28)
              : renderItemIcon(offer.id, offer.tag, tm.color, 28);
          return (
            `<div class="upgrade-card ${rarityClass} ${offer.bought ? "is-bought" : ""} ${offer.locked ? "is-locked" : ""}">` +
              `<div class="upg-top">` +
                `<span class="upg-key">[${idx + 1}] ${isWeapon ? "WEAPON · " : isKeystone ? "★ " : ""}${offer.tag}</span>` +
                `<span class="upg-tier" style="color:${isKeystone ? "#ff9b7a" : tm.color}">${isKeystone ? "KEYSTONE" : tm.label}</span>` +
              `</div>` +
              `<div class="upg-title-row"><div class="upg-icon-box ${isKeystone ? "is-keystone" : ""}" style="border-color:${isKeystone ? "#ff8e72" : tm.color}">${iconHtml}</div><strong>${offer.name}</strong></div>` +
              bodyHtml +
              `<div class="upg-foot">` +
                `<button type="button" class="upg-buy-btn ${isKeystone ? "is-keystone-btn" : ""}" data-shop-buy="${idx}" ${canBuy ? "" : "disabled"}>` +
                  `${offer.bought ? "SOLD" : !canSlot ? `SLOTS FULL (${surv.maxSlots})` : willMerge ? `MERGE ◈ ${offer.price}` : `BUY ◈ ${offer.price}`}` +
                `</button>` +
                `<button type="button" class="upg-lock-btn ${offer.locked ? "is-locked" : ""}" data-shop-lock="${idx}" ${offer.bought ? "disabled" : ""}>` +
                  `${offer.locked ? "🔒 Locked" : "Lock"}` +
                `</button>` +
              `</div>` +
            `</div>`
          );
        })
        .join("");
      ui.upgradeCardsEl.querySelectorAll("[data-shop-buy]").forEach((btn) => {
        btn.addEventListener("click", () => buyShopSlot(Number(btn.dataset.shopBuy)));
      });
      ui.upgradeCardsEl.querySelectorAll("[data-shop-lock]").forEach((btn) => {
        btn.addEventListener("click", () => toggleLockSlot(Number(btn.dataset.shopLock)));
      });
    }
  }

  function pickKeystone(idx) {
    if (surv.state !== "keystone") return;
    if (idx < 0) {
      surv.credits += 35;
      sfx.play("shopSell");
    } else {
      const ks = surv.keystoneChoices[idx];
      if (!ks) return;
      ks.apply(surv);
      surv.keystonesOwned[ks.id] = true;
      sfx.play("keystonePick");
    }
    surv.pendingKeystones = Math.max(0, surv.pendingKeystones - 1);
    surv.keystoneChoices = [];
    advanceIntermissionPhase();
  }

  function resolveCrate(take) {
    if (surv.state !== "crate" || !surv.activeCrateItem) return;
    const it = surv.activeCrateItem;
    if (take) {
      const ref = SHOP_ITEMS.find((x) => x.id === it.id);
      if (ref) { ref.apply(surv); surv.itemsOwned[ref.id] = (surv.itemsOwned[ref.id] || 0) + 1; }
      sfx.play("shopBuy");
    } else {
      const recVal = Math.round(it.price * 0.65 * (1 + surv.recyclePct / 100));
      surv.credits += recVal;
      sfx.play("shopSell");
    }
    surv.pendingCrates = Math.max(0, surv.pendingCrates - 1);
    surv.activeCrateItem = null;
    advanceIntermissionPhase();
  }

  function pickLevelStat(idx) {
    if (surv.state !== "levelup" || !surv.levelChoices[idx]) return;
    surv.levelChoices[idx].apply(surv);
    surv.pendingLevelUps = Math.max(0, surv.pendingLevelUps - 1);
    sfx.play("shopBuy");
    advanceIntermissionPhase();
  }

  function buyShopSlot(idx) {
    if (surv.state !== "shop") return;
    const offer = surv.shopOffers[idx];
    if (!offer || offer.bought || surv.credits < offer.price) return;
    if (offer.kind === "weapon") {
      const res = tryEquipOrMergeWeapon(surv.weapons, offer.id, offer.tier, surv.maxSlots);
      if (!res.ok) return;
      sfx.play(res.merged ? "shopMerge" : "shopBuy");
    } else if (offer.kind === "keystone") {
      const ks = KEYSTONE_TALENTS.find((k) => k.id === offer.id);
      if (ks) { ks.apply(surv); surv.keystonesOwned[ks.id] = true; }
      sfx.play("keystonePick");
    } else {
      const item = SHOP_ITEMS.find((x) => x.id === offer.id);
      if (item) { item.apply(surv); surv.itemsOwned[item.id] = (surv.itemsOwned[item.id] || 0) + 1; }
      sfx.play("shopBuy");
    }
    surv.credits -= offer.price;
    offer.bought = true;
    offer.locked = false;
    persistRun();
    renderIntermissionModal();
    syncHud();
  }

  function toggleLockSlot(idx) {
    if (surv.state !== "shop") return;
    const offer = surv.shopOffers[idx];
    if (!offer || offer.bought) return;
    offer.locked = !offer.locked;
    persistRun();
    // In-place surgical DOM toggle (zero innerHTML rebuild or image decode on Lock click!)
    const lockBtn = ui.upgradeCardsEl?.querySelector(`[data-shop-lock="${idx}"]`);
    const card = lockBtn?.closest(".upgrade-card");
    if (lockBtn && card) {
      card.classList.toggle("is-locked", offer.locked);
      lockBtn.classList.toggle("is-locked", offer.locked);
      lockBtn.textContent = offer.locked ? "🔒 Locked" : "Lock";
    } else {
      renderIntermissionModal();
    }
    sfx.play("shopLock", offer.locked ? 1 : 0);
  }

  function rerollShop() {
    if (surv.state !== "shop") return;
    const rawReroll = Math.round((6 + surv.shopRerolls * 4 + surv.wave * 2) * (1 + surv.rerollPenalty));
    const cost = applyDiscount(rawReroll, surv.discountPct);
    if (surv.credits < cost) return;
    surv.credits -= cost;
    surv.shopRerolls += 1;
    surv.shopOffers = rollShopOffers(surv.wave + 1, surv.shopOffers, surv.luck, surv.discountPct, surv.weapons, surv.keystonesOwned);
    persistRun();
    renderIntermissionModal();
    syncHud();
    sfx.play("shopReroll");
  }

  function startNextWave() {
    if (surv.state !== "shop") return;
    surv.wave += 1;
    beginWavePlay();
  }

  function pickEnemyKindForWave(allowSpecial = true) {
    if (!allowSpecial) return "spike";
    const r = Math.random();
    if (surv.wave >= 4 && r < 0.16) return "splitter";
    if (surv.wave >= 3 && r < 0.32) return "charger";
    if (surv.wave >= 2 && r < 0.48) return "sniper";
    if (surv.wave >= 2 && r < 0.65) return "heavy";
    return "spike";
  }

  function beginWavePlay() {
    clearArenaEntities();
    resetShrinesForWave();
    rebuildWeaponPods();
    surv.state = "playing";
    surv.waveDuration = Math.min(55, 24 + surv.wave * 3);
    surv.waveTimeLeft = surv.waveDuration;
    const dropScale = waveDropMultiplier(surv.wave).toFixed(1);
    surv.bannerText = `WAVE ${surv.wave} / ${MAX_CAMPAIGN_WAVES}`;
    surv.bannerSub = `96m Gothic Foundry · Claim N/E/S/W Shrines · Drops ${dropScale}×`;
    surv.bannerTimer = 1.5;
    surv.hp = surv.maxHp;
    surv.invuln = 0.9;
    surv.x = 0;
    surv.z = 0;
    surv.vx = 0;
    surv.vz = 0;
    surv.dashCd = 0;
    surv.dashTimer = 0;
    surv.frenzyTimer = 0;
    surv.midasTimer = 0;
    surv.globalFreezeTimer = 0;
    surv.vacuumTimer = 0;
    surv.hordeEventCd = 9.0;
    surv.flockEventCd = 4.5;
    surv.shieldReady = surv.shieldLevel > 0;
    surv.shieldCd = 0;
    surv.bossSpawnedThisWave = false;
    surv.spawnCd = 0.35;
    surv.weaponCds = surv.weapons.map(() => 0.15);

    rebuildTurretsForWave();
    spawnDataCaches(10 + surv.extraCaches * 2);

    // Immediately populate rich Vampire Survivors initial vanguard around player!
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const dist = 14 + (i % 2) * 3.5;
      materializeEnemy(Math.cos(a) * dist, Math.sin(a) * dist, i % 4 === 0 && surv.wave >= 2 ? "heavy" : "spike");
    }
    for (let i = 0; i < 4; i++) queueTelegraphedSpawn(pickEnemyKindForWave(true));

    if (ui.upgradeModal) ui.upgradeModal.hidden = true;
    if (ui.overlayEl) { ui.overlayEl.classList.add("is-hidden"); ui.overlayEl.classList.remove("is-picker-mode"); }
    if (ui.chassisPickerEl) ui.chassisPickerEl.hidden = true;
    if (ui.weaponStarterPickerEl) ui.weaponStarterPickerEl.hidden = true;
    if (ui.continueBtn) ui.continueBtn.hidden = true;
    persistRun();
    syncHud();
    sfx.play("waveStart");
    onUiStateChange?.();
  }

  /* -------------------------------------------------------------------------
     2-Step Brotato Launch Picker (10 Heroes w/ Portraits × 11 Weapons)
     Built ONCE with event delegation; clicks toggle .is-selected in <0.1 ms!
     ------------------------------------------------------------------------- */
  function syncChassisSelection() {
    if (!ui.chassisPickerEl) return;
    ui.chassisPickerEl.querySelectorAll("[data-chassis]").forEach((btn) => {
      btn.classList.toggle("is-selected", btn.dataset.chassis === selectedChassisId);
    });
  }

  function syncWeaponStarterSelection() {
    if (!ui.weaponStarterPickerEl) return;
    ui.weaponStarterPickerEl.querySelectorAll("[data-starter-wep]").forEach((btn) => {
      btn.classList.toggle("is-selected", btn.dataset.starterWep === selectedWeaponId);
    });
  }

  function renderChassisPicker() {
    if (!ui.chassisPickerEl) return;
    if (chassisPickerBuilt) {
      syncChassisSelection();
      return;
    }
    chassisPickerBuilt = true;
    ui.chassisPickerEl.innerHTML = STARTER_CHASSIS.map((c) => {
      const proLine = c.pros[0] || "";
      const conLine = c.cons[0] ? `<em class="ch-con">${c.cons[0]}</em>` : "";
      const portrait = HERO_PORTRAITS[c.id] || HERO_PORTRAITS.balanced;
      return (
        `<button type="button" class="chassis-card ${c.id === selectedChassisId ? "is-selected" : ""}" data-chassis="${c.id}">` +
          `<img class="chassis-avatar" src="${portrait}" alt="${c.name}" width="44" height="44" loading="lazy" decoding="async" />` +
          `<div class="chassis-info">` +
            `<span>${c.tag}</span>` +
            `<strong>${c.name}</strong>` +
            `<small class="ch-pro">${proLine}</small>` +
            conLine +
          `</div>` +
        `</button>`
      );
    }).join("");
    ui.chassisPickerEl.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-chassis]");
      if (!btn) return;
      selectedChassisId = btn.dataset.chassis || "balanced";
      const ch = STARTER_CHASSIS.find((x) => x.id === selectedChassisId);
      if (ch?.defaultWeapon) selectedWeaponId = ch.defaultWeapon;
      syncChassisSelection();
      syncWeaponStarterSelection();
      sfx.play("shopLock", 1);
    });
  }

  function renderWeaponStarterPicker() {
    if (!ui.weaponStarterPickerEl) return;
    if (weaponStarterBuilt) {
      syncWeaponStarterSelection();
      return;
    }
    weaponStarterBuilt = true;
    const pills = WEAPONS_CATALOG.map((w) => {
      return (
        `<button type="button" class="starter-wep-pill ${w.id === selectedWeaponId ? "is-selected" : ""}" data-starter-wep="${w.id}" title="${w.desc}">` +
          renderWeaponIcon(w.id, w.wClass, 17) +
          `<span>${w.name}</span>` +
          `<em>${w.wClass}</em>` +
        `</button>`
      );
    }).join("");
    ui.weaponStarterPickerEl.innerHTML =
      `<div class="starter-wep-label">STARTING WEAPON (11 WEAPONS · 4 SET CLASSES · 110 COMBOS)</div>` +
      `<div class="starter-wep-row">${pills}</div>`;
    ui.weaponStarterPickerEl.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-starter-wep]");
      if (!btn) return;
      selectedWeaponId = btn.dataset.starterWep || "railgun";
      syncWeaponStarterSelection();
      sfx.play("shopLock", 1);
    });
  }

  function applyNewChassis(chassisId, starterWeaponId = null) {
    const ch = STARTER_CHASSIS.find((c) => c.id === chassisId) || STARTER_CHASSIS[0];
    const startWep = starterWeaponId || ch.defaultWeapon || "railgun";
    surv.chassisId = ch.id;
    surv.trait = ch.trait;
    surv.maxSlots = ch.maxSlots || 6;
    surv.wave = 1;
    surv.level = 1;
    surv.xp = 0;
    surv.xpNext = xpNeededForLevel(1);
    surv.pendingKeystones = 0;
    surv.pendingLevelUps = 0;
    surv.pendingCrates = 0;
    surv.activeCrateItem = null;
    surv.keystoneChoices = [];
    surv.keystonesOwned = {};
    surv.credits = 0;
    surv.score = 0;
    surv.kills = 0;
    surv.streak = 0;
    surv.streakTimer = 0;
    surv.lastPayoutSummary = "";
    surv.maxHp = ch.stats.maxHp;
    surv.hp = ch.stats.maxHp;
    surv.armor = ch.stats.armor;
    surv.dodge = ch.stats.dodge;
    surv.regen = ch.stats.regen;
    surv.dmgPct = ch.stats.dmgPct;
    surv.aspdPct = ch.stats.aspdPct;
    surv.critPct = ch.stats.critPct;
    surv.critMult = ch.trait === "prodigy" ? 2.45 : 1.85;
    surv.movePct = ch.stats.movePct;
    surv.harvesting = ch.stats.harvesting;
    surv.interestPct = ch.stats.interestPct;
    surv.xpGainPct = ch.stats.xpGainPct;
    surv.luck = ch.stats.luck;
    surv.discountPct = 0;
    surv.recyclePct = 0;
    surv.extraCaches = 0;
    surv.bossDmgPct = 0;
    surv.eliteBounty = 0;
    surv.boltSpeed = 32;
    surv.boltScale = 1.0;
    surv.bonusParallel = 0;
    surv.pierce = 0;
    surv.bounces = 0;
    surv.blastLevel = 0;
    surv.frostLevel = 0;
    surv.shieldLevel = 0;
    surv.shieldReady = false;
    surv.shieldCd = 0;
    surv.lifestealLevel = ch.trait === "demon" ? 1 : 0;
    surv.lifestealKills = 0;
    surv.magnet = 6.4;
    surv.dashCdMax = ch.trait === "speedster" ? 0.9 : 1.85;
    surv.bloodPact = false;
    surv.bloodKills = 0;
    surv.demonKills = 0;
    surv.resonanceNova = false;
    surv.attackCounter = 0;
    surv.dashBlackHole = false;
    surv.setMastery = false;
    surv.enemySpeedMult = 1.0;
    surv.enemyHpMult = 1.0;
    surv.spawnDensityMult = ch.trait === "loud" ? 1.45 : 1.0;
    surv.creditGainPct = 0;
    surv.rerollPenalty = 0;

    if (ch.trait === "onearmed") {
      surv.weapons = [{ id: startWep, tier: 2 }];
    } else if (ch.trait === "engineer") {
      surv.weapons = [{ id: startWep, tier: 1 }, { id: "orbit", tier: 1 }];
      if (startWep !== "turret") surv.weapons.push({ id: "turret", tier: 1 });
    } else {
      surv.weapons = [{ id: startWep, tier: 1 }, { id: startWep, tier: 1 }];
    }
    surv.itemsOwned = {};
    surv.shopOffers = [];
    surv.shopRerolls = 0;
    rebuildWeaponPods();
  }

  function resumeSavedRun() {
    const saved = loadBrotatoRun();
    if (!saved) { reset(true); return; }
    applyNewChassis(saved.chassisId);
    Object.assign(surv, {
      trait: saved.trait || surv.trait,
      maxSlots: saved.maxSlots || surv.maxSlots,
      wave: saved.wave,
      level: saved.level,
      xp: saved.xp || 0,
      xpNext: saved.xpNext || xpNeededForLevel(saved.level || 1),
      pendingKeystones: saved.pendingKeystones || 0,
      pendingLevelUps: saved.pendingLevelUps || 0,
      pendingCrates: saved.pendingCrates || 0,
      keystonesOwned: { ...(saved.keystonesOwned || {}) },
      credits: saved.credits || 0,
      score: saved.score || 0,
      maxHp: saved.maxHp || 24,
      hp: saved.maxHp || 24,
      armor: saved.armor || 0,
      dodge: saved.dodge || 0,
      regen: saved.regen ?? 0.5,
      dmgPct: saved.dmgPct || 0,
      aspdPct: saved.aspdPct || 0,
      critPct: saved.critPct || 10,
      critMult: saved.critMult || 1.85,
      movePct: saved.movePct || 0,
      harvesting: saved.harvesting || 10,
      interestPct: saved.interestPct || 0,
      xpGainPct: saved.xpGainPct || 20,
      luck: saved.luck || 10,
      discountPct: saved.discountPct || 0,
      recyclePct: saved.recyclePct || 0,
      extraCaches: saved.extraCaches || 0,
      bossDmgPct: saved.bossDmgPct || 0,
      eliteBounty: saved.eliteBounty || 0,
      boltSpeed: saved.boltSpeed || 32,
      boltScale: saved.boltScale || 1.0,
      bonusParallel: saved.bonusParallel || 0,
      pierce: saved.pierce || 0,
      bounces: saved.bounces || 0,
      blastLevel: saved.blastLevel || 0,
      frostLevel: saved.frostLevel || 0,
      shieldLevel: saved.shieldLevel || 0,
      lifestealLevel: saved.lifestealLevel || 0,
      magnet: saved.magnet || 6.4,
      dashCdMax: saved.dashCdMax || 1.85,
      bloodPact: Boolean(saved.bloodPact),
      resonanceNova: Boolean(saved.resonanceNova),
      dashBlackHole: Boolean(saved.dashBlackHole),
      setMastery: Boolean(saved.setMastery),
      enemySpeedMult: saved.enemySpeedMult || 1.0,
      enemyHpMult: saved.enemyHpMult || 1.0,
      spawnDensityMult: saved.spawnDensityMult || 1.0,
      creditGainPct: saved.creditGainPct || 0,
      rerollPenalty: saved.rerollPenalty || 0,
      weapons: saved.weapons.map((w) => ({ id: w.id, tier: w.tier })),
      itemsOwned: { ...(saved.itemsOwned || {}) },
      shopOffers: (saved.shopOffers || []).map((o) => ({ ...o })),
      shopRerolls: saved.shopRerolls || 0,
      lastPayoutSummary: saved.lastPayoutSummary || "",
    });
    rebuildWeaponPods();
    if (saved.inShop && surv.shopOffers.length) {
      if (ui.overlayEl) { ui.overlayEl.classList.add("is-hidden"); ui.overlayEl.classList.remove("is-picker-mode"); }
      if (ui.chassisPickerEl) ui.chassisPickerEl.hidden = true;
      if (ui.weaponStarterPickerEl) ui.weaponStarterPickerEl.hidden = true;
      if (ui.continueBtn) ui.continueBtn.hidden = true;
      advanceIntermissionPhase();
    } else {
      beginWavePlay();
    }
  }

  function reset(autoStart = false) {
    clearArenaEntities();
    resetShrinesForWave();
    applyNewChassis(selectedChassisId, selectedWeaponId);
    if (ui.rcsPad) ui.rcsPad.hidden = true;
    if (ui.hwyLagBtn) ui.hwyLagBtn.hidden = true;
    if (ui.upgradeModal) ui.upgradeModal.hidden = true;

    if (autoStart) {
      beginWavePlay();
      return;
    }

    surv.state = "ready";
    const previewKinds = ["spike", "sniper", "charger", "splitter", "heavy", "spike", "spike", "heavy"];
    for (let i = 0; i < previewKinds.length; i++) {
      const ang = (i / previewKinds.length) * Math.PI * 2;
      materializeEnemy(Math.cos(ang) * 10.5, Math.sin(ang) * 10.5, previewKinds[i]);
    }

    if (ui.overlayEl) {
      ui.overlayEl.classList.remove("is-hidden");
      ui.overlayEl.classList.add("is-picker-mode");
    }
    if (ui.overlayKicker) ui.overlayKicker.textContent = "VAMPIRE SURVIVORS × BROTATO · 96M GOTHIC FOUNDRY · 10 HEROES · 11 WEAPONS";
    if (ui.overlayTitle) ui.overlayTitle.textContent = "Pick Hero & Starting Weapon";
    if (ui.overlayCopy) {
      ui.overlayCopy.textContent =
        "Roam a sprawling torchlit 96m cathedral arena, claim Runic Map Shrines, survive horde encirclements, and draft ultra-strong Keystones.";
    }
    if (ui.chassisPickerEl) { ui.chassisPickerEl.hidden = false; renderChassisPicker(); }
    if (ui.weaponStarterPickerEl) { ui.weaponStarterPickerEl.hidden = false; renderWeaponStarterPicker(); }
    const saved = loadBrotatoRun();
    if (ui.continueBtn) {
      if (saved) {
        ui.continueBtn.hidden = false;
        ui.continueBtn.textContent = `Continue Wave ${saved.wave} (◈ ${saved.credits})`;
      } else {
        ui.continueBtn.hidden = true;
      }
    }
    if (ui.startBtn) ui.startBtn.textContent = saved ? "New Run" : "Start Wave 1";
    syncHud();
    onUiStateChange?.();
  }

  function triggerDash(keys, pointer) {
    if (surv.state !== "playing" || surv.dashCd > 0) return;
    const preX = surv.x, preZ = surv.z;
    let dx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
    let dz = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
    if (dx === 0 && dz === 0 && pointer.down) { dx = pointer.nx; dz = pointer.ny; }
    const len = Math.hypot(dx, dz);
    if (len > 0.01) { dx /= len; dz /= len; } else { dx = 0; dz = -1; }
    surv.dashDirX = dx;
    surv.dashDirZ = dz;
    surv.dashTimer = 0.22;
    surv.dashCd = surv.dashCdMax;
    surv.invuln = Math.max(surv.invuln, 0.38);
    fracture.burst(new THREE.Vector3(surv.x, 0.8, surv.z), 0x6ecfc2, 12, 6.5, 0.1, 12);
    sfx.play("dash");

    if (surv.trait === "bull") spawnShockwaveNova(preX, preZ, 9.5, 5.2 + surv.maxHp * 0.14, 5.2);
    if (surv.dashBlackHole) spawnVortexAt(preX, preZ, 2, 1.5, 2.8);
  }

  /* -------------------------------------------------------------------------
     Per-Frame Simulation (Hordes, Shrines, Torch Flicker, Events & Combat)
     ------------------------------------------------------------------------- */
  function update(dt, globalT, keys, pointer, camera, camRig, shakeMag) {
    fracture.update(dt);
    drone.gyroA.rotation.x += dt * 2.1;
    drone.gyroA.rotation.y += dt * 1.4;
    drone.gyroB.rotation.z -= dt * 2.8;
    drone.core.rotation.y += dt * 2.4;
    drone.weaponRing.rotation.y += dt * 0.85;
    if (surv.bannerTimer > 0) surv.bannerTimer = Math.max(0, surv.bannerTimer - dt);

    // Keep shadow directional light centered cleanly on player across the 96m cathedral!
    keyLight.position.set(surv.x + 16, 30, surv.z + 16);
    keyLight.target.position.set(surv.x, 0, surv.z);

    // Animate all 16 Gothic Pillar Torch Flames & assign the 4 nearest dynamic torch lights!
    if ((surv.x - lastPillarSortX) ** 2 + (surv.z - lastPillarSortZ) ** 2 > 0.64 || !cachedNearestPillars.length) {
      lastPillarSortX = surv.x;
      lastPillarSortZ = surv.z;
      cachedNearestPillars = pillars
        .map((p, idx) => ({ p, idx, dSq: (p.x - surv.x) ** 2 + (p.z - surv.z) ** 2 }))
        .sort((a, b) => a.dSq - b.dSq);
    }
    for (let i = 0; i < pillars.length; i++) {
      const p = pillars[i];
      if (p.flameOuter) {
        const flick = 0.86 + Math.sin(globalT * 11 + i * 2.1) * 0.14 + Math.cos(globalT * 17 + i) * 0.08;
        p.flameOuter.scale.set(1, flick, 1);
        p.flameOuter.rotation.y = globalT * 2.4 + i;
      }
      if (p.flameInner) p.flameInner.scale.set(1, 0.9 + Math.cos(globalT * 14 + i) * 0.12, 1);
    }
    for (let i = 0; i < torchLights.length; i++) {
      const target = cachedNearestPillars[i];
      if (target) {
        torchLights[i].position.set(target.p.x, 6.4, target.p.z);
        torchLights[i].intensity = 13.5 + Math.sin(globalT * 13 + i * 1.9) * 2.6;
      }
    }

    // Drift ambient embers/dust motes softly
    const mArr = moteGeo.attributes.position.array;
    for (let i = 0; i < moteCount; i++) {
      mArr[i * 3 + 1] += moteSeeds[i] * dt * 0.72;
      if (mArr[i * 3 + 1] > 9.5) mArr[i * 3 + 1] = 0.5;
    }
    moteGeo.attributes.position.needsUpdate = true;

    // Spin Shrine crystals & check player capture progress!
    for (const sh of shrines) {
      if (sh.active) {
        sh.crystal.rotation.y += dt * 1.8;
        sh.crystal.position.y = 2.05 + Math.sin(globalT * 2.6 + sh.x) * 0.2;
      }
    }

    const eff = getEffectiveStats();

    // Orbiting Multi-Agent Plasma Blades
    const orb = getOrbitStats();
    const orbSpd = 4.4 * Math.max(0.5, 1 + eff.aspdPct / 200);
    orbitTrack.visible = orb.count > 0;
    if (orbitTrack.visible) orbitTrack.position.set(surv.x, 0.82, surv.z);
    for (let i = 0; i < orbiterMeshes.length; i++) {
      const om = orbiterMeshes[i];
      om.visible = i < orb.count;
      if (om.visible) {
        const ang = globalT * orbSpd + (i / orb.count) * Math.PI * 2;
        om.position.set(surv.x + Math.cos(ang) * 2.9, 0.84, surv.z + Math.sin(ang) * 2.9);
        om.rotation.y = -ang;
      }
    }

    // Decay transient VFX
    for (let i = surv.beams.length - 1; i >= 0; i--) {
      const b = surv.beams[i];
      b.life -= dt;
      const a = Math.max(0, b.life / b.maxLife);
      b.coreMat.opacity = a;
      b.haloMat.opacity = a * 0.45;
      if (b.life <= 0) { scene.remove(b.group); b.coreMat.dispose(); b.haloMat.dispose(); surv.beams.splice(i, 1); }
    }
    for (let i = surv.arcs.length - 1; i >= 0; i--) {
      const a = surv.arcs[i];
      a.life -= dt;
      a.mat.opacity = Math.max(0, a.life / a.maxLife);
      if (a.life <= 0) { scene.remove(a.line); a.geo.dispose(); a.mat.dispose(); surv.arcs.splice(i, 1); }
    }
    for (let i = surv.novas.length - 1; i >= 0; i--) {
      const n = surv.novas[i];
      n.life -= dt;
      const prog = 1 - Math.max(0, n.life / n.maxLife);
      n.mesh.scale.setScalar(0.6 + prog * n.maxR);
      n.mat.opacity = Math.max(0, (1 - prog) * 0.85);
      if (n.life <= 0) { scene.remove(n.mesh); n.mat.dispose(); surv.novas.splice(i, 1); }
    }
    for (let i = surv.blasts.length - 1; i >= 0; i--) {
      const bl = surv.blasts[i];
      bl.life -= dt;
      const prog = 1 - Math.max(0, bl.life / bl.maxLife);
      bl.mesh.scale.setScalar(0.45 + prog * bl.maxR);
      bl.mat.opacity = Math.max(0, (1 - prog) * 0.62);
      if (bl.life <= 0) { scene.remove(bl.mesh); bl.mat.dispose(); surv.blasts.splice(i, 1); }
    }
    for (let i = surv.floats.length - 1; i >= 0; i--) {
      const f = surv.floats[i];
      f.life -= dt;
      f.y += dt * 1.45;
      if (f.life <= 0) surv.floats.splice(i, 1);
    }

    if (surv.state === "waveclear") {
      surv.waveClearTimer -= dt;
      const midasMult = surv.midasTimer > 0 ? 2 : 1;
      for (let i = surv.drops.length - 1; i >= 0; i--) {
        const g = surv.drops[i];
        const dx = surv.x - g.x, dz = surv.z - g.z;
        const d = Math.hypot(dx, dz) || 0.01;
        g.x += (dx / d) * 44 * dt;
        g.z += (dz / d) * 44 * dt;
        g.mesh.position.set(g.x, 0.55, g.z);
        if (d < 1.6) {
          surv.credits += Math.round(g.val * (1 + surv.creditGainPct / 100) * midasMult);
          grantXp(g.val * (1 + eff.xpGainPct / 100));
          scene.remove(g.mesh);
          surv.drops.splice(i, 1);
          sfx.play("pickupCredit");
        }
      }
      if (surv.waveClearTimer <= 0) finishWaveClearToIntermission();
    } else if (surv.state === "playing") {
      surv.waveTimeLeft -= dt;
      if (surv.waveTimeLeft <= 0) { startWaveClearSequence(); return; }

      if (surv.frenzyTimer > 0) surv.frenzyTimer = Math.max(0, surv.frenzyTimer - dt);
      if (surv.midasTimer > 0) surv.midasTimer = Math.max(0, surv.midasTimer - dt);
      if (surv.globalFreezeTimer > 0) surv.globalFreezeTimer = Math.max(0, surv.globalFreezeTimer - dt);
      if (surv.vacuumTimer > 0) surv.vacuumTimer = Math.max(0, surv.vacuumTimer - dt);
      if (surv.streakTimer > 0) {
        surv.streakTimer -= dt;
        if (surv.streakTimer <= 0) surv.streak = 0;
      }

      if (surv.hp < surv.maxHp && eff.regen > 0) surv.hp = Math.min(surv.maxHp, surv.hp + eff.regen * dt);
      if (surv.invuln > 0) surv.invuln = Math.max(0, surv.invuln - dt);
      if (surv.dashCd > 0) surv.dashCd = Math.max(0, surv.dashCd - dt);
      if (surv.shieldLevel > 0 && !surv.shieldReady) {
        surv.shieldCd -= dt;
        if (surv.shieldCd <= 0) {
          surv.shieldReady = true;
          addFloatText(surv.x, 1.8, surv.z, "SHIELD READY", "#6ecfc2", 10);
        }
      }

      // Movement + Dash + Pillar Cover Sliding
      const moveSpd = Math.max(5.8, 12.6 * (1 + eff.movePct / 100));
      if (surv.dashTimer > 0) {
        surv.dashTimer = Math.max(0, surv.dashTimer - dt);
        surv.vx = surv.dashDirX * moveSpd * 2.85;
        surv.vz = surv.dashDirZ * moveSpd * 2.85;
      } else {
        let mx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
        let mz = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
        if (pointer.down) { mx = pointer.nx * 1.5; mz = pointer.ny * 1.5; }
        const mlen = Math.hypot(mx, mz);
        if (mlen > 0.01) { mx /= Math.max(1, mlen); mz /= Math.max(1, mlen); }
        surv.vx = THREE.MathUtils.lerp(surv.vx, mx * moveSpd, dt * 12);
        surv.vz = THREE.MathUtils.lerp(surv.vz, mz * moveSpd, dt * 12);
      }
      surv.x += surv.vx * dt;
      surv.z += surv.vz * dt;
      resolvePillarCollision(surv, 0.95);

      drone.root.position.set(surv.x, 0.78 + Math.sin(globalT * 5) * 0.08, surv.z);
      drone.root.rotation.z = THREE.MathUtils.lerp(drone.root.rotation.z, -surv.vx * 0.022, 0.2);
      drone.root.rotation.x = THREE.MathUtils.lerp(drone.root.rotation.x, surv.vz * 0.02, 0.2);
      drone.root.visible = true;
      shieldDome.visible = surv.shieldReady || surv.invuln > 0;

      // Interactive Map Shrine Charging & Activation!
      for (const sh of shrines) {
        if (!sh.active) continue;
        const distSh = Math.hypot(surv.x - sh.x, surv.z - sh.z);
        if (distSh < 4.4) {
          sh.charge = Math.min(2.2, sh.charge + dt);
          sh.progDisc.scale.setScalar(Math.max(0.02, sh.charge / 2.2));
          if (sh.charge >= 2.2) {
            sh.active = false;
            sh.crystal.visible = false;
            sh.ringMat.opacity = 0.12;
            sh.progDisc.scale.setScalar(0.01);
            fracture.burst(new THREE.Vector3(sh.x, 1.8, sh.z), sh.color, 34, 10.5, 0.1, 14);
            sfx.play("keystonePick");
            if (sh.kind === "frenzy") {
              surv.frenzyTimer = 14;
              surv.bannerText = "⚡ FRENZY OBELISK CLAIMED!";
              surv.bannerSub = "+75% Attack Speed & +30% Move Speed for 14s!";
            } else if (sh.kind === "midas") {
              surv.credits += 55;
              surv.midasTimer = 15;
              surv.bannerText = "◈ MIDAS ALTAR CLAIMED!";
              surv.bannerSub = "+◈ 55 Instant & 2× Credits from Kills for 15s!";
            } else if (sh.kind === "frost") {
              surv.globalFreezeTimer = 6.5;
              spawnShockwaveNova(sh.x, sh.z, 13.5, 7.5, 4.5);
              surv.bannerText = "❄ FROST MONOLITH CLAIMED!";
              surv.bannerSub = "All enemies across the Cathedral frozen for 6.5s!";
            } else {
              surv.hp = surv.maxHp;
              surv.shieldReady = true;
              spawnShockwaveNova(sh.x, sh.z, 15.0, 9.0, 6.5);
              surv.bannerText = "🛡 AEGIS SANCTUM CLAIMED!";
              surv.bannerSub = "Full Heal + Barrier + 15m Seismic Blast!";
            }
            surv.bannerTimer = 1.85;
          }
        } else if (sh.charge > 0) {
          sh.charge = Math.max(0, sh.charge - dt * 0.7);
          sh.progDisc.scale.setScalar(Math.max(0.01, sh.charge / 2.2));
        }
      }

      for (const ca of surv.caches) ca.cap.rotation.y += dt * 3.0;

      // Telegraphed Spawns
      for (let i = surv.telegraphs.length - 1; i >= 0; i--) {
        const tg = surv.telegraphs[i];
        tg.timer -= dt;
        const pulse = 0.8 + Math.sin(globalT * 18) * 0.16;
        const baseScale = tg.kind === "boss" ? 2.2 : tg.kind === "heavy" || tg.kind === "charger" ? 1.3 : 1.0;
        tg.group.scale.setScalar(baseScale * pulse);
        tg.mat.opacity = 0.35 + (1 - Math.max(0, tg.timer / tg.maxTimer)) * 0.65;
        if (tg.timer <= 0) {
          materializeEnemy(tg.x, tg.z, tg.kind);
          scene.remove(tg.group);
          tg.mat.dispose();
          surv.telegraphs.splice(i, 1);
        }
      }

      // True Vampire Survivors High-Density Horde Spawning + Scripted Wave Formations!
      surv.spawnCd -= dt;
      const maxCap = Math.min(82, Math.round((42 + surv.wave * 3.5) * surv.spawnDensityMult));
      if (surv.spawnCd <= 0 && surv.enemies.length + surv.telegraphs.length < maxCap) {
        const burst = surv.wave >= 3 ? 2 : 1;
        for (let b = 0; b < burst; b++) queueTelegraphedSpawn(pickEnemyKindForWave(true));
        const baseCd = Math.max(0.24, 0.86 - surv.wave * 0.055);
        surv.spawnCd = baseCd / Math.max(0.8, surv.spawnDensityMult);
      }

      surv.hordeEventCd -= dt;
      if (surv.hordeEventCd <= 0 && surv.enemies.length < maxCap - 10) {
        spawnEncirclementRing();
        surv.hordeEventCd = Math.max(12, 18 - surv.wave * 0.5);
      }
      surv.flockEventCd -= dt;
      if (surv.flockEventCd <= 0 && surv.enemies.length < maxCap - 8) {
        spawnWraithFlock();
        surv.flockEventCd = Math.max(7, 11.5 - surv.wave * 0.35);
      }

      if ((surv.wave % 3 === 0 || surv.wave === MAX_CAMPAIGN_WAVES) && !surv.bossSpawnedThisWave && surv.waveTimeLeft < surv.waveDuration - 4) {
        surv.bossSpawnedThisWave = true;
        queueTelegraphedSpawn("boss");
      }

      // Boss Ground Meteor Rune AoE Circles
      for (let i = surv.meteorZones.length - 1; i >= 0; i--) {
        const mz = surv.meteorZones[i];
        mz.timer -= dt;
        const pct = 1 - Math.max(0, mz.timer / mz.maxTimer);
        mz.mat.opacity = 0.22 + pct * 0.58;
        if (mz.timer <= 0) {
          fracture.burst(new THREE.Vector3(mz.x, 1.0, mz.z), 0xff6a3c, 22, 9.5, 0.1, 16);
          addShake(0.22);
          sfx.play("explosion");
          if (Math.hypot(surv.x - mz.x, surv.z - mz.z) < mz.radius + 0.5) {
            if (applyPlayerHit(5)) return;
          }
          scene.remove(mz.mesh);
          mz.mat.dispose();
          surv.meteorZones.splice(i, 1);
        }
      }

      // Nearest Target (prioritize enemies within 24m, then nearby braziers)
      let nearest = null, bestD = 26;
      for (const e of surv.enemies) {
        const d = Math.hypot(e.x - surv.x, e.z - surv.z);
        if (d < bestD) { bestD = d; nearest = e; }
      }
      if (!nearest && surv.caches.length) {
        for (const ca of surv.caches) {
          const d = Math.hypot(ca.x - surv.x, ca.z - surv.z);
          if (d < bestD) { bestD = d; nearest = ca; }
        }
      }
      if (nearest) drone.root.rotation.y = Math.atan2(surv.x - nearest.x, surv.z - nearest.z);

      // Fire ALL Equipped Weapons (11 Distinct Types!)
      const rofMult = Math.max(0.45, 1 + eff.aspdPct / 100);
      for (let wi = 0; wi < surv.weapons.length; wi++) {
        const w = surv.weapons[wi];
        const pm = (TIER_META[w.tier] || TIER_META[1]).powerMult;
        surv.weaponCds[wi] = (surv.weaponCds[wi] || 0) - dt;
        if (surv.weaponCds[wi] > 0) continue;

        if (w.id === "railgun" && nearest) {
          surv.weaponCds[wi] = Math.max(0.08, 0.36 / rofMult);
          const bolts = Math.min(9, 1 + w.tier + (w.tier === 4 ? 1 : 0) + surv.bonusParallel);
          const baseAng = Math.atan2(nearest.z - surv.z, nearest.x - surv.x);
          const bMat = w.tier >= 3 ? mats.goldHDR : mats.cyanHDR;
          for (let s = 0; s < bolts; s++) {
            const ang = baseAng + (s - (bolts - 1) * 0.5) * 0.11;
            const bm = new THREE.Mesh(boltGeo, bMat);
            bm.position.set(surv.x, 0.85, surv.z);
            bm.rotation.y = -ang + Math.PI / 2;
            bm.scale.setScalar(surv.boltScale * (1 + w.tier * 0.08));
            scene.add(bm);
            surv.bolts.push({
              x: surv.x, z: surv.z, vx: Math.cos(ang) * surv.boltSpeed, vz: Math.sin(ang) * surv.boltSpeed,
              life: 1.35, mesh: bm, dmg: 1.9 * pm, knock: 0.75,
              pierceLeft: eff.pierce + (w.tier >= 3 ? 1 : 0), bouncesLeft: surv.bounces, hitSet: new Set(),
            });
          }
          triggerResonanceHook(nearest);
          sfx.play("shootRailgun");
        } else if (w.id === "scatter" && nearest) {
          surv.weaponCds[wi] = Math.max(0.16, 0.56 / rofMult);
          const pellets = 4 + w.tier + surv.bonusParallel;
          const baseAng = Math.atan2(nearest.z - surv.z, nearest.x - surv.x);
          const pMat = w.tier >= 3 ? mats.goldHDR : mats.crimsonHDR;
          for (let s = 0; s < pellets; s++) {
            const ang = baseAng + (s - (pellets - 1) * 0.5) * 0.11 + (Math.random() - 0.5) * 0.05;
            const bm = new THREE.Mesh(pelletGeo, pMat);
            bm.position.set(surv.x, 0.85, surv.z);
            bm.scale.setScalar(surv.boltScale);
            scene.add(bm);
            const sp = surv.boltSpeed * (0.86 + Math.random() * 0.24);
            surv.bolts.push({
              x: surv.x, z: surv.z, vx: Math.cos(ang) * sp, vz: Math.sin(ang) * sp,
              life: 0.58, mesh: bm, dmg: 1.5 * pm, knock: 1.75,
              pierceLeft: eff.pierce, bouncesLeft: surv.bounces, hitSet: new Set(),
            });
          }
          addShake(0.08);
          triggerResonanceHook(nearest);
          sfx.play("shootScatter");
        } else if (w.id === "boomerang" && nearest) {
          surv.weaponCds[wi] = Math.max(0.35, 0.94 / rofMult);
          const count = (w.tier >= 4 ? 3 : w.tier >= 2 ? 2 : 1) + Math.floor(surv.bonusParallel * 0.5);
          const baseAng = Math.atan2(nearest.z - surv.z, nearest.x - surv.x);
          for (let b = 0; b < count; b++) {
            const ang = baseAng + (b - (count - 1) * 0.5) * 0.42;
            const bm = createBoomerangMesh(w.tier);
            bm.position.set(surv.x, 0.86, surv.z);
            bm.scale.setScalar(0.88 + w.tier * 0.12);
            scene.add(bm);
            surv.boomerangs.push({
              x: surv.x, z: surv.z, dirX: Math.cos(ang), dirZ: Math.sin(ang),
              speed: 23 + w.tier * 2.5, distGone: 0, maxDist: 11.5 + w.tier * 1.6,
              returning: false, dmg: 2.9 * pm, radius: 0.96 + w.tier * 0.12, hitSet: new Set(), mesh: bm,
            });
          }
          triggerResonanceHook(nearest);
          sfx.play("shootBoomerang");
        } else if (w.id === "flamer" && nearest) {
          surv.weaponCds[wi] = Math.max(0.08, 0.16 / rofMult);
          const puffs = 2 + Math.floor(w.tier * 0.6);
          const baseAng = Math.atan2(nearest.z - surv.z, nearest.x - surv.x);
          for (let p = 0; p < puffs; p++) {
            const ang = baseAng + (Math.random() - 0.5) * 0.52;
            const fMat = flameMatBase.clone();
            const fm = new THREE.Mesh(flameGeo, fMat);
            fm.position.set(surv.x, 0.84, surv.z);
            scene.add(fm);
            const sp = 14.5 + Math.random() * 5.5;
            surv.flames.push({
              x: surv.x, z: surv.z, vx: Math.cos(ang) * sp, vz: Math.sin(ang) * sp,
              life: 0.6 + w.tier * 0.07, maxLife: 0.6 + w.tier * 0.07,
              dmg: 1.0 * pm, burnDps: 2.4 * pm, hitSet: new Set(), mesh: fm, mat: fMat,
            });
          }
          triggerResonanceHook(nearest);
          sfx.play("shootFlamer");
        } else if (w.id === "missile" && nearest) {
          surv.weaponCds[wi] = Math.max(0.26, 0.88 / rofMult);
          const count = w.tier >= 3 ? 3 : w.tier === 2 ? 2 : 1;
          const baseAng = Math.atan2(nearest.z - surv.z, nearest.x - surv.x);
          for (let m = 0; m < count; m++) {
            const ang = baseAng + (m - (count - 1) * 0.5) * 0.55;
            const mm = new THREE.Mesh(missileGeo, mats.goldHDR);
            mm.position.set(surv.x, 0.98, surv.z);
            mm.rotation.y = -ang + Math.PI / 2;
            scene.add(mm);
            surv.missiles.push({
              x: surv.x, z: surv.z, vx: Math.cos(ang) * 19, vz: Math.sin(ang) * 19,
              life: 2.3, dmg: 3.5 * pm, blastR: 3.0 + w.tier * 0.45, mesh: mm,
            });
          }
          triggerResonanceHook(nearest);
          sfx.play("shootMissile");
        } else if (w.id === "laser" && nearest) {
          surv.weaponCds[wi] = Math.max(0.62, 1.9 / rofMult);
          fireAttentionBeam(Math.atan2(nearest.z - surv.z, nearest.x - surv.x), w.tier, pm);
          triggerResonanceHook(nearest);
        } else if (w.id === "chain" && surv.enemies.length) {
          surv.weaponCds[wi] = Math.max(0.24, 0.78 / rofMult);
          const jumps = 2 + w.tier * 1.5;
          let cx = surv.x, cz = surv.z;
          const visited = new Set();
          let hitAny = false;
          for (let c = 0; c < Math.floor(jumps); c++) {
            let nxt = null, bestC = 13.0;
            for (const cand of surv.enemies) {
              if (visited.has(cand)) continue;
              const dc = Math.hypot(cand.x - cx, cand.z - cz);
              if (dc < bestC) { bestC = dc; nxt = cand; }
            }
            if (!nxt) break;
            hitAny = true;
            visited.add(nxt);
            spawnLightningArc(cx, cz, nxt.x, nxt.z);
            nxt.stun = Math.max(nxt.stun, 0.35);
            cx = nxt.x; cz = nxt.z;
            damageEnemy(nxt, surv.enemies.indexOf(nxt), 2.9 * pm, true);
          }
          if (hitAny) { triggerResonanceHook(nearest); sfx.play("shootChain"); }
        } else if (w.id === "nova") {
          surv.weaponCds[wi] = Math.max(0.85, 2.3 / rofMult);
          spawnShockwaveNova(surv.x, surv.z, 7.2 + w.tier * 1.15, 3.5 * pm, 4.4 + w.tier * 0.5);
        } else if (w.id === "vortex" && nearest) {
          surv.weaponCds[wi] = Math.max(1.7, 3.6 / rofMult);
          spawnVortexAt(nearest.x, nearest.z, w.tier, pm, 3.4);
        }
      }

      // Autonomous Microservice Turrets
      const engMult = surv.trait === "engineer" ? 0.68 : 1.0;
      for (const tur of surv.turrets) {
        tur.cd -= dt;
        let tNear = null, tDist = 19;
        for (const e of surv.enemies) {
          const d = Math.hypot(e.x - tur.x, e.z - tur.z);
          if (d < tDist) { tDist = d; tNear = e; }
        }
        if (tNear) {
          tur.head.rotation.y = Math.atan2(tur.x - tNear.x, tur.z - tNear.z);
          if (tur.cd <= 0) {
            const pm = (TIER_META[tur.tier] || TIER_META[1]).powerMult;
            tur.cd = Math.max(0.12, (0.34 * engMult) / rofMult);
            const ang = Math.atan2(tNear.z - tur.z, tNear.x - tur.x);
            const bm = new THREE.Mesh(boltGeo, tur.tier >= 3 ? mats.goldHDR : mats.cyanHDR);
            bm.position.set(tur.x, 0.78, tur.z);
            bm.rotation.y = -ang + Math.PI / 2;
            bm.scale.setScalar(0.95);
            scene.add(bm);
            surv.bolts.push({
              x: tur.x, z: tur.z, vx: Math.cos(ang) * 35, vz: Math.sin(ang) * 35,
              life: 1.0, mesh: bm, dmg: 2.0 * pm, knock: 0.65,
              explosiveR: tur.tier >= 3 ? 2.6 : 0, pierceLeft: 0, bouncesLeft: 0, hitSet: new Set(),
            });
          }
        }
      }

      // Boomerangs
      for (let i = surv.boomerangs.length - 1; i >= 0; i--) {
        const bm = surv.boomerangs[i];
        bm.mesh.rotation.y += dt * 16;
        if (!bm.returning) {
          const step = bm.speed * dt;
          bm.x += bm.dirX * step;
          bm.z += bm.dirZ * step;
          bm.distGone += step;
          if (bm.distGone >= bm.maxDist) { bm.returning = true; bm.hitSet.clear(); }
        } else {
          const dx = surv.x - bm.x, dz = surv.z - bm.z;
          const d = Math.hypot(dx, dz) || 0.01;
          bm.x += (dx / d) * (bm.speed * 1.28) * dt;
          bm.z += (dz / d) * (bm.speed * 1.28) * dt;
          if (d < 1.2) { scene.remove(bm.mesh); surv.boomerangs.splice(i, 1); continue; }
        }
        bm.mesh.position.set(bm.x, 0.86, bm.z);
        for (let ci = surv.caches.length - 1; ci >= 0; ci--) {
          const ca = surv.caches[ci];
          if (!bm.hitSet.has(ca) && Math.hypot(ca.x - bm.x, ca.z - bm.z) < ca.radius + bm.radius) {
            bm.hitSet.add(ca);
            damageDataCache(ca, ci, bm.dmg);
          }
        }
        for (let j = surv.enemies.length - 1; j >= 0; j--) {
          const e = surv.enemies[j];
          if (!e || bm.hitSet.has(e)) continue;
          if (Math.hypot(e.x - bm.x, e.z - bm.z) < e.radius + bm.radius) {
            bm.hitSet.add(e);
            damageEnemy(e, j, bm.dmg, true, bm.dirX * 0.5, bm.dirZ * 0.5);
          }
        }
      }

      // Thermal Flamer Puffs
      for (let i = surv.flames.length - 1; i >= 0; i--) {
        const fl = surv.flames[i];
        fl.life -= dt;
        fl.x += fl.vx * dt;
        fl.z += fl.vz * dt;
        const prog = 1 - Math.max(0, fl.life / fl.maxLife);
        const rad = (0.55 + prog * 1.38) * eff.blastScale;
        fl.mesh.position.set(fl.x, 0.84 + prog * 0.25, fl.z);
        fl.mesh.scale.setScalar(rad);
        fl.mat.opacity = Math.max(0, (1 - prog) * 0.85);
        for (let ci = surv.caches.length - 1; ci >= 0; ci--) {
          const ca = surv.caches[ci];
          if (!fl.hitSet.has(ca) && Math.hypot(ca.x - fl.x, ca.z - fl.z) < ca.radius + rad * 0.75) {
            fl.hitSet.add(ca);
            damageDataCache(ca, ci, fl.dmg);
          }
        }
        for (let j = surv.enemies.length - 1; j >= 0; j--) {
          const e = surv.enemies[j];
          if (!e || fl.hitSet.has(e)) continue;
          if (Math.hypot(e.x - fl.x, e.z - fl.z) < e.radius + rad * 0.8) {
            fl.hitSet.add(e);
            e.burn = 2.8;
            e.burnDps = Math.max(e.burnDps, fl.burnDps);
            damageEnemy(e, j, fl.dmg, true);
          }
        }
        if (fl.life <= 0) { scene.remove(fl.mesh); fl.mat.dispose(); surv.flames.splice(i, 1); }
      }

      // Missiles
      for (let i = surv.missiles.length - 1; i >= 0; i--) {
        const ms = surv.missiles[i];
        ms.life -= dt;
        let tgt = null, bestM = 20;
        for (const e of surv.enemies) {
          const d = Math.hypot(e.x - ms.x, e.z - ms.z);
          if (d < bestM) { bestM = d; tgt = e; }
        }
        if (tgt) {
          const desired = Math.atan2(tgt.z - ms.z, tgt.x - ms.x);
          const nextSp = Math.min(35, (Math.hypot(ms.vx, ms.vz) || 20) + 26 * dt);
          ms.vx = THREE.MathUtils.lerp(ms.vx, Math.cos(desired) * nextSp, dt * 8.5);
          ms.vz = THREE.MathUtils.lerp(ms.vz, Math.sin(desired) * nextSp, dt * 8.5);
        }
        ms.x += ms.vx * dt;
        ms.z += ms.vz * dt;
        ms.mesh.position.set(ms.x, 0.96, ms.z);
        ms.mesh.rotation.y = -Math.atan2(ms.vz, ms.vx) + Math.PI / 2;

        let detonated = false;
        for (const e of surv.enemies) {
          if (Math.hypot(e.x - ms.x, e.z - ms.z) < e.radius + 0.65) {
            spawnBlastSphere(ms.x, ms.z, ms.blastR, ms.dmg, true);
            addShake(0.14);
            detonated = true;
            break;
          }
        }
        if (detonated || ms.life <= 0) {
          if (!detonated) spawnBlastSphere(ms.x, ms.z, ms.blastR * 0.75, ms.dmg * 0.7, false);
          scene.remove(ms.mesh);
          surv.missiles.splice(i, 1);
        }
      }

      // Black Holes
      for (let i = surv.vortices.length - 1; i >= 0; i--) {
        const v = surv.vortices[i];
        v.life -= dt;
        v.tick += dt;
        v.disc.rotation.z += dt * 6.5;
        for (let j = surv.enemies.length - 1; j >= 0; j--) {
          const e = surv.enemies[j];
          if (!e) continue;
          const dx = v.x - e.x, dz = v.z - e.z;
          const d = Math.hypot(dx, dz) || 0.01;
          if (d < 8.8 * eff.blastScale) {
            const pull = e.kind === "boss" ? 2.0 : 6.8;
            e.x += (dx / d) * pull * dt;
            e.z += (dz / d) * pull * dt;
            if (v.tick >= 0.18 && d < 4.3 * eff.blastScale) damageEnemy(e, j, v.dmg, false);
          }
        }
        if (v.tick >= 0.18) v.tick = 0;
        if (v.life <= 0) {
          spawnBlastSphere(v.x, v.z, 5.4, v.boomDmg, true);
          addShake(0.22);
          scene.remove(v.group);
          surv.vortices.splice(i, 1);
        }
      }

      // Bolts
      for (let i = surv.bolts.length - 1; i >= 0; i--) {
        const b = surv.bolts[i];
        b.x += b.vx * dt;
        b.z += b.vz * dt;
        b.life -= dt;
        b.mesh.position.set(b.x, 0.85, b.z);
        let removeBolt = false;

        for (let ci = surv.caches.length - 1; ci >= 0; ci--) {
          const ca = surv.caches[ci];
          if (!b.hitSet.has(ca) && Math.hypot(ca.x - b.x, ca.z - b.z) < ca.radius + 0.45) {
            b.hitSet.add(ca);
            damageDataCache(ca, ci, b.dmg);
            if (b.pierceLeft > 0) b.pierceLeft--;
            else removeBolt = true;
            break;
          }
        }

        if (!removeBolt) {
          for (let j = surv.enemies.length - 1; j >= 0; j--) {
            const e = surv.enemies[j];
            if (!e || b.hitSet.has(e)) continue;
            if (Math.hypot(e.x - b.x, e.z - b.z) < e.radius + 0.48) {
              b.hitSet.add(e);
              const hx = e.x, hz = e.z;
              const bSp = Math.hypot(b.vx, b.vz) || 1;
              damageEnemy(e, j, b.dmg, true, (b.vx / bSp) * (b.knock || 0.6), (b.vz / bSp) * (b.knock || 0.6));
              if (b.explosiveR > 0) spawnBlastSphere(hx, hz, b.explosiveR, b.dmg * 0.75, true);
              if (surv.blastLevel > 0) spawnBlastSphere(hx, hz, 2.5 + surv.blastLevel * 0.55, b.dmg * (0.55 + surv.blastLevel * 0.22), false);

              if (b.pierceLeft > 0) b.pierceLeft--;
              else if (b.bouncesLeft > 0) {
                b.bouncesLeft--;
                let nxt = null, bestB = 13;
                for (const cand of surv.enemies) {
                  if (b.hitSet.has(cand)) continue;
                  const db = Math.hypot(cand.x - b.x, cand.z - b.z);
                  if (db < bestB) { bestB = db; nxt = cand; }
                }
                if (nxt) {
                  const nang = Math.atan2(nxt.z - b.z, nxt.x - b.x);
                  b.vx = Math.cos(nang) * bSp;
                  b.vz = Math.sin(nang) * bSp;
                  b.mesh.rotation.y = -nang + Math.PI / 2;
                } else removeBolt = true;
              } else removeBolt = true;
              if (removeBolt) break;
            }
          }
        }
        if (removeBolt || b.life <= 0) { scene.remove(b.mesh); surv.bolts.splice(i, 1); }
      }

      // Enemy Plasma Bullets
      for (let i = surv.enemyBullets.length - 1; i >= 0; i--) {
        const eb = surv.enemyBullets[i];
        eb.life -= dt;
        eb.x += eb.vx * dt;
        eb.z += eb.vz * dt;
        eb.mesh.position.set(eb.x, 0.9, eb.z);
        if (Math.hypot(eb.x - surv.x, eb.z - surv.z) < 1.08) {
          scene.remove(eb.mesh);
          surv.enemyBullets.splice(i, 1);
          if (applyPlayerHit(eb.dmg)) return;
          continue;
        }
        if (eb.life <= 0 || Math.abs(eb.x) > ARENA_HALF + 2 || Math.abs(eb.z) > ARENA_HALF + 2) {
          scene.remove(eb.mesh);
          surv.enemyBullets.splice(i, 1);
        }
      }

      // Enemies Horde AI + Separation + Flapping Wings + Hit-Punch + Global Freeze Clock!
      const isFrozen = surv.globalFreezeTimer > 0;
      for (let i = surv.enemies.length - 1; i >= 0; i--) {
        const e = surv.enemies[i];
        if (!e) continue;
        if (e.chill > 0) e.chill = Math.max(0, e.chill - dt);
        if (e.stun > 0) e.stun = Math.max(0, e.stun - dt);
        if (e.hitPunch > 0) e.hitPunch = Math.max(0, e.hitPunch - dt);
        if (e.burn > 0) {
          e.burn = Math.max(0, e.burn - dt);
          e.burnTick += dt;
          if (e.burnTick >= 0.35) {
            e.burnTick = 0;
            fracture.burst(new THREE.Vector3(e.x, 0.95, e.z), 0xff7b2e, 3, 3.6, 0.1, 10);
            if (damageEnemy(e, i, e.burnDps * 0.35, false)) continue;
          }
        }

        const dx = surv.x - e.x, dz = surv.z - e.z;
        const dist = Math.max(0.01, Math.hypot(dx, dz));
        const slowMult = isFrozen ? (e.kind === "boss" ? 0.2 : 0.0) : e.stun > 0 ? 0.18 : e.chill > 0 ? 0.56 : 1.0;

        if (e.kind === "sniper") {
          if (!isFrozen) e.aiCd -= dt;
          if (e.aiPhase === "aim") {
            e.aiTimer -= dt;
            if (e.aimLine) {
              const pArr = e.aimLine.geometry.attributes.position.array;
              pArr[0] = e.x; pArr[1] = 1.1; pArr[2] = e.z;
              pArr[3] = e.x + e.aimDirX * 16; pArr[4] = 0.9; pArr[5] = e.z + e.aimDirZ * 16;
              e.aimLine.geometry.attributes.position.needsUpdate = true;
            }
            if (e.aiTimer <= 0) {
              removeEnemyAimLine(e);
              spawnEnemyBullet(e.x, e.z, e.aimDirX * 12.5, e.aimDirZ * 12.5, 3 + Math.floor(surv.wave * 0.25));
              sfx.play("enemyShot");
              e.aiPhase = "move";
              e.aiCd = 2.4 + Math.random() * 0.8;
            }
          } else {
            const dirSign = dist > 14 ? 1 : dist < 9 ? -0.7 : 0.15;
            e.x += (dx / dist) * e.speed * slowMult * dirSign * dt;
            e.z += (dz / dist) * e.speed * slowMult * dirSign * dt;
            e.model.root.rotation.y = Math.atan2(dx, dz);
            if (e.aiCd <= 0 && dist < 19 && e.stun <= 0 && !isFrozen) {
              e.aiPhase = "aim";
              e.aiTimer = 0.72;
              e.aimDirX = dx / dist;
              e.aimDirZ = dz / dist;
              const lineGeo = new THREE.BufferGeometry().setFromPoints([
                new THREE.Vector3(e.x, 1.1, e.z),
                new THREE.Vector3(e.x + e.aimDirX * 16, 0.9, e.z + e.aimDirZ * 16),
              ]);
              const lineMat = new THREE.LineBasicMaterial({ color: 0xff8b44, transparent: true, opacity: 0.72 });
              e.aimLine = new THREE.Line(lineGeo, lineMat);
              scene.add(e.aimLine);
            }
          }
        } else if (e.kind === "charger") {
          if (!isFrozen) e.aiCd -= dt;
          if (e.aiPhase === "aim") {
            e.aiTimer -= dt;
            e.model.root.rotation.y = Math.atan2(e.aimDirX, e.aimDirZ);
            if (e.aiTimer <= 0) { removeEnemyAimLine(e); e.aiPhase = "charge"; e.aiTimer = 0.65; sfx.play("enemyShot"); }
          } else if (e.aiPhase === "charge") {
            e.aiTimer -= dt;
            e.x += e.aimDirX * 17.5 * slowMult * dt;
            e.z += e.aimDirZ * 17.5 * slowMult * dt;
            if (e.aiTimer <= 0) { e.aiPhase = "move"; e.aiCd = 2.6 + Math.random() * 0.7; }
          } else {
            e.x += (dx / dist) * e.speed * slowMult * dt;
            e.z += (dz / dist) * e.speed * slowMult * dt;
            e.model.root.rotation.y = Math.atan2(dx, dz);
            if (e.aiCd <= 0 && dist < 13 && e.stun <= 0 && !isFrozen) {
              e.aiPhase = "aim";
              e.aiTimer = 0.62;
              e.aimDirX = dx / dist;
              e.aimDirZ = dz / dist;
              const lineGeo = new THREE.BufferGeometry().setFromPoints([
                new THREE.Vector3(e.x, 0.65, e.z),
                new THREE.Vector3(e.x + e.aimDirX * 12, 0.65, e.z + e.aimDirZ * 12),
              ]);
              const lineMat = new THREE.LineBasicMaterial({ color: 0xff5a42, transparent: true, opacity: 0.85 });
              e.aimLine = new THREE.Line(lineGeo, lineMat);
              scene.add(e.aimLine);
            }
          }
        } else {
          e.x += (dx / dist) * e.speed * slowMult * dt;
          e.z += (dz / dist) * e.speed * slowMult * dt;
          e.model.root.rotation.y = Math.atan2(dx, dz);
          if (e.kind === "boss" && !isFrozen) {
            e.aiCd -= dt;
            if (e.aiCd <= 0) {
              e.aiCd = 3.2;
              if (Math.random() < 0.5) {
                const count = 8;
                for (let k = 0; k < count; k++) {
                  const a = globalT + (k / count) * Math.PI * 2;
                  spawnEnemyBullet(e.x, e.z, Math.cos(a) * 10, Math.sin(a) * 10, 4);
                }
              } else {
                // Boss telegraphed crimson meteor runes around player!
                for (let m = 0; m < 3; m++) {
                  const ma = Math.random() * Math.PI * 2;
                  const mr = m === 0 ? 0.5 : 3.2 + Math.random() * 3.2;
                  spawnBossMeteorRune(surv.x + Math.cos(ma) * mr, surv.z + Math.sin(ma) * mr, 3.0);
                }
              }
              sfx.play("enemyShot");
            }
          }
        }

        // Light neighbor separation (keeps Vampire Survivors hordes fanning out cleanly!)
        for (let k = Math.max(0, i - 6); k < i; k++) {
          const o = surv.enemies[k];
          if (!o) continue;
          const sdx = e.x - o.x, sdz = e.z - o.z;
          const minSep = e.radius + o.radius;
          const sdSq = sdx * sdx + sdz * sdz;
          if (sdSq < minSep * minSep && sdSq > 0.001) {
            const sd = Math.sqrt(sdSq);
            const push = (minSep - sd) * 0.28;
            e.x += (sdx / sd) * push;
            e.z += (sdz / sd) * push;
          }
        }
        resolvePillarCollision(e, e.radius);

        // Animate Flapping Wings + Hit-Punch + Hover
        const bob = e.kind === "spike" ? Math.sin(globalT * 9 + e.wingPhase) * 0.14 : 0;
        e.model.root.position.set(e.x, e.yBase + bob, e.z);
        const punchScale = e.hitPunch > 0 ? 1 + e.hitPunch * 1.6 : 1.0;
        e.model.root.scale.setScalar(punchScale);
        if (e.model.spinPart) e.model.spinPart.rotation.y += dt * (e.kind === "boss" ? 1.2 : 3.2);
        if (e.model.wingL && e.model.wingR && !isFrozen) {
          const flap = Math.sin(globalT * 14 + e.wingPhase) * 0.58;
          e.model.wingL.rotation.z = flap;
          e.model.wingR.rotation.z = -flap;
        }

        for (let k = 0; k < orb.count; k++) {
          const op = orbiterMeshes[k].position;
          if (Math.hypot(op.x - e.x, op.z - e.z) < e.radius + 0.65) {
            damageEnemy(e, i, 4.2 * orb.power * dt * 5, false, (-dx / dist) * 0.85, (-dz / dist) * 0.85);
            break;
          }
        }
        if (surv.enemies[i] !== e) continue;

        if (dist < e.radius + 0.82) {
          if (applyPlayerHit(e.contactDmg)) return;
        }
      }

      // Pickup XP Gems (+ Map-Wide Vacuum Magnet Sweep & Midas 2× Bonus!)
      const midasMult = surv.midasTimer > 0 ? 2 : 1;
      const effMag = surv.vacuumTimer > 0 ? 120 : surv.magnet;
      const pullSpd = surv.vacuumTimer > 0 ? 48 : 20;
      for (let i = surv.drops.length - 1; i >= 0; i--) {
        const g = surv.drops[i];
        g.mesh.rotation.y += dt * 3.8;
        const dx = surv.x - g.x, dz = surv.z - g.z;
        const d = Math.hypot(dx, dz);
        if (d < effMag) {
          g.x += (dx / Math.max(0.05, d)) * pullSpd * dt;
          g.z += (dz / Math.max(0.05, d)) * pullSpd * dt;
          g.mesh.position.set(g.x, 0.52, g.z);
        }
        if (d < 1.38) {
          surv.credits += Math.round(g.val * (1 + surv.creditGainPct / 100) * midasMult);
          grantXp(g.val * (1 + eff.xpGainPct / 100));
          scene.remove(g.mesh);
          surv.drops.splice(i, 1);
          sfx.play("pickupCredit");

          if (surv.trait === "gambler" && surv.enemies.length && Math.random() < 0.24) {
            const tgt = surv.enemies[Math.floor(Math.random() * surv.enemies.length)];
            if (tgt) {
              spawnLightningArc(surv.x, surv.z, tgt.x, tgt.z, 0xf2c95e);
              damageEnemy(tgt, surv.enemies.indexOf(tgt), 3.4 + surv.luck * 0.09, true);
              sfx.play("shootChain");
            }
          }
        }
      }

      // Pickup Vacuum Magnets & Freeze Clocks!
      for (let i = surv.specialDrops.length - 1; i >= 0; i--) {
        const sp = surv.specialDrops[i];
        sp.mesh.rotation.y += dt * 3.4;
        sp.mesh.position.y = 0.72 + Math.sin(globalT * 4.5 + i) * 0.14;
        const d = Math.hypot(surv.x - sp.x, surv.z - sp.z);
        if (d < 1.6) {
          if (sp.kind === "magnet") {
            surv.vacuumTimer = 3.2;
            addFloatText(surv.x, 2.3, surv.z, "★ MAP VACUUM!", "#6ee2ff", 14);
            sfx.play("pickupCrate");
          } else {
            surv.globalFreezeTimer = 5.5;
            addFloatText(surv.x, 2.3, surv.z, "❄ TIME FROZEN 5.5s!", "#aef6ff", 14);
            sfx.play("shieldBlock");
          }
          scene.remove(sp.mesh);
          surv.specialDrops.splice(i, 1);
        }
      }

      // Pickup Medkits / Roast (+6 HP)
      for (let i = surv.medkits.length - 1; i >= 0; i--) {
        const m = surv.medkits[i];
        m.mesh.rotation.y += dt * 2.6;
        const dx = surv.x - m.x, dz = surv.z - m.z;
        const d = Math.hypot(dx, dz);
        if (d < surv.magnet * 0.9) {
          m.x += (dx / Math.max(0.05, d)) * 15 * dt;
          m.z += (dz / Math.max(0.05, d)) * 15 * dt;
          m.mesh.position.set(m.x, 0.52, m.z);
        }
        if (d < 1.4) {
          const heal = Math.min(6, surv.maxHp - surv.hp);
          surv.hp = Math.min(surv.maxHp, surv.hp + 6);
          scene.remove(m.mesh);
          surv.medkits.splice(i, 1);
          addFloatText(surv.x, 1.85, surv.z, heal > 0 ? `+${Math.ceil(heal)} HP` : "HP FULL", "#7be0a8", 12);
          sfx.play("pickupMedkit");
        }
      }

      // Pickup Ornate Treasure Chests
      for (let i = surv.crates.length - 1; i >= 0; i--) {
        const cr = surv.crates[i];
        cr.mesh.rotation.y += dt * 1.4;
        const dx = surv.x - cr.x, dz = surv.z - cr.z;
        const d = Math.hypot(dx, dz);
        if (d < 1.8) {
          surv.pendingCrates += 1;
          scene.remove(cr.mesh);
          surv.crates.splice(i, 1);
          addFloatText(surv.x, 2.1, surv.z, "★ CHEST COLLECTED!", "#e8c266", 13);
          sfx.play("pickupCrate");
        }
      }

      syncHud();
    } else if (surv.state === "ready") {
      surv.x = Math.sin(globalT * 0.45) * 4.0;
      surv.z = Math.cos(globalT * 0.35) * 3.0;
      drone.root.position.set(surv.x, 0.78 + Math.sin(globalT * 3.8) * 0.07, surv.z);
      for (let i = 0; i < surv.enemies.length; i++) {
        const e = surv.enemies[i];
        const ang = globalT * 0.28 + (i / surv.enemies.length) * Math.PI * 2;
        e.x = Math.cos(ang) * 10.8;
        e.z = Math.sin(ang) * 10.8;
        e.model.root.position.set(e.x, e.yBase, e.z);
        e.model.root.rotation.y = Math.atan2(surv.x - e.x, surv.z - e.z);
        if (e.model.spinPart) e.model.spinPart.rotation.y += dt * 2.2;
        if (e.model.wingL && e.model.wingR) {
          const flap = Math.sin(globalT * 12 + e.wingPhase) * 0.52;
          e.model.wingL.rotation.z = flap;
          e.model.wingR.rotation.z = -flap;
        }
      }
    }

    // Smooth Tracking Tactical Camera across the 96m Gothic Cathedral!
    if (Math.abs(camera.fov - 48) > 0.02) {
      camera.fov = THREE.MathUtils.lerp(camera.fov, 48, 0.12);
      camera.updateProjectionMatrix();
    }
    const sx = (Math.random() - 0.5) * shakeMag;
    const sy = (Math.random() - 0.5) * shakeMag;
    const leadX = surv.vx * 0.16;
    const leadZ = surv.vz * 0.16;
    if (camRig === "close") {
      _camTarget.set(surv.x + leadX + sx, 11.2 + sy, surv.z + leadZ + 10.8);
      camera.position.lerp(_camTarget, 0.14);
      camera.lookAt(surv.x + leadX * 0.5, 0.5, surv.z + leadZ * 0.5);
    } else if (camRig === "cinema") {
      const a = globalT * 0.22;
      _camTarget.set(surv.x + Math.cos(a) * 18 + sx, 13.0 + sy, surv.z + Math.sin(a) * 18);
      camera.position.lerp(_camTarget, 0.08);
      camera.lookAt(surv.x, 0.6, surv.z);
    } else {
      // Sweeping Vampire Survivors / Hades angled isometric tactical view!
      _camTarget.set(surv.x + leadX + sx, 18.8 + sy, surv.z + leadZ + 15.6);
      camera.position.lerp(_camTarget, 0.12);
      camera.lookAt(surv.x + leadX * 0.4, 0.4, surv.z + leadZ * 0.4);
    }
  }

  /* -------------------------------------------------------------------------
     Vampire Survivors × Brotato HUD + Tactical 96m Minimap Radar!
     ------------------------------------------------------------------------- */
  function drawHud(hudCtx, W, H, camera) {
    if (surv.state !== "playing" && surv.state !== "waveclear") return;

    const eff = getEffectiveStats();
    const isNarrow = W < 540;
    const barW = isNarrow ? Math.min(116, W * 0.3) : Math.min(204, W * 0.28);

    // Full-Width Vampire Survivors Top XP Strip (razor thin 4px golden-cyan top edge!)
    hudCtx.fillStyle = "rgba(12, 16, 28, 0.88)";
    hudCtx.fillRect(0, 0, W, 5);
    hudCtx.fillStyle = "#6ecfc2";
    hudCtx.fillRect(0, 0, W * clamp(surv.xp / Math.max(1, surv.xpNext), 0, 1), 5);

    // HP Bar
    hudCtx.fillStyle = "rgba(15, 20, 34, 0.88)";
    hudCtx.fillRect(12, 14, barW, 17);
    const hpPct = clamp(surv.hp / Math.max(1, surv.maxHp), 0, 1);
    hudCtx.fillStyle = hpPct > 0.35 ? "#5ed494" : "#e66e5e";
    hudCtx.fillRect(14, 16, (barW - 4) * hpPct, 13);
    hudCtx.save();
    hudCtx.shadowColor = "rgba(8, 12, 22, 0.92)";
    hudCtx.shadowBlur = 3;
    hudCtx.fillStyle = "#ffffff";
    hudCtx.font = isNarrow ? "600 9.5px ui-monospace, monospace" : "600 10.5px ui-monospace, monospace";
    hudCtx.fillText(`HP ${Math.ceil(surv.hp)}/${surv.maxHp}`, 18, 26);

    // Linear XP Readout
    hudCtx.shadowBlur = 0;
    hudCtx.fillStyle = "rgba(15, 20, 34, 0.85)";
    hudCtx.fillRect(12, 34, barW, 13);
    hudCtx.fillStyle = "#d9ad4e";
    hudCtx.fillRect(14, 36, (barW - 4) * clamp(surv.xp / Math.max(1, surv.xpNext), 0, 1), 9);
    hudCtx.shadowBlur = 3;
    hudCtx.fillStyle = "#ffffff";
    hudCtx.font = isNarrow ? "600 8.5px ui-monospace, monospace" : "600 9.5px ui-monospace, monospace";
    hudCtx.fillText(
      isNarrow ? `LV ${surv.level} · +${eff.xpGainPct}%` : `LV ${surv.level} · ${Math.floor(surv.xp)}/${surv.xpNext} (+${eff.xpGainPct}%)`,
      18,
      44
    );
    hudCtx.restore();

    // Dash bar + Active Shrine Overdrive Buff Pills
    const dashPct = surv.dashCd <= 0 ? 1 : 1 - clamp(surv.dashCd / surv.dashCdMax, 0, 1);
    hudCtx.fillStyle = "rgba(15, 20, 34, 0.78)";
    hudCtx.fillRect(12, 50, barW, 6);
    hudCtx.fillStyle = dashPct >= 1 ? "#6ecfc2" : "#5a768a";
    hudCtx.fillRect(14, 52, (barW - 4) * dashPct, 2.5);

    let buffY = isNarrow ? 84 : 72;
    hudCtx.font = isNarrow ? "600 9px ui-monospace, monospace" : "600 10px ui-monospace, monospace";
    if (surv.frenzyTimer > 0) {
      hudCtx.fillStyle = "#ffaa5c";
      hudCtx.fillText(`⚡ FRENZY · ${surv.frenzyTimer.toFixed(1)}s`, 12, buffY);
      buffY += 13;
    }
    if (surv.midasTimer > 0) {
      hudCtx.fillStyle = "#e8c266";
      hudCtx.fillText(`◈ MIDAS 2× · ${surv.midasTimer.toFixed(1)}s`, 12, buffY);
      buffY += 13;
    }
    if (surv.globalFreezeTimer > 0) {
      hudCtx.fillStyle = "#9ef2ff";
      hudCtx.fillText(`❄ FROZEN · ${surv.globalFreezeTimer.toFixed(1)}s`, 12, buffY);
      buffY += 13;
    }
    if (surv.streak >= 5) {
      hudCtx.fillStyle = "#ff9b6a";
      hudCtx.fillText(`🔥 ${surv.streak}× STREAK`, 12, buffY);
    }

    // Top-Center Round Timer
    const secs = Math.max(0, Math.ceil(surv.waveTimeLeft));
    hudCtx.textAlign = "center";
    hudCtx.fillStyle = secs <= 5 ? "#e8c266" : "#eef4fc";
    hudCtx.font = isNarrow ? "600 13px ui-monospace, monospace" : "600 19px ui-monospace, monospace";
    hudCtx.fillText(
      isNarrow ? `W${surv.wave} · 0:${String(secs).padStart(2, "0")}` : `WAVE ${surv.wave} / ${MAX_CAMPAIGN_WAVES}  ·  0:${String(secs).padStart(2, "0")}`,
      W * 0.5,
      isNarrow ? 26 : 30
    );

    // Top-Right Credits + Kill Count + Chests
    hudCtx.textAlign = "right";
    hudCtx.fillStyle = "#e8c266";
    hudCtx.font = isNarrow ? "600 10px ui-monospace, monospace" : "600 12px ui-monospace, monospace";
    const crateTag = surv.pendingCrates > 0 ? ` ★${surv.pendingCrates}` : "";
    hudCtx.fillText(`◈ ${Math.floor(surv.credits)} · ☠ ${surv.kills}${crateTag}`, W - 12, 26);
    hudCtx.textAlign = "left";

    // Bottom-Right Tactical Minimap Radar (shows full 96m Gothic Cathedral, Shrines, Chests & Hordes!)
    if (W >= 460 && H >= 320) {
      const mapSize = 112;
      const mx = W - mapSize - 14;
      const my = H - mapSize - 14;
      const toMapX = (wx) => mx + ((wx + ARENA_HALF) / (ARENA_HALF * 2)) * mapSize;
      const toMapY = (wz) => my + ((wz + ARENA_HALF) / (ARENA_HALF * 2)) * mapSize;

      hudCtx.fillStyle = "rgba(13, 18, 30, 0.84)";
      hudCtx.fillRect(mx, my, mapSize, mapSize);
      hudCtx.strokeStyle = "rgba(173, 194, 224, 0.32)";
      hudCtx.lineWidth = 1;
      hudCtx.strokeRect(mx, my, mapSize, mapSize);

      // Subtle crosshair paths on radar
      hudCtx.strokeStyle = "rgba(198, 163, 94, 0.16)";
      hudCtx.beginPath();
      hudCtx.moveTo(mx + mapSize * 0.5, my + 8); hudCtx.lineTo(mx + mapSize * 0.5, my + mapSize - 8);
      hudCtx.moveTo(mx + 8, my + mapSize * 0.5); hudCtx.lineTo(mx + mapSize - 8, my + mapSize * 0.5);
      hudCtx.stroke();

      // Pillars (muted slate dots)
      hudCtx.fillStyle = "rgba(120, 140, 170, 0.45)";
      for (const p of pillars) hudCtx.fillRect(toMapX(p.x) - 1, toMapY(p.z) - 1, 2.5, 2.5);

      // Active Shrines (glowing diamonds!)
      for (const sh of shrines) {
        if (!sh.active) continue;
        const sx = toMapX(sh.x), sy = toMapY(sh.z);
        hudCtx.fillStyle = sh.kind === "frenzy" ? "#ff9b52" : sh.kind === "midas" ? "#e8c266" : sh.kind === "frost" ? "#6ecfc2" : "#69d89f";
        hudCtx.beginPath();
        hudCtx.moveTo(sx, sy - 4); hudCtx.lineTo(sx + 4, sy); hudCtx.lineTo(sx, sy + 4); hudCtx.lineTo(sx - 4, sy);
        hudCtx.closePath();
        hudCtx.fill();
      }

      // Treasure Chests & Special Drops
      hudCtx.fillStyle = "#f2c95e";
      for (const cr of surv.crates) hudCtx.fillRect(toMapX(cr.x) - 2.5, toMapY(cr.z) - 2.5, 5, 5);
      hudCtx.fillStyle = "#6ee2ff";
      for (const sp of surv.specialDrops) hudCtx.fillRect(toMapX(sp.x) - 2, toMapY(sp.z) - 2, 4, 4);

      // Enemy Horde Blips
      for (const e of surv.enemies) {
        const ex = toMapX(e.x), ey = toMapY(e.z);
        if (e.kind === "boss") {
          hudCtx.fillStyle = "#ff5544";
          hudCtx.beginPath(); hudCtx.arc(ex, ey, 4.2, 0, Math.PI * 2); hudCtx.fill();
        } else {
          hudCtx.fillStyle = e.kind === "heavy" || e.kind === "charger" ? "#ff9e52" : "rgba(235, 96, 84, 0.85)";
          hudCtx.fillRect(ex - 1, ey - 1, 2.2, 2.2);
        }
      }

      // Player Beacon
      hudCtx.fillStyle = "#ffffff";
      hudCtx.beginPath();
      hudCtx.arc(toMapX(surv.x), toMapY(surv.z), 3.2, 0, Math.PI * 2);
      hudCtx.fill();
      hudCtx.strokeStyle = "#6ecfc2";
      hudCtx.stroke();

      hudCtx.fillStyle = "rgba(180, 198, 224, 0.65)";
      hudCtx.font = "500 8px ui-monospace, monospace";
      hudCtx.fillText("96M CATHEDRAL", mx + 5, my + mapSize - 4);
    }

    // Center Banner
    if (surv.bannerTimer > 0 && surv.bannerText) {
      const alpha = Math.min(1, surv.bannerTimer * 1.6);
      hudCtx.save();
      hudCtx.globalAlpha = alpha;
      hudCtx.fillStyle = "rgba(13, 18, 30, 0.86)";
      hudCtx.fillRect(W * 0.5 - 245, H * 0.28 - 32, 490, 66);
      hudCtx.strokeStyle = "rgba(223, 192, 116, 0.58)";
      hudCtx.strokeRect(W * 0.5 - 245, H * 0.28 - 32, 490, 66);
      hudCtx.textAlign = "center";
      hudCtx.fillStyle = "#e8c266";
      hudCtx.font = "600 19px ui-monospace, monospace";
      hudCtx.fillText(surv.bannerText, W * 0.5, H * 0.28 - 4);
      hudCtx.fillStyle = "#dde4ef";
      hudCtx.font = "500 11.5px ui-monospace, monospace";
      hudCtx.fillText(surv.bannerSub, W * 0.5, H * 0.28 + 18);
      hudCtx.restore();
    }

    // Floating Damage & Combat Callouts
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

    const boss = surv.enemies.find((e) => e.kind === "boss");
    if (boss) {
      const bw = isNarrow ? Math.min(220, W * 0.56) : Math.min(340, W * 0.42);
      const bx = (W - bw) * 0.5;
      const by = isNarrow ? 60 : 40;
      hudCtx.fillStyle = "rgba(15, 20, 34, 0.88)";
      hudCtx.fillRect(bx, by, bw, 11);
      hudCtx.fillStyle = "#e66b5c";
      hudCtx.fillRect(bx + 2, by + 2, (bw - 4) * clamp(boss.hp / boss.maxHp, 0, 1), 7);
      hudCtx.fillStyle = "#eef4fc";
      hudCtx.font = isNarrow ? "600 8.5px ui-monospace, monospace" : "600 10px ui-monospace, monospace";
      hudCtx.textAlign = "center";
      hudCtx.fillText(`ABYSSAL DREAD WARDEN · ${4 - boss.platesBroken}/4`, W * 0.5, by + 22);
      hudCtx.textAlign = "left";
    }
  }

  function handleKeyDown(e, keys, pointer) {
    if (surv.state === "keystone") {
      if (["1", "2", "3"].includes(e.key)) { e.preventDefault(); pickKeystone(Number(e.key) - 1); return true; }
      if (e.key === "0") { e.preventDefault(); pickKeystone(-1); return true; }
    }
    if (surv.state === "crate") {
      if (e.key === "1") { e.preventDefault(); resolveCrate(true); return true; }
      if (e.key === "2") { e.preventDefault(); resolveCrate(false); return true; }
    }
    if (surv.state === "levelup") {
      if (["1", "2", "3", "4"].includes(e.key)) { e.preventDefault(); pickLevelStat(Number(e.key) - 1); return true; }
    }
    if (surv.state === "shop") {
      if (["1", "2", "3", "4"].includes(e.key)) { e.preventDefault(); buyShopSlot(Number(e.key) - 1); return true; }
      if (e.key === "r" || e.key === "R") { e.preventDefault(); rerollShop(); return true; }
      if (e.code === "Enter" || e.code === "Space") { e.preventDefault(); startNextWave(); return true; }
    }
    if (surv.state === "playing" && (e.code === "Space" || e.code === "ShiftLeft" || e.code === "ShiftRight")) {
      e.preventDefault();
      triggerDash(keys, pointer);
      return true;
    }
    return false;
  }

  ui.rerollBtn?.addEventListener("click", rerollShop);
  ui.nextWaveBtn?.addEventListener("click", startNextWave);
  ui.continueBtn?.addEventListener("click", resumeSavedRun);

  return {
    scene,
    getState: () => surv.state,
    getPos: () => ({ x: surv.x, z: surv.z }),
    reset,
    resumeSavedRun,
    update,
    drawHud,
    handleKeyDown,
    debugInspectBattlefield() {
      applyNewChassis("speedster", "boomerang");
      surv.weapons.push({ id: "flamer", tier: 3 }, { id: "chain", tier: 2 }, { id: "orbit", tier: 2 });
      surv.wave = 6;
      surv.level = 11;
      surv.xp = 68;
      surv.xpNext = xpNeededForLevel(11);
      surv.credits = 240;
      surv.kills = 87;
      surv.streak = 28;
      surv.streakTimer = 2.5;
      surv.frenzyTimer = 9.4;
      beginWavePlay();
      surv.bannerTimer = 0; // Let the gothic battlefield shine unobstructed!
      surv.x = 0;
      surv.z = -14; // Near courtyard torch pillars & North Frenzy Shrine!
      // Spawn a rich Vampire Survivors horde swarm + Boss + Treasure Chest + Gem Field!
      const ringKinds = ["spike", "spike", "heavy", "sniper", "charger", "splitter", "spike", "spike"];
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * Math.PI * 2;
        const r = 7.5 + (i % 3) * 3.4;
        materializeEnemy(surv.x + Math.cos(a) * r, surv.z + Math.sin(a) * r, ringKinds[i % ringKinds.length]);
      }
      materializeEnemy(surv.x + 8.2, surv.z - 6.8, "boss");
      spawnLootCrate(surv.x - 5.5, surv.z - 3.2);
      spawnSpecialDrop(surv.x + 5.2, surv.z + 2.8, "magnet");
      for (let g = 0; g < 18; g++) {
        const ga = (g / 18) * Math.PI * 2;
        spawnGemDrop(surv.x + Math.cos(ga) * (4 + (g % 4) * 2.2), surv.z + Math.sin(ga) * (4 + (g % 4) * 2.2), [3, 6, 10, 16][g % 4]);
      }
      syncHud();
    },
    debugOpenShop() {
      applyNewChassis("investor", "boomerang");
      surv.weapons.push({ id: "flamer", tier: 2 }, { id: "chain", tier: 2 });
      surv.keystonesOwned.ks_midas = true;
      surv.credits = 148;
      surv.wave = 5;
      surv.level = 9;
      surv.pendingKeystones = 0;
      surv.pendingLevelUps = 0;
      surv.pendingCrates = 0;
      surv.lastPayoutSummary = "Wave +◈60 · Harvest +◈32 · Interest(25%) +◈30";
      surv.shopOffers = rollShopOffers(6, [], surv.luck, surv.discountPct, surv.weapons, surv.keystonesOwned);
      surv.state = "shop";
      persistRun();
      if (ui.overlayEl) { ui.overlayEl.classList.add("is-hidden"); ui.overlayEl.classList.remove("is-picker-mode"); }
      if (ui.chassisPickerEl) ui.chassisPickerEl.hidden = true;
      if (ui.weaponStarterPickerEl) ui.weaponStarterPickerEl.hidden = true;
      if (ui.continueBtn) ui.continueBtn.hidden = true;
      renderIntermissionModal();
      if (ui.upgradeModal) ui.upgradeModal.hidden = false;
      syncHud();
      onUiStateChange?.();
    },
    debugOpenKeystone() {
      applyNewChassis("onearmed", "laser");
      surv.credits = 95;
      surv.wave = 3;
      surv.level = 6;
      surv.pendingKeystones = 1;
      surv.pendingCrates = 0;
      surv.pendingLevelUps = 0;
      surv.shopOffers = rollShopOffers(4, [], surv.luck, surv.discountPct, surv.weapons, surv.keystonesOwned);
      if (ui.overlayEl) { ui.overlayEl.classList.add("is-hidden"); ui.overlayEl.classList.remove("is-picker-mode"); }
      if (ui.chassisPickerEl) ui.chassisPickerEl.hidden = true;
      if (ui.weaponStarterPickerEl) ui.weaponStarterPickerEl.hidden = true;
      if (ui.continueBtn) ui.continueBtn.hidden = true;
      advanceIntermissionPhase();
    },
    debugOpenCrate() {
      applyNewChassis("investor");
      surv.credits = 80;
      surv.wave = 2;
      surv.pendingKeystones = 0;
      surv.pendingCrates = 1;
      surv.pendingLevelUps = 0;
      surv.shopOffers = rollShopOffers(3, [], surv.luck, surv.discountPct, surv.weapons, surv.keystonesOwned);
      if (ui.overlayEl) { ui.overlayEl.classList.add("is-hidden"); ui.overlayEl.classList.remove("is-picker-mode"); }
      if (ui.chassisPickerEl) ui.chassisPickerEl.hidden = true;
      if (ui.weaponStarterPickerEl) ui.weaponStarterPickerEl.hidden = true;
      if (ui.continueBtn) ui.continueBtn.hidden = true;
      advanceIntermissionPhase();
    },
    debugVerifyMath() {
      return {
        arenaMeters: ARENA_HALF * 2,
        pillars: pillars.length,
        shrines: shrines.length,
        characters: STARTER_CHASSIS.length,
        weapons: WEAPONS_CATALOG.length,
        keystones: KEYSTONE_TALENTS.length,
      };
    },
  };
}
