/* Brotato-Inspired Saveable Roguelike Catalog
   - 4 Playable Starter Chassis
   - 7 Mergeable Weapon Types (6 Weapon Slots, Tiers I -> IV, auto-combine matching tiers!)
   - 16 Distinct Shop Items (with clear Brotato-style + / - stat lines)
   - 6 Level-Up Stat Cards (picked at wave end before entering the Shop)
   - Persistent localStorage Auto-Save / Resume Run */

export const SAVE_KEY = "yl_brotato_save_v1";

export const TIER_META = [
  null,
  { tier: 1, label: "TIER I", name: "common", color: "#9eb4d4", priceMult: 1.0, powerMult: 1.0 },
  { tier: 2, label: "TIER II", name: "rare", color: "#6ecfc2", priceMult: 1.85, powerMult: 1.55 },
  { tier: 3, label: "TIER III", name: "epic", color: "#c296ff", priceMult: 3.0, powerMult: 2.25 },
  { tier: 4, label: "TIER IV", name: "legendary", color: "#e8c266", priceMult: 4.6, powerMult: 3.25 },
];

export const STARTER_CHASSIS = [
  {
    id: "balanced",
    name: "Balanced Core",
    tag: "ALL-ROUNDER",
    summary: "22 HP · +5% Armor · Starts with 2× Parallel Railgun",
    stats: { maxHp: 22, armor: 5, dodge: 5, dmgPct: 0, aspdPct: 0, critPct: 10, movePct: 0, harvestPct: 10, regen: 0.4 },
    startWeapons: [{ id: "railgun", tier: 1 }, { id: "railgun", tier: 1 }],
  },
  {
    id: "ranger",
    name: "Parallel Ranger",
    tag: "HIGH DPS",
    summary: "18 HP · +20% Fire Rate · +10% Crit · Parallel Railgun + Chain Coil",
    stats: { maxHp: 18, armor: 0, dodge: 12, dmgPct: 10, aspdPct: 20, critPct: 18, movePct: 10, harvestPct: 0, regen: 0.2 },
    startWeapons: [{ id: "railgun", tier: 2 }, { id: "chain", tier: 1 }],
  },
  {
    id: "engineer",
    name: "Swarm Engineer",
    tag: "TURRETS + ORBIT",
    summary: "20 HP · Starts w/ Microservice Turret + Multi-Agent Orbit",
    stats: { maxHp: 20, armor: 8, dodge: 5, dmgPct: 0, aspdPct: 10, critPct: 8, movePct: 5, harvestPct: 20, regen: 0.5 },
    startWeapons: [{ id: "turret", tier: 1 }, { id: "orbit", tier: 1 }, { id: "railgun", tier: 1 }],
  },
  {
    id: "tank",
    name: "Armored Tank",
    tag: "HIGH TOLERANCE",
    summary: "32 HP · +18% Armor · +1.0 HP/s Regen · Shockwave + Railgun",
    stats: { maxHp: 32, armor: 18, dodge: 8, dmgPct: 5, aspdPct: 0, critPct: 8, movePct: 0, harvestPct: 5, regen: 1.0 },
    startWeapons: [{ id: "nova", tier: 1 }, { id: "railgun", tier: 1 }],
  },
];

