const MODULE_BASE = "modules/naruto-d20-kaihou/assets/theme/icons/conditions/";

const CONDITION_ICON_MAP = {
  blind: `${MODULE_BASE}blind.webp`,
  cowering: `${MODULE_BASE}cowering.webp`,
  dazed: `${MODULE_BASE}dazed.webp`,
  dazzled: `${MODULE_BASE}dazzled.webp`,
  dead: `${MODULE_BASE}dead.webp`,
  deaf: `${MODULE_BASE}deaf.webp`,
  disabled: `${MODULE_BASE}disabled.webp`,
  fatigued: `${MODULE_BASE}fatigued.webp`,
  flatFooted: `${MODULE_BASE}flatFooted.webp`,
  frightened: `${MODULE_BASE}frightened.webp`,
  grappled: `${MODULE_BASE}grappled.webp`,
  helpless: `${MODULE_BASE}helpless.webp`,
  incorporeal: `${MODULE_BASE}incorporeal.webp`,
  invisible: `${MODULE_BASE}invisible.webp`,
  panicked: `${MODULE_BASE}panicked.webp`,
  petrified: `${MODULE_BASE}petrified.webp`,
  pinned: `${MODULE_BASE}pinned.webp`,
  shaken: `${MODULE_BASE}shaken.webp`,
  sickened: `${MODULE_BASE}sickened.webp`,
  sleep: `${MODULE_BASE}sleep.webp`,
  squeezing: `${MODULE_BASE}squeezing.webp`,
  stable: `${MODULE_BASE}stable.webp`,
  staggered: `${MODULE_BASE}staggered.webp`,
  burrow: `${MODULE_BASE}burrow.webp`,
  fly: `${MODULE_BASE}fly.webp`,
  hover: `${MODULE_BASE}hover.webp`,
  swim: `${MODULE_BASE}swim.webp`,
  climb: `${MODULE_BASE}climb.webp`,
  lowReserves: `${MODULE_BASE}lowReserves.webp`,
  chakraDepletion: `${MODULE_BASE}chakraDepletion.webp`,

  dying:       `${MODULE_BASE}dying_1.webp`,
  unconscious: `${MODULE_BASE}unconscious.webp`,
  exhausted:   `${MODULE_BASE}exhausted.webp`,
  stunned:     `${MODULE_BASE}dazed.webp`,
  nauseated:   `${MODULE_BASE}intoxicated.webp`,
  confused:    `${MODULE_BASE}disoriented.webp`,
  paralyzed:   `${MODULE_BASE}incapacitated.webp`,
  entangled:   `${MODULE_BASE}immobilized.webp`,
  prone:       `${MODULE_BASE}prone.webp`,
  bleed:       `${MODULE_BASE}bleeding.webp`,    // PF1e standard ID
  bleeding:    `${MODULE_BASE}bleeding.webp`,    // fallback variant
  burning:     `${MODULE_BASE}burning.webp`,
  silenced:    `${MODULE_BASE}silenced.webp`,
};

export function remapStatusEffectIcons(statusEffects) {
  return statusEffects.map((effect) => {
    const newIcon = CONDITION_ICON_MAP[effect.id];
    return newIcon ? { ...effect, img: newIcon } : effect;
  });
}

export function registerStatusEffects() {
  // "ready" fires after all init/setup hooks and PF1e's condition registry is
  // stable. Patching here guarantees we run after pf1.utils.init.getConditions()
  // has fully populated CONFIG.statusEffects.
  Hooks.once("ready", () => {
    // PF1 12 reads the texture directly from the registry for sheets and HUDs.
    for (const [id, texture] of Object.entries(CONDITION_ICON_MAP)) {
      const condition = globalThis.pf1?.registry?.conditions?.get(id);
      if (condition) condition.texture = texture;
    }
    CONFIG.statusEffects = remapStatusEffectIcons(CONFIG.statusEffects ?? []);
  });
}
