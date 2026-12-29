/* Full Brotato-Style Round-by-Round Roguelike Catalog
   - 5 Playable Starter Chassis (including Quant Investor finance build!)
   - 9 High-Impact Mergeable Weapons (6 Weapon Slots, Tiers I -> IV, Sell / Merge)
   - 26 Shop Items: Finance / Compound Interest (Piggy Bank, Harvesting, Coupons, Recycling),
     XP Gain Accelerators, Luck, Crates/Caches, Supercharged Ballistics & Trade-Offs
   - 8 Level-Up Stat Cards (with Reroll!) + Loot Crate Free Item / Recycle system
   - Persistent localStorage Auto-Save across the 20-Wave Campaign + Endless Mode */

export const SAVE_KEY = "yl_brotato_save_v2";
export const MAX_CAMPAIGN_WAVES = 20;

export const TIER_META = [
  null,
  { tier: 1, label: "TIER I", name: "common", color: "#9eb4d4", priceMult: 1.0, powerMult: 1.0 },
  { tier: 2, label: "TIER II", name: "rare", color: "#6ecfc2", priceMult: 1.8, powerMult: 1.65 },
  { tier: 3, label: "TIER III", name: "epic", color: "#c296ff", priceMult: 2.9, powerMult: 2.55 },
  { tier: 4, label: "TIER IV", name: "legendary", color: "#e8c266", priceMult: 4.4, powerMult: 3.8 },
];

export const STARTER_CHASSIS = [
  {
    id: "balanced",
    name: "Balanced Core",
    tag: "ALL-ROUNDER",
    summary: "24 HP · +6% Armor · 2× Parallel Railgun · Steady all-wave growth",
    stats: { maxHp: 24, armor: 6, dodge: 8, dmgPct: 5, aspdPct: 5, critPct: 12, movePct: 5, harvesting: 10, interestPct: 0, xpGainPct: 10, luck: 10, regen: 0.6 },
    startWeapons: [{ id: "railgun", tier: 1 }, { id: "railgun", tier: 1 }],
  },
  {
    id: "investor",
    name: "Quant Investor",
    tag: "FINANCE · 理财流",
    summary: "20 HP · +20% Piggy Bank Interest · +20 Harvesting · +25% XP Gain",
    stats: { maxHp: 20, armor: 4, dodge: 8, dmgPct: 0, aspdPct: 5, critPct: 10, movePct: 8, harvesting: 20, interestPct: 20, xpGainPct: 25, luck: 20, regen: 0.4 },
    startWeapons: [{ id: "railgun", tier: 1 }, { id: "scatter", tier: 1 }],
  },
  {
    id: "ranger",
    name: "Parallel Ranger",
    tag: "HIGH DPS",
    summary: "20 HP · +25% Attack Speed · +15% Crit · Railgun II + Chain Coil",
    stats: { maxHp: 20, armor: 2, dodge: 14, dmgPct: 15, aspdPct: 25, critPct: 20, movePct: 12, harvesting: 6, interestPct: 0, xpGainPct: 10, luck: 10, regen: 0.3 },
    startWeapons: [{ id: "railgun", tier: 2 }, { id: "chain", tier: 1 }],
  },
  {
    id: "engineer",
    name: "Swarm Engineer",
    tag: "TURRETS + MISSILES",
    summary: "22 HP · Microservice Turret + Multi-Agent Orbit + Homing Missiles",
    stats: { maxHp: 22, armor: 10, dodge: 6, dmgPct: 5, aspdPct: 15, critPct: 10, movePct: 6, harvesting: 14, interestPct: 0, xpGainPct: 15, luck: 15, regen: 0.6 },
    startWeapons: [{ id: "turret", tier: 1 }, { id: "orbit", tier: 1 }, { id: "missile", tier: 1 }],
  },
  {
    id: "tank",
    name: "Armored Tank",
    tag: "HIGH TOLERANCE",
    summary: "36 HP · +22% Armor · +1.4 HP/s Regen · Shockwave + Scattergun",
    stats: { maxHp: 36, armor: 22, dodge: 10, dmgPct: 10, aspdPct: 5, critPct: 10, movePct: 0, harvesting: 10, interestPct: 0, xpGainPct: 10, luck: 10, regen: 1.4 },
    startWeapons: [{ id: "nova", tier: 1 }, { id: "scatter", tier: 1 }],
  },
];