export const WEAPONS_CATALOG = [
  {
    id: "railgun",
    kind: "weapon",
    tag: "CONCURRENCY",
    name: "Parallel Railgun",
    basePrice: 18,
    desc: "Fires parallel plasma bolts at nearest target. Higher tiers fire extra simultaneous bolts.",
  },
  {
    id: "laser",
    kind: "weapon",
    tag: "PIERCE LASER",
    name: "Attention Beam",
    basePrice: 24,
    desc: "Periodically sweeps a piercing golden laser ray through an entire line of enemies.",
  },
  {
    id: "chain",
    kind: "weapon",
    tag: "LIGHTNING",
    name: "Chain-of-Thought Coil",
    basePrice: 22,
    desc: "Unleashes high-voltage cyan arcs jumping across nearby enemy clusters.",
  },
  {
    id: "turret",
    kind: "weapon",
    tag: "ENGINEER",
    name: "Microservice Turret",
    basePrice: 25,
    desc: "Deploys an autonomous 3D silicon turret on the arena floor that tracks & fires gold tracers.",
  },
  {
    id: "orbit",
    kind: "weapon",
    tag: "SWARM",
    name: "Multi-Agent Orbit",
    basePrice: 20,
    desc: "Launches autonomous golden guard crystals circling your chassis to shred incoming swarms.",
  },
  {
    id: "nova",
    kind: "weapon",
    tag: "KNOCKBACK",
    name: "Shockwave Ring",
    basePrice: 21,
    desc: "Pulses an expanding 3D golden shockwave knocking swarms safely away.",
  },
  {
    id: "vortex",
    kind: "weapon",
    tag: "GRAVITY",
    name: "Thermal Singularity",
    basePrice: 26,
    desc: "Drops a 3D gravity vortex on enemy packs that pulls them inward & deals continuous DoT.",
  },
];

export const SHOP_ITEMS = [
  {
    id: "fp4",
    kind: "item",
    tier: 1,
    tag: "VELOCITY",
    name: "FP4 Accelerator",
    price: 20,
    pros: ["+20% Attack Speed", "+22% Bolt Velocity"],
    cons: [],
    apply(s) { s.aspdPct += 20; s.boltSpeed = Math.min(62, s.boltSpeed * 1.22); },
  },
  {
    id: "evolve",
    kind: "item",
    tier: 1,
    tag: "POWER",
    name: "Model Evolution",
    price: 22,
    pros: ["+24% All Damage", "Larger high-energy rounds"],
    cons: [],
    apply(s) { s.dmgPct += 24; s.boltScale = Math.min(1.9, s.boltScale + 0.14); },
  },
  {
    id: "plating",
    kind: "item",
    tier: 1,
    tag: "DEFENSE",
    name: "Titanium Plating",
    price: 18,
    pros: ["+6 Max HP", "+8% Armor"],
    cons: [],
    apply(s) { s.maxHp += 6; s.hp = Math.min(s.maxHp, s.hp + 6); s.armor = Math.min(65, s.armor + 8); },
  },
  {
    id: "coolant",
    kind: "item",
    tier: 1,
    tag: "REGEN",
    name: "Liquid Coolant Loop",
    price: 19,
    pros: ["+4 Max HP", "+1.2 HP/s Regeneration"],
    cons: [],
    apply(s) { s.maxHp += 4; s.hp = Math.min(s.maxHp, s.hp + 4); s.regen += 1.2; },
  },
  {
    id: "prefetch",
    kind: "item",
    tier: 1,
    tag: "PREFETCH",
    name: "Prefetch Magnet",
    price: 16,
    pros: ["+45% Credit Magnet", "+10% Move Speed"],
    cons: [],
    apply(s) { s.magnet = Math.min(16, s.magnet * 1.45); s.movePct += 10; },
  },
  {
    id: "evader",
    kind: "item",
    tier: 2,
    tag: "EVASION",
    name: "Phase Evader",
    price: 26,
    pros: ["+12% Dodge Chance", "+10% Move Speed", "Faster Dash cooldown"],
    cons: [],
    apply(s) { s.dodge = Math.min(60, s.dodge + 12); s.movePct += 10; s.dashCdMax = Math.max(1.1, s.dashCdMax - 0.25); },
  },
  {
    id: "prune",
    kind: "item",
    tier: 2,
    tag: "PIERCE",
    name: "Sparse Pruner",
    price: 28,
    pros: ["+1 Bolt Pierce through swarms"],
    cons: [],
    apply(s) { s.pierce += 1; },
  },
  {
    id: "recurse",
    kind: "item",
    tier: 2,
    tag: "RICOCHET",
    name: "Recursive Mirror",
    price: 30,
    pros: ["+1 Bolt Ricochet bounce to nearest enemy"],
    cons: [],
    apply(s) { s.bounces += 1; },
  },
  {
    id: "crit",
    kind: "item",
    tier: 2,
    tag: "CRITICAL",
    name: "Hallucination Scope",
    price: 28,
    pros: ["+14% Crit Chance", "+30% Crit Multiplier"],
    cons: [],
    apply(s) { s.critPct = Math.min(85, s.critPct + 14); s.critMult += 0.3; },
  },
  {
    id: "freeze",
    kind: "item",
    tier: 2,
    tag: "CROWD CTRL",
    name: "KV-Cache Frost",
    price: 26,
    pros: ["Hits chill enemies (−36% speed for 2.5s)"],
    cons: [],
    apply(s) { s.frostLevel += 1; },
  },
  {
    id: "rlhf",
    kind: "item",
    tier: 2,
    tag: "ECONOMY",
    name: "Reinforcement Bonus",
    price: 24,
    pros: ["+25% Compute Credits", "+25% XP Gain"],
    cons: [],
    apply(s) { s.harvestPct += 25; },
  },
  {
    id: "firewall",
    kind: "item",
    tier: 3,
    tag: "SHIELD",
    name: "Firewall Barrier",
    price: 38,
    pros: ["3D Energy Dome blocks 1 full hit every 10s"],
    cons: [],
    apply(s) { s.shieldLevel += 1; s.shieldReady = true; s.shieldCd = 0; },
  },
  {
    id: "exploding",
    kind: "item",
    tier: 3,
    tag: "SPLASH",
    name: "Explosive Gradient",
    price: 42,
    pros: ["Hits trigger a 3D AoE blast wave"],
    cons: [],
    apply(s) { s.blastLevel += 1; },
  },
  {
    id: "lifesteal",
    kind: "item",
    tier: 3,
    tag: "SUSTAIN",
    name: "Adaptive Lifesteal",
    price: 36,
    pros: ["Every 10 kills restores +2 HP"],
    cons: [],
    apply(s) { s.lifestealLevel += 1; },
  },
  {
    id: "overclock",
    kind: "item",
    tier: 4,
    tag: "TRADE-OFF",
    name: "Overclocked Core",
    price: 48,
    pros: ["+45% Attack Speed", "+28% Damage"],
    cons: ["−4 Max HP"],
    apply(s) { s.aspdPct += 45; s.dmgPct += 28; s.maxHp = Math.max(10, s.maxHp - 4); s.hp = Math.min(s.hp, s.maxHp); },
  },
  {
    id: "supercomp",
    kind: "item",
    tier: 4,
    tag: "SYNERGY",
    name: "Supercomputer Cluster",
    price: 58,
    pros: ["+1 Parallel Bolt on ALL Railguns", "+25% Damage", "+1 Pierce"],
    cons: [],
    apply(s) { s.bonusParallel += 1; s.dmgPct += 25; s.pierce += 1; },
  },
];

