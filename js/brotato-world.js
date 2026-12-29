/* Brotato-Style Round-by-Round 3D Silicon Survivors World
   - True Brotato 20-Wave Campaign (+ Endless): Wave Start Banner -> Timed Combat -> Wave Clear Vacuum + Interest/Harvesting Payout -> Loot Crate Claim/Recycle -> Level-Up Stat Picker -> 4-Slot Wave Shop (Buy / Lock / Reroll / Merge / Sell) -> Auto-Save!
   - 9 Supercharged 3D Weapons (Parallel Railgun, Batch Scattergun, Homing Micro-Missiles, Twin Attention Beam, Chain-of-Thought Lightning, Microservice Turret, Multi-Agent Plasma Blades, Seismic Shockwave Nova, Supernova Black Hole)
   - Breakable Data Caches (Brotato Trees) dropping Medkits & Free Loot Crates
   - Finance / Economy Builds: Compound Piggy Bank Interest, +5%/Wave Snowballing Harvesting, Shop Coupons, Recycling, XP Gain Accelerators & Luck
   - Full Procedural Web Audio SFX integration */

import * as THREE from "./vendor/three/three.module.min.js";
import { RoundedBoxGeometry } from "./vendor/three/geometries/RoundedBoxGeometry.js";
import { FractureSystem } from "./pbr-studio.js";
import { buildNpuDrone, buildSiliconEnemy } from "./arcade3d-models.js";
import {
  MAX_CAMPAIGN_WAVES,
  TIER_META,
  STARTER_CHASSIS,
  WEAPONS_CATALOG,
  SHOP_ITEMS,
  rollLevelUpStats,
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

  const fracture = new FractureSystem(scene, 260);

  // Reusable Geometries
  const boltGeo = new THREE.CapsuleGeometry(0.14, 0.64, 6, 10);
  boltGeo.rotateX(Math.PI / 2);
  const pelletGeo = new THREE.SphereGeometry(0.16, 8, 8);
  const missileGeo = new THREE.ConeGeometry(0.18, 0.72, 8);
  missileGeo.rotateX(Math.PI / 2);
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

  /* -------------------------------------------------------------------------
     Full Brotato Run State
     ------------------------------------------------------------------------- */
  let selectedChassisId = "balanced";

  const surv = {
    state: "ready", // "ready" | "playing" | "waveclear" | "crate" | "levelup" | "shop" | "gameover"
    chassisId: "balanced",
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
    xpNext: 10,
    pendingLevelUps: 0,
    pendingCrates: 0,
    activeCrateItem: null,
    credits: 0,
    score: 0,
    hp: 24,
    maxHp: 24,
    armor: 6,
    dodge: 8,
    regen: 0.6,
    dmgPct: 5,
    aspdPct: 5,
    critPct: 12,
    critMult: 1.85,
    movePct: 5,
    harvesting: 10,
    interestPct: 0,
    xpGainPct: 10,
    luck: 10,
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
    caches: [], // Breakable Data Caches (Brotato Trees!)
    telegraphs: [],
    bolts: [],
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

  function serializeRun() {
    return {
      chassisId: surv.chassisId,
      wave: surv.wave,
      level: surv.level,
      xp: surv.xp,
      xpNext: surv.xpNext,
      pendingLevelUps: surv.pendingLevelUps,
      pendingCrates: surv.pendingCrates,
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
      weapons: surv.weapons.map((w) => ({ id: w.id, tier: w.tier })),
      itemsOwned: { ...surv.itemsOwned },
      shopOffers: surv.shopOffers.map((o) => ({ ...o })),
      shopRerolls: surv.shopRerolls,
      lastPayoutSummary: surv.lastPayoutSummary,
      inShop: surv.state === "shop" || surv.state === "levelup" || surv.state === "crate",
    };
  }

  function persistRun() {
    saveBrotatoRun(serializeRun());
  }

  function addFloatText(x, y, z, text, color = "#dde4ef", size = 11) {
    if (surv.floats.length > 28) surv.floats.shift();
    surv.floats.push({ x, y, z, text, color, size, life: 0.82, maxLife: 0.82 });
  }

  function clearArenaEntities() {
    for (const e of surv.enemies) scene.remove(e.model.root);
    for (const ca of surv.caches) scene.remove(ca.group);
    for (const tg of surv.telegraphs) { scene.remove(tg.group); tg.mat.dispose(); }
    for (const b of surv.bolts) scene.remove(b.mesh);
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
    surv.caches = [];
    surv.telegraphs = [];
    surv.bolts = [];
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
     Telegraphed Red X Spawner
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
    const mat = new THREE.MeshBasicMaterial({ color: kind === "boss" ? 0xe8c266 : 0xe67262, transparent: true, opacity: 0.78, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(teleRingGeo, mat);
    const bar1 = new THREE.Mesh(teleCrossGeo, mat);
    bar1.rotation.y = Math.PI / 4;
    const bar2 = new THREE.Mesh(teleCrossGeo, mat);
    bar2.rotation.y = -Math.PI / 4;
    group.add(ring, bar1, bar2);
    group.position.set(ex, 0.06, ez);
    if (kind === "boss") group.scale.setScalar(2.1);
    else if (kind === "heavy") group.scale.setScalar(1.3);
    scene.add(group);
    surv.telegraphs.push({ x: ex, z: ez, kind, timer: 1.05, maxTimer: 1.05, group, mat });
  }

  function materializeEnemy(x, z, kind) {
    const model = buildSiliconEnemy(kind, mats);
    model.root.position.set(x, kind === "boss" ? 1.05 : 0.72, z);
    scene.add(model.root);
    const scaleW = 1 + (surv.wave - 1) * 0.25;
    const hp = kind === "boss" ? 42 * scaleW : kind === "heavy" ? 5.6 * scaleW : 2.0 * scaleW;
    surv.enemies.push({
      kind,
      x,
      z,
      hp,
      maxHp: hp,
      contactDmg: kind === "boss" ? 6 : kind === "heavy" ? 4 : 3,
      radius: kind === "boss" ? 2.15 : kind === "heavy" ? 0.95 : 0.68,
      speed: kind === "boss" ? 2.8 : kind === "heavy" ? 3.0 : Math.min(6.2, 3.7 + surv.wave * 0.2),
      chill: 0,
      stun: 0,
      model,
      platesBroken: 0,
    });
  }

  /* -------------------------------------------------------------------------
     Supercharged 3D Weapon FX & Combat Helpers
     ------------------------------------------------------------------------- */
  function spawnShockwaveNova(x, z, maxR, dmg, knock) {
    // Dual seismic rings for strong tactile feel!
    for (let rIdx = 0; rIdx < 2; rIdx++) {
      const mat = new THREE.MeshBasicMaterial({ color: rIdx === 0 ? 0xe8c266 : 0x6ecfc2, transparent: true, opacity: 0.9 - rIdx * 0.2 });
      const mesh = new THREE.Mesh(novaGeo, mat);
      mesh.position.set(x, 0.36 + rIdx * 0.12, z);
      scene.add(mesh);
      surv.novas.push({ x, z, maxR: maxR * (1 - rIdx * 0.22), life: 0.44 + rIdx * 0.08, maxLife: 0.44 + rIdx * 0.08, mesh, mat });
    }
    for (let i = surv.enemies.length - 1; i >= 0; i--) {
      const e = surv.enemies[i];
      if (!e) continue;
      const dx = e.x - x, dz = e.z - z;
      const d = Math.hypot(dx, dz) || 0.01;
      if (d < maxR) {
        const push = e.kind === "boss" ? knock * 0.35 : knock;
        e.x = clamp(e.x + (dx / d) * push, -ARENA_R + 1, ARENA_R - 1);
        e.z = clamp(e.z + (dz / d) * push, -ARENA_R + 1, ARENA_R - 1);
        damageEnemy(e, i, dmg, true);
      }
    }
    addShake(0.18);
    sfx.play("novaPulse");
  }

  function spawnLightningArc(x1, z1, x2, z2) {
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
    const mat = new THREE.LineBasicMaterial({ color: 0x7ef5e8, transparent: true, opacity: 1.0 });
    const line = new THREE.Line(geo, mat);
    scene.add(line);
    surv.arcs.push({ line, geo, mat, life: 0.24, maxLife: 0.24 });
  }

  function spawnBlastSphere(x, z, radius, dmg, withSound = true) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xf29a58, transparent: true, opacity: 0.65, wireframe: true });
    const mesh = new THREE.Mesh(blastGeo, mat);
    mesh.position.set(x, 0.72, z);
    mesh.scale.setScalar(0.5);
    scene.add(mesh);
    surv.blasts.push({ mesh, mat, maxR: radius, life: 0.28, maxLife: 0.28 });
    fracture.burst(new THREE.Vector3(x, 0.85, z), 0xf0b858, 12, 8.2, 0.1, 15);
    for (let i = surv.enemies.length - 1; i >= 0; i--) {
      const e = surv.enemies[i];
      if (!e) continue;
      if (Math.hypot(e.x - x, e.z - z) < radius + e.radius) damageEnemy(e, i, dmg, false);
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
      // Always drops a Green Medkit (+5 HP) AND has Luck-scaled chance for a Free Loot Crate!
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

  function damageEnemy(e, idx, rawDmg, allowCrit = true, knockX = 0, knockZ = 0) {
    if (!e || surv.enemies[idx] !== e) {
      idx = surv.enemies.indexOf(e);
      if (idx < 0) return false;
    }
    let dmg = rawDmg * (1 + surv.dmgPct / 100);
    if ((e.kind === "heavy" || e.kind === "boss") && surv.bossDmgPct > 0) {
      dmg *= 1 + surv.bossDmgPct / 100;
    }
    let isCrit = false;
    if (allowCrit && Math.random() < surv.critPct / 100) {
      isCrit = true;
      dmg *= surv.critMult;
      fracture.burst(new THREE.Vector3(e.x, 0.9, e.z), 0xdfc074, 7, 6.5, 0.1, 14);
      addFloatText(e.x, 1.55, e.z, `CRIT ${dmg.toFixed(1)}!`, "#e8c266", 12);
      sfx.play("hitCrit");
    }
    if (surv.frostLevel > 0) e.chill = 2.8;
    if (knockX || knockZ) {
      const kMult = e.kind === "boss" ? 0.18 : e.kind === "heavy" ? 0.5 : 1.0;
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
      const col = e.kind === "boss" ? 0xdfc074 : e.kind === "heavy" ? 0xe8a866 : 0xe67262;
      fracture.burst(new THREE.Vector3(e.x, 0.85, e.z), col, e.kind === "boss" ? 42 : 14, e.kind === "boss" ? 11 : 7.0, 0.1, 16);
      addShake(e.kind === "boss" ? 0.36 : isCrit ? 0.11 : 0.05);
      sfx.play(e.kind === "boss" ? "explosion" : "enemyShatter");

      // Compute Credit drops (+ Elite Bounty bonus!)
      const drops = e.kind === "boss" ? 9 : e.kind === "heavy" ? 3 : 1;
      for (let d = 0; d < drops; d++) {
        const xm = new THREE.Mesh(xpGeo, mats.goldHDR);
        const ox = (Math.random() - 0.5) * 1.25;
        const oz = (Math.random() - 0.5) * 1.25;
        xm.position.set(e.x + ox, 0.52, e.z + oz);
        scene.add(xm);
        surv.drops.push({ x: e.x + ox, z: e.z + oz, mesh: xm, val: e.kind === "boss" ? 6 : e.kind === "heavy" ? 4 : 2 });
      }
      if ((e.kind === "heavy" || e.kind === "boss") && surv.eliteBounty > 0) {
        surv.credits += surv.eliteBounty;
        addFloatText(e.x, 1.9, e.z, `+◈ ${surv.eliteBounty} BOUNTY`, "#e8c266", 11);
      }

      // Luck-scaled Medkit & Golden Loot Crate drops!
      const luckBonus = surv.luck * 0.004;
      if (e.kind === "boss" || (e.kind === "heavy" && Math.random() < Math.min(0.65, 0.22 + luckBonus))) {
        spawnLootCrate(e.x, e.z);
        addFloatText(e.x, 2.0, e.z, "LOOT CRATE!", "#e8c266", 12);
      } else if (Math.random() < Math.min(0.45, (e.kind === "heavy" ? 0.38 : 0.08) + luckBonus) && surv.medkits.length < 7) {
        const mm = new THREE.Mesh(medGeo, mats.greenHDR);
        mm.position.set(e.x, 0.48, e.z);
        scene.add(mm);
        surv.medkits.push({ x: e.x, z: e.z, mesh: mm });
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

      const pts = Math.round((e.kind === "boss" ? 180 : e.kind === "heavy" ? 35 : 14) * (1 + surv.xpGainPct / 200));
      surv.score += pts;
      if (surv.score >= 100) unlockPatch("first_run", "Perimeter Held");
      if (e.kind === "boss") unlockPatch("boss_clear", "Outlier Slayer");
      if (surv.score > survBest) {
        survBest = surv.score;
        localStorage.setItem(SURV_BEST_KEY, String(Math.floor(survBest)));
      }

      scene.remove(e.model.root);
      const curIdx = surv.enemies.indexOf(e);
      if (curIdx >= 0) surv.enemies.splice(curIdx, 1);
      syncHud();
      return true;
    }
    return false;
  }

  /* -------------------------------------------------------------------------
     True Brotato Wave Clear Sequence:
     Slow-Mo Vacuum -> Harvesting & Piggy Bank Interest Payout -> Crates -> Level-Up -> Shop!
     ------------------------------------------------------------------------- */
  function startWaveClearSequence() {
    surv.state = "waveclear";
    surv.waveClearTimer = 1.2;

    // Vaporize remaining enemies & telegraphs cleanly
    for (const e of surv.enemies) {
      fracture.burst(new THREE.Vector3(e.x, 0.85, e.z), 0xdfc074, 10, 5.5, 0.1, 14);
      scene.remove(e.model.root);
    }
    surv.enemies = [];
    for (const tg of surv.telegraphs) { scene.remove(tg.group); tg.mat.dispose(); }
    surv.telegraphs = [];

    // Compute Brotato Round Economy Payouts (Wave Bonus + Harvesting + Compound Piggy Bank Interest!)
    const waveBonus = 18 + surv.wave * 7;
    const harvestPay = Math.round(surv.harvesting);
    const interestPay = surv.interestPct > 0 ? Math.round(surv.credits * (surv.interestPct / 100)) : 0;

    // Harvesting compounds +5% every single wave just like Brotato!
    if (surv.harvesting > 0) surv.harvesting = Math.round(surv.harvesting * 1.05 + 1);

    surv.credits += waveBonus + harvestPay + interestPay;
    // Harvesting also grants XP (boosted by XP Gain %)!
    const harvestXp = harvestPay * (1 + surv.xpGainPct / 100);
    grantXp(harvestXp);

    const parts = [`Wave +◈${waveBonus}`];
    if (harvestPay > 0) parts.push(`Harvest +◈${harvestPay}`);
    if (interestPay > 0) parts.push(`Interest(${surv.interestPct}%) +◈${interestPay}`);
    surv.lastPayoutSummary = parts.join(" · ");

    surv.bannerText = surv.wave === MAX_CAMPAIGN_WAVES ? `CAMPAIGN VICTORY · WAVE 20!` : `WAVE ${surv.wave} CLEARED!`;
    surv.bannerSub = surv.lastPayoutSummary;
    surv.bannerTimer = 1.3;

    sfx.play("waveClear");
    if (interestPay > 0) setTimeout(() => sfx.play("interestPayout", Math.min(6, Math.ceil(interestPay / 8))), 260);
    syncHud();
  }

  function finishWaveClearToIntermission() {
    // Collect any remaining floor drops & crates cleanly
    for (const d of surv.drops) {
      surv.credits += d.val;
      grantXp(d.val * (1 + surv.xpGainPct / 100));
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

    surv.hp = surv.maxHp; // Full heal between rounds!
    surv.shopRerolls = 0;
    surv.shopOffers = rollShopOffers(surv.wave + 1, surv.shopOffers, surv.luck, surv.discountPct);

    advanceIntermissionPhase();
  }

  function advanceIntermissionPhase() {
    if (surv.pendingCrates > 0) {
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

  function grantXp(amount) {
    surv.xp += amount;
    while (surv.xp >= surv.xpNext) {
      surv.xp -= surv.xpNext;
      surv.level += 1;
      surv.pendingLevelUps += 1;
      surv.xpNext = Math.round(surv.xpNext * 1.38 + 8);
      addFloatText(surv.x, 2.0, surv.z, `LEVEL ${surv.level}!`, "#e8c266", 13);
      sfx.play("levelUp");
    }
  }

  /* -------------------------------------------------------------------------
     Brotato 2-Pane Intermission Modal:
     1) Loot Crate Claim / Recycle
     2) Level-Up Stat Picker (4 cards)
     3) 4-Slot Brotato Shop (Buy / Lock / Discounted Reroll / Merge & Sell Weapons)
     ------------------------------------------------------------------------- */
  function renderSidePanel() {
    if (ui.wepCountEl) ui.wepCountEl.textContent = String(surv.weapons.length);
    if (ui.wepSlotsEl) {
      const counts = {};
      for (const w of surv.weapons) {
        if (w.tier < 4) {
          const k = `${w.id}_${w.tier}`;
          counts[k] = (counts[k] || 0) + 1;
        }
      }
      const html = [];
      for (let i = 0; i < 6; i++) {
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
            `<span>${meta?.name || w.id}</span>` +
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

    if (ui.buildStatsEl) {
      const rows = [
        ["Max HP", `${surv.maxHp}`],
        ["Armor", `${surv.armor}%`],
        ["Dodge", `${surv.dodge}%`],
        ["Regen", `${surv.regen.toFixed(1)}/s`],
        ["Damage", `+${surv.dmgPct}%`],
        ["Atk Spd", `+${surv.aspdPct}%`],
        ["Crit", `${surv.critPct}%`],
        ["Harvest", `${surv.harvesting}`],
        ["Interest", `${surv.interestPct}%`],
        ["XP Gain", `+${surv.xpGainPct}%`],
        ["Luck", `${surv.luck}`],
        ["Discount", `−${surv.discountPct}%`],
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

    // Phase A: Brotato Loot Crate Claim / Recycle!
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
            `<strong>${it.name}</strong>` +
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

    // Phase B: Brotato Level-Up Stat Picker!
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
                `<strong>${c.name}</strong>` +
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

    // Phase C: Authentic Brotato 4-Slot Wave Shop!
    if (ui.upgradeKickerEl) {
      ui.upgradeKickerEl.textContent = `WAVE ${surv.wave} / ${MAX_CAMPAIGN_WAVES} CLEARED · BROTATO SHOP · AUTO-SAVED ✓`;
    }
    const rawReroll = 6 + surv.shopRerolls * 4 + surv.wave * 2;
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
          const canSlot = !isWeapon || canAffordOrMergeWeapon(surv.weapons, offer.id, offer.tier);
          const canBuy = !offer.bought && surv.credits >= offer.price && canSlot;
          const willMerge = isWeapon && surv.weapons.length >= 6 && canSlot;
          const bodyHtml = isWeapon
            ? `<small>${offer.desc}</small>`
            : `<div class="upg-lines">` +
                (offer.pros || []).map((p) => `<span class="upg-pro">${p}</span>`).join("") +
                (offer.cons || []).map((c) => `<span class="upg-con">${c}</span>`).join("") +
              `</div>`;
          return (
            `<div class="upgrade-card rarity-${tm.name} ${offer.bought ? "is-bought" : ""} ${offer.locked ? "is-locked" : ""}">` +
              `<div class="upg-top">` +
                `<span class="upg-key">[${idx + 1}] ${isWeapon ? "WEAPON · " : ""}${offer.tag}</span>` +
                `<span class="upg-tier" style="color:${tm.color}">${tm.label}</span>` +
              `</div>` +
              `<strong>${offer.name}</strong>` +
              bodyHtml +
              `<div class="upg-foot">` +
                `<button type="button" class="upg-buy-btn" data-shop-buy="${idx}" ${canBuy ? "" : "disabled"}>` +
                  `${offer.bought ? "SOLD" : !canSlot ? "SLOTS FULL" : willMerge ? `MERGE ◈ ${offer.price}` : `BUY ◈ ${offer.price}`}` +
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
      const res = tryEquipOrMergeWeapon(surv.weapons, offer.id, offer.tier);
      if (!res.ok) return;
      sfx.play(res.merged ? "shopMerge" : "shopBuy");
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
    const cost = applyDiscount(6 + surv.shopRerolls * 4 + surv.wave * 2, surv.discountPct);
    if (surv.credits < cost) return;
    surv.credits -= cost;
    surv.shopRerolls += 1;
    surv.shopOffers = rollShopOffers(surv.wave + 1, surv.shopOffers, surv.luck, surv.discountPct);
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
    surv.bannerText = `WAVE ${surv.wave} / ${MAX_CAMPAIGN_WAVES}`;
    surv.bannerSub = surv.interestPct > 0
      ? `Hold Unspent ◈ for +${surv.interestPct}% Piggy Bank Interest!`
      : `Survive ${surv.waveDuration}s · Break Green Data Caches for Crates`;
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
    for (let i = 0; i < 4; i++) queueTelegraphedSpawn(i === 0 && surv.wave >= 2 ? "heavy" : "spike");
    materializeEnemy(-9.2, -6.5, "spike");
    materializeEnemy(9.2, -5.8, "spike");

    if (ui.upgradeModal) ui.upgradeModal.hidden = true;
    if (ui.overlayEl) ui.overlayEl.classList.add("is-hidden");
    if (ui.chassisPickerEl) ui.chassisPickerEl.hidden = true;
    if (ui.continueBtn) ui.continueBtn.hidden = true;
    persistRun();
    syncHud();
    sfx.play("waveStart");
  }

  /* -------------------------------------------------------------------------
     Starter Chassis Picker & Persistent Save / Resume
     ------------------------------------------------------------------------- */
  function renderChassisPicker() {
    if (!ui.chassisPickerEl) return;
    ui.chassisPickerEl.innerHTML = STARTER_CHASSIS.map(
      (c) =>
        `<button type="button" class="chassis-card ${c.id === selectedChassisId ? "is-selected" : ""}" data-chassis="${c.id}">` +
          `<span>${c.tag}</span><strong>${c.name}</strong><small>${c.summary}</small>` +
        `</button>`
    ).join("");
    ui.chassisPickerEl.querySelectorAll("[data-chassis]").forEach((btn) => {
      btn.addEventListener("click", () => {
        selectedChassisId = btn.dataset.chassis || "balanced";
        renderChassisPicker();
        sfx.play("shopLock", 1);
      });
    });
  }

  function applyNewChassis(chassisId) {
    const ch = STARTER_CHASSIS.find((c) => c.id === chassisId) || STARTER_CHASSIS[0];
    surv.chassisId = ch.id;
    surv.wave = 1;
    surv.level = 1;
    surv.xp = 0;
    surv.xpNext = 10;
    surv.pendingLevelUps = 0;
    surv.pendingCrates = 0;
    surv.activeCrateItem = null;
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
    surv.critMult = 1.85;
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
    surv.lifestealLevel = 0;
    surv.lifestealKills = 0;
    surv.magnet = 5.8;
    surv.dashCdMax = 1.9;
    surv.weapons = ch.startWeapons.map((w) => ({ id: w.id, tier: w.tier }));
    surv.itemsOwned = {};
    surv.shopOffers = [];
    surv.shopRerolls = 0;
  }

  function resumeSavedRun() {
    const saved = loadBrotatoRun();
    if (!saved) { reset(true); return; }
    applyNewChassis(saved.chassisId);
    Object.assign(surv, {
      wave: saved.wave,
      level: saved.level,
      xp: saved.xp || 0,
      xpNext: saved.xpNext || 10,
      pendingLevelUps: saved.pendingLevelUps || 0,
      pendingCrates: saved.pendingCrates || 0,
      credits: saved.credits || 0,
      score: saved.score || 0,
      maxHp: saved.maxHp || 24,
      hp: saved.maxHp || 24,
      armor: saved.armor || 0,
      dodge: saved.dodge || 0,
      regen: saved.regen || 0.5,
      dmgPct: saved.dmgPct || 0,
      aspdPct: saved.aspdPct || 0,
      critPct: saved.critPct || 10,
      critMult: saved.critMult || 1.85,
      movePct: saved.movePct || 0,
      harvesting: saved.harvesting || 10,
      interestPct: saved.interestPct || 0,
      xpGainPct: saved.xpGainPct || 10,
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
      weapons: saved.weapons.map((w) => ({ id: w.id, tier: w.tier })),
      itemsOwned: { ...(saved.itemsOwned || {}) },
      shopOffers: (saved.shopOffers || []).map((o) => ({ ...o })),
      shopRerolls: saved.shopRerolls || 0,
      lastPayoutSummary: saved.lastPayoutSummary || "",
    });
    if (saved.inShop && surv.shopOffers.length) {
      if (ui.overlayEl) ui.overlayEl.classList.add("is-hidden");
      if (ui.chassisPickerEl) ui.chassisPickerEl.hidden = true;
      if (ui.continueBtn) ui.continueBtn.hidden = true;
      advanceIntermissionPhase();
    } else {
      beginWavePlay();
    }
  }

  function reset(autoStart = false) {
    clearArenaEntities();
    applyNewChassis(selectedChassisId);
    if (ui.rcsPad) ui.rcsPad.hidden = true;
    if (ui.hwyLagBtn) ui.hwyLagBtn.hidden = true;
    if (ui.upgradeModal) ui.upgradeModal.hidden = true;

    if (autoStart) {
      beginWavePlay();
      return;
    }

    surv.state = "ready";
    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * Math.PI * 2;
      materializeEnemy(Math.cos(ang) * 9.2, Math.sin(ang) * 9.2, i % 3 === 0 ? "heavy" : "spike");
    }

    if (ui.overlayEl) ui.overlayEl.classList.remove("is-hidden");
    if (ui.overlayKicker) ui.overlayKicker.textContent = "BROTATO-STYLE 20-WAVE SURVIVOR · FINANCE / XP BUILDS · AUTO-SAVE";
    if (ui.overlayTitle) ui.overlayTitle.textContent = "Choose Chassis · Wave 1 / 20";
    if (ui.overlayCopy) {
      ui.overlayCopy.textContent =
        "Round-by-round Brotato loop: clear timed waves, earn Harvesting & Compound Piggy Bank Interest, crack Data Caches for Crates, and build 6 mergeable Tier I–IV weapons.";
    }
    if (ui.chassisPickerEl) {
      ui.chassisPickerEl.hidden = false;
      renderChassisPicker();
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
    let dx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
    let dz = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
    if (dx === 0 && dz === 0 && pointer.down) { dx = pointer.nx; dz = pointer.ny; }
    const len = Math.hypot(dx, dz);
    if (len > 0.01) { dx /= len; dz /= len; } else { dx = 0; dz = -1; }
    surv.dashDirX = dx;
    surv.dashDirZ = dz;
    surv.dashTimer = 0.22;
    surv.dashCd = surv.dashCdMax;
    surv.invuln = Math.max(surv.invuln, 0.36);
    fracture.burst(new THREE.Vector3(surv.x, 0.7, surv.z), 0x6ecfc2, 12, 6.5, 0.1, 12);
    sfx.play("dash");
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

    // Orbiting Multi-Agent Plasma Blades
    const orb = getOrbitStats();
    const orbSpd = 4.4 * (1 + surv.aspdPct / 200);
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
        g.x += (dx / d) * 34 * dt;
        g.z += (dz / d) * 34 * dt;
        g.mesh.position.set(g.x, 0.55, g.z);
        if (d < 1.5) {
          surv.credits += g.val;
          grantXp(g.val * (1 + surv.xpGainPct / 100));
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

      if (surv.hp < surv.maxHp && surv.regen > 0) surv.hp = Math.min(surv.maxHp, surv.hp + surv.regen * dt);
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
      const moveSpd = 11.6 * (1 + surv.movePct / 100);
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

      // Spin neutral Data Cache crystal caps
      for (const ca of surv.caches) ca.cap.rotation.y += dt * 2.5;

      // Telegraphed Spawns
      for (let i = surv.telegraphs.length - 1; i >= 0; i--) {
        const tg = surv.telegraphs[i];
        tg.timer -= dt;
        const pulse = 0.8 + Math.sin(globalT * 18) * 0.16;
        const baseScale = tg.kind === "boss" ? 2.1 : tg.kind === "heavy" ? 1.3 : 1.0;
        tg.group.scale.setScalar(baseScale * pulse);
        tg.mat.opacity = 0.35 + (1 - Math.max(0, tg.timer / tg.maxTimer)) * 0.65;
        if (tg.timer <= 0) {
          materializeEnemy(tg.x, tg.z, tg.kind);
          scene.remove(tg.group);
          tg.mat.dispose();
          surv.telegraphs.splice(i, 1);
        }
      }

      surv.spawnCd -= dt;
      if (surv.spawnCd <= 0 && surv.enemies.length + surv.telegraphs.length < 24 + surv.wave * 2) {
        const heavy = surv.wave >= 2 && Math.random() < 0.26;
        queueTelegraphedSpawn(heavy ? "heavy" : "spike");
        surv.spawnCd = Math.max(0.36, 1.12 - surv.wave * 0.08);
      }
      if ((surv.wave % 3 === 0 || surv.wave === MAX_CAMPAIGN_WAVES) && !surv.bossSpawnedThisWave && surv.waveTimeLeft < surv.waveDuration - 4) {
        surv.bossSpawnedThisWave = true;
        queueTelegraphedSpawn("boss");
      }

      // Find nearest target (prioritize enemies, fall back to neutral Data Caches!)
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

      // Fire ALL 6 Equipped Supercharged Weapons!
      const rofMult = 1 + surv.aspdPct / 100;
      for (let wi = 0; wi < surv.weapons.length; wi++) {
        const w = surv.weapons[wi];
        const pm = (TIER_META[w.tier] || TIER_META[1]).powerMult;
        surv.weaponCds[wi] = (surv.weaponCds[wi] || 0) - dt;
        if (surv.weaponCds[wi] > 0) continue;

        if (w.id === "railgun" && nearest) {
          surv.weaponCds[wi] = Math.max(0.11, 0.38 / rofMult);
          const bolts = Math.min(8, 1 + w.tier + (w.tier === 4 ? 1 : 0) + surv.bonusParallel);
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
              pierceLeft: surv.pierce + (w.tier >= 3 ? 1 : 0), bouncesLeft: surv.bounces, hitSet: new Set(),
            });
          }
          sfx.play("shootRailgun");
        } else if (w.id === "scatter" && nearest) {
          surv.weaponCds[wi] = Math.max(0.22, 0.58 / rofMult);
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
              pierceLeft: surv.pierce, bouncesLeft: surv.bounces, hitSet: new Set(),
            });
          }
          addShake(0.08);
          sfx.play("shootScatter");
        } else if (w.id === "missile" && nearest) {
          surv.weaponCds[wi] = Math.max(0.32, 0.92 / rofMult);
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
          sfx.play("shootMissile");
        } else if (w.id === "laser" && nearest) {
          surv.weaponCds[wi] = Math.max(0.85, 2.0 / rofMult);
          const ang = Math.atan2(nearest.z - surv.z, nearest.x - surv.x);
          fireAttentionBeam(ang, w.tier, pm);
        } else if (w.id === "chain" && surv.enemies.length) {
          surv.weaponCds[wi] = Math.max(0.32, 0.82 / rofMult);
          const jumps = 2 + w.tier * 1.5;
          let cx = surv.x, cz = surv.z;
          const visited = new Set();
          let hitAny = false;
          for (let c = 0; c < Math.floor(jumps); c++) {
            let nxt = null, bestC = 11.5;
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
          if (hitAny) sfx.play("shootChain");
        } else if (w.id === "nova") {
          surv.weaponCds[wi] = Math.max(1.1, 2.4 / rofMult);
          spawnShockwaveNova(surv.x, surv.z, 6.8 + w.tier * 1.15, 3.4 * pm, 4.2 + w.tier * 0.5);
        } else if (w.id === "vortex" && nearest) {
          surv.weaponCds[wi] = Math.max(2.0, 3.8 / rofMult);
          const vg = new THREE.Group();
          const disc = new THREE.Mesh(new THREE.TorusGeometry(2.5 + w.tier * 0.35, 0.16, 10, 36), mats.goldHDR);
          disc.rotation.x = Math.PI / 2;
          vg.add(disc);
          vg.add(new THREE.Mesh(new THREE.SphereGeometry(0.76, 16, 12), mats.carbon));
          vg.position.set(nearest.x, 0.55, nearest.z);
          scene.add(vg);
          surv.vortices.push({ x: nearest.x, z: nearest.z, life: 3.4, tick: 0, dmg: 1.6 * pm, boomDmg: 4.5 * pm, group: vg, disc });
          sfx.play("vortexDrop");
        }
      }

      // Supercharged Autonomous Microservice Turrets (Tier III+ shoots explosive rockets!)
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
            tur.cd = Math.max(0.16, 0.34 / rofMult);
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

      // Homing Micro-Missiles update (curved tracking + fiery AoE detonation!)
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

      // Thermal Singularity Black Holes (suck + DoT + Supernova Final Explosion!)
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
          if (d < 8.5) {
            const pull = e.kind === "boss" ? 2.0 : 6.8;
            e.x += (dx / d) * pull * dt;
            e.z += (dz / d) * pull * dt;
            if (v.tick >= 0.18 && d < 4.2) damageEnemy(e, j, v.dmg, false);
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

      // Bolts update (hits enemies AND breakable Data Caches!)
      for (let i = surv.bolts.length - 1; i >= 0; i--) {
        const b = surv.bolts[i];
        b.x += b.vx * dt;
        b.z += b.vz * dt;
        b.life -= dt;
        b.mesh.position.set(b.x, 0.78, b.z);
        let removeBolt = false;

        // Check neutral Data Caches first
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

      // Enemies movement + Multi-Agent Plasma Blade slicing + Forgiving Contact Hit
      for (let i = surv.enemies.length - 1; i >= 0; i--) {
        const e = surv.enemies[i];
        if (!e) continue;
        if (e.chill > 0) e.chill = Math.max(0, e.chill - dt);
        if (e.stun > 0) e.stun = Math.max(0, e.stun - dt);
        const effSpeed = e.stun > 0 ? 0.2 : e.chill > 0 ? e.speed * 0.58 : e.speed;
        const dx = surv.x - e.x, dz = surv.z - e.z;
        const dist = Math.max(0.01, Math.hypot(dx, dz));
        e.x += (dx / dist) * effSpeed * dt;
        e.z += (dz / dist) * effSpeed * dt;
        e.model.root.position.set(e.x, e.kind === "boss" ? 1.05 : 0.72, e.z);
        if (e.model.spinPart) e.model.spinPart.rotation.y += dt * (e.kind === "boss" ? 1.2 : 3.0);

        for (let k = 0; k < orb.count; k++) {
          const op = orbiterMeshes[k].position;
          if (Math.hypot(op.x - e.x, op.z - e.z) < e.radius + 0.62) {
            damageEnemy(e, i, 4.2 * orb.power * dt * 5, false, (-dx / dist) * 0.85, (-dz / dist) * 0.85);
            break;
          }
        }
        if (surv.enemies[i] !== e) continue;

        if (dist < e.radius + 0.78 && surv.invuln <= 0) {
          if (Math.random() < surv.dodge / 100) {
            surv.invuln = 0.65;
            addFloatText(surv.x, 1.8, surv.z, "DODGE!", "#6ecfc2", 12);
            sfx.play("dodge");
            continue;
          }
          if (surv.shieldReady) {
            surv.shieldReady = false;
            surv.shieldCd = Math.max(4.5, 10 - surv.shieldLevel * 1.5);
            surv.invuln = 0.9;
            fracture.burst(new THREE.Vector3(surv.x, 0.9, surv.z), 0x6ecfc2, 18, 8.5, 0.1, 15);
            addFloatText(surv.x, 1.8, surv.z, "SHIELD BLOCK!", "#6ecfc2", 12);
            sfx.play("shieldBlock");
            continue;
          }
          const dmgTaken = Math.max(1, Math.round(e.contactDmg * (1 - surv.armor / 100)));
          surv.hp = Math.max(0, surv.hp - dmgTaken);
          surv.invuln = 1.25;
          addShake(0.3);
          fracture.burst(new THREE.Vector3(surv.x, 0.9, surv.z), 0xe68674, 14, 7.5, 0.1, 16);
          addFloatText(surv.x, 1.8, surv.z, `−${dmgTaken} HP`, "#e68674", 12);
          sfx.play("playerHit");
          syncHud();

          if (surv.hp <= 0) {
            surv.state = "gameover";
            clearBrotatoRun();
            if (ui.overlayEl) ui.overlayEl.classList.remove("is-hidden");
            if (ui.chassisPickerEl) { ui.chassisPickerEl.hidden = false; renderChassisPicker(); }
            if (ui.continueBtn) ui.continueBtn.hidden = true;
            if (ui.overlayKicker) ui.overlayKicker.textContent = `RUN ENDED · WAVE ${surv.wave} / ${MAX_CAMPAIGN_WAVES} · LV ${surv.level}`;
            if (ui.overlayTitle) ui.overlayTitle.textContent = `Score ${Math.floor(surv.score)}`;
            if (ui.overlayCopy) ui.overlayCopy.textContent = `Try Quant Investor (Compound Piggy Bank) or Armored Tank (36 HP). Best: ${Math.floor(survBest)}.`;
            if (ui.startBtn) ui.startBtn.textContent = "Start New Run";
            break;
          }
        }
      }

      // Pickup Golden Compute Credits (Pentatonic Climbing Plink SFX + XP Gain %!)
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
          surv.credits += g.val;
          grantXp(g.val * (1 + surv.xpGainPct / 100));
          scene.remove(g.mesh);
          surv.drops.splice(i, 1);
          sfx.play("pickupCredit");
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

      // Pickup Golden Loot Crates!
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
     Brotato HUD Overlay (HP, XP Bar, Dash, Wave X/20 Timer, Credits, Banners)
     ------------------------------------------------------------------------- */
  function drawHud(hudCtx, W, H, camera) {
    if (surv.state !== "playing" && surv.state !== "waveclear") return;

    const barW = Math.min(184, W * 0.28);
    // HP Bar
    hudCtx.fillStyle = "rgba(15, 21, 34, 0.84)";
    hudCtx.fillRect(14, 14, barW, 16);
    const hpPct = clamp(surv.hp / Math.max(1, surv.maxHp), 0, 1);
    hudCtx.fillStyle = hpPct > 0.35 ? "#69c997" : "#e67262";
    hudCtx.fillRect(16, 16, (barW - 4) * hpPct, 12);
    hudCtx.fillStyle = "#dde4ef";
    hudCtx.font = "600 10px ui-monospace, monospace";
    hudCtx.fillText(`HP ${Math.ceil(surv.hp)} / ${surv.maxHp}`, 21, 25);

    // XP Bar right below HP (Brotato green/gold progress!)
    hudCtx.fillStyle = "rgba(15, 21, 34, 0.8)";
    hudCtx.fillRect(14, 33, barW, 11);
    hudCtx.fillStyle = "#dfc074";
    hudCtx.fillRect(16, 35, (barW - 4) * clamp(surv.xp / Math.max(1, surv.xpNext), 0, 1), 7);
    hudCtx.fillStyle = "rgba(221,228,239,0.9)";
    hudCtx.font = "500 9px ui-monospace, monospace";
    hudCtx.fillText(`LV ${surv.level} · +${surv.xpGainPct}% XP`, 20, 42);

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

    // Top-Right Compute Credits + Pending Crates / Interest tag
    hudCtx.textAlign = "right";
    hudCtx.fillStyle = "#dfc074";
    hudCtx.font = "600 12.5px ui-monospace, monospace";
    const crateTag = surv.pendingCrates > 0 ? ` · ★${surv.pendingCrates} CRATE` : "";
    const intTag = surv.interestPct > 0 ? ` · +${surv.interestPct}% INT` : "";
    hudCtx.fillText(`◈ ${Math.floor(surv.credits)}${intTag}${crateTag}`, W - 14, 26);
    hudCtx.textAlign = "left";

    // Wave Start / Wave Clear Center Banner
    if (surv.bannerTimer > 0 && surv.bannerText) {
      const alpha = Math.min(1, surv.bannerTimer * 1.6);
      hudCtx.save();
      hudCtx.globalAlpha = alpha;
      hudCtx.fillStyle = "rgba(15, 21, 34, 0.84)";
      hudCtx.fillRect(W * 0.5 - 230, H * 0.34 - 32, 460, 68);
      hudCtx.strokeStyle = "rgba(223, 192, 116, 0.55)";
      hudCtx.strokeRect(W * 0.5 - 230, H * 0.34 - 32, 460, 68);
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
      applyNewChassis("investor");
      surv.credits = 120;
      surv.wave = 3;
      surv.level = 4;
      surv.pendingLevelUps = 0;
      surv.pendingCrates = 0;
      surv.lastPayoutSummary = "Wave +◈39 · Harvest +◈22 · Interest(20%) +◈20";
      surv.shopOffers = rollShopOffers(4, [], surv.luck, surv.discountPct);
      surv.state = "shop";
      persistRun();
      if (ui.overlayEl) ui.overlayEl.classList.add("is-hidden");
      if (ui.chassisPickerEl) ui.chassisPickerEl.hidden = true;
      if (ui.continueBtn) ui.continueBtn.hidden = true;
      renderIntermissionModal();
      if (ui.upgradeModal) ui.upgradeModal.hidden = false;
      syncHud();
    },
    debugOpenCrate() {
      applyNewChassis("investor");
      surv.credits = 80;
      surv.wave = 2;
      surv.pendingCrates = 1;
      surv.pendingLevelUps = 0;
      surv.shopOffers = rollShopOffers(3, [], surv.luck, surv.discountPct);
      if (ui.overlayEl) ui.overlayEl.classList.add("is-hidden");
      if (ui.chassisPickerEl) ui.chassisPickerEl.hidden = true;
      if (ui.continueBtn) ui.continueBtn.hidden = true;
      advanceIntermissionPhase();
    },
  };
}
