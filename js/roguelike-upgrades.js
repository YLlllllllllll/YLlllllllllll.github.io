/* Full Brotato-Depth Roguelike Catalog (v3)
   - 10 Radically Distinct Characters with Unique Passive Mechanics (One-Armed, Blood Demon,
     Quant Investor, Chaos Gambler, Hyper Speedster, Ramming Juggernaut, Swarm Magnet, Glass Prodigy...)
   - 11 Distinct 3D Weapons across 4 Weapon Classes (BALLISTIC / TECH / AOE / ELEMENTAL) with Brotato Set Bonuses!
   - 10 Ultra-Strong Keystone Talents (超强天赋与代价) drafted at milestone waves & rare shop slots
   - 26 Shop Items (Finance/Interest, Harvesting, Linear-Stacking XP Gain, Luck, Crates, Combat, Trade-offs)
   - Smooth Linear XP Curve + Wave-Scaled Enemy XP/Credit Drops so late-game leveling stays rapid! */

export const SAVE_KEY = "yl_brotato_save_v3";
export const MAX_CAMPAIGN_WAVES = 20;

export const TIER_META = [
  null,
  { tier: 1, label: "TIER I", name: "common", color: "#9eb4d4", priceMult: 1.0, powerMult: 1.0 },
  { tier: 2, label: "TIER II", name: "rare", color: "#6ecfc2", priceMult: 1.75, powerMult: 1.7 },
  { tier: 3, label: "TIER III", name: "epic", color: "#c296ff", priceMult: 2.8, powerMult: 2.65 },
  { tier: 4, label: "TIER IV", name: "legendary", color: "#e8c266", priceMult: 4.2, powerMult: 4.0 },
];

/* Smooth linear-feel XP curve (replaces old exponential 1.38^L wall!)
   Lv1->2: 14, Lv2->3: 24, Lv5->6: 54, Lv10->11: 104, Lv15->16: 154 */
export function xpNeededForLevel(level) {
  return Math.round(14 + (level - 1) * 10);
}

/* Late-wave stronger monsters drop proportionally MORE XP & Credits! */
export function waveDropMultiplier(wave) {
  return 1 + (wave - 1) * 0.48;
}

/* Brotato Weapon Class Set Bonuses (active automatically when holding 2+/4+/6 of a class!) */
export const WEAPON_SET_BONUSES = {
  BALLISTIC: {
    name: "Ballistic",
    color: "#6ecfc2",
    tiers: [
      { need: 2, label: "+15% Atk Spd, +10% Crit", aspdPct: 15, critPct: 10 },
      { need: 4, label: "+35% Atk Spd, +20% Crit, +1 Pierce", aspdPct: 35, critPct: 20, pierce: 1 },
      { need: 6, label: "+65% Atk Spd, +35% Crit, +2 Pierce", aspdPct: 65, critPct: 35, pierce: 2 },
    ],
  },
  TECH: {
    name: "Tech",
    color: "#c296ff",
    tiers: [
      { need: 2, label: "+18% Damage, +12 Harvesting", dmgPct: 18, harvestingBonus: 12 },
      { need: 4, label: "+42% Damage, +28 Harvesting, +20% XP", dmgPct: 42, harvestingBonus: 28, xpGainPct: 20 },
      { need: 6, label: "+75% Damage, +50 Harvesting, +40% XP", dmgPct: 75, harvestingBonus: 50, xpGainPct: 40 },
    ],
  },
  AOE: {
    name: "Heavy AoE",
    color: "#e8c266",
    tiers: [
      { need: 2, label: "+20% Blast Radius, +8% Armor", blastScale: 0.2, armor: 8 },
      { need: 4, label: "+42% Blast Radius, +16% Armor, +20% Dmg", blastScale: 0.42, armor: 16, dmgPct: 20 },
      { need: 6, label: "+70% Blast Radius, +24% Armor, +45% Dmg", blastScale: 0.7, armor: 24, dmgPct: 45 },
    ],
  },
  ELEMENTAL: {
    name: "Elemental",
    color: "#ff9b6a",
    tiers: [
      { need: 2, label: "+25% Elem Dmg, +15% Move Spd", dmgPct: 25, movePct: 15 },
      { need: 4, label: "+55% Elem Dmg, +25% Move Spd, +15% Dodge", dmgPct: 55, movePct: 25, dodge: 15 },
      { need: 6, label: "+95% Elem Dmg, +35% Move Spd, +25% Dodge", dmgPct: 95, movePct: 35, dodge: 25 },
    ],
  },
};