export const LEVEL_STAT_CARDS = [
  { id: "st_hp", tier: 1, tag: "SURVIVABILITY", name: "+6 Max HP", desc: "Boost hull capacity & heal immediately.", apply(s) { s.maxHp += 6; s.hp = Math.min(s.maxHp, s.hp + 6); } },
  { id: "st_dmg", tier: 2, tag: "POWER", name: "+18% Damage", desc: "Scales every weapon, turret, beam & nova.", apply(s) { s.dmgPct += 18; } },
  { id: "st_aspd", tier: 2, tag: "VELOCITY", name: "+18% Attack Speed", desc: "Faster firing across all equipped weapons.", apply(s) { s.aspdPct += 18; } },
  { id: "st_armor", tier: 1, tag: "DEFENSE", name: "+8% Armor & +0.6 Regen", desc: "Cuts incoming hit damage & heals steadily.", apply(s) { s.armor = Math.min(65, s.armor + 8); s.regen += 0.6; } },
  { id: "st_dodge", tier: 2, tag: "AGILITY", name: "+10% Dodge & +8% Speed", desc: "Chance to completely phase through hits.", apply(s) { s.dodge = Math.min(60, s.dodge + 10); s.movePct += 8; } },
  { id: "st_crit", tier: 3, tag: "PRECISION", name: "+12% Crit & +20% Harvest", desc: "Bigger gold crits + more shop credits.", apply(s) { s.critPct = Math.min(85, s.critPct + 12); s.harvestPct += 20; } },
];

