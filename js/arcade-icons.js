/* High-Craft Vector Icon System for Silicon Survivors (Brotato v3)
   Provides razor-sharp, zero-latency layered SVG emblems for:
   - All 11 Weapons (with Weapon Class color palette & silhouette)
   - All 10 Ultra-Strong Keystone Talents (crimson-gold emblem frames)
   - All 26 Shop Items & 8 Level-Up Stat Cards */

const WEAPON_CLASS_COLORS = {
  BALLISTIC: "#6ecfc2",
  TECH: "#c296ff",
  AOE: "#e8c266",
  ELEMENTAL: "#ff9b6a",
};

const WEAPON_SHAPES = {
  railgun: `
    <rect x="6" y="13" width="22" height="4.5" rx="1.5" fill="currentColor" opacity="0.92"/>
    <rect x="6" y="22.5" width="22" height="4.5" rx="1.5" fill="currentColor" opacity="0.92"/>
    <rect x="4" y="15.5" width="10" height="9" rx="2" fill="#233149" stroke="currentColor" stroke-width="1.6"/>
    <path d="M26 20h10M32 16l4 4-4 4" stroke="#fff4c8" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
  `,
  scatter: `
    <path d="M5 17h12l4-3v12l-4-3H5z" fill="#233149" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>
    <circle cx="27" cy="12" r="2.2" fill="currentColor"/>
    <circle cx="33" cy="15" r="2.2" fill="#fff4c8"/>
    <circle cx="29" cy="20" r="2.4" fill="currentColor"/>
    <circle cx="33" cy="25" r="2.2" fill="#fff4c8"/>
    <circle cx="27" cy="28" r="2.2" fill="currentColor"/>
  `,
  boomerang: `
    <circle cx="20" cy="20" r="12" fill="none" stroke="currentColor" stroke-width="2.6" stroke-dasharray="14 6"/>
    <path d="M20 7l3.5 9.5L33 20l-9.5 3.5L20 33l-3.5-9.5L7 20l9.5-3.5z" fill="currentColor" opacity="0.22" stroke="#fff4c8" stroke-width="1.6" stroke-linejoin="round"/>
    <circle cx="20" cy="20" r="3.2" fill="#fff4c8"/>
  `,
  flamer: `
    <path d="M6 22h8l3-4v8l-3-4H6z" fill="#233149" stroke="currentColor" stroke-width="1.6"/>
    <path d="M18 20c3-7 9-10 15-7-3 2-3 5-1 7 3 2 2 8-4 9-5 1-10-3-10-9z" fill="currentColor" opacity="0.88"/>
    <path d="M21 21c2-4 5-5 8-3-2 2-1 4 1 5-3 2-8 1-9-2z" fill="#fff1b8"/>
  `,
  chain: `
    <path d="M22 5L11 20h8l-3 15 13-17h-8l1-13z" fill="currentColor" opacity="0.26" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M8 10l4 2M32 28l-4-2M31 11l-3 3" stroke="#fff4c8" stroke-width="1.7" stroke-linecap="round"/>
  `,
  laser: `
    <rect x="4" y="13" width="9" height="14" rx="2" fill="#233149" stroke="currentColor" stroke-width="1.7"/>
    <line x1="13" y1="20" x2="36" y2="20" stroke="currentColor" stroke-width="5.5" opacity="0.38" stroke-linecap="round"/>
    <line x1="13" y1="20" x2="36" y2="20" stroke="#fff6cf" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M31 14l5 6-5 6" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/>
  `,
  turret: `
    <path d="M12 31h16l-3-7H15l-3 7z" fill="#233149" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>
    <rect x="13" y="14" width="12" height="9" rx="2" fill="currentColor" opacity="0.25" stroke="currentColor" stroke-width="1.7"/>
    <line x1="25" y1="16.5" x2="35" y2="16.5" stroke="#fff4c8" stroke-width="2.4" stroke-linecap="round"/>
    <line x1="25" y1="20.5" x2="34" y2="20.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>
  `,
  orbit: `
    <circle cx="20" cy="20" r="11.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="4 3"/>
    <circle cx="20" cy="20" r="4" fill="#233149" stroke="#fff4c8" stroke-width="1.8"/>
    <path d="M20 5l3 5-3 2-3-2z" fill="currentColor"/>
    <path d="M33 27l-5.5 0-1.5-3 3.5-2z" fill="currentColor"/>
    <path d="M7 27l5.5 0 1.5-3-3.5-2z" fill="currentColor"/>
  `,
  missile: `
    <path d="M29 11c-5 0-11 4-15 8l-5 1 4 4 4 4 1-5c4-4 8-10 11-12z" fill="currentColor" opacity="0.28" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/>
    <circle cx="24" cy="16" r="2" fill="#fff4c8"/>
    <path d="M8 32c2-3 4-4 6-4" stroke="#ff9b6a" stroke-width="2.2" stroke-linecap="round"/>
  `,
  nova: `
    <circle cx="20" cy="20" r="14" fill="none" stroke="currentColor" stroke-width="1.6" opacity="0.5"/>
    <circle cx="20" cy="20" r="9.5" fill="none" stroke="currentColor" stroke-width="2.2"/>
    <path d="M20 12l2.2 5.8L28 20l-5.8 2.2L20 28l-2.2-5.8L12 20l5.8-2.2z" fill="#fff4c8"/>
  `,
  vortex: `
    <circle cx="20" cy="20" r="13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-dasharray="10 5"/>
    <ellipse cx="20" cy="20" rx="14" ry="5.5" transform="rotate(-24 20 20)" fill="none" stroke="#fff4c8" stroke-width="1.9"/>
    <circle cx="20" cy="20" r="5" fill="#0b101d" stroke="currentColor" stroke-width="1.8"/>
  `,
};

