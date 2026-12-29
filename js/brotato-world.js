/* Brotato-Style Full-Depth 3D Silicon Survivors World (v3)
   - 10 Radically Distinct Characters (One-Armed Titan, Blood Demon, Quant Investor, Chaos Gambler,
     Hyper Speedster, Ramming Bull, Swarm Magnet, Swarm Engineer, Glass Prodigy, Balanced Core)
   - 11 Distinct 3D Weapons across 4 Brotato Set Classes (BALLISTIC / TECH / AOE / ELEMENTAL)
     including Thermal Flamer (burn cone) & Recursive Boomerang (piercing returning chakrams)
   - 10 Ultra-Strong Keystone Talents (超强天赋与代价) drafted at Milestone Waves (3/6/9/12/15) & rare shop slots
   - Smooth Linear XP Curve (14 + (L-1)*10) + Wave-Scaled Monster XP/Credit Drops (1 + (W-1)*0.48)
   - 6 Diverse Enemy Archetypes: Spike, Heavy, Sniper (laser aim + dodgeable orb), Charger (telegraphed rush),
     Splitter (splits into 3 Mini Shards), and Armored Boss (radial bullet rings + destructible plates)
   - Full Auto-Save, 20-Wave Campaign (+ Endless), Finance/Interest/Harvesting & Web Audio SFX */

import * as THREE from "./vendor/three/three.module.min.js";
import { RoundedBoxGeometry } from "./vendor/three/geometries/RoundedBoxGeometry.js";
import { FractureSystem } from "./pbr-studio.js";
import { buildNpuDrone, buildSiliconEnemy } from "./arcade3d-models.js";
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

