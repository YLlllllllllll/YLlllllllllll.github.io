/* Roguelike Upgrade & Weapon Evolution Catalog (Brotato × Vampire Survivors Inspired)
   20 distinct upgrades + 3 Weapon Evolutions with rarity tiers, stack caps, trade-offs,
   and 1-to-1 intuitive AI / Systems engineering metaphors. */

export const RARITY_META = {
  common: { label: "COMMON", weight: 52, color: "#9fb5d6" },
  rare: { label: "RARE", weight: 30, color: "#7ce6d4" },
  epic: { label: "EPIC", weight: 14, color: "#c292ff" },
  legendary: { label: "LEGENDARY", weight: 6, color: "#f0c14b" },
  evolution: { label: "★ EVOLUTION", weight: 100, color: "#ffd86b" },
};

export const ROGUELIKE_UPGRADES = [
  /* --- Active Weapons & Core Ballistics --- */
  {
    id: "parallel",
    tag: "CONCURRENCY",
    rarity: "common",
    maxStacks: 6,
    name: "Parallel Computing",
    desc: "+1 parallel bolt fired simultaneously per volley.",
    apply(s) { s.multiShot = Math.min(7, s.multiShot + 1); },
  },
  {
    id: "fp4",
    tag: "VELOCITY",
    rarity: "common",
    maxStacks: 6,
    name: "FP4 Acceleration",
    desc: "+26% fire rate & +24% bolt flight speed via 4-bit execution.",
    apply(s) { s.fireRate *= 1.26; s.boltSpeed = Math.min(62, s.boltSpeed * 1.24); },
  },
  {
    id: "evolve",
    tag: "POWER",
    rarity: "common",
    maxStacks: 6,
    name: "Model Evolution",
    desc: "+35% weapon damage & larger high-energy rounds per generation.",
    apply(s) { s.boltDmg *= 1.35; s.boltScale = Math.min(2.0, s.boltScale + 0.16); },
  },
  {
    id: "prune",
    tag: "PIERCE",
    rarity: "rare",
    maxStacks: 4,
    name: "Sparse Pruning",
    desc: "Bolts pierce +1 additional enemy straight through dense swarms.",
    apply(s) { s.pierce += 1; },
  },
  {
    id: "recurse",
    tag: "RICOCHET",
    rarity: "rare",
    maxStacks: 4,
    name: "Recursive Reflection",
    desc: "Bolts ricochet +1 time toward the next closest enemy on hit.",
    apply(s) { s.bounces += 1; },
  },
  {
    id: "crit",
    tag: "CRITICAL",
    rarity: "rare",
    maxStacks: 5,
    name: "Hallucination Crit",
    desc: "+15% critical hit chance & +35% crit damage multiplier.",
    apply(s) { s.critChance = Math.min(0.85, s.critChance + 0.15); s.critMult += 0.35; },
  },
  {
    id: "exploding",
    tag: "SPLASH",
    rarity: "epic",
    maxStacks: 4,
    name: "Explosive Gradient",
    desc: "Hits detonate a 3D blast wave damaging all enemies in radius.",
    apply(s) { s.blastLevel += 1; },
  },
  {
    id: "chain",
    tag: "CHAIN",
    rarity: "rare",
    maxStacks: 4,
    name: "Chain-of-Thought Arc",
    desc: "Impacts arc cyan lightning across +1 nearby enemy (stacking jumps).",
    apply(s) { s.chainJumps += 1; },
  },
  {
    id: "beam",
    tag: "LASER",
    rarity: "epic",
    maxStacks: 4,
    name: "Attention Beam",
    desc: "Periodically sweeps a piercing golden laser ray through an entire line.",
    apply(s) { s.beamLevel += 1; },
  },
  {
    id: "nova",
    tag: "NOVA",
    rarity: "rare",
    maxStacks: 4,
    name: "Shockwave Broadcast",
    desc: "Pulses an expanding 3D golden ring knocking back & damaging swarms.",
    apply(s) { s.novaLevel += 1; },
  },
  {
    id: "vortex",
    tag: "GRAVITY",
    rarity: "epic",
    maxStacks: 3,
    name: "Thermal Singularity",
    desc: "Drops a 3D gravity vortex that pulls enemies inward & deals DoT.",
    apply(s) { s.vortexLevel += 1; },
  },
  {
    id: "turret",
    tag: "TURRET",
    rarity: "epic",
    maxStacks: 4,
    name: "Microservice Turret",
    desc: "Deploys an autonomous 3D silicon gun turret onto the arena floor.",
    apply(s, hooks) { s.turretCount = Math.min(4, s.turretCount + 1); hooks?.spawnTurret?.(); },
  },

  /* --- Defense, Orbitals & Sustain --- */
  {
    id: "swarm",
    tag: "SWARM",
    rarity: "common",
    maxStacks: 5,
    name: "Multi-Agent Orbit",
    desc: "Deploy +1 orbiting guard crystal & +20% orbital spin velocity.",
    apply(s) { s.orbiters = Math.min(6, s.orbiters + 1); s.orbitSpeed *= 1.2; },
  },
  {
    id: "firewall",
    tag: "SHIELD",
    rarity: "rare",
    maxStacks: 4,
    name: "Firewall Barrier",
    desc: "Regenerating 3D energy dome blocks 1 full hit every 12s (−2s per stack).",
    apply(s) { s.shieldLevel += 1; s.shieldReady = true; s.shieldCd = 0; },
  },
  {
    id: "lifesteal",
    tag: "SUSTAIN",
    rarity: "rare",
    maxStacks: 3,
    name: "Adaptive Lifesteal",
    desc: "Eliminating enemies restores +1 Hull every 18 kills (−3 kills/stack).",
    apply(s) { s.lifestealLevel += 1; },
  },
  {
    id: "checkpoint",
    tag: "RECOVERY",
    rarity: "common",
    maxStacks: 5,
    name: "Checkpoint Restore",
    desc: "Restore +1 Hull, gain +1 Max Hull & unleash a knockback EMP pulse.",
    apply(s, hooks) {
      s.maxHp = Math.min(8, s.maxHp + 1);
      s.hp = Math.min(s.maxHp, s.hp + 1);
      hooks?.empPulse?.();
    },
  },

  /* --- Mobility, Control, Economy & Brotato Trade-Offs --- */
  {
    id: "prefetch",
    tag: "PREFETCH",
    rarity: "common",
    maxStacks: 4,
    name: "Prefetch Pipeline",
    desc: "+50% XP shard magnet radius & +12% drone thruster speed.",
    apply(s) { s.magnet *= 1.5; s.speed *= 1.12; },
  },
  {
    id: "freeze",
    tag: "CROWD CTRL",
    rarity: "rare",
    maxStacks: 3,
    name: "KV-Cache Freeze",
    desc: "Hits chill enemies (−38% move speed for 2.5s) for crisp kiting.",
    apply(s) { s.frostLevel += 1; },
  },
  {
    id: "rlhf",
    tag: "ECONOMY",
    rarity: "rare",
    maxStacks: 4,
    name: "Reinforcement Reward",
    desc: "+30% XP gained & +25% Score from every shattered enemy.",
    apply(s) { s.xpMult += 0.3; s.scoreMult += 0.25; },
  },
  {
    id: "overclock",
    tag: "TRADE-OFF",
    rarity: "legendary",
    maxStacks: 2,
    name: "Overclocked Trade-Off",
    desc: "+55% Fire Rate & +35% Damage — costs −1 Max Hull (Glass Cannon).",
    canOffer(s) { return s.maxHp >= 3; },
    apply(s) {
      s.fireRate *= 1.55;
      s.boltDmg *= 1.35;
      s.maxHp = Math.max(2, s.maxHp - 1);
      s.hp = Math.min(s.hp, s.maxHp);
    },
  },
];