export function computeWeaponSetStats(weapons, setMastery = false) {
  const counts = { BALLISTIC: 0, TECH: 0, AOE: 0, ELEMENTAL: 0 };
  for (const w of weapons) {
    const meta = WEAPONS_CATALOG.find((x) => x.id === w.id);
    if (meta && meta.wClass in counts) counts[meta.wClass]++;
  }
  const mult = setMastery ? 2 : 1;
  const bonus = { dmgPct: 0, aspdPct: 0, critPct: 0, pierce: 0, armor: 0, dodge: 0, movePct: 0, xpGainPct: 0, harvestingBonus: 0, blastScale: 0, activeBadges: [] };
  for (const [cls, cfg] of Object.entries(WEAPON_SET_BONUSES)) {
    const n = counts[cls];
    let best = null;
    for (const t of cfg.tiers) if (n >= t.need) best = t;
    if (best) {
      bonus.activeBadges.push({ cls, name: cfg.name, count: n, color: cfg.color, label: best.label });
      for (const k of ["dmgPct", "aspdPct", "critPct", "pierce", "armor", "dodge", "movePct", "xpGainPct", "harvestingBonus", "blastScale"]) {
        if (best[k]) bonus[k] += best[k] * mult;
      }
    }
  }
  return bonus;
}