export const WEAPONS_CATALOG = [
  {
    id: "railgun",
    kind: "weapon",
    tag: "CONCURRENCY",
    name: "Parallel Railgun",
    basePrice: 18,
    desc: "High-velocity parallel plasma volley (2→6 bolts by Tier) with heavy knockback & Tier III+ pierce.",
  },
  {
    id: "scatter",
    kind: "weapon",
    tag: "SHOTGUN",
    name: "Batch Scattergun",
    basePrice: 20,
    desc: "Blasts a wide 5–9 pellet close-range cone that shoves swarms back with explosive impact.",
  },
  {
    id: "missile",
    kind: "weapon",
    tag: "HOMING AOE",
    name: "Homing Micro-Missiles",
    basePrice: 24,
    desc: "Launches curved tracking 3D micro-missiles that lock onto clusters & detonate in fiery AoE blasts.",
  },
  {
    id: "laser",
    kind: "weapon",
    tag: "PIERCE LASER",
    name: "Attention Beam",
    basePrice: 24,
    desc: "Sweeps a wide piercing golden super-laser through entire rows (Tier III+ fires twin cross-beams!).",
  },
  {
    id: "chain",
    kind: "weapon",
    tag: "LIGHTNING",
    name: "Chain-of-Thought Coil",
    basePrice: 22,
    desc: "Snaps high-voltage cyan lightning across 3–8 enemies with brief electric micro-stun.",
  },
  {
    id: "turret",
    kind: "weapon",
    tag: "ENGINEER",
    name: "Microservice Turret",
    basePrice: 24,
    desc: "Deploys a rapid-fire 3D silicon turret on the floor (Tier III+ fires explosive gold rockets!).",
  },
  {
    id: "orbit",
    kind: "weapon",
    tag: "SWARM",
    name: "Multi-Agent Orbit",
    basePrice: 20,
    desc: "Spins blazing golden plasma blades around your core shredding & knocking back close enemies.",
  },
  {
    id: "nova",
    kind: "weapon",
    tag: "SEISMIC NOVA",
    name: "Shockwave Ring",
    basePrice: 21,
    desc: "Unleashes huge expanding multi-ring seismic shockwaves clearing crowds safely away.",
  },
  {
    id: "vortex",
    kind: "weapon",
    tag: "BLACK HOLE",
    name: "Thermal Singularity",
    basePrice: 26,
    desc: "Drops a 3D gravity black hole sucking swarms inward before detonating in a supernova blast.",
  },
];