/* Vampire-Survivors Style Weapon Evolutions (appear once paired builds reach threshold!) */
export const WEAPON_EVOLUTIONS = [
  {
    id: "evo_cluster",
    tag: "EVOLUTION",
    rarity: "evolution",
    maxStacks: 1,
    name: "Supercomputer Volley",
    desc: "Synergy (Parallel ×3 + FP4 ×2): Golden hyper-bolts, +2 bolts, +40% ROF, +2 pierce!",
    canOffer(s) { return (s.stacks.parallel || 0) >= 3 && (s.stacks.fp4 || 0) >= 2; },
    apply(s) {
      s.evolvedVolley = true;
      s.multiShot = Math.min(9, s.multiShot + 2);
      s.fireRate *= 1.4;
      s.pierce += 2;
    },
  },
  {
    id: "evo_storm",
    tag: "EVOLUTION",
    rarity: "evolution",
    maxStacks: 1,
    name: "Reasoning Storm",
    desc: "Synergy (Chain ×2 + Beam ×2): Triple-width Attention Laser + 6-jump lightning storm!",
    canOffer(s) { return (s.stacks.chain || 0) >= 2 && (s.stacks.beam || 0) >= 2; },
    apply(s) {
      s.evolvedStorm = true;
      s.chainJumps += 3;
      s.beamLevel += 2;
    },
  },
  {
    id: "evo_hive",
    tag: "EVOLUTION",
    rarity: "evolution",
    maxStacks: 1,
    name: "Autonomous Swarm OS",
    desc: "Synergy (Orbit ×3 + Turret ×2): Max 6 hyper-orbiters + 2× turret fire rate!",
    canOffer(s) { return (s.stacks.swarm || 0) >= 3 && (s.stacks.turret || 0) >= 2; },
    apply(s) {
      s.evolvedSwarm = true;
      s.orbiters = 6;
      s.orbitSpeed *= 1.65;
      s.turretFireMult *= 2.0;
    },
  },
];

export function rollUpgradeChoices(surv, count = 3) {
  const picks = [];

  // 1. Check if any Vampire-Survivors Weapon Evolution is eligible — guarantee 1 slot!
  const evoEligible = WEAPON_EVOLUTIONS.filter(
    (u) => !(surv.stacks[u.id]) && u.canOffer(surv)
  );
  if (evoEligible.length) {
    picks.push(evoEligible[Math.floor(Math.random() * evoEligible.length)]);
  }

  // 2. Build weighted candidate pool (higher waves increase Rare/Epic/Legendary odds like Brotato!)
  const luckBonus = Math.min(1.6, 1 + (surv.wave - 1) * 0.16 + (surv.level - 1) * 0.05);
  const candidates = ROGUELIKE_UPGRADES.filter((u) => {
    const cur = surv.stacks[u.id] || 0;
    if (cur >= u.maxStacks) return false;
    if (u.canOffer && !u.canOffer(surv)) return false;
    return true;
  });

  const pool = candidates.slice();
  while (picks.length < count && pool.length > 0) {
    let totalW = 0;
    const weights = pool.map((u) => {
      const base = RARITY_META[u.rarity]?.weight || 20;
      const w = u.rarity === "common" ? base : base * luckBonus;
      totalW += w;
      return w;
    });
    let r = Math.random() * totalW;
    let chosenIdx = 0;
    for (let i = 0; i < pool.length; i++) {
      r -= weights[i];
      if (r <= 0) { chosenIdx = i; break; }
    }
    picks.push(pool.splice(chosenIdx, 1)[0]);
  }
  return picks;
}