/* 10 Radically Different Brotato Characters (Unique Passive Rules + Trade-Offs!) */
export const STARTER_CHASSIS = [
  {
    id: "balanced",
    name: "Balanced Core",
    tag: "ALL-ROUNDER",
    maxSlots: 6,
    defaultWeapon: "railgun",
    pros: ["24 HP · +6% Armor · +20% XP Gain", "Smooth versatile growth"],
    cons: [],
    stats: { maxHp: 24, armor: 6, dodge: 8, dmgPct: 5, aspdPct: 5, critPct: 12, movePct: 5, harvesting: 12, interestPct: 0, xpGainPct: 20, luck: 12, regen: 0.7 },
    trait: "balanced",
  },
  {
    id: "investor",
    name: "Quant Investor",
    tag: "FINANCE · 理财流",
    maxSlots: 6,
    defaultWeapon: "scatter",
    pros: ["+25% Piggy Bank Interest every Wave", "+24 Harvesting · +30% XP Gain"],
    cons: ["−15% Starting Damage"],
    stats: { maxHp: 20, armor: 4, dodge: 8, dmgPct: -15, aspdPct: 5, critPct: 10, movePct: 8, harvesting: 24, interestPct: 25, xpGainPct: 30, luck: 20, regen: 0.5 },
    trait: "investor",
  },
  {
    id: "onearmed",
    name: "One-Armed Titan",
    tag: "1 SLOT · 2.4× POWER",
    maxSlots: 1,
    defaultWeapon: "laser",
    pros: ["+140% Attack Speed · +120% Damage!", "Starts with Tier II weapon"],
    cons: ["Can only equip 1 Weapon Slot!"],
    stats: { maxHp: 24, armor: 8, dodge: 10, dmgPct: 120, aspdPct: 140, critPct: 18, movePct: 8, harvesting: 10, interestPct: 0, xpGainPct: 20, luck: 15, regen: 0.6 },
    trait: "onearmed",
  },
  {
    id: "demon",
    name: "Blood Demon",
    tag: "SACRIFICE · 献祭流",
    maxSlots: 6,
    defaultWeapon: "boomerang",
    pros: ["Every 12 kills grants +1 Max HP permanently!", "+35% Damage · Strong Lifesteal"],
    cons: ["0 Passive HP Regeneration"],
    stats: { maxHp: 22, armor: 0, dodge: 8, dmgPct: 35, aspdPct: 15, critPct: 15, movePct: 8, harvesting: 10, interestPct: 0, xpGainPct: 20, luck: 10, regen: 0 },
    trait: "demon",
  },
  {
    id: "gambler",
    name: "Chaos Gambler",
    tag: "LUCK · 幸运暴雷",
    maxSlots: 6,
    defaultWeapon: "chain",
    pros: ["+85 Luck · High Tier III/IV & Crate odds", "Picking Credits fires homing lightning!"],
    cons: ["−15% Attack Speed"],
    stats: { maxHp: 20, armor: 4, dodge: 12, dmgPct: 10, aspdPct: -15, critPct: 18, movePct: 10, harvesting: 15, interestPct: 5, xpGainPct: 25, luck: 85, regen: 0.5 },
    trait: "gambler",
  },
  {
    id: "speedster",
    name: "Hyper Speedster",
    tag: "SPEED = DAMAGE",
    maxSlots: 6,
    defaultWeapon: "flamer",
    pros: ["+32% Move Speed · +25% Dodge · 0.9s Dash", "+1.5% Damage per +1% Move Speed!"],
    cons: ["−6 Starting Max HP (16 HP)"],
    stats: { maxHp: 16, armor: 0, dodge: 25, dmgPct: 10, aspdPct: 20, critPct: 15, movePct: 32, harvesting: 10, interestPct: 0, xpGainPct: 25, luck: 10, regen: 0.4 },
    trait: "speedster",
  },
  {
    id: "juggernaut",
    name: "Ramming Bull",
    tag: "COUNTER NOVA · 坦克",
    maxSlots: 6,
    defaultWeapon: "nova",
    pros: ["44 Max HP · +28% Armor · +2.4 HP/s Regen", "Taking hits or Dashing triggers 9m Counter-Nova!"],
    cons: ["−20% Attack Speed"],
    stats: { maxHp: 44, armor: 28, dodge: 6, dmgPct: 25, aspdPct: -20, critPct: 8, movePct: 0, harvesting: 12, interestPct: 0, xpGainPct: 15, luck: 10, regen: 2.4 },
    trait: "bull",
  },
  {
    id: "loud",
    name: "Swarm Magnet",
    tag: "LOUD · 疯狂刷怪",
    maxSlots: 6,
    defaultWeapon: "missile",
    pros: ["+45% More Enemies (= Massive XP & Credits!)", "+35% All Damage"],
    cons: ["−10 Starting Harvesting · Higher Risk"],
    stats: { maxHp: 24, armor: 6, dodge: 10, dmgPct: 35, aspdPct: 10, critPct: 12, movePct: 8, harvesting: 0, interestPct: 0, xpGainPct: 35, luck: 15, regen: 0.6 },
    trait: "loud",
  },
  {
    id: "engineer",
    name: "Swarm Engineer",
    tag: "TURRETS + ORBIT",
    maxSlots: 6,
    defaultWeapon: "turret",
    pros: ["Starts w/ Bonus Turret + Orbital Blade", "+45% Turret ROF · Free Turret every 3 Waves"],
    cons: ["−15% Direct Gun Damage"],
    stats: { maxHp: 22, armor: 10, dodge: 6, dmgPct: -15, aspdPct: 20, critPct: 10, movePct: 6, harvesting: 16, interestPct: 0, xpGainPct: 20, luck: 15, regen: 0.7 },
    trait: "engineer",
  },
  {
    id: "prodigy",
    name: "Glass Prodigy",
    tag: "XP & CRIT GOD",
    maxSlots: 6,
    defaultWeapon: "railgun",
    pros: ["+85% XP Gain (Rapid Leveling!)", "+30% Crit Chance · +60% Crit Multiplier"],
    cons: ["Fragile 14 Max HP Glass Cannon"],
    stats: { maxHp: 14, armor: 0, dodge: 18, dmgPct: 20, aspdPct: 25, critPct: 30, movePct: 14, harvesting: 12, interestPct: 0, xpGainPct: 85, luck: 25, regen: 0.2 },
    trait: "prodigy",
  },
];