export const SHOP_ITEMS = [
  /* --- FINANCE & ECONOMY (理财 / 收获 / 折扣 / 回收 / 宝箱树) --- */
  {
    id: "piggybank",
    kind: "item",
    tier: 2,
    tag: "FINANCE · 理财",
    name: "Compound Piggy Bank",
    price: 26,
    pros: ["+20% Interest on unspent Credits every Wave", "Stacks additively for huge snowballing"],
    cons: [],
    apply(s) { s.interestPct += 20; },
  },
  {
    id: "harvester",
    kind: "item",
    tier: 1,
    tag: "HARVESTING",
    name: "Compute Harvest Rig",
    price: 18,
    pros: ["+14 Harvesting (pays Credits & XP every Wave)", "Harvesting compounds +5% each Wave!"],
    cons: [],
    apply(s) { s.harvesting += 14; },
  },
  {
    id: "coupon",
    kind: "item",
    tier: 2,
    tag: "DISCOUNT",
    name: "Shop Coupon Voucher",
    price: 24,
    pros: ["−10% ALL Shop Item, Weapon & Reroll prices"],
    cons: [],
    apply(s) { s.discountPct = Math.min(45, s.discountPct + 10); },
  },
  {
    id: "recycler",
    kind: "item",
    tier: 2,
    tag: "RECYCLE",
    name: "Recycling Engine",
    price: 22,
    pros: ["+35% Credits from Recycling Crates & Selling Weapons"],
    cons: [],
    apply(s) { s.recyclePct += 35; },
  },
  {
    id: "vc_fund",
    kind: "item",
    tier: 3,
    tag: "FINANCE · 理财",
    name: "VC Compound Dividend",
    price: 36,
    pros: ["+32 Harvesting", "+15% Wave Compound Interest"],
    cons: ["−3 Max HP"],
    apply(s) { s.harvesting += 32; s.interestPct += 15; s.maxHp = Math.max(12, s.maxHp - 3); s.hp = Math.min(s.hp, s.maxHp); },
  },
  {
    id: "cache_tree",
    kind: "item",
    tier: 1,
    tag: "CRATES",
    name: "Data Cache Spawner",
    price: 19,
    pros: ["+2 extra Data Caches spawn each Wave", "Break Caches for Medkits & Free Loot Crates"],
    cons: [],
    apply(s) { s.extraCaches += 2; },
  },

  /* --- XP GAIN & LUCK (经验加速 / 幸运暴装备) --- */
  {
    id: "xp_curriculum",
    kind: "item",
    tier: 1,
    tag: "XP GAIN",
    name: "Curriculum XP Booster",
    price: 18,
    pros: ["+30% XP Gain from kills, orbs & Harvesting"],
    cons: [],
    apply(s) { s.xpGainPct += 30; },
  },
  {
    id: "xp_synth",
    kind: "item",
    tier: 2,
    tag: "XP GAIN",
    name: "Synthetic Data Furnace",
    price: 28,
    pros: ["+50% XP Gain (rapid Level-Up Stat cards!)", "+10 Harvesting"],
    cons: [],
    apply(s) { s.xpGainPct += 50; s.harvesting += 10; },
  },
  {
    id: "rlhf",
    kind: "item",
    tier: 3,
    tag: "XP + LUCK",
    name: "RLHF Reward Accelerator",
    price: 34,
    pros: ["+40% XP Gain", "+20 Harvesting", "+20 Luck"],
    cons: [],
    apply(s) { s.xpGainPct += 40; s.harvesting += 20; s.luck += 20; },
  },
  {
    id: "lucky_seed",
    kind: "item",
    tier: 1,
    tag: "LUCK",
    name: "Lucky PRNG Seed",
    price: 18,
    pros: ["+25 Luck (higher Tier III/IV shop & Crate odds)"],
    cons: [],
    apply(s) { s.luck += 25; },
  },
  {
    id: "clover_asic",
    kind: "item",
    tier: 3,
    tag: "LUCK",
    name: "Golden Clover ASIC",
    price: 38,
    pros: ["+55 Luck", "+12% Crit Chance", "Higher Medkit & Loot Crate drop rates"],
    cons: [],
    apply(s) { s.luck += 55; s.critPct = Math.min(90, s.critPct + 12); },
  },

  /* --- HIGH-IMPACT COMBAT & SYNERGIES --- */
  {
    id: "fp4",
    kind: "item",
    tier: 1,
    tag: "VELOCITY",
    name: "FP4 Accelerator",
    price: 20,
    pros: ["+24% Attack Speed", "+24% Bolt Velocity"],
    cons: [],
    apply(s) { s.aspdPct += 24; s.boltSpeed = Math.min(68, s.boltSpeed * 1.24); },
  },
  {
    id: "evolve",
    kind: "item",
    tier: 1,
    tag: "POWER",
    name: "Model Evolution",
    price: 22,
    pros: ["+28% All Weapon Damage", "Larger high-energy projectiles"],
    cons: [],
    apply(s) { s.dmgPct += 28; s.boltScale = Math.min(2.0, s.boltScale + 0.16); },
  },
  {
    id: "prune",
    kind: "item",
    tier: 2,
    tag: "PIERCE",
    name: "Sparse Pruner",
    price: 26,
    pros: ["+1 Projectile Pierce", "+12% All Damage"],
    cons: [],
    apply(s) { s.pierce += 1; s.dmgPct += 12; },
  },
  {
    id: "recurse",
    kind: "item",
    tier: 2,
    tag: "RICOCHET",
    name: "Recursive Mirror",
    price: 28,
    pros: ["+1 Bolt Ricochet Bounce", "+12% Attack Speed"],
    cons: [],
    apply(s) { s.bounces += 1; s.aspdPct += 12; },
  },
  {
    id: "crit",
    kind: "item",
    tier: 2,
    tag: "CRITICAL",
    name: "Hallucination Scope",
    price: 26,
    pros: ["+16% Crit Chance", "+35% Crit Multiplier"],
    cons: [],
    apply(s) { s.critPct = Math.min(90, s.critPct + 16); s.critMult += 0.35; },
  },
  {
    id: "exploding",
    kind: "item",
    tier: 3,
    tag: "SPLASH",
    name: "Explosive Gradient",
    price: 38,
    pros: ["Hits detonate a huge 3D AoE shock blast", "+15% Damage"],
    cons: [],
    apply(s) { s.blastLevel += 1; s.dmgPct += 15; },
  },
  {
    id: "bounty",
    kind: "item",
    tier: 2,
    tag: "BOUNTY",
    name: "Elite Bounty Protocol",
    price: 26,
    pros: ["+45% Damage vs Heavies & Bosses", "Heavies drop +◈ 10 bonus Credits"],
    cons: [],
    apply(s) { s.bossDmgPct += 45; s.eliteBounty += 10; },
  },
  {
    id: "supercomp",
    kind: "item",
    tier: 4,
    tag: "SYNERGY",
    name: "Supercomputer Cluster",
    price: 54,
    pros: ["+1 Parallel Bolt on ALL guns", "+30% Damage", "+1 Pierce"],
    cons: [],
    apply(s) { s.bonusParallel += 1; s.dmgPct += 30; s.pierce += 1; },
  },
  {
    id: "overclock",
    kind: "item",
    tier: 4,
    tag: "TRADE-OFF",
    name: "Overclocked Core",
    price: 46,
    pros: ["+50% Attack Speed", "+32% Damage"],
    cons: ["−4 Max HP"],
    apply(s) { s.aspdPct += 50; s.dmgPct += 32; s.maxHp = Math.max(12, s.maxHp - 4); s.hp = Math.min(s.hp, s.maxHp); },
  },

  /* --- DEFENSE, CONTROL & SUSTAIN --- */
  {
    id: "plating",
    kind: "item",
    tier: 1,
    tag: "DEFENSE",
    name: "Titanium Plating",
    price: 18,
    pros: ["+8 Max HP", "+9% Armor"],
    cons: [],
    apply(s) { s.maxHp += 8; s.hp = Math.min(s.maxHp, s.hp + 8); s.armor = Math.min(70, s.armor + 9); },
  },
  {
    id: "coolant",
    kind: "item",
    tier: 1,
    tag: "REGEN",
    name: "Liquid Coolant Loop",
    price: 19,
    pros: ["+5 Max HP", "+1.4 HP/s Regeneration"],
    cons: [],
    apply(s) { s.maxHp += 5; s.hp = Math.min(s.maxHp, s.hp + 5); s.regen += 1.4; },
  },
  {
    id: "prefetch",
    kind: "item",
    tier: 1,
    tag: "PREFETCH",
    name: "Prefetch Magnet",
    price: 16,
    pros: ["+50% Credit Magnet Radius", "+10% Move Speed"],
    cons: [],
    apply(s) { s.magnet = Math.min(18, s.magnet * 1.5); s.movePct += 10; },
  },
  {
    id: "evader",
    kind: "item",
    tier: 2,
    tag: "EVASION",
    name: "Phase Evader",
    price: 25,
    pros: ["+14% Dodge Chance", "+12% Move Speed", "−0.3s Dash Cooldown"],
    cons: [],
    apply(s) { s.dodge = Math.min(65, s.dodge + 14); s.movePct += 12; s.dashCdMax = Math.max(0.95, s.dashCdMax - 0.3); },
  },
  {
    id: "freeze",
    kind: "item",
    tier: 2,
    tag: "CROWD CTRL",
    name: "KV-Cache Frost",
    price: 24,
    pros: ["Hits chill enemies (−42% speed for 2.8s)"],
    cons: [],
    apply(s) { s.frostLevel += 1; },
  },
  {
    id: "firewall",
    kind: "item",
    tier: 3,
    tag: "SHIELD",
    name: "Firewall Barrier",
    price: 34,
    pros: ["3D Energy Dome blocks 1 full hit every 9s"],
    cons: [],
    apply(s) { s.shieldLevel += 1; s.shieldReady = true; s.shieldCd = 0; },
  },
  {
    id: "lifesteal",
    kind: "item",
    tier: 3,
    tag: "SUSTAIN",
    name: "Adaptive Lifesteal",
    price: 34,
    pros: ["Every 8 kills restores +2 HP"],
    cons: [],
    apply(s) { s.lifestealLevel += 1; },
  },
];