const KEYSTONE_SHAPES = {
  ks_berserk: `
    <path d="M8 27a12 12 0 1 1 24 0" fill="none" stroke="#ff8e72" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M20 24l7-11" stroke="#ffe599" stroke-width="2.6" stroke-linecap="round"/>
    <circle cx="20" cy="24" r="3" fill="#ff8e72"/>
  `,
  ks_bloodpact: `
    <path d="M20 6c6 8 10 13 10 18a10 10 0 1 1-20 0c0-5 4-10 10-18z" fill="#ff6d5a" opacity="0.28" stroke="#ff7c68" stroke-width="2.1"/>
    <path d="M20 16v12M15 22h10" stroke="#ffe599" stroke-width="2.2" stroke-linecap="round"/>
  `,
  ks_midas: `
    <path d="M8 16l4-7 8 5 8-5 4 7-3 12H11L8 16z" fill="#e8c266" opacity="0.26" stroke="#e8c266" stroke-width="2" stroke-linejoin="round"/>
    <circle cx="20" cy="22" r="3.5" fill="#ffe9a6"/>
  `,
  ks_glassnova: `
    <polygon points="20,5 32,20 20,35 8,20" fill="#ff8e72" opacity="0.22" stroke="#ffe599" stroke-width="2"/>
    <path d="M20 5v30M8 20h24" stroke="#ff8e72" stroke-width="1.4" opacity="0.75"/>
    <circle cx="20" cy="20" r="3.5" fill="#fff4c8"/>
  `,
  ks_singularity: `
    <circle cx="20" cy="20" r="12" fill="none" stroke="#ff8e72" stroke-width="2" stroke-dasharray="5 3"/>
    <path d="M20 8l3 9 9 3-9 3-3 9-3-9-9-3 9-3z" fill="#ffe599" opacity="0.88"/>
  `,
  ks_swarm: `
    <circle cx="14" cy="16" r="4" fill="#ff8e72" opacity="0.85"/>
    <circle cx="26" cy="16" r="4" fill="#ff8e72" opacity="0.85"/>
    <circle cx="20" cy="26" r="4.5" fill="#ffe599"/>
    <circle cx="20" cy="20" r="14" fill="none" stroke="#ff8e72" stroke-width="1.5" stroke-dasharray="3 3"/>
  `,
  ks_dashblackhole: `
    <path d="M7 20h14M16 14l6 6-6 6" stroke="#6ecfc2" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="28" cy="20" r="6" fill="#0d1220" stroke="#ffe599" stroke-width="2"/>
    <circle cx="28" cy="20" r="9.5" fill="none" stroke="#ff8e72" stroke-width="1.4" stroke-dasharray="5 3"/>
  `,
  ks_twincore: `
    <polygon points="14,10 20,20 14,30 8,20" fill="#6ecfc2" opacity="0.3" stroke="#6ecfc2" stroke-width="2"/>
    <polygon points="26,10 32,20 26,30 20,20" fill="#ffe599" opacity="0.3" stroke="#ffe599" stroke-width="2"/>
  `,
  ks_juggernaut: `
    <path d="M20 6l12 5v9c0 7.5-5 12.2-12 14.5C13 32.2 8 27.5 8 20v-9l12-5z" fill="#ff8e72" opacity="0.22" stroke="#ffe599" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M20 13v14M14 20h12" stroke="#6ecfc2" stroke-width="2.2" stroke-linecap="round"/>
  `,
  ks_setmaster: `
    <circle cx="15" cy="20" r="7.5" fill="none" stroke="#6ecfc2" stroke-width="2.2"/>
    <circle cx="25" cy="20" r="7.5" fill="none" stroke="#ffe599" stroke-width="2.2"/>
    <circle cx="20" cy="20" r="2.8" fill="#ff8e72"/>
  `,
};