/* 11 Distinct 3D Weapons across 4 Brotato Set Classes */
export const WEAPONS_CATALOG = [
  { id: "railgun", wClass: "BALLISTIC", kind: "weapon", tag: "CONCURRENCY", name: "Parallel Railgun", basePrice: 18, desc: "High-velocity parallel volley (2→6 bolts) with knockback & Tier III+ pierce." },
  { id: "scatter", wClass: "BALLISTIC", kind: "weapon", tag: "SHOTGUN", name: "Batch Scattergun", basePrice: 20, desc: "Wide 5–9 pellet shotgun cone that shoves entire packs back violently." },
  { id: "boomerang", wClass: "BALLISTIC", kind: "weapon", tag: "PIERCE DISC", name: "Recursive Boomerang", basePrice: 21, desc: "Hurls giant spinning piercing chakrams out and slices back through every enemy!" },
  { id: "flamer", wClass: "ELEMENTAL", kind: "weapon", tag: "BURN CONE", name: "Thermal Flamer", basePrice: 22, desc: "Streams blistering plasma fireballs forward igniting & melting whole swarms." },
  { id: "chain", wClass: "ELEMENTAL", kind: "weapon", tag: "LIGHTNING", name: "Chain-of-Thought Coil", basePrice: 22, desc: "Snaps 3–8 forked electric arcs with brief electric stun." },
  { id: "laser", wClass: "TECH", kind: "weapon", tag: "PIERCE LASER", name: "Attention Beam", basePrice: 24, desc: "Wide dual-core golden super-laser piercing full rows (Tier III+ twin beams!)." },
  { id: "turret", wClass: "TECH", kind: "weapon", tag: "ENGINEER", name: "Microservice Turret", basePrice: 24, desc: "Deploys a rapid-fire 3D floor turret (Tier III+ fires explosive gold rockets!)." },
  { id: "orbit", wClass: "TECH", kind: "weapon", tag: "SWARM", name: "Multi-Agent Orbit", basePrice: 20, desc: "Spins blazing golden plasma blades around your core shredding close swarms." },
  { id: "missile", wClass: "AOE", kind: "weapon", tag: "HOMING AOE", name: "Homing Micro-Missiles", basePrice: 24, desc: "Launches curved tracking 3D missiles that lock onto clusters & explode in AoE." },
  { id: "nova", wClass: "AOE", kind: "weapon", tag: "SEISMIC NOVA", name: "Shockwave Ring", basePrice: 21, desc: "Dual expanding seismic shockwaves dealing massive AoE & crowd knockback." },
  { id: "vortex", wClass: "AOE", kind: "weapon", tag: "BLACK HOLE", name: "Thermal Singularity", basePrice: 26, desc: "8.5m gravity black hole sucking enemies inward before detonating in a Supernova!" },
];

/* 10 ULTRA-STRONG KEYSTONE TALENTS (超强天赋与代价 — Drafted at Milestone Waves 3/6/9/12/15!) */
export const KEYSTONE_TALENTS = [
  {
    id: "ks_berserk",
    name: "Berserker Overclock",
    tag: "KEYSTONE · 狂暴超频",
    pros: ["+90% Attack Speed", "+50% All Damage"],
    cons: ["−25% Max HP", "Enemies move +15% faster"],
    apply(s) {
      s.aspdPct += 90; s.dmgPct += 50;
      s.maxHp = Math.max(10, Math.round(s.maxHp * 0.75));
      s.hp = Math.min(s.hp, s.maxHp);
      s.enemySpeedMult += 0.15;
    },
  },
  {
    id: "ks_bloodpact",
    name: "Blood Pact",
    tag: "KEYSTONE · 鲜血契约",
    pros: ["Every 5 kills heals +3 HP & grants +1% permanent Damage!"],
    cons: ["Passive HP Regen locked to 0", "−15% Armor"],
    apply(s) { s.bloodPact = true; s.regen = 0; s.armor = Math.max(-15, s.armor - 15); },
  },
  {
    id: "ks_midas",
    name: "Midas Compound Engine",
    tag: "KEYSTONE · 点金复利",
    pros: ["+40% Wave Compound Interest", "+65% Credits from all kills"],
    cons: ["Shop prices +20%", "−10% Move Speed"],
    apply(s) { s.interestPct += 40; s.creditGainPct += 65; s.discountPct -= 20; s.movePct -= 10; },
  },
  {
    id: "ks_glassnova",
    name: "Glass Supernova",
    tag: "KEYSTONE · 玻璃超新星",
    pros: ["+125% All Damage", "+35% Crit Chance", "+2 Pierce"],
    cons: ["−35% Max HP (Extreme Risk!)"],
    apply(s) {
      s.dmgPct += 125; s.critPct = Math.min(95, s.critPct + 35); s.pierce += 2;
      s.maxHp = Math.max(10, Math.round(s.maxHp * 0.65));
      s.hp = Math.min(s.hp, s.maxHp);
    },
  },
  {
    id: "ks_singularity",
    name: "Resonance Detonator",
    tag: "KEYSTONE · 共振爆破",
    pros: ["Every 4th attack unleashes a massive 5.5m Explosive Nova!"],
    cons: ["−18% Attack Speed"],
    apply(s) { s.resonanceNova = true; s.aspdPct -= 18; },
  },
  {
    id: "ks_swarm",
    name: "High-Stakes Escalation",
    tag: "KEYSTONE · 疯狂刷怪",
    pros: ["+55% Enemy Density", "+90% XP Gain", "+55 Luck"],
    cons: ["Enemies gain +25% HP"],
    apply(s) { s.spawnDensityMult += 0.55; s.xpGainPct += 90; s.luck += 55; s.enemyHpMult += 0.25; },
  },
  {
    id: "ks_dashblackhole",
    name: "Singularity Dash",
    tag: "KEYSTONE · 瞬步黑洞",
    pros: ["Every Dash leaves a Gravity Black Hole behind", "Elite kills reset Dash instantly!"],
    cons: ["−12% Direct Weapon Damage"],
    apply(s) { s.dashBlackHole = true; s.dmgPct -= 12; },
  },
  {
    id: "ks_twincore",
    name: "Twin-Core Duplicator",
    tag: "KEYSTONE · 双核翻倍",
    pros: ["+2 Parallel Bolts & +1 Ricochet on ALL projectile guns!"],
    cons: ["−15% Bolt Speed", "−5 Max HP"],
    apply(s) { s.bonusParallel += 2; s.bounces += 1; s.boltSpeed = Math.max(18, s.boltSpeed * 0.85); s.maxHp = Math.max(10, s.maxHp - 5); s.hp = Math.min(s.hp, s.maxHp); },
  },
  {
    id: "ks_juggernaut",
    name: "Immortal Bastion",
    tag: "KEYSTONE · 不朽重装",
    pros: ["+30 Max HP", "+22% Armor", "+3.0 HP/s Regen", "+Firewall Shield"],
    cons: ["−16% Move Speed", "−15% Crit Chance"],
    apply(s) { s.maxHp += 30; s.hp = Math.min(s.maxHp, s.hp + 30); s.armor = Math.min(75, s.armor + 22); s.regen += 3.0; s.shieldLevel += 1; s.shieldReady = true; s.movePct -= 16; s.critPct = Math.max(0, s.critPct - 15); },
  },
  {
    id: "ks_setmaster",
    name: "Synergy Overlord",
    tag: "KEYSTONE · 羁绊翻倍",
    pros: ["DOUBLES all active Weapon Class Set Bonuses (Ballistic/Tech/AoE/Elem)!", "+20% XP Gain"],
    cons: ["Shop Reroll cost +25%"],
    apply(s) { s.setMastery = true; s.xpGainPct += 20; s.rerollPenalty += 0.25; },
  },
];