export const LEVEL_STAT_CARDS = [
  { id: "st_hp", tier: 1, tag: "SURVIVABILITY", name: "+7 Max HP & +0.8 Regen", desc: "Bigger hull buffer + steady HP recovery.", apply(s) { s.maxHp += 7; s.hp = Math.min(s.maxHp, s.hp + 7); s.regen += 0.8; } },
  { id: "st_dmg", tier: 2, tag: "POWER", name: "+22% All Damage", desc: "Boosts every gun, laser, missile, turret & nova.", apply(s) { s.dmgPct += 22; } },
  { id: "st_aspd", tier: 2, tag: "VELOCITY", name: "+22% Attack Speed", desc: "Faster firing cadence across all 6 weapon slots.", apply(s) { s.aspdPct += 22; } },
  { id: "st_armor", tier: 1, tag: "DEFENSE", name: "+10% Armor", desc: "Significantly reduces incoming contact damage.", apply(s) { s.armor = Math.min(70, s.armor + 10); } },
  { id: "st_dodge", tier: 2, tag: "AGILITY", name: "+12% Dodge & +10% Speed", desc: "Phase through hits & glide effortlessly.", apply(s) { s.dodge = Math.min(65, s.dodge + 12); s.movePct += 10; } },
  { id: "st_harvest", tier: 2, tag: "FINANCE", name: "+16 Harvesting & +10% Interest", desc: "Snowballs wave-end Credit payouts & XP.", apply(s) { s.harvesting += 16; s.interestPct += 10; } },
  { id: "st_xp", tier: 2, tag: "XP GAIN", name: "+32% XP Gain & +15 Luck", desc: "Level up faster & pull higher-tier loot.", apply(s) { s.xpGainPct += 32; s.luck += 15; } },
  { id: "st_crit", tier: 3, tag: "PRECISION", name: "+15% Crit & +30% Crit Mult", desc: "Explosive gold crits with heavy stagger.", apply(s) { s.critPct = Math.min(90, s.critPct + 15); s.critMult += 0.3; } },
];

