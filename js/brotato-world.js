/* Brotato-Style 3D Silicon Survivors World (Eye-Friendly Matte Studio Arena + High Fault Tolerance + Auto-Save)
   - Timed waves (22s -> 48s) with clear countdown timer & wave-clear credit vacuum
   - Telegraphed red X spawn rings (1.1s warning — zero ambush spawns)
   - 18-32 Max HP + Armor % + Dodge % + HP/s Regen + Emergency Dash (Space/Shift i-frames) + Green Medkits (+5 HP)
   - 4 Starter Chassis + 6 Mergeable Weapon Slots (Tiers I-IV) + 4-Slot Brotato Shop (Buy / Lock / Reroll)
   - Auto-saves to localStorage after every Wave Clear & Shop transaction for instant Continue Run! */

import * as THREE from "./vendor/three/three.module.min.js";
import { RoundedBoxGeometry } from "./vendor/three/geometries/RoundedBoxGeometry.js";
import { FractureSystem } from "./pbr-studio.js";
import { buildNpuDrone, buildSiliconEnemy } from "./arcade3d-models.js";
import {
  TIER_META,
  STARTER_CHASSIS,
  WEAPONS_CATALOG,
  SHOP_ITEMS,
  rollLevelUpStats,
  rollShopOffers,
  tryEquipOrMergeWeapon,
  canAffordOrMergeWeapon,
  saveBrotatoRun,
  loadBrotatoRun,
  clearBrotatoRun,
} from "./roguelike-upgrades.js";

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function createBrotatoWorld({ maps, mats, envProbes, ui, helpers }) {
  const { playTone, setHud, unlockPatch, addShake } = helpers;
  const SURV_BEST_KEY = "yl_silicon_survivors_best_v1";
  let survBest = Number(localStorage.getItem(SURV_BEST_KEY) || 0) || 0;

  /* -------------------------------------------------------------------------
     Calm, Eye-Friendly Matte Studio Silicon Arena (Zero Emissive Grid Strobe!)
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

  // Calm satin-matte studio arena slab — zero bright grid reflections!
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

  // Perimeter Boundary Ring & Matte Architectural SMD Monuments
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

  // Player Hexagon NPU Drone + 3D Firewall Energy Barrier Dome
  const drone = buildNpuDrone(mats);
  drone.root.position.y = 0.72;
  scene.add(drone.root);

  const shieldDome = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.42, 1),
    new THREE.MeshBasicMaterial({ color: 0x6ecfc2, wireframe: true, transparent: true, opacity: 0.36 })
  );
  shieldDome.visible = false;
  drone.root.add(shieldDome);

  // Up to 8 Orbiting Autonomous Guard Crystals (Multi-Agent Orbit)
  const orbiterMeshes = [];
  for (let i = 0; i < 8; i++) {
    const om = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), mats.goldHDR);
    om.visible = false;
    scene.add(om);
    orbiterMeshes.push(om);
  }

  const fracture = new FractureSystem(scene, 240);

  // Reusable Geometries
  const boltGeo = new THREE.CapsuleGeometry(0.11, 0.52, 6, 10);
  boltGeo.rotateX(Math.PI / 2);
  const xpGeo = new THREE.OctahedronGeometry(0.25, 0);
  const medGeo = new THREE.BoxGeometry(0.46, 0.22, 0.46);
  const beamGeo = new THREE.CylinderGeometry(0.22, 0.22, 28, 12);
  beamGeo.rotateZ(Math.PI / 2);
  const novaGeo = new THREE.TorusGeometry(1.0, 0.08, 8, 42);
  novaGeo.rotateX(Math.PI / 2);
  const blastGeo = new THREE.SphereGeometry(1.0, 14, 10);
  const teleRingGeo = new THREE.RingGeometry(0.68, 0.86, 24);
  teleRingGeo.rotateX(-Math.PI / 2);
  const teleCrossGeo = new THREE.PlaneGeometry(1.1, 0.14);
  teleCrossGeo.rotateX(-Math.PI / 2);
  const projVec = new THREE.Vector3();

  /* -------------------------------------------------------------------------
     Brotato Run State
     ------------------------------------------------------------------------- */
  let selectedChassisId = "balanced";

  const surv = {
    state: "ready", // "ready" | "playing" | "levelup" | "shop" | "gameover"
    chassisId: "balanced",
    wave: 1,
    waveDuration: 22,
    waveTimeLeft: 22,
    level: 1,
    xp: 0,
    xpNext: 8,
    pendingLevelUps: 0,
    credits: 0,
    score: 0,
    hp: 22,
    maxHp: 22,
    armor: 5,
    dodge: 5,
    regen: 0.4,
    dmgPct: 0,
    aspdPct: 0,
    critPct: 10,
    critMult: 1.8,
    movePct: 0,
    harvestPct: 10,
    boltSpeed: 28,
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
    magnet: 5.5,
    dashCd: 0,
    dashCdMax: 2.0,
    dashTimer: 0,
    dashDirX: 0,
    dashDirZ: 0,
    invuln: 0,
    x: 0,
    z: 0,
    vx: 0,
    vz: 0,
    weapons: [], // [{ id, tier }] up to 6
    weaponCds: [],
    itemsOwned: {},
    shopOffers: [],
    shopRerolls: 0,
    levelChoices: [],
    spawnCd: 0.55,
    bossSpawnedThisWave: false,
    enemies: [],
    telegraphs: [],
    bolts: [],
    drops: [], // golden Compute Credits
    medkits: [], // green +5 HP Coolant Packs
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
      harvestPct: surv.harvestPct,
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
      inShop: surv.state === "shop" || surv.state === "levelup",
    };
  }

  function persistRun() {
    saveBrotatoRun(serializeRun());
  }

  function addFloatText(x, y, z, text, color = "#dde4ef", size = 11) {
    if (surv.floats.length > 26) surv.floats.shift();
    surv.floats.push({ x, y, z, text, color, size, life: 0.78, maxLife: 0.78 });
  }

  function clearArenaEntities() {
    for (const e of surv.enemies) scene.remove(e.model.root);
    for (const tg of surv.telegraphs) { scene.remove(tg.group); tg.mat.dispose(); }
    for (const b of surv.bolts) scene.remove(b.mesh);
    for (const g of surv.drops) scene.remove(g.mesh);
    for (const m of surv.medkits) scene.remove(m.mesh);
    for (const t of surv.turrets) scene.remove(t.root);
    for (const bm of surv.beams) { scene.remove(bm.mesh); bm.mat.dispose(); }
    for (const a of surv.arcs) { scene.remove(a.line); a.geo.dispose(); a.mat.dispose(); }
    for (const n of surv.novas) { scene.remove(n.mesh); n.mat.dispose(); }
    for (const v of surv.vortices) scene.remove(v.group);
    for (const bl of surv.blasts) { scene.remove(bl.mesh); bl.mat.dispose(); }
    surv.enemies = [];
    surv.telegraphs = [];
    surv.bolts = [];
    surv.drops = [];
    surv.medkits = [];
    surv.turrets = [];
    surv.beams = [];
    surv.arcs = [];
    surv.novas = [];
    surv.vortices = [];
    surv.blasts = [];
    surv.floats = [];
    fracture.clear();
  }

  function rebuildTurretsForWave() {
    for (const t of surv.turrets) scene.remove(t.root);
    surv.turrets = [];
    const turretWeps = surv.weapons.filter((w) => w.id === "turret");
    turretWeps.forEach((w, idx) => {
      const ang = (idx / Math.max(1, turretWeps.length)) * Math.PI * 2 + Math.PI / 4;
      const dist = 5.2 + (idx % 2) * 2.2;
      const tx = Math.cos(ang) * dist;
      const tz = Math.sin(ang) * dist;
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
      scene.add(g);
      surv.turrets.push({ x: tx, z: tz, cd: 0.35, tier: w.tier, root: g, head });
    });
  }

  function getOrbitCount() {
    let count = 0;
    for (const w of surv.weapons) {
      if (w.id === "orbit") count += 1 + Math.floor(w.tier * 0.75);
    }
    return Math.min(8, count);
  }

  function syncHud() {
    const secs = Math.max(0, Math.ceil(surv.waveTimeLeft));
    setHud(
      "Credits", `◈ ${Math.floor(surv.credits)}`,
      "Wave", `W${surv.wave} · ${secs}s`,
      "HP", `${Math.ceil(surv.hp)} / ${surv.maxHp}`,
      "Best", String(Math.floor(survBest))
    );
  }

  /* -------------------------------------------------------------------------
     Telegraphed Red X Spawner (Brotato signature: 1.1s warning before spawn!)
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
    surv.telegraphs.push({ x: ex, z: ez, kind, timer: 1.1, maxTimer: 1.1, group, mat });
  }

  function materializeEnemy(x, z, kind) {
    const model = buildSiliconEnemy(kind, mats);
    model.root.position.set(x, kind === "boss" ? 1.05 : 0.72, z);
    scene.add(model.root);
    const scaleW = 1 + (surv.wave - 1) * 0.28;
    const hp = kind === "boss" ? 36 * scaleW : kind === "heavy" ? 5.2 * scaleW : 1.8 * scaleW;
    surv.enemies.push({
      kind,
      x,
      z,
      hp,
      maxHp: hp,
      contactDmg: kind === "boss" ? 6 : kind === "heavy" ? 4 : 3,
      radius: kind === "boss" ? 2.15 : kind === "heavy" ? 0.95 : 0.68,
      speed: kind === "boss" ? 2.8 : kind === "heavy" ? 3.1 : Math.min(6.4, 3.8 + surv.wave * 0.22),
      chill: 0,
      model,
      platesBroken: 0,
    });
  }

  /* -------------------------------------------------------------------------
     3D Weapon FX Helpers
     ------------------------------------------------------------------------- */
  function spawnShockwaveNova(x, z, maxR, dmg, knock) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xdfc074, transparent: true, opacity: 0.85 });
    const mesh = new THREE.Mesh(novaGeo, mat);
    mesh.position.set(x, 0.36, z);
    scene.add(mesh);
    surv.novas.push({ x, z, maxR, life: 0.42, maxLife: 0.42, mesh, mat });
    for (let i = surv.enemies.length - 1; i >= 0; i--) {
      const e = surv.enemies[i];
      if (!e) continue;
      const dx = e.x - x, dz = e.z - z;
      const d = Math.hypot(dx, dz) || 0.01;
      if (d < maxR) {
        e.x = clamp(e.x + (dx / d) * knock, -ARENA_R + 1, ARENA_R - 1);
        e.z = clamp(e.z + (dz / d) * knock, -ARENA_R + 1, ARENA_R - 1);
        damageEnemy(e, i, dmg, false);
      }
    }
    playTone(250, 0.14, "triangle", 0.045, 110);
  }

  function spawnLightningArc(x1, z1, x2, z2) {
    const mx = (x1 + x2) * 0.5 + (Math.random() - 0.5) * 1.1;
    const mz = (z1 + z2) * 0.5 + (Math.random() - 0.5) * 1.1;
    const pts = [new THREE.Vector3(x1, 0.85, z1), new THREE.Vector3(mx, 1.15, mz), new THREE.Vector3(x2, 0.85, z2)];
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({ color: 0x6ecfc2, transparent: true, opacity: 0.92 });
    const line = new THREE.Line(geo, mat);
    scene.add(line);
    surv.arcs.push({ line, geo, mat, life: 0.18, maxLife: 0.18 });
  }

  function spawnBlastSphere(x, z, radius, dmg) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xe68674, transparent: true, opacity: 0.52, wireframe: true });
    const mesh = new THREE.Mesh(blastGeo, mat);
    mesh.position.set(x, 0.72, z);
    mesh.scale.setScalar(0.4);
    scene.add(mesh);
    surv.blasts.push({ mesh, mat, maxR: radius, life: 0.24, maxLife: 0.24 });
    for (let i = surv.enemies.length - 1; i >= 0; i--) {
      const e = surv.enemies[i];
      if (!e) continue;
      if (Math.hypot(e.x - x, e.z - z) < radius + e.radius) damageEnemy(e, i, dmg, false);
    }
  }

  function damageEnemy(e, idx, rawDmg, allowCrit = true) {
    if (!e || surv.enemies[idx] !== e) {
      idx = surv.enemies.indexOf(e);
      if (idx < 0) return false;
    }
    let dmg = rawDmg * (1 + surv.dmgPct / 100);
    let isCrit = false;
    if (allowCrit && Math.random() < surv.critPct / 100) {
      isCrit = true;
      dmg *= surv.critMult;
      fracture.burst(new THREE.Vector3(e.x, 0.9, e.z), 0xdfc074, 5, 5.8, 0.1, 14);
      addFloatText(e.x, 1.5, e.z, `CRIT ${dmg.toFixed(1)}`, "#e8c266", 12);
    }
    if (surv.frostLevel > 0) e.chill = 2.5;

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
          fracture.burst(wp, 0x9ab0cc, 16, 9.0, 0.12, 16);
          addShake(0.22);
          playTone(190, 0.14, "sawtooth", 0.055, 90);
        }
        e.platesBroken++;
      }
    }

    if (e.hp <= 0) {
      const col = e.kind === "boss" ? 0xdfc074 : e.kind === "heavy" ? 0xe8a866 : 0xe67262;
      fracture.burst(new THREE.Vector3(e.x, 0.85, e.z), col, e.kind === "boss" ? 38 : 12, e.kind === "boss" ? 10 : 6.6, 0.1, 16);
      addShake(e.kind === "boss" ? 0.35 : isCrit ? 0.1 : 0.05);
      playTone(e.kind === "boss" ? 140 : 410, 0.1, "triangle", 0.038, e.kind === "boss" ? 55 : 220);

      // Drop golden Compute Credits (Brotato Materials!)
      const drops = e.kind === "boss" ? 8 : e.kind === "heavy" ? 3 : 1;
      for (let d = 0; d < drops; d++) {
        const xm = new THREE.Mesh(xpGeo, mats.goldHDR);
        const ox = (Math.random() - 0.5) * 1.2;
        const oz = (Math.random() - 0.5) * 1.2;
        xm.position.set(e.x + ox, 0.52, e.z + oz);
        scene.add(xm);
        surv.drops.push({ x: e.x + ox, z: e.z + oz, mesh: xm, val: e.kind === "boss" ? 5 : e.kind === "heavy" ? 3 : 2 });
      }

      // Drop Green Coolant Medkit (+5 HP) for forgiving recovery!
      const medChance = e.kind === "boss" ? 1.0 : e.kind === "heavy" ? 0.45 : 0.1;
      if (Math.random() < medChance && surv.medkits.length < 6) {
        const mm = new THREE.Mesh(medGeo, mats.greenHDR);
        mm.position.set(e.x, 0.48, e.z);
        scene.add(mm);
        surv.medkits.push({ x: e.x, z: e.z, mesh: mm });
      }

      if (surv.lifestealLevel > 0) {
        surv.lifestealKills += 1;
        const need = Math.max(5, 11 - surv.lifestealLevel * 2);
        if (surv.lifestealKills >= need) {
          surv.lifestealKills = 0;
          if (surv.hp < surv.maxHp) {
            surv.hp = Math.min(surv.maxHp, surv.hp + 2);
            addFloatText(surv.x, 1.8, surv.z, "+2 HP", "#7be0a8", 12);
          }
        }
      }

      const pts = Math.round((e.kind === "boss" ? 150 : e.kind === "heavy" ? 30 : 12) * (1 + surv.harvestPct / 100));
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
     Brotato Wave Clear -> Auto-Save -> Level-Up Stat Picker -> 4-Slot Shop
     ------------------------------------------------------------------------- */
  function completeWave() {
    // Vacuum all remaining floor Credits + Wave Clear Bonus!
    let vacCredits = 0;
    for (const d of surv.drops) {
      vacCredits += d.val * (1 + surv.harvestPct / 100);
      scene.remove(d.mesh);
    }
    surv.drops = [];
    for (const e of surv.enemies) {
      fracture.burst(new THREE.Vector3(e.x, 0.8, e.z), 0xdfc074, 8, 5, 0.1, 14);
      scene.remove(e.model.root);
    }
    surv.enemies = [];
    for (const tg of surv.telegraphs) { scene.remove(tg.group); tg.mat.dispose(); }
    surv.telegraphs = [];

    const waveBonus = Math.round((16 + surv.wave * 7) * (1 + surv.harvestPct / 100));
    surv.credits += Math.round(vacCredits + waveBonus);
    surv.hp = surv.maxHp; // Brotato heals to full HP every wave!
    surv.shopRerolls = 0;
    surv.shopOffers = rollShopOffers(surv.wave + 1, surv.shopOffers);

    playTone(523.25, 0.18, "triangle", 0.06, 880);
    if (surv.pendingLevelUps > 0) {
      surv.state = "levelup";
      surv.levelChoices = rollLevelUpStats(4);
    } else {
      surv.state = "shop";
    }
    persistRun();
    renderShopOrLevelModal();
    if (ui.upgradeModal) ui.upgradeModal.hidden = false;
    syncHud();
  }

  function renderSidePanel() {
    if (ui.wepCountEl) ui.wepCountEl.textContent = String(surv.weapons.length);
    if (ui.wepSlotsEl) {
      // Detect mergeable duplicate pairs (same id & same tier < 4)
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
        html.push(
          `<button type="button" class="wep-slot ${canMerge ? "can-merge" : ""}" data-merge-slot="${i}" style="border-left:2px solid ${tm.color}">` +
            `<span>${meta?.name || w.id}</span>` +
            `<em style="color:${tm.color}">${tm.label}${canMerge ? " · MERGE ↑" : ""}</em>` +
          `</button>`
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
          playTone(620, 0.14, "triangle", 0.055, 960);
          persistRun();
          renderShopOrLevelModal();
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
        ["Harvest", `+${surv.harvestPct}%`],
      ];
      ui.buildStatsEl.innerHTML = rows.map(([k, v]) => `<span>${k} <strong>${v}</strong></span>`).join("");
    }
  }

  function renderShopOrLevelModal() {
    renderSidePanel();
    if (ui.shopWalletEl) ui.shopWalletEl.textContent = `◈ ${Math.floor(surv.credits)} Credits · Wave ${surv.wave} Saved ✓`;

    if (surv.state === "levelup") {
      if (ui.upgradeKickerEl) {
        ui.upgradeKickerEl.textContent = `LEVEL UP BONUS (${surv.pendingLevelUps} LEFT) · PICK 1 FREE STAT (KEYS 1–4)`;
      }
      if (ui.rerollBtn) ui.rerollBtn.hidden = true;
      if (ui.nextWaveBtn) ui.nextWaveBtn.hidden = true;
      if (ui.upgradeCardsEl) {
        ui.upgradeCardsEl.innerHTML = surv.levelChoices
          .map((c, idx) => {
            const tm = TIER_META[c.tier] || TIER_META[1];
            return (
              `<button type="button" class="upgrade-card rarity-${tm.name}" data-lvl-idx="${idx}">` +
                `<div class="upg-top"><span class="upg-key">[${idx + 1}] ${c.tag}</span><span class="upg-tier" style="color:${tm.color}">FREE BONUS</span></div>` +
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

    // Authentic Brotato 4-Slot Shop!
    if (ui.upgradeKickerEl) {
      ui.upgradeKickerEl.textContent = `WAVE ${surv.wave} CLEARED · BROTATO SHOP (KEYS 1–4 BUY · R REROLL · ENTER GO)`;
    }
    const rerollCost = 6 + surv.shopRerolls * 4 + surv.wave * 2;
    if (ui.rerollBtn) {
      ui.rerollBtn.hidden = false;
      ui.rerollBtn.textContent = `Reroll [R] (◈ ${rerollCost})`;
      ui.rerollBtn.disabled = surv.credits < rerollCost;
    }
    if (ui.nextWaveBtn) {
      ui.nextWaveBtn.hidden = false;
      ui.nextWaveBtn.textContent = `Go · Wave ${surv.wave + 1} →`;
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

  function pickLevelStat(idx) {
    if (surv.state !== "levelup" || !surv.levelChoices[idx]) return;
    surv.levelChoices[idx].apply(surv);
    surv.pendingLevelUps = Math.max(0, surv.pendingLevelUps - 1);
    playTone(640, 0.12, "triangle", 0.055, 920);
    if (surv.pendingLevelUps > 0) {
      surv.levelChoices = rollLevelUpStats(4);
    } else {
      surv.state = "shop";
    }
    persistRun();
    renderShopOrLevelModal();
  }

  function buyShopSlot(idx) {
    if (surv.state !== "shop") return;
    const offer = surv.shopOffers[idx];
    if (!offer || offer.bought || surv.credits < offer.price) return;
    if (offer.kind === "weapon") {
      const res = tryEquipOrMergeWeapon(surv.weapons, offer.id, offer.tier);
      if (!res.ok) return;
    } else {
      const item = SHOP_ITEMS.find((x) => x.id === offer.id);
      if (item) {
        item.apply(surv);
        surv.itemsOwned[item.id] = (surv.itemsOwned[item.id] || 0) + 1;
      }
    }
    surv.credits -= offer.price;
    offer.bought = true;
    offer.locked = false;
    playTone(660, 0.11, "triangle", 0.055, 990);
    persistRun();
    renderShopOrLevelModal();
    syncHud();
  }

  function toggleLockSlot(idx) {
    if (surv.state !== "shop") return;
    const offer = surv.shopOffers[idx];
    if (!offer || offer.bought) return;
    offer.locked = !offer.locked;
    persistRun();
    renderShopOrLevelModal();
    playTone(offer.locked ? 520 : 390, 0.07, "sine", 0.03);
  }

  function rerollShop() {
    if (surv.state !== "shop") return;
    const cost = 6 + surv.shopRerolls * 4 + surv.wave * 2;
    if (surv.credits < cost) return;
    surv.credits -= cost;
    surv.shopRerolls += 1;
    surv.shopOffers = rollShopOffers(surv.wave + 1, surv.shopOffers);
    persistRun();
    renderShopOrLevelModal();
    syncHud();
    playTone(460, 0.09, "sine", 0.04, 640);
  }

  function startNextWave() {
    if (surv.state !== "shop") return;
    surv.wave += 1;
    beginWavePlay();
  }

  function beginWavePlay() {
    clearArenaEntities();
    surv.state = "playing";
    surv.waveDuration = Math.min(48, 20 + surv.wave * 4);
    surv.waveTimeLeft = surv.waveDuration;
    surv.hp = surv.maxHp;
    surv.invuln = 0.8;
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
    surv.weaponCds = surv.weapons.map(() => 0.25);

    rebuildTurretsForWave();
    for (let i = 0; i < 4; i++) queueTelegraphedSpawn(i === 0 && surv.wave >= 2 ? "heavy" : "spike");
    // Also place 2 initial distant enemies so auto-aim & combat engage smoothly from second 1
    materializeEnemy(-8.5, -6.5, "spike");
    materializeEnemy(8.5, -5.5, "spike");

    if (ui.upgradeModal) ui.upgradeModal.hidden = true;
    if (ui.overlayEl) ui.overlayEl.classList.add("is-hidden");
    if (ui.chassisPickerEl) ui.chassisPickerEl.hidden = true;
    if (ui.continueBtn) ui.continueBtn.hidden = true;
    persistRun();
    syncHud();
    playTone(320, 0.15, "triangle", 0.05, 620);
  }

  /* -------------------------------------------------------------------------
     Starter Chassis Picker & Save/Resume Entry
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
      });
    });
  }

  function applyNewChassis(chassisId) {
    const ch = STARTER_CHASSIS.find((c) => c.id === chassisId) || STARTER_CHASSIS[0];
    surv.chassisId = ch.id;
    surv.wave = 1;
    surv.level = 1;
    surv.xp = 0;
    surv.xpNext = 8;
    surv.pendingLevelUps = 0;
    surv.credits = 0;
    surv.score = 0;
    surv.maxHp = ch.stats.maxHp;
    surv.hp = ch.stats.maxHp;
    surv.armor = ch.stats.armor;
    surv.dodge = ch.stats.dodge;
    surv.regen = ch.stats.regen;
    surv.dmgPct = ch.stats.dmgPct;
    surv.aspdPct = ch.stats.aspdPct;
    surv.critPct = ch.stats.critPct;
    surv.critMult = 1.8;
    surv.movePct = ch.stats.movePct;
    surv.harvestPct = ch.stats.harvestPct;
    surv.boltSpeed = 28;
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
    surv.magnet = 5.5;
    surv.dashCdMax = 2.0;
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
      xpNext: saved.xpNext || 8,
      pendingLevelUps: saved.pendingLevelUps || 0,
      credits: saved.credits || 0,
      score: saved.score || 0,
      maxHp: saved.maxHp || 22,
      hp: saved.maxHp || 22,
      armor: saved.armor || 0,
      dodge: saved.dodge || 0,
      regen: saved.regen || 0.4,
      dmgPct: saved.dmgPct || 0,
      aspdPct: saved.aspdPct || 0,
      critPct: saved.critPct || 10,
      critMult: saved.critMult || 1.8,
      movePct: saved.movePct || 0,
      harvestPct: saved.harvestPct || 0,
      boltSpeed: saved.boltSpeed || 28,
      boltScale: saved.boltScale || 1.0,
      bonusParallel: saved.bonusParallel || 0,
      pierce: saved.pierce || 0,
      bounces: saved.bounces || 0,
      blastLevel: saved.blastLevel || 0,
      frostLevel: saved.frostLevel || 0,
      shieldLevel: saved.shieldLevel || 0,
      lifestealLevel: saved.lifestealLevel || 0,
      magnet: saved.magnet || 5.5,
      dashCdMax: saved.dashCdMax || 2.0,
      weapons: saved.weapons.map((w) => ({ id: w.id, tier: w.tier })),
      itemsOwned: { ...(saved.itemsOwned || {}) },
      shopOffers: (saved.shopOffers || []).map((o) => ({ ...o })),
      shopRerolls: saved.shopRerolls || 0,
    });
    if (saved.inShop && surv.shopOffers.length) {
      if (ui.overlayEl) ui.overlayEl.classList.add("is-hidden");
      if (ui.chassisPickerEl) ui.chassisPickerEl.hidden = true;
      if (ui.continueBtn) ui.continueBtn.hidden = true;
      surv.state = surv.pendingLevelUps > 0 ? "levelup" : "shop";
      if (surv.state === "levelup") surv.levelChoices = rollLevelUpStats(4);
      renderShopOrLevelModal();
      if (ui.upgradeModal) ui.upgradeModal.hidden = false;
      syncHud();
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
    // Calm idle patrol showcase
    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * Math.PI * 2;
      materializeEnemy(Math.cos(ang) * 9.2, Math.sin(ang) * 9.2, i % 3 === 0 ? "heavy" : "spike");
    }

    if (ui.overlayEl) ui.overlayEl.classList.remove("is-hidden");
    if (ui.overlayKicker) ui.overlayKicker.textContent = "SILICON SURVIVORS · BROTATO WAVE SHOP · AUTO-SAVE";
    if (ui.overlayTitle) ui.overlayTitle.textContent = "Choose Chassis · Survive Waves";
    if (ui.overlayCopy) {
      ui.overlayCopy.textContent =
        "WASD/Arrows to move · SPACE to Dash (i-frames). Clear short timed waves, auto-save progress, and spend Credits in the 4-slot Brotato shop across 6 mergeable weapons.";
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
    surv.invuln = Math.max(surv.invuln, 0.34);
    fracture.burst(new THREE.Vector3(surv.x, 0.7, surv.z), 0x6ecfc2, 10, 6, 0.1, 12);
    playTone(520, 0.09, "sine", 0.04, 880);
  }

  /* -------------------------------------------------------------------------
     Main Per-Frame Update
     ------------------------------------------------------------------------- */
  function update(dt, globalT, keys, pointer, camera, camRig, shakeMag) {
    fracture.update(dt);
    drone.gyroA.rotation.x += dt * 2.2;
    drone.gyroA.rotation.y += dt * 1.5;
    drone.gyroB.rotation.z -= dt * 2.9;
    drone.core.rotation.y += dt * 2.5;

    shieldDome.visible = surv.shieldReady;
    if (shieldDome.visible) shieldDome.rotation.y += dt * 1.3;

    // Orbiting Multi-Agent Guard Crystals
    const orbCount = getOrbitCount();
    const orbSpd = 3.2 * (1 + surv.aspdPct / 240);
    for (let i = 0; i < orbiterMeshes.length; i++) {
      const om = orbiterMeshes[i];
      om.visible = i < orbCount;
      if (om.visible) {
        const ang = globalT * orbSpd + (i / orbCount) * Math.PI * 2;
        om.position.set(surv.x + Math.cos(ang) * 2.45, 0.78, surv.z + Math.sin(ang) * 2.45);
        om.rotation.y += dt * 4.2;
      }
    }

    // Transient 3D VFX decay
    for (let i = surv.beams.length - 1; i >= 0; i--) {
      const b = surv.beams[i];
      b.life -= dt;
      b.mat.opacity = Math.max(0, b.life / b.maxLife);
      if (b.life <= 0) { scene.remove(b.mesh); b.mat.dispose(); surv.beams.splice(i, 1); }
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
      n.mat.opacity = Math.max(0, (1 - prog) * 0.82);
      if (n.life <= 0) { scene.remove(n.mesh); n.mat.dispose(); surv.novas.splice(i, 1); }
    }
    for (let i = surv.blasts.length - 1; i >= 0; i--) {
      const bl = surv.blasts[i];
      bl.life -= dt;
      const prog = 1 - Math.max(0, bl.life / bl.maxLife);
      bl.mesh.scale.setScalar(0.35 + prog * bl.maxR);
      bl.mat.opacity = Math.max(0, (1 - prog) * 0.56);
      if (bl.life <= 0) { scene.remove(bl.mesh); bl.mat.dispose(); surv.blasts.splice(i, 1); }
    }
    for (let i = surv.floats.length - 1; i >= 0; i--) {
      const f = surv.floats[i];
      f.life -= dt;
      f.y += dt * 1.4;
      if (f.life <= 0) surv.floats.splice(i, 1);
    }

    if (surv.state === "playing") {
      surv.waveTimeLeft -= dt;
      if (surv.waveTimeLeft <= 0) {
        completeWave();
        return;
      }

      // Passive HP Regen + Firewall Recharge + Dash Cooldown
      if (surv.hp < surv.maxHp && surv.regen > 0) {
        surv.hp = Math.min(surv.maxHp, surv.hp + surv.regen * dt);
      }
      if (surv.invuln > 0) surv.invuln = Math.max(0, surv.invuln - dt);
      if (surv.dashCd > 0) surv.dashCd = Math.max(0, surv.dashCd - dt);
      if (surv.shieldLevel > 0 && !surv.shieldReady) {
        surv.shieldCd -= dt;
        if (surv.shieldCd <= 0) {
          surv.shieldReady = true;
          addFloatText(surv.x, 1.7, surv.z, "SHIELD READY", "#6ecfc2", 10);
        }
      }

      // Movement + Emergency Dash burst!
      const moveSpd = 11.4 * (1 + surv.movePct / 100);
      if (surv.dashTimer > 0) {
        surv.dashTimer = Math.max(0, surv.dashTimer - dt);
        surv.vx = surv.dashDirX * moveSpd * 2.7;
        surv.vz = surv.dashDirZ * moveSpd * 2.7;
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
      // Show subtle non-strobing i-frame shield aura during dash or post-hit grace
      shieldDome.visible = surv.shieldReady || surv.invuln > 0;

      // Update Telegraphed Red X Spawns -> materialize enemy when timer hits 0!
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

      // Queue new telegraphed waves (boss appears on Wave 3, 6, 9...)
      surv.spawnCd -= dt;
      if (surv.spawnCd <= 0 && surv.enemies.length + surv.telegraphs.length < 24 + surv.wave * 2) {
        const heavy = surv.wave >= 2 && Math.random() < 0.25;
        queueTelegraphedSpawn(heavy ? "heavy" : "spike");
        surv.spawnCd = Math.max(0.38, 1.15 - surv.wave * 0.09);
      }
      if (surv.wave % 3 === 0 && !surv.bossSpawnedThisWave && surv.waveTimeLeft < surv.waveDuration - 4) {
        surv.bossSpawnedThisWave = true;
        queueTelegraphedSpawn("boss");
      }

      // Find nearest enemy for auto-aim
      let nearest = null, bestD = Infinity;
      for (const e of surv.enemies) {
        const d = Math.hypot(e.x - surv.x, e.z - surv.z);
        if (d < bestD) { bestD = d; nearest = e; }
      }
      if (nearest) drone.root.rotation.y = Math.atan2(surv.x - nearest.x, surv.z - nearest.z);

      // Fire all 6 Equipped Brotato Weapon Slots!
      const rofMult = 1 + surv.aspdPct / 100;
      for (let wi = 0; wi < surv.weapons.length; wi++) {
        const w = surv.weapons[wi];
        const pm = (TIER_META[w.tier] || TIER_META[1]).powerMult;
        surv.weaponCds[wi] = (surv.weaponCds[wi] || 0) - dt;
        if (surv.weaponCds[wi] > 0) continue;

        if (w.id === "railgun" && nearest) {
          surv.weaponCds[wi] = Math.max(0.14, 0.56 / rofMult);
          const bolts = Math.min(7, w.tier + surv.bonusParallel);
          const baseAng = Math.atan2(nearest.z - surv.z, nearest.x - surv.x);
          const bMat = w.tier >= 3 ? mats.goldHDR : mats.cyanHDR;
          for (let s = 0; s < bolts; s++) {
            const spread = (s - (bolts - 1) * 0.5) * 0.13;
            const ang = baseAng + spread;
            const bm = new THREE.Mesh(boltGeo, bMat);
            bm.position.set(surv.x, 0.78, surv.z);
            bm.rotation.y = -ang + Math.PI / 2;
            bm.scale.setScalar(surv.boltScale);
            scene.add(bm);
            surv.bolts.push({
              x: surv.x, z: surv.z, vx: Math.cos(ang) * surv.boltSpeed, vz: Math.sin(ang) * surv.boltSpeed,
              life: 1.35, mesh: bm, dmg: 1.15 * pm, pierceLeft: surv.pierce, bouncesLeft: surv.bounces, hitSet: new Set(),
            });
          }
          playTone(740, 0.04, "sine", 0.018, 520);
        } else if (w.id === "laser" && nearest) {
          surv.weaponCds[wi] = Math.max(1.1, 2.8 / rofMult);
          const ang = Math.atan2(nearest.z - surv.z, nearest.x - surv.x);
          const bx = Math.cos(ang), bz = Math.sin(ang);
          const bMat = new THREE.MeshBasicMaterial({ color: 0xdfc074, transparent: true, opacity: 0.88 });
          const bMesh = new THREE.Mesh(beamGeo, bMat);
          bMesh.position.set(surv.x + bx * 14, 0.85, surv.z + bz * 14);
          bMesh.rotation.y = -ang;
          bMesh.scale.set(1, 0.95 + w.tier * 0.3, 0.95 + w.tier * 0.3);
          scene.add(bMesh);
          surv.beams.push({ mesh: bMesh, mat: bMat, life: 0.25, maxLife: 0.25 });
          for (let j = surv.enemies.length - 1; j >= 0; j--) {
            const e = surv.enemies[j];
            if (!e) continue;
            const rx = e.x - surv.x, rz = e.z - surv.z;
            const along = rx * bx + rz * bz;
            const perp = Math.abs(-rx * bz + rz * bx);
            if (along > 0 && along < 28 && perp < e.radius + 1.05 + w.tier * 0.15) {
              damageEnemy(e, j, 2.4 * pm, true);
            }
          }
          playTone(320, 0.16, "sawtooth", 0.035, 860);
        } else if (w.id === "chain" && nearest && bestD < 14) {
          surv.weaponCds[wi] = Math.max(0.42, 1.15 / rofMult);
          const jumps = 1 + w.tier;
          let cx = surv.x, cz = surv.z;
          const visited = new Set();
          for (let c = 0; c < jumps; c++) {
            let nxt = null, bestC = 8.5;
            for (const cand of surv.enemies) {
              if (visited.has(cand)) continue;
              const dc = Math.hypot(cand.x - cx, cand.z - cz);
              if (dc < bestC) { bestC = dc; nxt = cand; }
            }
            if (!nxt) break;
            visited.add(nxt);
            spawnLightningArc(cx, cz, nxt.x, nxt.z);
            cx = nxt.x; cz = nxt.z;
            damageEnemy(nxt, surv.enemies.indexOf(nxt), 1.55 * pm, true);
          }
          playTone(620, 0.07, "triangle", 0.03, 980);
        } else if (w.id === "nova") {
          surv.weaponCds[wi] = Math.max(1.5, 3.4 / rofMult);
          spawnShockwaveNova(surv.x, surv.z, 5.2 + w.tier * 1.1, 1.6 * pm, 2.4 + w.tier * 0.4);
        } else if (w.id === "vortex" && nearest) {
          surv.weaponCds[wi] = Math.max(2.4, 4.6 / rofMult);
          const vg = new THREE.Group();
          const disc = new THREE.Mesh(new THREE.TorusGeometry(2.1 + w.tier * 0.3, 0.13, 10, 32), mats.goldHDR);
          disc.rotation.x = Math.PI / 2;
          vg.add(disc);
          vg.add(new THREE.Mesh(new THREE.SphereGeometry(0.62, 14, 12), mats.carbon));
          vg.position.set(nearest.x, 0.5, nearest.z);
          scene.add(vg);
          surv.vortices.push({ x: nearest.x, z: nearest.z, life: 3.2, tick: 0, dmg: 0.75 * pm, group: vg, disc });
        }
      }

      // Autonomous 3D Microservice Turrets
      for (const tur of surv.turrets) {
        tur.cd -= dt;
        let tNear = null, tDist = 15;
        for (const e of surv.enemies) {
          const d = Math.hypot(e.x - tur.x, e.z - tur.z);
          if (d < tDist) { tDist = d; tNear = e; }
        }
        if (tNear) {
          tur.head.rotation.y = Math.atan2(tur.x - tNear.x, tur.z - tNear.z);
          if (tur.cd <= 0) {
            const pm = (TIER_META[tur.tier] || TIER_META[1]).powerMult;
            tur.cd = Math.max(0.24, 0.68 / rofMult);
            const ang = Math.atan2(tNear.z - tur.z, tNear.x - tur.x);
            const bm = new THREE.Mesh(boltGeo, mats.goldHDR);
            bm.position.set(tur.x, 0.72, tur.z);
            bm.rotation.y = -ang + Math.PI / 2;
            bm.scale.setScalar(0.85);
            scene.add(bm);
            surv.bolts.push({
              x: tur.x, z: tur.z, vx: Math.cos(ang) * 30, vz: Math.sin(ang) * 30,
              life: 1.0, mesh: bm, dmg: 1.05 * pm, pierceLeft: 0, bouncesLeft: 0, hitSet: new Set(),
            });
          }
        }
      }

      // Thermal Singularity Vortices
      for (let i = surv.vortices.length - 1; i >= 0; i--) {
        const v = surv.vortices[i];
        v.life -= dt;
        v.tick += dt;
        v.disc.rotation.z += dt * 4.8;
        for (let j = surv.enemies.length - 1; j >= 0; j--) {
          const e = surv.enemies[j];
          if (!e) continue;
          const dx = v.x - e.x, dz = v.z - e.z;
          const d = Math.hypot(dx, dz) || 0.01;
          if (d < 6.4) {
            const pull = e.kind === "boss" ? 1.2 : 4.5;
            e.x += (dx / d) * pull * dt;
            e.z += (dz / d) * pull * dt;
            if (v.tick >= 0.25 && d < 3.6) damageEnemy(e, j, v.dmg, false);
          }
        }
        if (v.tick >= 0.25) v.tick = 0;
        if (v.life <= 0) { scene.remove(v.group); surv.vortices.splice(i, 1); }
      }

      // Bolts update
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
          if (Math.hypot(e.x - b.x, e.z - b.z) < e.radius + 0.44) {
            b.hitSet.add(e);
            const hx = e.x, hz = e.z;
            damageEnemy(e, j, b.dmg, true);
            if (surv.blastLevel > 0) spawnBlastSphere(hx, hz, 2.2 + surv.blastLevel * 0.5, b.dmg * (0.48 + surv.blastLevel * 0.2));

            if (b.pierceLeft > 0) {
              b.pierceLeft--;
            } else if (b.bouncesLeft > 0) {
              b.bouncesLeft--;
              let nxt = null, bestB = 11;
              for (const cand of surv.enemies) {
                if (b.hitSet.has(cand)) continue;
                const db = Math.hypot(cand.x - b.x, cand.z - b.z);
                if (db < bestB) { bestB = db; nxt = cand; }
              }
              if (nxt) {
                const nang = Math.atan2(nxt.z - b.z, nxt.x - b.x);
                const sp = Math.hypot(b.vx, b.vz);
                b.vx = Math.cos(nang) * sp;
                b.vz = Math.sin(nang) * sp;
                b.mesh.rotation.y = -nang + Math.PI / 2;
              } else removeBolt = true;
            } else removeBolt = true;
            if (removeBolt) break;
          }
        }
        if (removeBolt || b.life <= 0) { scene.remove(b.mesh); surv.bolts.splice(i, 1); }
      }

      // Enemies update + Orbit damage + Forgiving Armor/Dodge/Firewall Hit Handling!
      for (let i = surv.enemies.length - 1; i >= 0; i--) {
        const e = surv.enemies[i];
        if (!e) continue;
        if (e.chill > 0) e.chill = Math.max(0, e.chill - dt);
        const effSpeed = e.chill > 0 ? e.speed * 0.62 : e.speed;
        const dx = surv.x - e.x, dz = surv.z - e.z;
        const dist = Math.max(0.01, Math.hypot(dx, dz));
        e.x += (dx / dist) * effSpeed * dt;
        e.z += (dz / dist) * effSpeed * dt;
        e.model.root.position.set(e.x, e.kind === "boss" ? 1.05 : 0.72, e.z);
        if (e.model.spinPart) e.model.spinPart.rotation.y += dt * (e.kind === "boss" ? 1.2 : 3.0);

        for (let k = 0; k < orbCount; k++) {
          const op = orbiterMeshes[k].position;
          if (Math.hypot(op.x - e.x, op.z - e.z) < e.radius + 0.5) {
            damageEnemy(e, i, 2.2 * dt * 6, false);
            break;
          }
        }
        if (surv.enemies[i] !== e) continue;

        if (dist < e.radius + 0.78 && surv.invuln <= 0) {
          // 1. Dodge check!
          if (Math.random() < surv.dodge / 100) {
            surv.invuln = 0.65;
            addFloatText(surv.x, 1.8, surv.z, "DODGE!", "#6ecfc2", 12);
            playTone(720, 0.08, "sine", 0.035, 960);
            continue;
          }
          // 2. Firewall Energy Dome block!
          if (surv.shieldReady) {
            surv.shieldReady = false;
            surv.shieldCd = Math.max(4.5, 11 - surv.shieldLevel * 1.5);
            surv.invuln = 0.9;
            fracture.burst(new THREE.Vector3(surv.x, 0.9, surv.z), 0x6ecfc2, 18, 8.5, 0.1, 15);
            addFloatText(surv.x, 1.8, surv.z, "SHIELD BLOCK!", "#6ecfc2", 12);
            playTone(540, 0.14, "sine", 0.055, 260);
            continue;
          }
          // 3. Armor-mitigated HP hit + generous 1.25s i-frames!
          const dmgTaken = Math.max(1, Math.round(e.contactDmg * (1 - surv.armor / 100)));
          surv.hp = Math.max(0, surv.hp - dmgTaken);
          surv.invuln = 1.25;
          addShake(0.3);
          fracture.burst(new THREE.Vector3(surv.x, 0.9, surv.z), 0xe68674, 14, 7.5, 0.1, 16);
          addFloatText(surv.x, 1.8, surv.z, `−${dmgTaken} HP`, "#e68674", 12);
          playTone(145, 0.22, "sawtooth", 0.06, 58);
          syncHud();

          if (surv.hp <= 0) {
            surv.state = "gameover";
            drone.root.visible = true;
            clearBrotatoRun();
            if (ui.overlayEl) ui.overlayEl.classList.remove("is-hidden");
            if (ui.chassisPickerEl) { ui.chassisPickerEl.hidden = false; renderChassisPicker(); }
            if (ui.continueBtn) ui.continueBtn.hidden = true;
            if (ui.overlayKicker) ui.overlayKicker.textContent = `RUN ENDED · WAVE ${surv.wave} · LV ${surv.level}`;
            if (ui.overlayTitle) ui.overlayTitle.textContent = `Score ${Math.floor(surv.score)}`;
            if (ui.overlayCopy) ui.overlayCopy.textContent = `Try Armored Tank (32 HP) or buy Titanium Plating & Phase Evader in the Shop. Best: ${Math.floor(survBest)}.`;
            if (ui.startBtn) ui.startBtn.textContent = "Start New Run";
            break;
          }
        }
      }

      // Pickup Golden Compute Credits (also grants XP for end-of-wave Brotato Level-Up Stat cards!)
      for (let i = surv.drops.length - 1; i >= 0; i--) {
        const g = surv.drops[i];
        g.mesh.rotation.y += dt * 3.8;
        const dx = surv.x - g.x, dz = surv.z - g.z;
        const d = Math.hypot(dx, dz);
        if (d < surv.magnet) {
          g.x += (dx / Math.max(0.05, d)) * 18 * dt;
          g.z += (dz / Math.max(0.05, d)) * 18 * dt;
          g.mesh.position.set(g.x, 0.52, g.z);
        }
        if (d < 1.25) {
          const mult = 1 + surv.harvestPct / 100;
          surv.credits += g.val * mult;
          surv.xp += g.val * mult;
          scene.remove(g.mesh);
          surv.drops.splice(i, 1);
          playTone(880, 0.04, "sine", 0.02, 1140);
          while (surv.xp >= surv.xpNext) {
            surv.xp -= surv.xpNext;
            surv.level += 1;
            surv.pendingLevelUps += 1;
            surv.xpNext = Math.round(surv.xpNext * 1.4 + 6);
            addFloatText(surv.x, 2.0, surv.z, `LEVEL ${surv.level}!`, "#e8c266", 13);
          }
        }
      }

      // Pickup Green Coolant Medkits (+5 HP!)
      for (let i = surv.medkits.length - 1; i >= 0; i--) {
        const m = surv.medkits[i];
        m.mesh.rotation.y += dt * 2.6;
        const dx = surv.x - m.x, dz = surv.z - m.z;
        const d = Math.hypot(dx, dz);
        if (d < surv.magnet * 0.85) {
          m.x += (dx / Math.max(0.05, d)) * 14 * dt;
          m.z += (dz / Math.max(0.05, d)) * 14 * dt;
          m.mesh.position.set(m.x, 0.48, m.z);
        }
        if (d < 1.3) {
          const heal = Math.min(5, surv.maxHp - surv.hp);
          surv.hp = Math.min(surv.maxHp, surv.hp + 5);
          scene.remove(m.mesh);
          surv.medkits.splice(i, 1);
          addFloatText(surv.x, 1.8, surv.z, heal > 0 ? `+${Math.ceil(heal)} HP` : "HP FULL", "#7be0a8", 12);
          playTone(680, 0.1, "triangle", 0.045, 1020);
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

    // Dynamic Isometric / Close / Cinematic Camera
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
     Brotato Crisp 2D HUD Overlay (Countdown Timer, HP Bar, Dash Bar, Floats)
     ------------------------------------------------------------------------- */
  function drawHud(hudCtx, W, H, camera) {
    if (surv.state !== "playing") return;

    // Top-left HP Bar & Dash Cooldown Bar (clean Brotato style!)
    const barW = Math.min(180, W * 0.28);
    hudCtx.fillStyle = "rgba(15, 21, 34, 0.84)";
    hudCtx.fillRect(14, 14, barW, 16);
    const hpPct = clamp(surv.hp / Math.max(1, surv.maxHp), 0, 1);
    hudCtx.fillStyle = hpPct > 0.35 ? "#69c997" : "#e67262";
    hudCtx.fillRect(16, 16, (barW - 4) * hpPct, 12);
    hudCtx.fillStyle = "#dde4ef";
    hudCtx.font = "600 10px ui-monospace, monospace";
    hudCtx.fillText(`HP ${Math.ceil(surv.hp)} / ${surv.maxHp}`, 21, 25);

    // Dash readiness indicator right under HP bar
    const dashPct = surv.dashCd <= 0 ? 1 : 1 - clamp(surv.dashCd / surv.dashCdMax, 0, 1);
    hudCtx.fillStyle = "rgba(15, 21, 34, 0.78)";
    hudCtx.fillRect(14, 34, barW, 10);
    hudCtx.fillStyle = dashPct >= 1 ? "#6ecfc2" : "#5a768a";
    hudCtx.fillRect(16, 36, (barW - 4) * dashPct, 6);
    hudCtx.fillStyle = "rgba(221, 228, 239, 0.82)";
    hudCtx.font = "500 9.5px ui-monospace, monospace";
    hudCtx.fillText(dashPct >= 1 ? "SPACE · DASH READY" : "RECHARGING DASH", 14, 56);

    // Top-Center Big Brotato Wave Countdown Timer!
    const secs = Math.max(0, Math.ceil(surv.waveTimeLeft));
    hudCtx.textAlign = "center";
    hudCtx.fillStyle = secs <= 5 ? "#e8c266" : "#dde4ef";
    hudCtx.font = "600 18px ui-monospace, monospace";
    hudCtx.fillText(`WAVE ${surv.wave}  ·  0:${String(secs).padStart(2, "0")}`, W * 0.5, 28);

    // Top-Right Compute Credits Wallet + Level
    hudCtx.textAlign = "right";
    hudCtx.fillStyle = "#dfc074";
    hudCtx.font = "600 12px ui-monospace, monospace";
    hudCtx.fillText(`◈ ${Math.floor(surv.credits)}  ·  LV ${surv.level}`, W - 14, 26);
    hudCtx.textAlign = "left";

    // Projected 3D -> 2D Floating Combat Text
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

    // Boss HP bar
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

  // Wire Shop & Continue buttons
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
      applyNewChassis(selectedChassisId);
      surv.credits = 85;
      surv.wave = 2;
      surv.level = 3;
      surv.pendingLevelUps = 0;
      surv.shopOffers = rollShopOffers(3, []);
      surv.state = "shop";
      persistRun();
      if (ui.overlayEl) ui.overlayEl.classList.add("is-hidden");
      if (ui.chassisPickerEl) ui.chassisPickerEl.hidden = true;
      if (ui.continueBtn) ui.continueBtn.hidden = true;
      renderShopOrLevelModal();
      if (ui.upgradeModal) ui.upgradeModal.hidden = false;
      syncHud();
    },
  };
}