export const SHOP_ITEMS = [
  /* --- FINANCE & ECONOMY (理财 / 收获 / 折扣 / 回收 / 宝箱树) --- */
  { id: "piggybank", kind: "item", tier: 2, tag: "FINANCE · 理财", name: "Compound Piggy Bank", price: 26, pros: ["+20% Interest on unspent Credits every Wave", "Compounds powerfully when you save"], cons: [], apply(s) { s.interestPct += 20; } },
  { id: "harvester", kind: "item", tier: 1, tag: "HARVESTING", name: "Compute Harvest Rig", price: 18, pros: ["+16 Harvesting (pays Credits & XP every Wave)", "Harvesting compounds +6% each Wave!"], cons: [], apply(s) { s.harvesting += 16; } },
  { id: "coupon", kind: "item", tier: 2, tag: "DISCOUNT", name: "Shop Coupon Voucher", price: 24, pros: ["−12% ALL Shop Item, Weapon & Reroll prices"], cons: [], apply(s) { s.discountPct = Math.min(48, s.discountPct + 12); } },
  { id: "recycler", kind: "item", tier: 2, tag: "RECYCLE", name: "Recycling Engine", price: 22, pros: ["+40% Credits from Recycling Crates & Selling Weapons"], cons: [], apply(s) { s.recyclePct += 40; } },
  { id: "vc_fund", kind: "item", tier: 3, tag: "FINANCE · 理财", name: "VC Compound Dividend", price: 36, pros: ["+35 Harvesting", "+18% Wave Compound Interest"], cons: ["−3 Max HP"], apply(s) { s.harvesting += 35; s.interestPct += 18; s.maxHp = Math.max(12, s.maxHp - 3); s.hp = Math.min(s.hp, s.maxHp); } },
  { id: "cache_tree", kind: "item", tier: 1, tag: "CRATES", name: "Data Cache Spawner", price: 19, pros: ["+2 extra Data Caches spawn each Wave", "Break Caches for Medkits & Free Loot Crates"], cons: [], apply(s) { s.extraCaches += 2; } },

  /* --- STRONG LINEAR-SCALING XP GAIN & LUCK --- */
  { id: "xp_curriculum", kind: "item", tier: 1, tag: "XP GAIN", name: "Curriculum XP Booster", price: 18, pros: ["+40% XP Gain from kills, orbs & Harvesting"], cons: [], apply(s) { s.xpGainPct += 40; } },
  { id: "xp_synth", kind: "item", tier: 2, tag: "XP GAIN", name: "Synthetic Data Furnace", price: 28, pros: ["+65% XP Gain (fast multi-level waves!)", "+12 Harvesting"], cons: [], apply(s) { s.xpGainPct += 65; s.harvesting += 12; } },
  { id: "rlhf", kind: "item", tier: 3, tag: "XP + LUCK", name: "RLHF Reward Accelerator", price: 34, pros: ["+55% XP Gain", "+22 Harvesting", "+25 Luck"], cons: [], apply(s) { s.xpGainPct += 55; s.harvesting += 22; s.luck += 25; } },
  { id: "lucky_seed", kind: "item", tier: 1, tag: "LUCK", name: "Lucky PRNG Seed", price: 18, pros: ["+28 Luck (higher Tier III/IV & Crate odds)"], cons: [], apply(s) { s.luck += 28; } },
  { id: "clover_asic", kind: "item", tier: 3, tag: "LUCK", name: "Golden Clover ASIC", price: 38, pros: ["+60 Luck", "+12% Crit Chance", "Higher Crate drop rates"], cons: [], apply(s) { s.luck += 60; s.critPct = Math.min(95, s.critPct + 12); } },

  /* --- COMBAT, SYNERGIES & TRADE-OFFS --- */
  { id: "fp4", kind: "item", tier: 1, tag: "VELOCITY", name: "FP4 Accelerator", price: 20, pros: ["+24% Attack Speed", "+24% Bolt Velocity"], cons: [], apply(s) { s.aspdPct += 24; s.boltSpeed = Math.min(72, s.boltSpeed * 1.24); } },
  { id: "evolve", kind: "item", tier: 1, tag: "POWER", name: "Model Evolution", price: 22, pros: ["+30% All Weapon Damage", "Larger high-energy projectiles"], cons: [], apply(s) { s.dmgPct += 30; s.boltScale = Math.min(2.0, s.boltScale + 0.16); } },
  { id: "prune", kind: "item", tier: 2, tag: "PIERCE", name: "Sparse Pruner", price: 26, pros: ["+1 Projectile Pierce", "+14% All Damage"], cons: [], apply(s) { s.pierce += 1; s.dmgPct += 14; } },
  { id: "recurse", kind: "item", tier: 2, tag: "RICOCHET", name: "Recursive Mirror", price: 28, pros: ["+1 Bolt Ricochet Bounce", "+14% Attack Speed"], cons: [], apply(s) { s.bounces += 1; s.aspdPct += 14; } },
  { id: "crit", kind: "item", tier: 2, tag: "CRITICAL", name: "Hallucination Scope", price: 26, pros: ["+16% Crit Chance", "+35% Crit Multiplier"], cons: [], apply(s) { s.critPct = Math.min(95, s.critPct + 16); s.critMult += 0.35; } },
  { id: "exploding", kind: "item", tier: 3, tag: "SPLASH", name: "Explosive Gradient", price: 38, pros: ["Hits detonate a 3D AoE shock blast", "+18% Damage"], cons: [], apply(s) { s.blastLevel += 1; s.dmgPct += 18; } },
  { id: "bounty", kind: "item", tier: 2, tag: "BOUNTY", name: "Elite Bounty Protocol", price: 26, pros: ["+50% Damage vs Heavies/Chargers/Bosses", "Elites drop +◈ 14 bonus Credits"], cons: [], apply(s) { s.bossDmgPct += 50; s.eliteBounty += 14; } },
  { id: "supercomp", kind: "item", tier: 4, tag: "SYNERGY", name: "Supercomputer Cluster", price: 54, pros: ["+1 Parallel Bolt on ALL guns", "+32% Damage", "+1 Pierce"], cons: [], apply(s) { s.bonusParallel += 1; s.dmgPct += 32; s.pierce += 1; } },
  { id: "overclock", kind: "item", tier: 4, tag: "TRADE-OFF", name: "Overclocked Core", price: 46, pros: ["+55% Attack Speed", "+35% Damage"], cons: ["−4 Max HP"], apply(s) { s.aspdPct += 55; s.dmgPct += 35; s.maxHp = Math.max(10, s.maxHp - 4); s.hp = Math.min(s.hp, s.maxHp); } },

  /* --- DEFENSE, CONTROL & SUSTAIN --- */
  { id: "plating", kind: "item", tier: 1, tag: "DEFENSE", name: "Titanium Plating", price: 18, pros: ["+8 Max HP", "+9% Armor"], cons: [], apply(s) { s.maxHp += 8; s.hp = Math.min(s.maxHp, s.hp + 8); s.armor = Math.min(75, s.armor + 9); } },
  { id: "coolant", kind: "item", tier: 1, tag: "REGEN", name: "Liquid Coolant Loop", price: 19, pros: ["+5 Max HP", "+1.5 HP/s Regeneration"], cons: [], apply(s) { s.maxHp += 5; s.hp = Math.min(s.maxHp, s.hp + 5); s.regen += 1.5; } },
  { id: "prefetch", kind: "item", tier: 1, tag: "PREFETCH", name: "Prefetch Magnet", price: 16, pros: ["+50% Credit Magnet Radius", "+10% Move Speed"], cons: [], apply(s) { s.magnet = Math.min(20, s.magnet * 1.5); s.movePct += 10; } },
  { id: "evader", kind: "item", tier: 2, tag: "EVASION", name: "Phase Evader", price: 25, pros: ["+14% Dodge Chance", "+12% Move Speed", "−0.3s Dash Cooldown"], cons: [], apply(s) { s.dodge = Math.min(68, s.dodge + 14); s.movePct += 12; s.dashCdMax = Math.max(0.85, s.dashCdMax - 0.3); } },
  { id: "freeze", kind: "item", tier: 2, tag: "CROWD CTRL", name: "KV-Cache Frost", price: 24, pros: ["Hits chill enemies (−44% speed for 2.8s)"], cons: [], apply(s) { s.frostLevel += 1; } },
  { id: "firewall", kind: "item", tier: 3, tag: "SHIELD", name: "Firewall Barrier", price: 34, pros: ["3D Energy Dome blocks 1 full hit every 9s"], cons: [], apply(s) { s.shieldLevel += 1; s.shieldReady = true; s.shieldCd = 0; } },
  { id: "lifesteal", kind: "item", tier: 3, tag: "SUSTAIN", name: "Adaptive Lifesteal", price: 34, pros: ["Every 8 kills restores +2 HP"], cons: [], apply(s) { s.lifestealLevel += 1; } },
];