export function rollLevelUpStats(count = 4) {
  return LEVEL_STAT_CARDS.slice().sort(() => Math.random() - 0.5).slice(0, count);
}

function rollTierForWave(wave, luck = 0) {
  const luckMult = 1 + luck * 0.012;
  const r = Math.random();
  const t4 = wave >= 4 ? Math.min(0.24, (wave - 3) * 0.04 * luckMult) : 0;
  const t3 = wave >= 2 ? Math.min(0.32, (0.04 + (wave - 1) * 0.06) * luckMult) : 0.04 * luckMult;
  const t2 = Math.min(0.46, (0.20 + wave * 0.04) * luckMult);
  if (r < t4) return 4;
  if (r < t4 + t3) return 3;
  if (r < t4 + t3 + t2) return 2;
  return 1;
}

export function applyDiscount(price, discountPct = 0) {
  return Math.max(5, Math.round(price * (1 - Math.min(45, discountPct) / 100)));
}

export function getWeaponSellValue(weaponId, tier, recyclePct = 0) {
  const w = WEAPONS_CATALOG.find((x) => x.id === weaponId);
  const tm = TIER_META[tier] || TIER_META[1];
  const base = (w?.basePrice || 18) * tm.priceMult * 0.52;
  return Math.max(6, Math.round(base * (1 + recyclePct / 100)));
}