export function rollLevelUpStats(count = 4) {
  return LEVEL_STAT_CARDS.slice().sort(() => Math.random() - 0.5).slice(0, count);
}

function rollTierForWave(wave) {
  const r = Math.random();
  const t4 = wave >= 5 ? Math.min(0.18, (wave - 4) * 0.04) : 0;
  const t3 = wave >= 3 ? Math.min(0.28, (wave - 2) * 0.07) : 0.03;
  const t2 = wave >= 2 ? Math.min(0.42, 0.18 + wave * 0.05) : 0.16;
  if (r < t4) return 4;
  if (r < t4 + t3) return 3;
  if (r < t4 + t3 + t2) return 2;
  return 1;
}

export function rollShopOffers(wave, existingOffers = []) {
  const offers = [];
  for (let slot = 0; slot < 4; slot++) {
    const prev = existingOffers[slot];
    if (prev && prev.locked && !prev.bought) {
      offers.push({ ...prev });
      continue;
    }
    // Classic Brotato shop balance: ~45% weapons, ~55% passive items
    const wantWeapon = slot === 0 || Math.random() < 0.42;
    if (wantWeapon) {
      const w = WEAPONS_CATALOG[Math.floor(Math.random() * WEAPONS_CATALOG.length)];
      const tier = rollTierForWave(wave);
      const tm = TIER_META[tier];
      const price = Math.round(w.basePrice * tm.priceMult * (1 + (wave - 1) * 0.08));
      offers.push({
        kind: "weapon",
        id: w.id,
        tier,
        tag: w.tag,
        name: w.name,
        desc: w.desc,
        price,
        locked: false,
        bought: false,
      });
    } else {
      const maxTier = wave >= 4 ? 4 : wave >= 2 ? 3 : 2;
      const eligible = SHOP_ITEMS.filter((it) => it.tier <= maxTier);
      const it = eligible[Math.floor(Math.random() * eligible.length)];
      const price = Math.round(it.price * (1 + (wave - 1) * 0.07));
      offers.push({
        kind: "item",
        id: it.id,
        tier: it.tier,
        tag: it.tag,
        name: it.name,
        pros: it.pros,
        cons: it.cons,
        price,
        locked: false,
        bought: false,
      });
    }
  }
  return offers;
}

export function tryEquipOrMergeWeapon(weapons, weaponId, tier) {
  // Brotato signature: if you own a matching weapon of the same tier (< 4), merge into Tier+1!
  if (tier < 4) {
    const matchIdx = weapons.findIndex((w) => w.id === weaponId && w.tier === tier);
    if (matchIdx >= 0 && weapons.length >= 6) {
      weapons[matchIdx].tier += 1;
      return { ok: true, merged: true, newTier: weapons[matchIdx].tier };
    }
    if (matchIdx >= 0 && weapons.length < 6) {
      // Allow filling empty slot first OR merging if already 2+ copies, or direct fill!
      // Filling empty slot gives immediate extra fire power; if full (6), auto-merge!
      weapons.push({ id: weaponId, tier });
      return { ok: true, merged: false, newTier: tier };
    }
  }
  if (weapons.length < 6) {
    weapons.push({ id: weaponId, tier });
    return { ok: true, merged: false, newTier: tier };
  }
  return { ok: false, reason: "All 6 weapon slots full (buy matching Tier to merge!)" };
}

export function canAffordOrMergeWeapon(weapons, weaponId, tier) {
  if (weapons.length < 6) return true;
  if (tier < 4 && weapons.some((w) => w.id === weaponId && w.tier === tier)) return true;
  return false;
}

export function saveBrotatoRun(payload) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...payload, savedAt: Date.now() }));
  } catch {}
}

export function loadBrotatoRun() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || typeof data.wave !== "number" || !Array.isArray(data.weapons)) return null;
    return data;
  } catch {
    return null;
  }
}

export function clearBrotatoRun() {
  try { localStorage.removeItem(SAVE_KEY); } catch {}
}