export const LEVEL_STAT_CARDS = [
  { id: "st_hp", tier: 1, tag: "SURVIVABILITY", name: "+8 Max HP & +0.9 Regen", desc: "Bigger hull buffer + steady HP recovery.", apply(s) { s.maxHp += 8; s.hp = Math.min(s.maxHp, s.hp + 8); s.regen += 0.9; } },
  { id: "st_dmg", tier: 2, tag: "POWER", name: "+24% All Damage", desc: "Boosts every gun, laser, missile, flamer & nova.", apply(s) { s.dmgPct += 24; } },
  { id: "st_aspd", tier: 2, tag: "VELOCITY", name: "+24% Attack Speed", desc: "Faster firing cadence across all equipped weapons.", apply(s) { s.aspdPct += 24; } },
  { id: "st_armor", tier: 1, tag: "DEFENSE", name: "+10% Armor", desc: "Significantly reduces incoming contact & bullet damage.", apply(s) { s.armor = Math.min(75, s.armor + 10); } },
  { id: "st_dodge", tier: 2, tag: "AGILITY", name: "+12% Dodge & +12% Speed", desc: "Phase through hits & supercharge Speedster scaling.", apply(s) { s.dodge = Math.min(68, s.dodge + 12); s.movePct += 12; } },
  { id: "st_harvest", tier: 2, tag: "FINANCE", name: "+18 Harvesting & +12% Interest", desc: "Compounds wave-end Credit payouts & XP.", apply(s) { s.harvesting += 18; s.interestPct += 12; } },
  { id: "st_xp", tier: 2, tag: "XP GAIN", name: "+45% XP Gain & +18 Luck", desc: "Linearly accelerates leveling & pulls Tier III/IV loot.", apply(s) { s.xpGainPct += 45; s.luck += 18; } },
  { id: "st_crit", tier: 3, tag: "PRECISION", name: "+16% Crit & +35% Crit Mult", desc: "Explosive gold crits with heavy stagger.", apply(s) { s.critPct = Math.min(95, s.critPct + 16); s.critMult += 0.35; } },
];