export function rollShopOffers(wave, existingOffers = [], luck = 0, discountPct = 0) {
  const offers = [];
  for (let slot = 0; slot < 4; slot++) {
    const prev = existingOffers[slot];
    if (prev && prev.locked && !prev.bought) {
      offers.push({ ...prev });
      continue;
    }
    // Classic Brotato shop: slot 0 & ~42% others are Weapons; rest are Finance/XP/Combat Items!
    const wantWeapon = slot === 0 || Math.random() < 0.38;
    if (wantWeapon) {
      const w = WEAPONS_CATALOG[Math.floor(Math.random() * WEAPONS_CATALOG.length)];
      const tier = rollTierForWave(wave, luck);
      const tm = TIER_META[tier];
      const rawPrice = Math.round(w.basePrice * tm.priceMult * (1 + (wave - 1) * 0.065));
      offers.push({
        kind: "weapon",
        id: w.id,
        tier,
        tag: w.tag,
        name: w.name,
        desc: w.desc,
        price: applyDiscount(rawPrice, discountPct),
        locked: false,
        bought: false,
      });
    } else {
      const maxTier = wave >= 4 || luck >= 40 ? 4 : wave >= 2 || luck >= 20 ? 3 : 2;
      const eligible = SHOP_ITEMS.filter((it) => it.tier <= maxTier);
      const it = eligible[Math.floor(Math.random() * eligible.length)];
      const rawPrice = Math.round(it.price * (1 + (wave - 1) * 0.055));
      offers.push({
        kind: "item",
        id: it.id,
        tier: it.tier,
        tag: it.tag,
        name: it.name,
        pros: it.pros,
        cons: it.cons,
        price: applyDiscount(rawPrice, discountPct),
        locked: false,
        bought: false,
      });
    }
  }
  return offers;
}

export function rollCrateItem(wave, luck = 0) {
  const maxTier = wave >= 3 || luck >= 30 ? 4 : 3;
  const eligible = SHOP_ITEMS.filter((it) => it.tier <= maxTier);
  const it = eligible[Math.floor(Math.random() * eligible.length)];
  return { ...it };
}

export function tryEquipOrMergeWeapon(weapons, weaponId, tier) {
  if (weapons.length < 6) {
    weapons.push({ id: weaponId, tier });
    return { ok: true, merged: false, newTier: tier };
  }
  if (tier < 4) {
    const matchIdx = weapons.findIndex((w) => w.id === weaponId && w.tier === tier);
    if (matchIdx >= 0) {
      weapons[matchIdx].tier += 1;
      return { ok: true, merged: true, newTier: weapons[matchIdx].tier };
    }
  }
  return { ok: false, reason: "All 6 weapon slots full (merge or sell a weapon first!)" };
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