export function createBrotatoWorld({ maps, mats, envProbes, ui, helpers }) {
  const { sfx, setHud, unlockPatch, addShake } = helpers;
  const SURV_BEST_KEY = "yl_silicon_survivors_best_v1";
  let survBest = Number(localStorage.getItem(SURV_BEST_KEY) || 0) || 0;

  /* -------------------------------------------------------------------------
     Eye-Friendly Calm Matte Studio Silicon Arena
     ------------------------------------------------------------------------- */
  const scene = new THREE.Scene();
  scene.environment = envProbes.silicon;
  scene.background = new THREE.Color(0x131a27);
  scene.fog = new THREE.FogExp2(0x131a27, 0.0115);

  const keyLight = new THREE.DirectionalLight(0xeef4ff, 1.9);
  keyLight.position.set(14, 28, 14);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.near = 4;
  keyLight.shadow.camera.far = 70;
  keyLight.shadow.camera.left = -22;
  keyLight.shadow.camera.right = 22;
  keyLight.shadow.camera.top = 22;
  keyLight.shadow.camera.bottom = -22;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xdcc28c, 0.78);
  rimLight.position.set(-16, 14, -14);
  scene.add(rimLight);
  scene.add(new THREE.HemisphereLight(0xa0bad8, 0x1a2233, 0.92));

  const dieMat = new THREE.MeshStandardMaterial({
    map: maps.silicon.map,
    roughnessMap: maps.silicon.roughnessMap,
    normalMap: maps.silicon.normalMap,
    normalScale: new THREE.Vector2(0.28, 0.28),
    metalness: 0.14,
    roughness: 0.88,
  });
  const dieFloor = new THREE.Mesh(new THREE.PlaneGeometry(76, 76), dieMat);
  dieFloor.rotation.x = -Math.PI / 2;
  dieFloor.receiveShadow = true;
  scene.add(dieFloor);

  const ARENA_R = 17.5;
  const perimeterRing = new THREE.Mesh(new THREE.TorusGeometry(ARENA_R + 0.55, 0.13, 10, 64), mats.copper);
  perimeterRing.rotation.x = Math.PI / 2;
  perimeterRing.position.y = 0.14;
  scene.add(perimeterRing);

  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2;
    const dist = ARENA_R + 2.8 + (i % 2) * 1.4;
    const capH = 1.5 + (i % 3) * 0.9;
    const smd = new THREE.Mesh(new RoundedBoxGeometry(2.1, capH, 1.3, 3, 0.08), i % 2 === 0 ? mats.titaniumDark : mats.carbon);
    smd.position.set(Math.cos(ang) * dist, capH * 0.5, Math.sin(ang) * dist);
    smd.rotation.y = -ang;
    smd.castShadow = true;
    smd.receiveShadow = true;
    scene.add(smd);
    const endCap = new THREE.Mesh(new THREE.BoxGeometry(2.14, capH * 0.18, 1.34), mats.goldTrim);
    endCap.position.set(Math.cos(ang) * dist, capH * 0.86, Math.sin(ang) * dist);
    endCap.rotation.y = -ang;
    scene.add(endCap);
  }

  // Player Hexagon NPU Drone + 3D Firewall Energy Dome + Orbital Blade Track Ring
  const drone = buildNpuDrone(mats);
  drone.root.position.y = 0.72;
  scene.add(drone.root);

  const shieldDome = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.42, 1),
    new THREE.MeshBasicMaterial({ color: 0x6ecfc2, wireframe: true, transparent: true, opacity: 0.34 })
  );
  shieldDome.visible = false;
  drone.root.add(shieldDome);

  const orbitTrack = new THREE.Mesh(
    new THREE.TorusGeometry(2.75, 0.025, 8, 48),
    new THREE.MeshBasicMaterial({ color: 0xdfc074, transparent: true, opacity: 0.35 })
  );
  orbitTrack.rotation.x = Math.PI / 2;
  orbitTrack.position.y = 0.78;
  orbitTrack.visible = false;
  scene.add(orbitTrack);

  // Up to 8 Blazing Multi-Agent Plasma Blades
  const orbiterMeshes = [];
  const bladeGeo = new THREE.OctahedronGeometry(0.42, 0);
  bladeGeo.scale(1.45, 0.45, 0.85);
  for (let i = 0; i < 8; i++) {
    const om = new THREE.Mesh(bladeGeo, mats.goldHDR);
    om.visible = false;
    scene.add(om);
    orbiterMeshes.push(om);
  }

  const fracture = new FractureSystem(scene, 280);

  // Reusable Geometries & Materials
  const boltGeo = new THREE.CapsuleGeometry(0.14, 0.64, 6, 10);
  boltGeo.rotateX(Math.PI / 2);
  const pelletGeo = new THREE.SphereGeometry(0.16, 8, 8);
  const missileGeo = new THREE.ConeGeometry(0.18, 0.72, 8);
  missileGeo.rotateX(Math.PI / 2);
  const flameGeo = new THREE.SphereGeometry(0.32, 8, 8);
  const flameMatBase = new THREE.MeshStandardMaterial({
    color: 0xff9a44,
    emissive: 0xff5a1f,
    emissiveIntensity: 1.75,
    roughness: 0.35,
    transparent: true,
    opacity: 0.88,
  });
  const boomerRingGeo = new THREE.TorusGeometry(0.68, 0.11, 8, 24);
  boomerRingGeo.rotateX(Math.PI / 2);
  const boomerBladeGeo = new THREE.BoxGeometry(1.36, 0.08, 0.2);
  const enemyBulletGeo = new THREE.SphereGeometry(0.28, 10, 10);
  const enemyBulletMat = new THREE.MeshStandardMaterial({
    color: 0xff9f5a,
    emissive: 0xff5428,
    emissiveIntensity: 2.1,
    roughness: 0.25,
  });
  const xpGeo = new THREE.OctahedronGeometry(0.26, 0);
  const medGeo = new THREE.BoxGeometry(0.48, 0.24, 0.48);
  const crateGeo = new RoundedBoxGeometry(0.66, 0.66, 0.66, 2, 0.08);
  const cacheGeo = new THREE.CylinderGeometry(0.42, 0.56, 1.35, 6);
  const beamCoreGeo = new THREE.CylinderGeometry(0.28, 0.28, 28, 12);
  beamCoreGeo.rotateZ(Math.PI / 2);
  const beamHaloGeo = new THREE.CylinderGeometry(0.62, 0.62, 28, 12);
  beamHaloGeo.rotateZ(Math.PI / 2);
  const novaGeo = new THREE.TorusGeometry(1.0, 0.11, 10, 48);
  novaGeo.rotateX(Math.PI / 2);
  const blastGeo = new THREE.SphereGeometry(1.0, 14, 10);
  const teleRingGeo = new THREE.RingGeometry(0.68, 0.86, 24);
  teleRingGeo.rotateX(-Math.PI / 2);
  const teleCrossGeo = new THREE.PlaneGeometry(1.1, 0.14);
  teleCrossGeo.rotateX(-Math.PI / 2);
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

  /* -------------------------------------------------------------------------
     Full Brotato v3 Run State
     ------------------------------------------------------------------------- */
  let selectedChassisId = "balanced";
  let selectedWeaponId = "railgun";

  const surv = {
    state: "ready", // "ready" | "playing" | "waveclear" | "keystone" | "crate" | "levelup" | "shop" | "gameover"
    chassisId: "balanced",
    trait: "balanced",
    maxSlots: 6,
    wave: 1,
    waveDuration: 22,
    waveTimeLeft: 22,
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
    boltSpeed: 30,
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
    magnet: 5.8,
    dashCd: 0,
    dashCdMax: 1.9,
    dashTimer: 0,
    dashDirX: 0,
    dashDirZ: 0,
    invuln: 0,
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
    spawnCd: 0.55,
    bossSpawnedThisWave: false,
    enemies: [],
    enemyBullets: [],
    caches: [],
    telegraphs: [],
    bolts: [],
    flames: [],
    boomerangs: [],
    missiles: [],
    drops: [],
    medkits: [],
    crates: [],
    turrets: [],
    beams: [],
    arcs: [],
    novas: [],
    vortices: [],
    blasts: [],
    floats: [],
  };

  /* Live Derived Combat Stats (Base + Active Weapon Class Set Bonuses + Speedster Scaling) */
  function getEffectiveStats() {
    const setB = computeWeaponSetStats(surv.weapons, surv.setMastery);
    const movePct = surv.movePct + setB.movePct;
    const speedsterDmg = surv.trait === "speedster" ? Math.max(0, Math.round(movePct * 1.5)) : 0;
    return {
      setB,
      movePct,
      speedsterDmg,
      dmgPct: surv.dmgPct + setB.dmgPct + speedsterDmg,
      aspdPct: Math.max(-55, surv.aspdPct + setB.aspdPct),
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
    saveBrotatoRun(serializeRun());
  }

  function addFloatText(x, y, z, text, color = "#dde4ef", size = 11) {
    if (surv.floats.length > 30) surv.floats.shift();
    surv.floats.push({ x, y, z, text, color, size, life: 0.85, maxLife: 0.85 });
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
    for (const e of surv.enemies) {
      removeEnemyAimLine(e);
      scene.remove(e.model.root);
    }
    for (const eb of surv.enemyBullets) scene.remove(eb.mesh);
    for (const ca of surv.caches) scene.remove(ca.group);
    for (const tg of surv.telegraphs) { scene.remove(tg.group); tg.mat.dispose(); }
    for (const b of surv.bolts) scene.remove(b.mesh);
    for (const fl of surv.flames) { scene.remove(fl.mesh); fl.mat.dispose(); }
    for (const bm of surv.boomerangs) scene.remove(bm.mesh);
    for (const ms of surv.missiles) scene.remove(ms.mesh);
    for (const g of surv.drops) scene.remove(g.mesh);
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
    surv.caches = [];
    surv.telegraphs = [];
    surv.bolts = [];
    surv.flames = [];
    surv.boomerangs = [];
    surv.missiles = [];
    surv.drops = [];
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

  function spawnDataCaches(count) {
    for (let i = 0; i < count; i++) {
      const ang = (i / Math.max(1, count)) * Math.PI * 2 + Math.random() * 0.7;
      const rad = 6.2 + Math.random() * 8.2;
      const cx = Math.cos(ang) * rad;
      const cz = Math.sin(ang) * rad;
      const group = new THREE.Group();
      const body = new THREE.Mesh(cacheGeo, mats.titanium);
      body.position.y = 0.68;
      body.castShadow = true;
      group.add(body);
      const cap = new THREE.Mesh(new THREE.OctahedronGeometry(0.46, 0), mats.greenHDR);
      cap.position.y = 1.52;
      group.add(cap);
      group.position.set(cx, 0, cz);
      scene.add(group);
      surv.caches.push({ x: cx, z: cz, hp: 3.5 + surv.wave * 0.6, radius: 0.75, group, cap });
    }
  }

  function rebuildTurretsForWave() {
    for (const t of surv.turrets) scene.remove(t.root);
    surv.turrets = [];
    const turretWeps = surv.weapons.filter((w) => w.id === "turret");
    turretWeps.forEach((w, idx) => {
      const ang = (idx / Math.max(1, turretWeps.length)) * Math.PI * 2 + Math.PI / 4;
      const dist = 5.0 + (idx % 2) * 2.2;
      const tx = Math.cos(ang) * dist;
      const tz = Math.sin(ang) * dist;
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
      "Best", String(Math.floor(survBest))
    );
  }

  /* -------------------------------------------------------------------------
     Telegraphed Red X Spawner & 6 Enemy Archetypes
     ------------------------------------------------------------------------- */
  function queueTelegraphedSpawn(kind = "spike") {
    let ex = 0, ez = 0;
    for (let tries = 0; tries < 8; tries++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = 5.5 + Math.random() * (ARENA_R - 6.8);
      ex = Math.cos(ang) * rad;
      ez = Math.sin(ang) * rad;
      if (Math.hypot(ex - surv.x, ez - surv.z) > 6.2) break;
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
    group.position.set(ex, 0.06, ez);
    if (kind === "boss") group.scale.setScalar(2.1);
    else if (kind === "heavy" || kind === "charger") group.scale.setScalar(1.3);
    scene.add(group);
    surv.telegraphs.push({ x: ex, z: ez, kind, timer: 1.0, maxTimer: 1.0, group, mat });
  }

  function materializeEnemy(x, z, kind) {
    const model = buildSiliconEnemy(kind, mats);
    model.root.position.set(x, kind === "boss" ? 1.05 : kind === "mini" ? 0.52 : 0.72, z);
    scene.add(model.root);
    const scaleW = (1 + (surv.wave - 1) * 0.25) * surv.enemyHpMult;
    const baseHp =
      kind === "boss" ? 44 :
      kind === "heavy" ? 5.8 :
      kind === "splitter" ? 4.2 :
      kind === "charger" ? 4.0 :
      kind === "sniper" ? 2.8 :
      kind === "mini" ? 1.25 : 2.0;
    const hp = baseHp * scaleW;
    const baseSpeed =
      kind === "boss" ? 2.8 :
      kind === "heavy" ? 2.95 :
      kind === "sniper" ? 3.2 :
      kind === "charger" ? 3.4 :
      kind === "splitter" ? 3.3 :
      kind === "mini" ? Math.min(7.2, 5.2 + surv.wave * 0.18) :
      Math.min(6.2, 3.7 + surv.wave * 0.18);

    surv.enemies.push({
      kind,
      x,
      z,
      hp,
      maxHp: hp,
      contactDmg: kind === "boss" ? 6 : kind === "heavy" || kind === "charger" ? 4 : kind === "mini" ? 2 : 3,
      radius: kind === "boss" ? 2.15 : kind === "heavy" ? 0.95 : kind === "splitter" || kind === "charger" ? 0.85 : kind === "mini" ? 0.48 : 0.68,
      speed: baseSpeed * surv.enemySpeedMult,
      chill: 0,
      stun: 0,
      burn: 0,
      burnTick: 0,
      burnDps: 0,
      // AI state for Sniper, Charger & Boss ranged attacks
      aiCd: kind === "sniper" ? 1.4 + Math.random() * 0.8 : kind === "charger" ? 1.6 + Math.random() * 0.7 : 2.8,
      aiPhase: "move", // "move" | "aim" | "charge"
      aiTimer: 0,
      aimDirX: 0,
      aimDirZ: 0,
      aimLine: null,
      model,
      platesBroken: 0,
    });
  }

  function spawnEnemyBullet(x, z, vx, vz, dmg) {
    const mesh = new THREE.Mesh(enemyBulletGeo, enemyBulletMat);
    mesh.position.set(x, 0.85, z);
    scene.add(mesh);
    surv.enemyBullets.push({ x, z, vx, vz, dmg, life: 3.4, mesh });
  }

  /* -------------------------------------------------------------------------
     Supercharged 3D Weapon FX & Combat Helpers
     ------------------------------------------------------------------------- */
  function spawnVortexAt(x, z, tier, pm, life = 3.2) {
    const vg = new THREE.Group();
    const disc = new THREE.Mesh(new THREE.TorusGeometry(2.4 + tier * 0.32, 0.15, 10, 36), mats.goldHDR);
    disc.rotation.x = Math.PI / 2;
    vg.add(disc);
    vg.add(new THREE.Mesh(new THREE.SphereGeometry(0.72, 16, 12), mats.carbon));
    vg.position.set(x, 0.55, z);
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
      mesh.position.set(x, 0.36 + rIdx * 0.12, z);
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
        e.x = clamp(e.x + (dx / d) * push, -ARENA_R + 1, ARENA_R - 1);
        e.z = clamp(e.z + (dz / d) * push, -ARENA_R + 1, ARENA_R - 1);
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
      new THREE.Vector3(x1, 0.9, z1),
      new THREE.Vector3(mx1, 1.32, mz1),
      new THREE.Vector3(mx2, 1.12, mz2),
      new THREE.Vector3(x2, 0.9, z2),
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
    mesh.position.set(x, 0.72, z);
    mesh.scale.setScalar(0.5);
    scene.add(mesh);
    surv.blasts.push({ mesh, mat, maxR: scaledR, life: 0.28, maxLife: 0.28 });
    fracture.burst(new THREE.Vector3(x, 0.85, z), 0xf0b858, 12, 8.2, 0.1, 15);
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
      group.position.set(surv.x + bx * 14, 0.88, surv.z + bz * 14);
      group.rotation.y = -a;
      const thick = 1.0 + tier * 0.25;
      group.scale.set(1, thick, thick);
      scene.add(group);
      surv.beams.push({ group, coreMat, haloMat, life: 0.32, maxLife: 0.32 });

      for (let j = surv.enemies.length - 1; j >= 0; j--) {
        const e = surv.enemies[j];
        if (!e) continue;
        const rx = e.x - surv.x, rz = e.z - surv.z;
        const along = rx * bx + rz * bz;
        const perp = Math.abs(-rx * bz + rz * bx);
        if (along > 0 && along < 28 && perp < e.radius + 1.35 + tier * 0.22) {
          e.x = clamp(e.x + bx * 1.35, -ARENA_R + 1, ARENA_R - 1);
          e.z = clamp(e.z + bz * 1.35, -ARENA_R + 1, ARENA_R - 1);
          damageEnemy(e, j, 4.8 * pm, true);
        }
      }
    }
    addShake(0.16);
    sfx.play("shootLaser");
  }

  function spawnLootCrate(x, z) {
    if (surv.crates.length >= 4) return;
    const cm = new THREE.Mesh(crateGeo, mats.goldHDR);
    cm.position.set(x, 0.62, z);
    scene.add(cm);
    surv.crates.push({ x, z, mesh: cm });
  }

  function damageDataCache(ca, idx, dmg) {
    ca.hp -= dmg;
    fracture.burst(new THREE.Vector3(ca.x, 0.9, ca.z), 0x6ecfc2, 6, 5.5, 0.1, 14);
    if (ca.hp <= 0) {
      fracture.burst(new THREE.Vector3(ca.x, 0.9, ca.z), 0x7be0a8, 16, 7.2, 0.1, 14);
      const mm = new THREE.Mesh(medGeo, mats.greenHDR);
      mm.position.set(ca.x + 0.5, 0.48, ca.z);
      scene.add(mm);
      surv.medkits.push({ x: ca.x + 0.5, z: ca.z, mesh: mm });
      if (Math.random() < Math.min(0.85, 0.42 + surv.luck * 0.008)) {
        spawnLootCrate(ca.x - 0.5, ca.z);
        addFloatText(ca.x, 1.8, ca.z, "LOOT CRATE!", "#e8c266", 12);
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

  function damageEnemy(e, idx, rawDmg, allowCrit = true, knockX = 0, knockZ = 0) {
    if (!e || surv.enemies[idx] !== e) {
      idx = surv.enemies.indexOf(e);
      if (idx < 0) return false;
    }
    const eff = getEffectiveStats();
    let dmg = rawDmg * Math.max(0.35, 1 + eff.dmgPct / 100);
    const isElite = e.kind === "heavy" || e.kind === "charger" || e.kind === "boss";
    if (isElite && surv.bossDmgPct > 0) {
      dmg *= 1 + surv.bossDmgPct / 100;
    }
    let isCrit = false;
    if (allowCrit && Math.random() < eff.critPct / 100) {
      isCrit = true;
      dmg *= surv.critMult;
      fracture.burst(new THREE.Vector3(e.x, 0.9, e.z), 0xdfc074, 7, 6.5, 0.1, 14);
      addFloatText(e.x, 1.55, e.z, `CRIT ${dmg.toFixed(1)}!`, "#e8c266", 12);
      sfx.play("hitCrit");
    }
    if (surv.frostLevel > 0) e.chill = 2.8;
    if (knockX || knockZ) {
      const kMult = e.kind === "boss" ? 0.18 : e.kind === "heavy" || e.kind === "charger" ? 0.48 : 1.0;
      e.x = clamp(e.x + knockX * kMult, -ARENA_R + 1, ARENA_R - 1);
      e.z = clamp(e.z + knockZ * kMult, -ARENA_R + 1, ARENA_R - 1);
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
          fracture.burst(wp, 0x9ab0cc, 18, 9.2, 0.12, 16);
          addShake(0.24);
          sfx.play("explosion");
        }
        e.platesBroken++;
      }
    }

    if (e.hp <= 0) {
      const col = e.kind === "boss" ? 0xdfc074 : e.kind === "splitter" ? 0x6ecfc2 : e.kind === "heavy" || e.kind === "charger" ? 0xe8a866 : 0xe67262;
      fracture.burst(new THREE.Vector3(e.x, 0.85, e.z), col, e.kind === "boss" ? 42 : 14, e.kind === "boss" ? 11 : 7.0, 0.1, 16);
      addShake(e.kind === "boss" ? 0.36 : isCrit ? 0.11 : 0.05);
      sfx.play(e.kind === "boss" ? "explosion" : "enemyShatter");

      // Wave-Scaled Monster XP & Credit Drops (Stronger late-wave enemies drop MUCH more!)
      const dropScale = waveDropMultiplier(surv.wave);
      const dropCfg =
        e.kind === "boss" ? { count: 8, base: 6.0 } :
        e.kind === "heavy" ? { count: 3, base: 3.6 } :
        e.kind === "charger" || e.kind === "splitter" ? { count: 2, base: 2.8 } :
        e.kind === "mini" ? { count: 1, base: 1.6 } :
        { count: 1, base: 2.5 };
      const orbVal = Math.max(2, Math.round(dropCfg.base * dropScale));

      for (let d = 0; d < dropCfg.count; d++) {
        const xm = new THREE.Mesh(xpGeo, mats.goldHDR);
        const ox = (Math.random() - 0.5) * 1.25;
        const oz = (Math.random() - 0.5) * 1.25;
        xm.position.set(e.x + ox, 0.52, e.z + oz);
        scene.add(xm);
        surv.drops.push({ x: e.x + ox, z: e.z + oz, mesh: xm, val: orbVal });
      }

      if (isElite && surv.eliteBounty > 0) {
        surv.credits += surv.eliteBounty;
        addFloatText(e.x, 1.9, e.z, `+◈ ${surv.eliteBounty} BOUNTY`, "#e8c266", 11);
      }

      // Singularity Dash Keystone: Elite kills instantly reset Dash!
      if (isElite && surv.dashBlackHole && surv.dashCd > 0) {
        surv.dashCd = 0;
        addFloatText(surv.x, 1.9, surv.z, "DASH RESET!", "#6ecfc2", 11);
      }

      // Splitter Archetype: Splits into 3 fast Mini-Shards on death!
      if (e.kind === "splitter" && surv.enemies.length < 48) {
        for (let m = 0; m < 3; m++) {
          const ang = (m / 3) * Math.PI * 2 + Math.random() * 0.5;
          const mx = clamp(e.x + Math.cos(ang) * 1.2, -ARENA_R + 1, ARENA_R - 1);
          const mz = clamp(e.z + Math.sin(ang) * 1.2, -ARENA_R + 1, ARENA_R - 1);
          materializeEnemy(mx, mz, "mini");
        }
      }

      // Luck-scaled Medkit & Golden Loot Crate drops!
      const luckBonus = surv.luck * 0.004;
      if (e.kind === "boss" || (isElite && Math.random() < Math.min(0.65, 0.22 + luckBonus))) {
        spawnLootCrate(e.x, e.z);
        addFloatText(e.x, 2.0, e.z, "LOOT CRATE!", "#e8c266", 12);
      } else if (Math.random() < Math.min(0.45, (isElite ? 0.36 : 0.075) + luckBonus) && surv.medkits.length < 7) {
        const mm = new THREE.Mesh(medGeo, mats.greenHDR);
        mm.position.set(e.x, 0.48, e.z);
        scene.add(mm);
        surv.medkits.push({ x: e.x, z: e.z, mesh: mm });
      }

      // Blood Demon Passive (+1 Max HP permanently every 12 kills!)
      if (surv.trait === "demon") {
        surv.demonKills += 1;
        if (surv.demonKills >= 12) {
          surv.demonKills = 0;
          surv.maxHp += 1;
          surv.hp = Math.min(surv.maxHp, surv.hp + 1);
          addFloatText(surv.x, 2.0, surv.z, "+1 MAX HP!", "#ff8874", 12);
        }
      }

      // Blood Pact Keystone (Every 5 kills heals +3 HP & +1% permanent Damage!)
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

      const pts = Math.round((e.kind === "boss" ? 200 : isElite ? 40 : 16) * dropScale);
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

  /* Shared Player Hit Resolution (Melee + Sniper/Boss Plasma Orbs) */
  function applyPlayerHit(rawDmg) {
    if (surv.invuln > 0 || surv.state !== "playing") return false;
    const eff = getEffectiveStats();
    if (Math.random() < eff.dodge / 100) {
      surv.invuln = 0.65;
      addFloatText(surv.x, 1.8, surv.z, "DODGE!", "#6ecfc2", 12);
      sfx.play("dodge");
      return false;
    }
    if (surv.shieldReady) {
      surv.shieldReady = false;
      surv.shieldCd = Math.max(4.5, 10 - surv.shieldLevel * 1.5);
      surv.invuln = 0.9;
      fracture.burst(new THREE.Vector3(surv.x, 0.9, surv.z), 0x6ecfc2, 18, 8.5, 0.1, 15);
      addFloatText(surv.x, 1.8, surv.z, "SHIELD BLOCK!", "#6ecfc2", 12);
      sfx.play("shieldBlock");
      return false;
    }
    const dmgTaken = Math.max(1, Math.round(rawDmg * (1 - eff.armor / 100)));
    surv.hp = Math.max(0, surv.hp - dmgTaken);
    surv.invuln = 1.2;
    addShake(0.3);
    fracture.burst(new THREE.Vector3(surv.x, 0.9, surv.z), 0xe68674, 14, 7.5, 0.1, 16);
    addFloatText(surv.x, 1.8, surv.z, `−${dmgTaken} HP`, "#e68674", 12);
    sfx.play("playerHit");

    // Ramming Bull Character Passive: taking hits triggers an instant 9m Counter-Nova!
    if (surv.trait === "bull") {
      spawnShockwaveNova(surv.x, surv.z, 9.0, 5.2 + surv.maxHp * 0.14, 5.5);
      addFloatText(surv.x, 2.2, surv.z, "COUNTER NOVA!", "#e8c266", 13);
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
      if (ui.overlayKicker) ui.overlayKicker.textContent = `RUN ENDED · WAVE ${surv.wave} / ${MAX_CAMPAIGN_WAVES} · LV ${surv.level}`;
      if (ui.overlayTitle) ui.overlayTitle.textContent = `Score ${Math.floor(surv.score)}`;
      if (ui.overlayCopy) ui.overlayCopy.textContent = `Try Ramming Bull (44 HP Counter-Nova), One-Armed Titan (2.4×), or Quant Investor. Best: ${Math.floor(survBest)}.`;
      if (ui.startBtn) ui.startBtn.textContent = "Start New Run";
      return true;
    }
    return false;
  }

  /* -------------------------------------------------------------------------
     True Brotato Wave Clear Sequence:
     Vacuum -> Harvesting & Piggy Bank Interest -> Milestone Keystone -> Crates -> Level-Up -> Shop!
     ------------------------------------------------------------------------- */
  function startWaveClearSequence() {
    surv.state = "waveclear";
    surv.waveClearTimer = 1.15;

    for (const e of surv.enemies) {
      removeEnemyAimLine(e);
      fracture.burst(new THREE.Vector3(e.x, 0.85, e.z), 0xdfc074, 8, 5.2, 0.1, 14);
      scene.remove(e.model.root);
    }
    surv.enemies = [];
    for (const eb of surv.enemyBullets) scene.remove(eb.mesh);
    surv.enemyBullets = [];
    for (const tg of surv.telegraphs) { scene.remove(tg.group); tg.mat.dispose(); }
    surv.telegraphs = [];

    const eff = getEffectiveStats();
    const waveBonus = 20 + surv.wave * 8;
    const harvestPay = Math.round(eff.harvesting);
    const interestPay = surv.interestPct > 0 ? Math.round(surv.credits * (surv.interestPct / 100)) : 0;

    if (surv.harvesting > 0) surv.harvesting = Math.round(surv.harvesting * 1.06 + 1);
    surv.credits += waveBonus + harvestPay + interestPay;

    // Harvesting also feeds linear XP scaled by XP Gain %!
    grantXp(harvestPay * (1 + eff.xpGainPct / 100));

    const parts = [`Wave +◈${waveBonus}`];
    if (harvestPay > 0) parts.push(`Harvest +◈${harvestPay}`);
    if (interestPay > 0) parts.push(`Interest(${surv.interestPct}%) +◈${interestPay}`);

    // Swarm Engineer Passive: Free Turret every 3 Waves!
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
    for (const d of surv.drops) {
      surv.credits += Math.round(d.val * (1 + surv.creditGainPct / 100));
      grantXp(d.val * (1 + eff.xpGainPct / 100));
      scene.remove(d.mesh);
    }
    surv.drops = [];
    for (const cr of surv.crates) {
      surv.pendingCrates += 1;
      scene.remove(cr.mesh);
    }
    surv.crates = [];
    for (const m of surv.medkits) scene.remove(m.mesh);
    surv.medkits = [];
    for (const ca of surv.caches) scene.remove(ca.group);
    surv.caches = [];

    // Milestone Waves (3, 6, 9, 12, 15, 20...) grant a Free Keystone Talent Draft!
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
  }

  /* Smooth Linear XP Curve (fixes exponential late-game wall!) */
  function grantXp(amount) {
    surv.xp += amount;
    while (surv.xp >= surv.xpNext) {
      surv.xp -= surv.xpNext;
      surv.level += 1;
      surv.pendingLevelUps += 1;
      surv.xpNext = xpNeededForLevel(surv.level);
      addFloatText(surv.x, 2.0, surv.z, `LEVEL ${surv.level}!`, "#e8c266", 13);
      sfx.play("levelUp");
    }
  }

  /* -------------------------------------------------------------------------
     Brotato 2-Pane Intermission Modal:
     0) Milestone Keystone Talent Draft (超强天赋与代价)
     1) Loot Crate Claim / Recycle
     2) Level-Up Stat Picker (4 cards)
     3) 4-Slot Brotato Shop + Weapon Class Set Bonuses Sidebar
     ------------------------------------------------------------------------- */
  function renderSidePanel() {
    const eff = getEffectiveStats();
    if (ui.heroBadgeEl) {
      const ch = STARTER_CHASSIS.find((c) => c.id === surv.chassisId) || STARTER_CHASSIS[0];
      const portrait = HERO_PORTRAITS[ch.id] || HERO_PORTRAITS.balanced;
      ui.heroBadgeEl.innerHTML =
        `<img class="hero-side-avatar" src="${portrait}" alt="${ch.name}" width="38" height="38" decoding="async" />` +
        `<div class="hero-side-meta"><strong>${ch.name}</strong><span>${ch.tag} · LV ${surv.level}</span></div>`;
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

    // Active Weapon Class Set Bonuses + Keystone Badges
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
      const ksIds = Object.keys(surv.keystonesOwned);
      for (const kid of ksIds) {
        const ks = KEYSTONE_TALENTS.find((k) => k.id === kid);
        if (ks) {
          badges.push(`<span class="set-badge is-keystone" title="${ks.pros.join(" · ")}">★ ${ks.name}</span>`);
        }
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

    // Phase 0: Milestone Keystone Talent Draft (超强天赋与代价!)
    if (surv.state === "keystone") {
      if (ui.upgradeKickerEl) {
        ui.upgradeKickerEl.textContent = `★ MILESTONE WAVE ${surv.wave} · PICK 1 ULTRA-STRONG KEYSTONE TALENT (OR SKIP)`;
      }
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
                  `<div class="upg-foot">` +
                    `<button type="button" class="upg-buy-btn is-keystone-btn" data-ks-idx="${idx}">[${idx + 1}] Bind Keystone</button>` +
                  `</div>` +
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

    // Phase A: Brotato Loot Crate Claim / Recycle
    if (surv.state === "crate" && surv.activeCrateItem) {
      const it = surv.activeCrateItem;
      const tm = TIER_META[it.tier] || TIER_META[1];
      const recVal = Math.round(it.price * 0.65 * (1 + surv.recyclePct / 100));
      if (ui.upgradeKickerEl) {
        ui.upgradeKickerEl.textContent = `LOOT CRATE FOUND (${surv.pendingCrates} LEFT) · TAKE FREE ITEM OR RECYCLE`;
      }
      if (ui.rerollBtn) ui.rerollBtn.hidden = true;
      if (ui.nextWaveBtn) ui.nextWaveBtn.hidden = true;
      if (ui.upgradeCardsEl) {
        ui.upgradeCardsEl.innerHTML =
          `<div class="upgrade-card rarity-${tm.name}" style="grid-column: 1 / -1">` +
            `<div class="upg-top"><span class="upg-key">★ FREE LOOT CRATE · ${it.tag}</span><span class="upg-tier" style="color:${tm.color}">${tm.label}</span></div>` +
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

    // Phase B: Brotato Level-Up Stat Picker
    if (surv.state === "levelup") {
      if (ui.upgradeKickerEl) {
        ui.upgradeKickerEl.textContent = `LEVEL ${surv.level} UPGRADE (${surv.pendingLevelUps} LEFT) · PICK 1 FREE STAT (KEYS 1–4)`;
      }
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

    // Phase C: Authentic Brotato 4-Slot Wave Shop (supports Weapons, Items & Rare Shop Keystones!)
    if (ui.upgradeKickerEl) {
      ui.upgradeKickerEl.textContent = `WAVE ${surv.wave} / ${MAX_CAMPAIGN_WAVES} CLEARED · BROTATO SHOP · AUTO-SAVED ✓`;
    }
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
      if (ks) {
        ks.apply(surv);
        surv.keystonesOwned[ks.id] = true;
      }
      sfx.play("keystonePick");
    } else {
      const item = SHOP_ITEMS.find((x) => x.id === offer.id);
      if (item) {
        item.apply(surv);
        surv.itemsOwned[item.id] = (surv.itemsOwned[item.id] || 0) + 1;
      }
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
    renderIntermissionModal();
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

  function beginWavePlay() {
    clearArenaEntities();
    surv.state = "playing";
    surv.waveDuration = Math.min(50, 20 + surv.wave * 3);
    surv.waveTimeLeft = surv.waveDuration;
    const dropScale = waveDropMultiplier(surv.wave).toFixed(1);
    surv.bannerText = `WAVE ${surv.wave} / ${MAX_CAMPAIGN_WAVES}`;
    surv.bannerSub = surv.interestPct > 0
      ? `Drop Scale ${dropScale}× · Hold ◈ for +${surv.interestPct}% Piggy Bank Interest!`
      : `Survive ${surv.waveDuration}s · Enemy XP/◈ Drops ${dropScale}×`;
    surv.bannerTimer = 1.45;
    surv.hp = surv.maxHp;
    surv.invuln = 0.9;
    surv.x = 0;
    surv.z = 0;
    surv.vx = 0;
    surv.vz = 0;
    surv.dashCd = 0;
    surv.dashTimer = 0;
    surv.shieldReady = surv.shieldLevel > 0;
    surv.shieldCd = 0;
    surv.bossSpawnedThisWave = false;
    surv.spawnCd = 0.45;
    surv.weaponCds = surv.weapons.map(() => 0.15);

    rebuildTurretsForWave();
    spawnDataCaches(2 + surv.extraCaches);
    for (let i = 0; i < 4; i++) queueTelegraphedSpawn(pickEnemyKindForWave(i === 0));
    materializeEnemy(-9.2, -6.5, "spike");
    materializeEnemy(9.2, -5.8, surv.wave >= 2 ? "sniper" : "spike");

    if (ui.upgradeModal) ui.upgradeModal.hidden = true;
    if (ui.overlayEl) {
      ui.overlayEl.classList.add("is-hidden");
      ui.overlayEl.classList.remove("is-picker-mode");
    }
    if (ui.chassisPickerEl) ui.chassisPickerEl.hidden = true;
    if (ui.weaponStarterPickerEl) ui.weaponStarterPickerEl.hidden = true;
    if (ui.continueBtn) ui.continueBtn.hidden = true;
    persistRun();
    syncHud();
    sfx.play("waveStart");
  }

  function pickEnemyKindForWave(allowSpecial = true) {
    if (!allowSpecial) return "spike";
    const r = Math.random();
    if (surv.wave >= 4 && r < 0.17) return "splitter";
    if (surv.wave >= 3 && r < 0.34) return "charger";
    if (surv.wave >= 2 && r < 0.52) return "sniper";
    if (surv.wave >= 2 && r < 0.68) return "heavy";
    return "spike";
  }

  /* -------------------------------------------------------------------------
     2-Step Brotato Launch Picker (10 Characters × 11 Weapons = 110 Starts!)
     ------------------------------------------------------------------------- */
  function renderChassisPicker() {
    if (!ui.chassisPickerEl) return;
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
    ui.chassisPickerEl.querySelectorAll("[data-chassis]").forEach((btn) => {
      btn.addEventListener("click", () => {
        selectedChassisId = btn.dataset.chassis || "balanced";
        const ch = STARTER_CHASSIS.find((x) => x.id === selectedChassisId);
        if (ch?.defaultWeapon) selectedWeaponId = ch.defaultWeapon;
        renderChassisPicker();
        renderWeaponStarterPicker();
        sfx.play("shopLock", 1);
      });
    });
  }

  function renderWeaponStarterPicker() {
    if (!ui.weaponStarterPickerEl) return;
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
    ui.weaponStarterPickerEl.querySelectorAll("[data-starter-wep]").forEach((btn) => {
      btn.addEventListener("click", () => {
        selectedWeaponId = btn.dataset.starterWep || "railgun";
        renderWeaponStarterPicker();
        sfx.play("shopLock", 1);
      });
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
    surv.boltSpeed = 30;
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
    surv.magnet = 5.8;
    surv.dashCdMax = ch.trait === "speedster" ? 0.9 : 1.9;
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

    // Starting Loadout per Character Trait!
    if (ch.trait === "onearmed") {
      surv.weapons = [{ id: startWep, tier: 2 }];
    } else if (ch.trait === "engineer") {
      surv.weapons = [{ id: startWep, tier: 1 }, { id: "orbit", tier: 1 }];
      if (startWep !== "turret") surv.weapons.push({ id: "turret", tier: 1 });
    } else {
      // Start with 2× chosen weapon so 2-piece Set Bonus & Tier Merging feel alive from Wave 1!
      surv.weapons = [{ id: startWep, tier: 1 }, { id: startWep, tier: 1 }];
    }

    surv.itemsOwned = {};
    surv.shopOffers = [];
    surv.shopRerolls = 0;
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
      boltSpeed: saved.boltSpeed || 30,
      boltScale: saved.boltScale || 1.0,
      bonusParallel: saved.bonusParallel || 0,
      pierce: saved.pierce || 0,
      bounces: saved.bounces || 0,
      blastLevel: saved.blastLevel || 0,
      frostLevel: saved.frostLevel || 0,
      shieldLevel: saved.shieldLevel || 0,
      lifestealLevel: saved.lifestealLevel || 0,
      magnet: saved.magnet || 5.8,
      dashCdMax: saved.dashCdMax || 1.9,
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
    if (saved.inShop && surv.shopOffers.length) {
      if (ui.overlayEl) {
        ui.overlayEl.classList.add("is-hidden");
        ui.overlayEl.classList.remove("is-picker-mode");
      }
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
    applyNewChassis(selectedChassisId, selectedWeaponId);
    if (ui.rcsPad) ui.rcsPad.hidden = true;
    if (ui.hwyLagBtn) ui.hwyLagBtn.hidden = true;
    if (ui.upgradeModal) ui.upgradeModal.hidden = true;

    if (autoStart) {
      beginWavePlay();
      return;
    }

    surv.state = "ready";
    const previewKinds = ["spike", "sniper", "charger", "splitter", "heavy"];
    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * Math.PI * 2;
      materializeEnemy(Math.cos(ang) * 9.2, Math.sin(ang) * 9.2, previewKinds[i]);
    }

    if (ui.overlayEl) {
      ui.overlayEl.classList.remove("is-hidden");
      ui.overlayEl.classList.add("is-picker-mode");
    }
    if (ui.overlayKicker) ui.overlayKicker.textContent = "BROTATO V3 · 10 CHARACTERS · 11 WEAPONS · 10 KEYSTONES · LINEAR XP";
    if (ui.overlayTitle) ui.overlayTitle.textContent = "Pick Hero & Starting Weapon";
    if (ui.overlayCopy) {
      ui.overlayCopy.textContent =
        "Mix 10 distinct heroes with 11 weapons across 4 Set Classes. Stronger waves scale XP & Credit drops; Waves 3/6/9/12/15 draft ultra-strong Keystones.";
    }
    if (ui.chassisPickerEl) {
      ui.chassisPickerEl.hidden = false;
      renderChassisPicker();
    }
    if (ui.weaponStarterPickerEl) {
      ui.weaponStarterPickerEl.hidden = false;
      renderWeaponStarterPicker();
    }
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
    fracture.burst(new THREE.Vector3(surv.x, 0.7, surv.z), 0x6ecfc2, 12, 6.5, 0.1, 12);
    sfx.play("dash");

    // Ramming Bull Passive: Dashing unleashes a 9m Counter-Nova!
    if (surv.trait === "bull") {
      spawnShockwaveNova(preX, preZ, 9.0, 5.0 + surv.maxHp * 0.14, 5.2);
    }
    // Singularity Dash Keystone: Leaves a Gravity Black Hole behind!
    if (surv.dashBlackHole) {
      spawnVortexAt(preX, preZ, 2, 1.5, 2.8);
    }
  }

  /* -------------------------------------------------------------------------
     Per-Frame Simulation
     ------------------------------------------------------------------------- */
  function update(dt, globalT, keys, pointer, camera, camRig, shakeMag) {
    fracture.update(dt);
    drone.gyroA.rotation.x += dt * 2.2;
    drone.gyroA.rotation.y += dt * 1.5;
    drone.gyroB.rotation.z -= dt * 2.9;
    drone.core.rotation.y += dt * 2.5;
    if (surv.bannerTimer > 0) surv.bannerTimer = Math.max(0, surv.bannerTimer - dt);

    const eff = getEffectiveStats();

    // Orbiting Multi-Agent Plasma Blades
    const orb = getOrbitStats();
    const orbSpd = 4.4 * Math.max(0.5, 1 + eff.aspdPct / 200);
    orbitTrack.visible = orb.count > 0;
    if (orbitTrack.visible) orbitTrack.position.set(surv.x, 0.78, surv.z);
    for (let i = 0; i < orbiterMeshes.length; i++) {
      const om = orbiterMeshes[i];
      om.visible = i < orb.count;
      if (om.visible) {
        const ang = globalT * orbSpd + (i / orb.count) * Math.PI * 2;
        om.position.set(surv.x + Math.cos(ang) * 2.75, 0.8, surv.z + Math.sin(ang) * 2.75);
        om.rotation.y = -ang;
      }
    }

    // Decay transient 3D VFX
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
      f.y += dt * 1.4;
      if (f.life <= 0) surv.floats.splice(i, 1);
    }

    // End-of-Wave Celebratory Magnetic Credit Vacuum!
    if (surv.state === "waveclear") {
      surv.waveClearTimer -= dt;
      for (let i = surv.drops.length - 1; i >= 0; i--) {
        const g = surv.drops[i];
        const dx = surv.x - g.x, dz = surv.z - g.z;
        const d = Math.hypot(dx, dz) || 0.01;
        g.x += (dx / d) * 36 * dt;
        g.z += (dz / d) * 36 * dt;
        g.mesh.position.set(g.x, 0.55, g.z);
        if (d < 1.5) {
          surv.credits += Math.round(g.val * (1 + surv.creditGainPct / 100));
          grantXp(g.val * (1 + eff.xpGainPct / 100));
          scene.remove(g.mesh);
          surv.drops.splice(i, 1);
          sfx.play("pickupCredit");
        }
      }
      if (surv.waveClearTimer <= 0) finishWaveClearToIntermission();
    } else if (surv.state === "playing") {
      surv.waveTimeLeft -= dt;
      if (surv.waveTimeLeft <= 0) {
        startWaveClearSequence();
        return;
      }

      if (surv.hp < surv.maxHp && eff.regen > 0) surv.hp = Math.min(surv.maxHp, surv.hp + eff.regen * dt);
      if (surv.invuln > 0) surv.invuln = Math.max(0, surv.invuln - dt);
      if (surv.dashCd > 0) surv.dashCd = Math.max(0, surv.dashCd - dt);
      if (surv.shieldLevel > 0 && !surv.shieldReady) {
        surv.shieldCd -= dt;
        if (surv.shieldCd <= 0) {
          surv.shieldReady = true;
          addFloatText(surv.x, 1.7, surv.z, "SHIELD READY", "#6ecfc2", 10);
        }
      }

      // Movement + Dash
      const moveSpd = Math.max(5.5, 11.6 * (1 + eff.movePct / 100));
      if (surv.dashTimer > 0) {
        surv.dashTimer = Math.max(0, surv.dashTimer - dt);
        surv.vx = surv.dashDirX * moveSpd * 2.8;
        surv.vz = surv.dashDirZ * moveSpd * 2.8;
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
      const distR = Math.hypot(surv.x, surv.z);
      if (distR > ARENA_R - 1.0) {
        surv.x = (surv.x / distR) * (ARENA_R - 1.0);
        surv.z = (surv.z / distR) * (ARENA_R - 1.0);
      }

      drone.root.position.set(surv.x, 0.72 + Math.sin(globalT * 5) * 0.08, surv.z);
      drone.root.rotation.z = THREE.MathUtils.lerp(drone.root.rotation.z, -surv.vx * 0.025, 0.2);
      drone.root.rotation.x = THREE.MathUtils.lerp(drone.root.rotation.x, surv.vz * 0.022, 0.2);
      drone.root.visible = true;
      shieldDome.visible = surv.shieldReady || surv.invuln > 0;

      for (const ca of surv.caches) ca.cap.rotation.y += dt * 2.5;

      // Telegraphed Spawns
      for (let i = surv.telegraphs.length - 1; i >= 0; i--) {
        const tg = surv.telegraphs[i];
        tg.timer -= dt;
        const pulse = 0.8 + Math.sin(globalT * 18) * 0.16;
        const baseScale = tg.kind === "boss" ? 2.1 : tg.kind === "heavy" || tg.kind === "charger" ? 1.3 : 1.0;
        tg.group.scale.setScalar(baseScale * pulse);
        tg.mat.opacity = 0.35 + (1 - Math.max(0, tg.timer / tg.maxTimer)) * 0.65;
        if (tg.timer <= 0) {
          materializeEnemy(tg.x, tg.z, tg.kind);
          scene.remove(tg.group);
          tg.mat.dispose();
          surv.telegraphs.splice(i, 1);
        }
      }

      // Density-Scaled Wave Spawning (respects Swarm Magnet & High-Stakes Escalation!)
      surv.spawnCd -= dt;
      const maxCap = Math.round((24 + surv.wave * 2.5) * surv.spawnDensityMult);
      if (surv.spawnCd <= 0 && surv.enemies.length + surv.telegraphs.length < maxCap) {
        queueTelegraphedSpawn(pickEnemyKindForWave(true));
        const baseCd = Math.max(0.32, 1.08 - surv.wave * 0.075);
        surv.spawnCd = baseCd / Math.max(0.8, surv.spawnDensityMult);
      }
      if ((surv.wave % 3 === 0 || surv.wave === MAX_CAMPAIGN_WAVES) && !surv.bossSpawnedThisWave && surv.waveTimeLeft < surv.waveDuration - 4) {
        surv.bossSpawnedThisWave = true;
        queueTelegraphedSpawn("boss");
      }

      // Nearest Target (enemies first, neutral Data Caches second)
      let nearest = null, bestD = Infinity;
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

      // Fire ALL Equipped Supercharged 3D Weapons (11 Types!)
      const rofMult = Math.max(0.45, 1 + eff.aspdPct / 100);
      for (let wi = 0; wi < surv.weapons.length; wi++) {
        const w = surv.weapons[wi];
        const pm = (TIER_META[w.tier] || TIER_META[1]).powerMult;
        surv.weaponCds[wi] = (surv.weaponCds[wi] || 0) - dt;
        if (surv.weaponCds[wi] > 0) continue;

        if (w.id === "railgun" && nearest) {
          surv.weaponCds[wi] = Math.max(0.09, 0.38 / rofMult);
          const bolts = Math.min(9, 1 + w.tier + (w.tier === 4 ? 1 : 0) + surv.bonusParallel);
          const baseAng = Math.atan2(nearest.z - surv.z, nearest.x - surv.x);
          const bMat = w.tier >= 3 ? mats.goldHDR : mats.cyanHDR;
          for (let s = 0; s < bolts; s++) {
            const spread = (s - (bolts - 1) * 0.5) * 0.11;
            const ang = baseAng + spread;
            const bm = new THREE.Mesh(boltGeo, bMat);
            bm.position.set(surv.x, 0.78, surv.z);
            bm.rotation.y = -ang + Math.PI / 2;
            bm.scale.setScalar(surv.boltScale * (1 + w.tier * 0.08));
            scene.add(bm);
            surv.bolts.push({
              x: surv.x, z: surv.z, vx: Math.cos(ang) * surv.boltSpeed, vz: Math.sin(ang) * surv.boltSpeed,
              life: 1.35, mesh: bm, dmg: 1.85 * pm, knock: 0.75,
              pierceLeft: eff.pierce + (w.tier >= 3 ? 1 : 0), bouncesLeft: surv.bounces, hitSet: new Set(),
            });
          }
          triggerResonanceHook(nearest);
          sfx.play("shootRailgun");
        } else if (w.id === "scatter" && nearest) {
          surv.weaponCds[wi] = Math.max(0.18, 0.58 / rofMult);
          const pellets = 4 + w.tier + surv.bonusParallel;
          const baseAng = Math.atan2(nearest.z - surv.z, nearest.x - surv.x);
          const pMat = w.tier >= 3 ? mats.goldHDR : mats.crimsonHDR;
          for (let s = 0; s < pellets; s++) {
            const ang = baseAng + (s - (pellets - 1) * 0.5) * 0.11 + (Math.random() - 0.5) * 0.05;
            const bm = new THREE.Mesh(pelletGeo, pMat);
            bm.position.set(surv.x, 0.78, surv.z);
            bm.scale.setScalar(surv.boltScale);
            scene.add(bm);
            const sp = surv.boltSpeed * (0.86 + Math.random() * 0.24);
            surv.bolts.push({
              x: surv.x, z: surv.z, vx: Math.cos(ang) * sp, vz: Math.sin(ang) * sp,
              life: 0.58, mesh: bm, dmg: 1.45 * pm, knock: 1.65,
              pierceLeft: eff.pierce, bouncesLeft: surv.bounces, hitSet: new Set(),
            });
          }
          addShake(0.08);
          triggerResonanceHook(nearest);
          sfx.play("shootScatter");
        } else if (w.id === "boomerang" && nearest) {
          surv.weaponCds[wi] = Math.max(0.38, 0.96 / rofMult);
          const count = (w.tier >= 4 ? 3 : w.tier >= 2 ? 2 : 1) + Math.floor(surv.bonusParallel * 0.5);
          const baseAng = Math.atan2(nearest.z - surv.z, nearest.x - surv.x);
          for (let b = 0; b < count; b++) {
            const ang = baseAng + (b - (count - 1) * 0.5) * 0.42;
            const bm = createBoomerangMesh(w.tier);
            bm.position.set(surv.x, 0.82, surv.z);
            bm.scale.setScalar(0.85 + w.tier * 0.12);
            scene.add(bm);
            surv.boomerangs.push({
              x: surv.x,
              z: surv.z,
              dirX: Math.cos(ang),
              dirZ: Math.sin(ang),
              speed: 22 + w.tier * 2.5,
              distGone: 0,
              maxDist: 10.5 + w.tier * 1.6,
              returning: false,
              dmg: 2.8 * pm,
              radius: 0.92 + w.tier * 0.12,
              hitSet: new Set(),
              mesh: bm,
            });
          }
          triggerResonanceHook(nearest);
          sfx.play("shootBoomerang");
        } else if (w.id === "flamer" && nearest) {
          surv.weaponCds[wi] = Math.max(0.08, 0.17 / rofMult);
          const puffs = 2 + Math.floor(w.tier * 0.6);
          const baseAng = Math.atan2(nearest.z - surv.z, nearest.x - surv.x);
          for (let p = 0; p < puffs; p++) {
            const ang = baseAng + (Math.random() - 0.5) * 0.52;
            const fMat = flameMatBase.clone();
            const fm = new THREE.Mesh(flameGeo, fMat);
            fm.position.set(surv.x, 0.78, surv.z);
            scene.add(fm);
            const sp = 14 + Math.random() * 5.5;
            surv.flames.push({
              x: surv.x,
              z: surv.z,
              vx: Math.cos(ang) * sp,
              vz: Math.sin(ang) * sp,
              life: 0.58 + w.tier * 0.07,
              maxLife: 0.58 + w.tier * 0.07,
              dmg: 0.95 * pm,
              burnDps: 2.3 * pm,
              hitSet: new Set(),
              mesh: fm,
              mat: fMat,
            });
          }
          triggerResonanceHook(nearest);
          sfx.play("shootFlamer");
        } else if (w.id === "missile" && nearest) {
          surv.weaponCds[wi] = Math.max(0.28, 0.9 / rofMult);
          const count = w.tier >= 3 ? 3 : w.tier === 2 ? 2 : 1;
          const baseAng = Math.atan2(nearest.z - surv.z, nearest.x - surv.x);
          for (let m = 0; m < count; m++) {
            const ang = baseAng + (m - (count - 1) * 0.5) * 0.55;
            const mm = new THREE.Mesh(missileGeo, mats.goldHDR);
            mm.position.set(surv.x, 0.95, surv.z);
            mm.rotation.y = -ang + Math.PI / 2;
            scene.add(mm);
            surv.missiles.push({
              x: surv.x, z: surv.z, vx: Math.cos(ang) * 18, vz: Math.sin(ang) * 18,
              life: 2.2, dmg: 3.4 * pm, blastR: 2.9 + w.tier * 0.45, mesh: mm,
            });
          }
          triggerResonanceHook(nearest);
          sfx.play("shootMissile");
        } else if (w.id === "laser" && nearest) {
          surv.weaponCds[wi] = Math.max(0.65, 1.95 / rofMult);
          const ang = Math.atan2(nearest.z - surv.z, nearest.x - surv.x);
          fireAttentionBeam(ang, w.tier, pm);
          triggerResonanceHook(nearest);
        } else if (w.id === "chain" && surv.enemies.length) {
          surv.weaponCds[wi] = Math.max(0.26, 0.8 / rofMult);
          const jumps = 2 + w.tier * 1.5;
          let cx = surv.x, cz = surv.z;
          const visited = new Set();
          let hitAny = false;
          for (let c = 0; c < Math.floor(jumps); c++) {
            let nxt = null, bestC = 12.0;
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
            damageEnemy(nxt, surv.enemies.indexOf(nxt), 2.8 * pm, true);
          }
          if (hitAny) {
            triggerResonanceHook(nearest);
            sfx.play("shootChain");
          }
        } else if (w.id === "nova") {
          surv.weaponCds[wi] = Math.max(0.9, 2.35 / rofMult);
          spawnShockwaveNova(surv.x, surv.z, 6.8 + w.tier * 1.15, 3.4 * pm, 4.2 + w.tier * 0.5);
        } else if (w.id === "vortex" && nearest) {
          surv.weaponCds[wi] = Math.max(1.75, 3.7 / rofMult);
          spawnVortexAt(nearest.x, nearest.z, w.tier, pm, 3.4);
        }
      }

      // Supercharged Autonomous Microservice Turrets (Engineer gets +45% faster ROF!)
      const engMult = surv.trait === "engineer" ? 0.68 : 1.0;
      for (const tur of surv.turrets) {
        tur.cd -= dt;
        let tNear = null, tDist = 17;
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
            bm.position.set(tur.x, 0.74, tur.z);
            bm.rotation.y = -ang + Math.PI / 2;
            bm.scale.setScalar(0.95);
            scene.add(bm);
            surv.bolts.push({
              x: tur.x, z: tur.z, vx: Math.cos(ang) * 34, vz: Math.sin(ang) * 34,
              life: 1.0, mesh: bm, dmg: 2.0 * pm, knock: 0.65,
              explosiveR: tur.tier >= 3 ? 2.6 : 0, pierceLeft: 0, bouncesLeft: 0, hitSet: new Set(),
            });
          }
        }
      }

      // Recursive Boomerang Chakrams (fly out piercing, flip & curve back slicing a 2nd time!)
      for (let i = surv.boomerangs.length - 1; i >= 0; i--) {
        const bm = surv.boomerangs[i];
        bm.mesh.rotation.y += dt * 16;
        if (!bm.returning) {
          const step = bm.speed * dt;
          bm.x += bm.dirX * step;
          bm.z += bm.dirZ * step;
          bm.distGone += step;
          if (bm.distGone >= bm.maxDist) {
            bm.returning = true;
            bm.hitSet.clear(); // Slices every enemy AGAIN on the return pass!
          }
        } else {
          const dx = surv.x - bm.x, dz = surv.z - bm.z;
          const d = Math.hypot(dx, dz) || 0.01;
          bm.x += (dx / d) * (bm.speed * 1.25) * dt;
          bm.z += (dz / d) * (bm.speed * 1.25) * dt;
          if (d < 1.15) {
            scene.remove(bm.mesh);
            surv.boomerangs.splice(i, 1);
            continue;
          }
        }
        bm.mesh.position.set(bm.x, 0.82, bm.z);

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

      // Thermal Flamer Puffs (expanding burning plasma cone + burn DoT!)
      for (let i = surv.flames.length - 1; i >= 0; i--) {
        const fl = surv.flames[i];
        fl.life -= dt;
        fl.x += fl.vx * dt;
        fl.z += fl.vz * dt;
        const prog = 1 - Math.max(0, fl.life / fl.maxLife);
        const rad = (0.55 + prog * 1.35) * eff.blastScale;
        fl.mesh.position.set(fl.x, 0.78 + prog * 0.25, fl.z);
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
        if (fl.life <= 0) {
          scene.remove(fl.mesh);
          fl.mat.dispose();
          surv.flames.splice(i, 1);
        }
      }

      // Homing Micro-Missiles update
      for (let i = surv.missiles.length - 1; i >= 0; i--) {
        const ms = surv.missiles[i];
        ms.life -= dt;
        let tgt = null, bestM = 18;
        for (const e of surv.enemies) {
          const d = Math.hypot(e.x - ms.x, e.z - ms.z);
          if (d < bestM) { bestM = d; tgt = e; }
        }
        if (tgt) {
          const desired = Math.atan2(tgt.z - ms.z, tgt.x - ms.x);
          const curSp = Math.hypot(ms.vx, ms.vz) || 20;
          const nextSp = Math.min(34, curSp + 26 * dt);
          ms.vx = THREE.MathUtils.lerp(ms.vx, Math.cos(desired) * nextSp, dt * 8.5);
          ms.vz = THREE.MathUtils.lerp(ms.vz, Math.sin(desired) * nextSp, dt * 8.5);
        }
        ms.x += ms.vx * dt;
        ms.z += ms.vz * dt;
        ms.mesh.position.set(ms.x, 0.92, ms.z);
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

      // Thermal Singularity Black Holes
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
          if (d < 8.5 * eff.blastScale) {
            const pull = e.kind === "boss" ? 2.0 : 6.8;
            e.x += (dx / d) * pull * dt;
            e.z += (dz / d) * pull * dt;
            if (v.tick >= 0.18 && d < 4.2 * eff.blastScale) damageEnemy(e, j, v.dmg, false);
          }
        }
        if (v.tick >= 0.18) v.tick = 0;
        if (v.life <= 0) {
          spawnBlastSphere(v.x, v.z, 5.2, v.boomDmg, true);
          addShake(0.22);
          scene.remove(v.group);
          surv.vortices.splice(i, 1);
        }
      }

      // Bolts update
      for (let i = surv.bolts.length - 1; i >= 0; i--) {
        const b = surv.bolts[i];
        b.x += b.vx * dt;
        b.z += b.vz * dt;
        b.life -= dt;
        b.mesh.position.set(b.x, 0.78, b.z);
        let removeBolt = false;

        for (let ci = surv.caches.length - 1; ci >= 0; ci--) {
          const ca = surv.caches[ci];
          if (!b.hitSet.has(ca) && Math.hypot(ca.x - b.x, ca.z - b.z) < ca.radius + 0.4) {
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
            if (Math.hypot(e.x - b.x, e.z - b.z) < e.radius + 0.46) {
              b.hitSet.add(e);
              const hx = e.x, hz = e.z;
              const bSp = Math.hypot(b.vx, b.vz) || 1;
              damageEnemy(e, j, b.dmg, true, (b.vx / bSp) * (b.knock || 0.6), (b.vz / bSp) * (b.knock || 0.6));
              if (b.explosiveR > 0) spawnBlastSphere(hx, hz, b.explosiveR, b.dmg * 0.75, true);
              if (surv.blastLevel > 0) spawnBlastSphere(hx, hz, 2.5 + surv.blastLevel * 0.55, b.dmg * (0.55 + surv.blastLevel * 0.22), false);

              if (b.pierceLeft > 0) {
                b.pierceLeft--;
              } else if (b.bouncesLeft > 0) {
                b.bouncesLeft--;
                let nxt = null, bestB = 12;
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

      // Dodgeable Enemy Plasma Orbs (Sniper + Boss rings!)
      for (let i = surv.enemyBullets.length - 1; i >= 0; i--) {
        const eb = surv.enemyBullets[i];
        eb.life -= dt;
        eb.x += eb.vx * dt;
        eb.z += eb.vz * dt;
        eb.mesh.position.set(eb.x, 0.85, eb.z);
        if (Math.hypot(eb.x - surv.x, eb.z - surv.z) < 1.05) {
          scene.remove(eb.mesh);
          surv.enemyBullets.splice(i, 1);
          if (applyPlayerHit(eb.dmg)) return;
          continue;
        }
        if (eb.life <= 0 || Math.hypot(eb.x, eb.z) > ARENA_R + 4) {
          scene.remove(eb.mesh);
          surv.enemyBullets.splice(i, 1);
        }
      }

      // Enemies Archetype AI + Burn DoT + Orbital Slicing + Contact
      for (let i = surv.enemies.length - 1; i >= 0; i--) {
        const e = surv.enemies[i];
        if (!e) continue;
        if (e.chill > 0) e.chill = Math.max(0, e.chill - dt);
        if (e.stun > 0) e.stun = Math.max(0, e.stun - dt);
        if (e.burn > 0) {
          e.burn = Math.max(0, e.burn - dt);
          e.burnTick += dt;
          if (e.burnTick >= 0.35) {
            e.burnTick = 0;
            fracture.burst(new THREE.Vector3(e.x, 0.9, e.z), 0xff7b2e, 3, 3.6, 0.1, 10);
            if (damageEnemy(e, i, e.burnDps * 0.35, false)) continue;
          }
        }

        const dx = surv.x - e.x, dz = surv.z - e.z;
        const dist = Math.max(0.01, Math.hypot(dx, dz));
        const slowMult = e.stun > 0 ? 0.18 : e.chill > 0 ? 0.56 : 1.0;

        if (e.kind === "sniper") {
          e.aiCd -= dt;
          if (e.aiPhase === "aim") {
            e.aiTimer -= dt;
            if (e.aimLine) {
              const pArr = e.aimLine.geometry.attributes.position.array;
              pArr[0] = e.x; pArr[1] = 1.05; pArr[2] = e.z;
              pArr[3] = e.x + e.aimDirX * 15; pArr[4] = 0.85; pArr[5] = e.z + e.aimDirZ * 15;
              e.aimLine.geometry.attributes.position.needsUpdate = true;
            }
            if (e.aiTimer <= 0) {
              removeEnemyAimLine(e);
              spawnEnemyBullet(e.x, e.z, e.aimDirX * 12.2, e.aimDirZ * 12.2, 3 + Math.floor(surv.wave * 0.25));
              sfx.play("enemyShot");
              e.aiPhase = "move";
              e.aiCd = 2.4 + Math.random() * 0.8;
            }
          } else {
            // Keep sweet-spot range 9.5–13.5m
            const dirSign = dist > 13 ? 1 : dist < 8.5 ? -0.7 : 0.15;
            e.x = clamp(e.x + (dx / dist) * e.speed * slowMult * dirSign * dt, -ARENA_R + 1, ARENA_R - 1);
            e.z = clamp(e.z + (dz / dist) * e.speed * slowMult * dirSign * dt, -ARENA_R + 1, ARENA_R - 1);
            if (e.aiCd <= 0 && dist < 17 && e.stun <= 0) {
              e.aiPhase = "aim";
              e.aiTimer = 0.72;
              e.aimDirX = dx / dist;
              e.aimDirZ = dz / dist;
              const lineGeo = new THREE.BufferGeometry().setFromPoints([
                new THREE.Vector3(e.x, 1.05, e.z),
                new THREE.Vector3(e.x + e.aimDirX * 15, 0.85, e.z + e.aimDirZ * 15),
              ]);
              const lineMat = new THREE.LineBasicMaterial({ color: 0xff8b44, transparent: true, opacity: 0.72 });
              e.aimLine = new THREE.Line(lineGeo, lineMat);
              scene.add(e.aimLine);
            }
          }
        } else if (e.kind === "charger") {
          e.aiCd -= dt;
          if (e.aiPhase === "aim") {
            e.aiTimer -= dt;
            e.model.root.rotation.y = Math.atan2(e.aimDirX, e.aimDirZ);
            if (e.aiTimer <= 0) {
              removeEnemyAimLine(e);
              e.aiPhase = "charge";
              e.aiTimer = 0.65;
              sfx.play("enemyShot");
            }
          } else if (e.aiPhase === "charge") {
            e.aiTimer -= dt;
            e.x = clamp(e.x + e.aimDirX * 16.5 * slowMult * dt, -ARENA_R + 1, ARENA_R - 1);
            e.z = clamp(e.z + e.aimDirZ * 16.5 * slowMult * dt, -ARENA_R + 1, ARENA_R - 1);
            if (e.aiTimer <= 0) {
              e.aiPhase = "move";
              e.aiCd = 2.6 + Math.random() * 0.7;
            }
          } else {
            e.x += (dx / dist) * e.speed * slowMult * dt;
            e.z += (dz / dist) * e.speed * slowMult * dt;
            e.model.root.rotation.y = Math.atan2(dx, dz);
            if (e.aiCd <= 0 && dist < 11.5 && e.stun <= 0) {
              e.aiPhase = "aim";
              e.aiTimer = 0.62;
              e.aimDirX = dx / dist;
              e.aimDirZ = dz / dist;
              const lineGeo = new THREE.BufferGeometry().setFromPoints([
                new THREE.Vector3(e.x, 0.6, e.z),
                new THREE.Vector3(e.x + e.aimDirX * 11, 0.6, e.z + e.aimDirZ * 11),
              ]);
              const lineMat = new THREE.LineBasicMaterial({ color: 0xff5a42, transparent: true, opacity: 0.85 });
              e.aimLine = new THREE.Line(lineGeo, lineMat);
              scene.add(e.aimLine);
            }
          }
        } else {
          // Standard chase + Boss radial bullet ring!
          e.x += (dx / dist) * e.speed * slowMult * dt;
          e.z += (dz / dist) * e.speed * slowMult * dt;
          if (e.kind === "boss") {
            e.aiCd -= dt;
            if (e.aiCd <= 0) {
              e.aiCd = 3.5;
              const count = 8;
              const baseA = globalT;
              for (let k = 0; k < count; k++) {
                const a = baseA + (k / count) * Math.PI * 2;
                spawnEnemyBullet(e.x, e.z, Math.cos(a) * 9.5, Math.sin(a) * 9.5, 4);
              }
              sfx.play("enemyShot");
            }
          }
        }

        e.model.root.position.set(e.x, e.kind === "boss" ? 1.05 : e.kind === "mini" ? 0.52 : 0.72, e.z);
        if (e.model.spinPart) e.model.spinPart.rotation.y += dt * (e.kind === "boss" ? 1.2 : 3.2);

        for (let k = 0; k < orb.count; k++) {
          const op = orbiterMeshes[k].position;
          if (Math.hypot(op.x - e.x, op.z - e.z) < e.radius + 0.62) {
            damageEnemy(e, i, 4.2 * orb.power * dt * 5, false, (-dx / dist) * 0.85, (-dz / dist) * 0.85);
            break;
          }
        }
        if (surv.enemies[i] !== e) continue;

        if (dist < e.radius + 0.78) {
          if (applyPlayerHit(e.contactDmg)) return;
        }
      }

      // Pickup Golden Compute Credits (+ Chaos Gambler Homing Lightning Passive!)
      for (let i = surv.drops.length - 1; i >= 0; i--) {
        const g = surv.drops[i];
        g.mesh.rotation.y += dt * 3.8;
        const dx = surv.x - g.x, dz = surv.z - g.z;
        const d = Math.hypot(dx, dz);
        if (d < surv.magnet) {
          g.x += (dx / Math.max(0.05, d)) * 19 * dt;
          g.z += (dz / Math.max(0.05, d)) * 19 * dt;
          g.mesh.position.set(g.x, 0.52, g.z);
        }
        if (d < 1.3) {
          surv.credits += Math.round(g.val * (1 + surv.creditGainPct / 100));
          grantXp(g.val * (1 + eff.xpGainPct / 100));
          scene.remove(g.mesh);
          surv.drops.splice(i, 1);
          sfx.play("pickupCredit");

          // Chaos Gambler Passive: Picking credits zaps a random enemy with Luck-scaled golden lightning!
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

      // Pickup Green Coolant Medkits (+5 HP)
      for (let i = surv.medkits.length - 1; i >= 0; i--) {
        const m = surv.medkits[i];
        m.mesh.rotation.y += dt * 2.6;
        const dx = surv.x - m.x, dz = surv.z - m.z;
        const d = Math.hypot(dx, dz);
        if (d < surv.magnet * 0.9) {
          m.x += (dx / Math.max(0.05, d)) * 15 * dt;
          m.z += (dz / Math.max(0.05, d)) * 15 * dt;
          m.mesh.position.set(m.x, 0.48, m.z);
        }
        if (d < 1.35) {
          const heal = Math.min(5, surv.maxHp - surv.hp);
          surv.hp = Math.min(surv.maxHp, surv.hp + 5);
          scene.remove(m.mesh);
          surv.medkits.splice(i, 1);
          addFloatText(surv.x, 1.8, surv.z, heal > 0 ? `+${Math.ceil(heal)} HP` : "HP FULL", "#7be0a8", 12);
          sfx.play("pickupMedkit");
        }
      }

      // Pickup Golden Loot Crates
      for (let i = surv.crates.length - 1; i >= 0; i--) {
        const cr = surv.crates[i];
        cr.mesh.rotation.y += dt * 2.8;
        cr.mesh.position.y = 0.62 + Math.sin(globalT * 4.5) * 0.12;
        const dx = surv.x - cr.x, dz = surv.z - cr.z;
        const d = Math.hypot(dx, dz);
        if (d < surv.magnet * 0.85) {
          cr.x += (dx / Math.max(0.05, d)) * 14 * dt;
          cr.z += (dz / Math.max(0.05, d)) * 14 * dt;
          cr.mesh.position.set(cr.x, cr.mesh.position.y, cr.z);
        }
        if (d < 1.5) {
          surv.pendingCrates += 1;
          scene.remove(cr.mesh);
          surv.crates.splice(i, 1);
          addFloatText(surv.x, 2.0, surv.z, "★ CRATE STORED!", "#e8c266", 13);
          sfx.play("pickupCrate");
        }
      }

      syncHud();
    } else if (surv.state === "ready") {
      surv.x = Math.sin(globalT * 0.55) * 3.0;
      surv.z = Math.cos(globalT * 0.45) * 2.0;
      drone.root.position.set(surv.x, 0.72 + Math.sin(globalT * 3.8) * 0.07, surv.z);
      for (let i = 0; i < surv.enemies.length; i++) {
        const e = surv.enemies[i];
        const ang = globalT * 0.3 + (i / surv.enemies.length) * Math.PI * 2;
        e.x = Math.cos(ang) * 9.5;
        e.z = Math.sin(ang) * 9.5;
        e.model.root.position.set(e.x, 0.72, e.z);
        if (e.model.spinPart) e.model.spinPart.rotation.y += dt * 2.2;
      }
    }

    camera.fov = THREE.MathUtils.lerp(camera.fov, 46, 0.12);
    camera.updateProjectionMatrix();
    const sx = (Math.random() - 0.5) * shakeMag;
    const sy = (Math.random() - 0.5) * shakeMag;
    if (camRig === "close") {
      camera.position.lerp(new THREE.Vector3(surv.x + sx, 9.2 + sy, surv.z + 9.4), 0.14);
      camera.lookAt(surv.x, 0.5, surv.z);
    } else if (camRig === "cinema") {
      const a = globalT * 0.22;
      camera.position.lerp(new THREE.Vector3(surv.x + Math.cos(a) * 16 + sx, 11.5 + sy, surv.z + Math.sin(a) * 16), 0.08);
      camera.lookAt(surv.x, 0.5, surv.z);
    } else {
      camera.position.lerp(new THREE.Vector3(surv.x * 0.72 + sx, 16.5 + sy, surv.z * 0.72 + 13.8), 0.12);
      camera.lookAt(surv.x * 0.85, 0.4, surv.z * 0.85);
    }
  }

  /* -------------------------------------------------------------------------
     Brotato HUD Overlay (HP, Linear XP Bar, Dash, Wave X/20 Timer, Credits, Banners)
     ------------------------------------------------------------------------- */
  function drawHud(hudCtx, W, H, camera) {
    if (surv.state !== "playing" && surv.state !== "waveclear") return;

    const eff = getEffectiveStats();
    const barW = Math.min(188, W * 0.28);
    // HP Bar
    hudCtx.fillStyle = "rgba(15, 21, 34, 0.84)";
    hudCtx.fillRect(14, 14, barW, 16);
    const hpPct = clamp(surv.hp / Math.max(1, surv.maxHp), 0, 1);
    hudCtx.fillStyle = hpPct > 0.35 ? "#69c997" : "#e67262";
    hudCtx.fillRect(16, 16, (barW - 4) * hpPct, 12);
    hudCtx.fillStyle = "#dde4ef";
    hudCtx.font = "600 10px ui-monospace, monospace";
    hudCtx.fillText(`HP ${Math.ceil(surv.hp)} / ${surv.maxHp}`, 21, 25);

    // Smooth Linear XP Bar right below HP
    hudCtx.fillStyle = "rgba(15, 21, 34, 0.8)";
    hudCtx.fillRect(14, 33, barW, 11);
    hudCtx.fillStyle = "#dfc074";
    hudCtx.fillRect(16, 35, (barW - 4) * clamp(surv.xp / Math.max(1, surv.xpNext), 0, 1), 7);
    hudCtx.fillStyle = "rgba(221,228,239,0.92)";
    hudCtx.font = "500 9px ui-monospace, monospace";
    hudCtx.fillText(`LV ${surv.level} · ${Math.floor(surv.xp)}/${surv.xpNext} (+${eff.xpGainPct}%)`, 20, 42);

    // Dash readiness indicator
    const dashPct = surv.dashCd <= 0 ? 1 : 1 - clamp(surv.dashCd / surv.dashCdMax, 0, 1);
    hudCtx.fillStyle = "rgba(15, 21, 34, 0.75)";
    hudCtx.fillRect(14, 47, barW, 7);
    hudCtx.fillStyle = dashPct >= 1 ? "#6ecfc2" : "#5a768a";
    hudCtx.fillRect(16, 49, (barW - 4) * dashPct, 3);
    hudCtx.fillStyle = "rgba(221, 228, 239, 0.78)";
    hudCtx.fillText(dashPct >= 1 ? "SPACE · DASH READY" : "DASH RECHARGING", 14, 65);

    // Top-Center Brotato Round Countdown Timer
    const secs = Math.max(0, Math.ceil(surv.waveTimeLeft));
    hudCtx.textAlign = "center";
    hudCtx.fillStyle = secs <= 5 ? "#e8c266" : "#dde4ef";
    hudCtx.font = "600 18px ui-monospace, monospace";
    hudCtx.fillText(`WAVE ${surv.wave} / ${MAX_CAMPAIGN_WAVES}  ·  0:${String(secs).padStart(2, "0")}`, W * 0.5, 28);

    // Top-Right Compute Credits + Drop Multiplier / Interest / Crates
    hudCtx.textAlign = "right";
    hudCtx.fillStyle = "#dfc074";
    hudCtx.font = "600 12px ui-monospace, monospace";
    const dropTag = surv.wave > 1 ? ` · ${waveDropMultiplier(surv.wave).toFixed(1)}×DROP` : "";
    const crateTag = surv.pendingCrates > 0 ? ` · ★${surv.pendingCrates}` : "";
    const intTag = surv.interestPct > 0 ? ` · +${surv.interestPct}%INT` : "";
    hudCtx.fillText(`◈ ${Math.floor(surv.credits)}${dropTag}${intTag}${crateTag}`, W - 14, 26);
    hudCtx.textAlign = "left";

    // Wave Start / Wave Clear Center Banner
    if (surv.bannerTimer > 0 && surv.bannerText) {
      const alpha = Math.min(1, surv.bannerTimer * 1.6);
      hudCtx.save();
      hudCtx.globalAlpha = alpha;
      hudCtx.fillStyle = "rgba(15, 21, 34, 0.84)";
      hudCtx.fillRect(W * 0.5 - 235, H * 0.34 - 32, 470, 68);
      hudCtx.strokeStyle = "rgba(223, 192, 116, 0.55)";
      hudCtx.strokeRect(W * 0.5 - 235, H * 0.34 - 32, 470, 68);
      hudCtx.textAlign = "center";
      hudCtx.fillStyle = "#e8c266";
      hudCtx.font = "600 20px ui-monospace, monospace";
      hudCtx.fillText(surv.bannerText, W * 0.5, H * 0.34 - 4);
      hudCtx.fillStyle = "#dde4ef";
      hudCtx.font = "500 11.5px ui-monospace, monospace";
      hudCtx.fillText(surv.bannerSub, W * 0.5, H * 0.34 + 19);
      hudCtx.restore();
    }

    // Floating Combat Callouts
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
      const bw = Math.min(320, W * 0.42);
      const bx = (W - bw) * 0.5;
      hudCtx.fillStyle = "rgba(15, 21, 34, 0.85)";
      hudCtx.fillRect(bx, 38, bw, 11);
      hudCtx.fillStyle = "#e67262";
      hudCtx.fillRect(bx + 2, 40, (bw - 4) * clamp(boss.hp / boss.maxHp, 0, 1), 7);
      hudCtx.fillStyle = "#dde4ef";
      hudCtx.font = "500 10px ui-monospace, monospace";
      hudCtx.textAlign = "center";
      hudCtx.fillText(`MEMORY TITAN · ARMOR ${4 - boss.platesBroken}/4`, W * 0.5, 62);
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
        characters: STARTER_CHASSIS.length,
        weapons: WEAPONS_CATALOG.length,
        keystones: KEYSTONE_TALENTS.length,
        xpCurve: [1, 5, 10, 15, 20].map((lv) => ({ lv, xpNext: xpNeededForLevel(lv) })),
        waveDrops: [1, 5, 10, 15, 20].map((w) => ({ w, mult: Number(waveDropMultiplier(w).toFixed(2)) })),
      };
    },
  };
}