export function rollLevelUpStats(count = 4) {
  return LEVEL_STAT_CARDS.slice().sort(() => Math.random() - 0.5).slice(0, count);
}

export function rollKeystoneChoices(ownedKeystones = {}, count = 3) {
  const pool = KEYSTONE_TALENTS.filter((k) => !ownedKeystones[k.id]);
  return pool.sort(() => Math.random() - 0.5).slice(0, count);
}

function rollTierForWave(wave, luck = 0) {
  const luckMult = 1 + luck * 0.013;
  const r = Math.random();
  const t4 = wave >= 4 ? Math.min(0.26, (wave - 3) * 0.045 * luckMult) : 0;
  const t3 = wave >= 2 ? Math.min(0.34, (0.05 + (wave - 1) * 0.06) * luckMult) : 0.05 * luckMult;
  const t2 = Math.min(0.48, (0.22 + wave * 0.04) * luckMult);
  if (r < t4) return 4;
  if (r < t4 + t3) return 3;
  if (r < t4 + t3 + t2) return 2;
  return 1;
}

export function applyDiscount(price, discountPct = 0) {
  const clamped = Math.max(-30, Math.min(48, discountPct));
  return Math.max(5, Math.round(price * (1 - clamped / 100)));
}

export function getWeaponSellValue(weaponId, tier, recyclePct = 0) {
  const w = WEAPONS_CATALOG.find((x) => x.id === weaponId);
  const tm = TIER_META[tier] || TIER_META[1];
  const base = (w?.basePrice || 18) * tm.priceMult * 0.52;
  return Math.max(6, Math.round(base * (1 + recyclePct / 100)));
}