function getItemShape(id, tag = "") {
  const key = `${id} ${tag}`.toLowerCase();
  if (key.includes("piggy") || key.includes("vc_fund") || key.includes("finance")) {
    return `<circle cx="20" cy="21" r="11" fill="currentColor" opacity="0.2" stroke="currentColor" stroke-width="2"/>
      <path d="M16 24c0 2 8 2 8 0s-8-3-8-5 8-2 8 0M20 13v16" stroke="#fff4c8" stroke-width="2" stroke-linecap="round"/>`;
  }
  if (key.includes("harvest")) {
    return `<path d="M12 29l8-18 8 18H12z" fill="currentColor" opacity="0.22" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>
      <circle cx="20" cy="11" r="3" fill="#fff4c8"/><path d="M10 31h20" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`;
  }
  if (key.includes("coupon") || key.includes("discount")) {
    return `<rect x="7" y="12" width="26" height="16" rx="3" fill="currentColor" opacity="0.22" stroke="currentColor" stroke-width="2"/>
      <line x1="15" y1="25" x2="25" y2="15" stroke="#fff4c8" stroke-width="2.2" stroke-linecap="round"/>
      <circle cx="15.5" cy="16.5" r="1.8" fill="#fff4c8"/><circle cx="24.5" cy="23.5" r="1.8" fill="#fff4c8"/>`;
  }
  if (key.includes("recycl")) {
    return `<path d="M20 8l9 15H11L20 8z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/>
      <circle cx="20" cy="20" r="3.2" fill="#fff4c8"/>`;
  }
  if (key.includes("cache") || key.includes("crate")) {
    return `<rect x="9" y="11" width="22" height="19" rx="2.5" fill="currentColor" opacity="0.22" stroke="currentColor" stroke-width="2"/>
      <line x1="9" y1="19" x2="31" y2="19" stroke="currentColor" stroke-width="2"/>
      <rect x="17" y="16" width="6" height="6" rx="1" fill="#fff4c8"/>`;
  }
  if (key.includes("xp") || key.includes("rlhf")) {
    return `<polygon points="20,6 32,20 20,34 8,20" fill="currentColor" opacity="0.24" stroke="currentColor" stroke-width="2"/>
      <path d="M20 13v14M15 18l5-5 5 5" stroke="#fff4c8" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  if (key.includes("luck") || key.includes("clover")) {
    return `<circle cx="16" cy="16" r="5" fill="currentColor" opacity="0.3" stroke="currentColor" stroke-width="1.8"/>
      <circle cx="24" cy="16" r="5" fill="currentColor" opacity="0.3" stroke="currentColor" stroke-width="1.8"/>
      <circle cx="16" cy="24" r="5" fill="currentColor" opacity="0.3" stroke="currentColor" stroke-width="1.8"/>
      <circle cx="24" cy="24" r="5" fill="currentColor" opacity="0.3" stroke="currentColor" stroke-width="1.8"/>
      <circle cx="20" cy="20" r="2.5" fill="#fff4c8"/>`;
  }
  if (key.includes("crit") || key.includes("precision")) {
    return `<circle cx="20" cy="20" r="10.5" fill="none" stroke="currentColor" stroke-width="2"/>
      <path d="M20 6v6M20 28v6M6 20h6M28 20h6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <circle cx="20" cy="20" r="3" fill="#fff4c8"/>`;
  }
  if (key.includes("fp4") || key.includes("aspd") || key.includes("velocity") || key.includes("overclock")) {
    return `<path d="M8 13l9 7-9 7V13zm12 0l9 7-9 7V13z" fill="currentColor" opacity="0.28" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>`;
  }
  if (key.includes("prune") || key.includes("pierce")) {
    return `<path d="M8 31L30 9M22 9h8v8" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="19" cy="20" r="4" fill="none" stroke="#fff4c8" stroke-width="1.8"/>`;
  }
  if (key.includes("recurse") || key.includes("ricochet")) {
    return `<path d="M8 28l9-14 7 10 8-12M27 12h5v5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  if (key.includes("explod") || key.includes("splash")) {
    return `<path d="M20 6l3 8 8-3-3 8 8 3-8 3 3 8-8-3-3 8-3-8-8 3 3-8-8-3 8-3-3-8 8 3z" fill="currentColor" opacity="0.26" stroke="currentColor" stroke-width="1.6"/>
      <circle cx="20" cy="20" r="4" fill="#fff4c8"/>`;
  }
  if (key.includes("bounty")) {
    return `<path d="M9 28h22l2-14-7 5-6-9-6 9-7-5 2 14z" fill="currentColor" opacity="0.26" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>`;
  }
  if (key.includes("supercomp") || key.includes("synergy")) {
    return `<rect x="11" y="11" width="18" height="18" rx="2.5" fill="currentColor" opacity="0.25" stroke="currentColor" stroke-width="2"/>
      <path d="M16 6v5M24 6v5M16 29v5M24 29v5M6 16h5M6 24h5M29 16h5M29 24h5" stroke="#fff4c8" stroke-width="1.8" stroke-linecap="round"/>`;
  }
  if (key.includes("plating") || key.includes("armor") || key.includes("firewall") || key.includes("shield") || key.includes("defense")) {
    return `<path d="M20 7l11 4.5v8.5c0 6.8-4.5 11-11 13.5C13.5 31 9 26.8 9 20v-8.5L20 7z" fill="currentColor" opacity="0.24" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>`;
  }
  if (key.includes("coolant") || key.includes("regen") || key.includes("hp") || key.includes("lifesteal") || key.includes("sustain")) {
    return `<path d="M20 32S9 24.5 9 16.5A6.5 6.5 0 0 1 20 12a6.5 6.5 0 0 1 11 4.5C31 24.5 20 32 20 32z" fill="currentColor" opacity="0.26" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>
      <path d="M20 16v8M16 20h8" stroke="#fff4c8" stroke-width="2" stroke-linecap="round"/>`;
  }
  if (key.includes("prefetch") || key.includes("magnet")) {
    return `<path d="M12 10v11a8 8 0 0 0 16 0V10h-5v11a3 3 0 0 1-6 0V10h-5z" fill="currentColor" opacity="0.26" stroke="currentColor" stroke-width="2"/>`;
  }
  if (key.includes("evad") || key.includes("dodge") || key.includes("agility")) {
    return `<path d="M8 26c6-12 14-16 24-16-4 7-7 12-13 15l5 4-10 2-6-5z" fill="currentColor" opacity="0.26" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>`;
  }
  if (key.includes("freeze") || key.includes("frost")) {
    return `<path d="M20 7v26M8.5 13.5l23 13M31.5 13.5l-23 13" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>
      <circle cx="20" cy="20" r="3.5" fill="#fff4c8"/>`;
  }
  // Default Power / Model Evolution emblem
  return `<polygon points="20,6 33,20 20,34 7,20" fill="currentColor" opacity="0.2" stroke="currentColor" stroke-width="2"/>
    <path d="M20 12l2.5 5.5L28 20l-5.5 2.5L20 28l-2.5-5.5L12 20l5.5-2.5z" fill="#fff4c8"/>`;
}

export function renderWeaponIcon(weaponId, wClass = "BALLISTIC", size = 32) {
  const color = WEAPON_CLASS_COLORS[wClass] || "#6ecfc2";
  const body = WEAPON_SHAPES[weaponId] || WEAPON_SHAPES.railgun;
  return `<svg class="arc-ico" viewBox="0 0 40 40" width="${size}" height="${size}" style="color:${color}" aria-hidden="true">${body}</svg>`;
}

export function renderKeystoneIcon(ksId, size = 34) {
  const body = KEYSTONE_SHAPES[ksId] || KEYSTONE_SHAPES.ks_berserk;
  return `<svg class="arc-ico is-keystone-ico" viewBox="0 0 40 40" width="${size}" height="${size}" aria-hidden="true">${body}</svg>`;
}

export function renderItemIcon(itemId, tag = "", color = "#6ecfc2", size = 32) {
  const body = getItemShape(itemId, tag);
  return `<svg class="arc-ico" viewBox="0 0 40 40" width="${size}" height="${size}" style="color:${color}" aria-hidden="true">${body}</svg>`;
}

export const HERO_PORTRAITS = {
  balanced: "media/heroes/balanced.webp",
  investor: "media/heroes/investor.webp",
  onearmed: "media/heroes/onearmed.webp",
  demon: "media/heroes/demon.webp",
  gambler: "media/heroes/gambler.webp",
  speedster: "media/heroes/speedster.webp",
  juggernaut: "media/heroes/juggernaut.webp",
  loud: "media/heroes/loud.webp",
  engineer: "media/heroes/engineer.webp",
  prodigy: "media/heroes/prodigy.webp",
};
