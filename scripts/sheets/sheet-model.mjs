import { radarSvg, renderPortrait } from "./databook-html.mjs";
import { actorPortraitView } from "./portrait-frames.mjs";
import { BASIC_NATURES, DISCIPLINE_AXES, buildKaihouViewModel, villageCrest } from "./view-model.mjs";
import { getPrivateNote, getPublicNote } from "../notes-relay.mjs";

export const MODULE_ID = "naruto-d20-kaihou";
export const TEMPLATES = `modules/${MODULE_ID}/templates/actor`;
export const PRIMARY = ["summary", "combat", "chakra", "skills", "inventory", "identity"];
const ORDER = [...PRIMARY, "attributes", "feats", "buffs", "biography", "notes", "spells"];
const REVEALS = ["physical", "affiliations", "missions", "affinities", "charts"];

export function sheetTabs(tabs, actor) {
  const spells = actor?.flags?.[MODULE_ID]?.showSpells === true;
  const chakra = actor?.flags?.["naruto-d20"]?.hasChakra !== false;
  const byId = new Map(tabs.map(tab => [tab.id, tab]));
  if (!spells) byId.delete("spells");
  if (!chakra) byId.delete("chakra");
  byId.set("summary", { ...byId.get("summary"), label: "Kaihou.Sheet.Overview" });
  byId.set("identity", { id: "identity", label: "Kaihou.Sheet.Databook" });
  return [...new Set([...ORDER, ...byId.keys()])].map(id => byId.get(id)).filter(Boolean);
}

function emblems(natures) {
  const icons = natures.basic.filter(n => n.on).map(({ key, kanji }) => ({
    label: game.i18n.localize(`NarutoD20.ChakraNature.${key[0].toUpperCase() + key.slice(1)}`),
    src: `modules/${MODULE_ID}/assets/theme/icons/natures/${key}.${key === "lightning" ? "png" : "svg"}`,
    kanji,
  }));
  if (natures.advanced) icons.push(natures.advanced);
  return icons;
}

// The Limited template only receives this projection, never the actor or the full sheet context.
export function dossier(actor, markers, { limited, edit, hasChakra, model }) {
  const flags = actor.flags?.[MODULE_ID] ?? {};
  const visibility = flags.bingoBookVisibility ?? {};
  const show = key => !limited || visibility[key] === true;
  const village = markers.get("q1Village");
  const book = {
    name: actor.name, village: village?.name, crest: villageCrest(village?.name),
    alias: flags.alias, rank: flags.rank, info: flags.info,
    portrait: renderPortrait(actor.img, actorPortraitView(actor, village ?? null), {
      editable: false,
      configureLabel: !limited && game.user.isGM ? game.i18n.localize("Kaihou.Sheet.Portrait.ConfigureHint") : "",
    }),
  };
  if (show("physical")) {
    book.physical = Object.entries({ gender: "Gender", age: "Age", height: "Height", weight: "Weight.Label" })
      .map(([key, label]) => ({ key, label: "PF1." + label, value: actor.system.details?.[key] }));
  }
  if (show("affiliations")) {
    book.affiliations = {
      clan: flags.clan, allegiance: flags.allegiance, school: markers.get("q3School")?.name,
      occupation: markers.get("q2OccupationItem")?.name,
      bloodline: flags.bloodline, race: actor.race?.name,
    };
  }
  if (show("missions")) book.missions = model.identity.missions;
  if (hasChakra && show("affinities")) book.emblems = emblems(model.natures);
  if (model.radars && show("charts")) {
    book.abilityRadar = radarSvg(model.radars.abilities, { max: 20, variant: "ability" });
    book.disciplineRadar = radarSvg(model.radars.disciplines, {
      max: 10, variant: "discipline", iconBase: `modules/${MODULE_ID}/assets/theme/icons/disciplines`,
    });
  }
  if (!limited) {
    book.privateNote = getPrivateNote(actor);
    book.partyNote = getPublicNote(actor);
    if (edit && game.user.isGM) {
      book.reveals = REVEALS.map(key => ({ key, label: "Kaihou.Sheet.Reveal." + key, visible: visibility[key] === true }));
    }
  }
  return book;
}