export function rollShopOffers(wave, existingOffers = [], luck = 0, discountPct = 0, ownedWeapons = [], ownedKeystones = {}) {
  const offers = [];
  const ownedIds = ownedWeapons.map((w) => w.id);
  for (let slot = 0; slot < 4; slot++) {
    const prev = existingOffers[slot];
    if (prev && prev.locked && !prev.bought) {
      offers.push({ ...prev });
      continue;
    }
    // Small rare chance for a Keystone Talent card right inside the shop at Wave 4+!
    if (slot === 3 && wave >= 4 && Math.random() < 0.14) {
      const ks = rollKeystoneChoices(ownedKeystones, 1)[0];
      if (ks) {
        offers.push({
          kind: "keystone",
          id: ks.id,
          tier: 4,
          tag: ks.tag,
          name: ks.name,
          pros: ks.pros,
          cons: ks.cons,
          price: applyDiscount(Math.round(48 + wave * 4), discountPct),
          locked: false,
          bought: false,
        });
        continue;
      }
    }
    const wantWeapon = slot === 0 || Math.random() < 0.38;
    if (wantWeapon) {
      // Brotato signature: higher bias toward weapons you already hold so merging feels rewarding!
      let w;
      if (ownedIds.length && Math.random() < 0.36) {
        const oid = ownedIds[Math.floor(Math.random() * ownedIds.length)];
        w = WEAPONS_CATALOG.find((x) => x.id === oid) || WEAPONS_CATALOG[0];
      } else {
        w = WEAPONS_CATALOG[Math.floor(Math.random() * WEAPONS_CATALOG.length)];
      }
      const tier = rollTierForWave(wave, luck);
      const tm = TIER_META[tier];
      const rawPrice = Math.round(w.basePrice * tm.priceMult * (1 + (wave - 1) * 0.065));
      offers.push({
        kind: "weapon",
        id: w.id,
        wClass: w.wClass,
        tier,
        tag: `${w.wClass} · ${w.tag}`,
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

export function tryEquipOrMergeWeapon(weapons, weaponId, tier, maxSlots = 6) {
  if (weapons.length < maxSlots) {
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
  return { ok: false, reason: "Weapon slots full (merge or sell first!)" };
}

export function canAffordOrMergeWeapon(weapons, weaponId, tier, maxSlots = 6) {
  if (weapons.length < maxSlots) return true;
  if (tier < 4 && weapons.some((w) => w.id === weaponId && w.tier === tier)) return true;
  return false;
}

export function saveBrotatoRun(payload) {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify({ ...payload, savedAt: Date.now() })); } catch {}
}

export function loadBrotatoRun() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || typeof data.wave !== "number" || !Array.isArray(data.weapons)) return null;
    return data;
  } catch { return null; }
}

export function clearBrotatoRun() {
  try { localStorage.removeItem(SAVE_KEY); } catch {}
}