export function sheetModel(actor, markers, { parts, edit, limited }) {
  const hasChakra = actor.flags?.["naruto-d20"]?.hasChakra !== false;
  const header = !limited && (parts.includes("band") || parts.includes("summary"));
  const model = buildKaihouViewModel(actor, {
    charts: limited ? actor.flags?.[MODULE_ID]?.bingoBookVisibility?.charts === true : parts.includes("identity"),
    resources: header,
  });
  const data = {};
  if (limited || parts.includes("identity") || parts.includes("biography")) data.book = dossier(actor, markers, { limited, edit, model, hasChakra });
  if (limited) return data;
  data.hasChakra = hasChakra;
  data.emblems = hasChakra ? emblems(model.natures) : [];
  if (header) {
    const village = markers.get("q1Village");
    const { hp, chakra, reserve } = model.resources;
    const gauges = [["hp", "Kaihou.Sheet.HP", "system.attributes.hp.value", hp]];
    if (hasChakra) gauges.push(
      ["chakra", "NarutoD20.ChakraTab.Label", "flags.naruto-d20.chakra.pool.value", chakra],
      ["reserve", "Kaihou.Sheet.Reserve", "flags.naruto-d20.chakra.reserve.value", reserve],
    );
    Object.assign(data, {
      ...model, village: village?.name, crest: villageCrest(village?.name),
      portrait: renderPortrait(actor.img, actorPortraitView(actor, village ?? null), {
        editable: edit, configureLabel: game.user.isGM ? game.i18n.localize("Kaihou.Sheet.Portrait.ConfigureHint") : "",
      }),
      gauges: gauges.map(([id, label, path, value]) => ({ id, label, path, ...value })),
      showSpells: actor.flags?.[MODULE_ID]?.showSpells === true,
    });
  }
  return data;
}

export function effectList(context, actor) {
  const effects = [];
  const timers = new Map();
  for (const effect of actor.effects) {
    if (!effect.active) continue;
    const duration = effect.isTemporary ? effect.duration.label : "";
    if (!effect.statuses.size && !effect.isTracker) effects.push({ effectId: effect.id, img: effect.img, name: effect.name, duration });
    if (duration) for (const id of effect.statuses) timers.set(id, duration);
  }
  for (const id of actor.statuses) {
    const condition = pf1.registry.conditions.get(id);
    if (condition) effects.push({ img: condition.texture, name: condition.name, duration: timers.get(id) });
  }
  for (const item of context.abstractItems) {
    if (item.type === "buff" && item.isActive) {
      const timer = item.system.effect;
      effects.push({ itemId: item.document?.id ?? item.id, name: item.name, img: item.img, duration: timer?.isTemporary ? timer.duration.label : item.labels.duration });
    }
  }
  return effects;
}

const DISCIPLINES = new Map(DISCIPLINE_AXES.map(axis => [axis.icon.replace("_", "-"), axis]));

export function catalogue(native, actor) {
  // Naruto already resolved learning, enforcement, activation and costs for every row.
  // Its other tabs duplicate these rows, so filter the All list in place instead.
  const groups = [...native.tabs[0].groups];
  const favorites = [];
  const ready = [];
  for (const { rank, rows } of groups) {
    for (const row of rows) {
      const key = row.discipline.toLowerCase().replace(/\s+/g, "-");
      const axis = DISCIPLINES.get(key);
      row.disc = axis?.key ?? "other";
      row.icon = axis?.icon;
      row.mastery = actor.items.get(row.id)?.system.mastery ?? 0;
      row.rank = rank;
      row.favorite = actor.flags?.[MODULE_ID]?.favoriteTechniques?.includes(row.id) ?? false;
      if (row.favorite) favorites.push(row);
      if (row.hasActions && row.canUse) ready.push(row);
    }
  }
  return { groups, favorites, ready, disciplines: DISCIPLINE_AXES, elements: BASIC_NATURES.map(({ key }) =>
    key[0].toUpperCase() + key.slice(1)) };
}
