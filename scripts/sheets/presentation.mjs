import { DISCIPLINE_AXES } from "./view-model.mjs";
import { PRIMARY, TEMPLATES, MODULE_ID } from "./sheet-model.mjs";

const localize = key => game.i18n.localize("Kaihou.Sheet." + key);
const render = (file, context) => foundry.applications.handlebars.renderTemplate(`${TEMPLATES}/${file}.hbs`, context);

function overview(root, markup) {
  // Move the original elements before Foundry restores focus. In particular, Naruto
  // has already bound its Action Point handler to the injected Hero Statistics.
  const slots = {
    hero: ".naruto-summary-stats-container",
    level: ".hd-level",
    defense: ".defenses > .defenses",
    classes: ".classes-body",
    health: ".attributes:not(.naruto-summary-stats) > .health-details",
    speed: ".speed-details",
    race: ".race.item",
    alignment: ".alignment",
    deity: '[name="system.details.deity"]',
  };
  const shell = document.createElement("div");
  shell.innerHTML = markup;
  for (const [slot, selector] of Object.entries(slots)) {
    const target = shell.querySelector(`[data-slot="${slot}"]`);
    const source = root.querySelector(selector);
    if (source && target) target.replaceWith(source);
  }
  // The live HP field is in the band. Keep temp, nonlethal and the optional
  // wounds/vigor variant, as well as the native max HP tooltip.
  shell.querySelector(".hp-current-input")?.closest(".info-box")?.remove();
  shell.querySelector(".hd-level .info-box.level")?.remove();
  if (!shell.querySelector(".kh-progress .info-box")) shell.querySelector(".kh-progress")?.remove();
  root.replaceChildren(shell.firstElementChild);
}

async function combat(root, context) {
  const { kaihou, attacks, editable } = context;
  if (kaihou.hasChakra) {
    root.querySelector(".attacks-body").insertAdjacentHTML("afterend", await render("combat-techniques", context));
  }
  if (editable && !attacks.some(section => section.items.length)) {
    const create = attacks.find(section => section.interface?.create && section.create?.type === "attack");
    if (create) {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.action = "createItem";
      button.dataset.create = create.path;
      button.textContent = "+ " + game.i18n.localize("PF1.Attack.one");
      root.querySelector(".attacks-body").append(button);
    }
  }
  root.insertAdjacentHTML("beforeend", await render("resistances", context));
  const notes = document.createElement("details");
  notes.dataset.sync = "combat-notes";
  const title = document.createElement("summary");
  title.textContent = localize("CombatNotes");
  notes.append(title);
  for (const item of context.items) {
    if (!item.isActive || !item.showIdentified || !item.system.contextNotes) continue;
    for (const note of Object.values(item.system.contextNotes)) {
      if (!/^(ac|cmd|sr|fort|ref|will|allSavingThrows|attack|damage|initiative)/i.test(note.target)) continue;
      const line = document.createElement("p");
      line.textContent = `${item.name} · ${note.text}`;
      notes.append(line);
    }
  }
  const link = document.createElement("a");
  Object.assign(link.dataset, { action: "tab", group: "primary", tab: "notes" });
  link.textContent = game.i18n.localize("PF1.Notes") + " ↗";
  notes.append(link);
  root.append(notes);
  const offense = root.querySelector(":scope > header");
  const defense = root.querySelector(":scope > .defenses");
  root.querySelectorAll(":scope > hr").forEach(hr => hr.remove());
  for (const [key, label, nodes] of [
    ["offense", localize("Offense"), [offense]],
    ["defense", game.i18n.localize("PF1.Defenses"), [defense, root.querySelector(".kh-resistances")]],
    ["active", localize("Active"), []],
  ]) {
    const fold = document.createElement("details");
    fold.dataset.sync = key;
    const heading = document.createElement("summary");
    heading.textContent = label;
    fold.append(heading, ...nodes.filter(Boolean));
    if (key === "active") fold.insertAdjacentHTML("beforeend", await render("effects", context));
    root.append(fold);
  }
  root.append(notes);
}

function features(root, markers, actor) {
  const sources = new Map();
  for (const [key, label] of [["q3School", "School"], ["q2OccupationItem", "Occupation"], ["q1Village", "Village"]]) {
    if (markers.has(key)) sources.set(markers.get(key).id, label);
  }
  for (const row of root.querySelectorAll(".item[data-item-id]")) {
    const item = actor.items.get(row.dataset.itemId);
    const flags = item?.flags?.[MODULE_ID];
    const origin = flags?.schoolGrant?.sourceSchoolItemId ?? flags?.occupationGrant?.sourceOccupationItemId;
    const source = sources.get(item?.id) ?? (flags?.schoolGrant ? "School" : flags?.occupationGrant ? "Occupation" :
      item?.system.subType === "racial" ? "Bloodline" : null);
    if (!source) continue;
    const label = document.createElement("small");
    label.textContent = (origin && actor.items.get(origin)?.name) || localize(source);
    row.querySelector(".item-name")?.prepend(label);
  }
}

export async function presentParts(parts, context) {
  if (parts.biography && context.edit) parts.biography.insertAdjacentHTML("afterbegin", await render("profile", context.kaihou.book));
  if (parts.summary) {
    overview(parts.summary, await render("overview", context));
    const target = parts.summary.querySelector(".kh-offense");
    const header = parts.combat?.querySelector(":scope > header");
    if (header) target.append(header.cloneNode(true));
  }
  if (parts.combat) await combat(parts.combat, context);
  if (parts.buffs) {
    const conditions = parts.buffs.querySelector(".conditions");
    const catalog = document.createElement("details");
    catalog.dataset.sync = "conditions";
    catalog.innerHTML = "<summary></summary>";
    catalog.firstChild.textContent = localize("Conditions");
    conditions.replaceWith(catalog);
    catalog.append(conditions);

  }
  if (parts.features) features(parts.features, context.kaihouMarkers, context.actor);
  if (parts.notes) {
    const link = document.createElement("a");
    Object.assign(link.dataset, { action: "tab", group: "primary", tab: "identity" });
    link.textContent = localize("Party") + " · " + localize("Private") + " ↗";
    parts.notes.prepend(link);
  }
}

export function prioritizeInventory(sections) {
  const order = ["equipment", "weapon", "consumable"];
  const priority = section => {
    const index = order.indexOf(section.create?.type);
    return index < 0 ? order.length : index;
  };
  sections.sort((a, b) => priority(a) - priority(b));
  const carried = item => item.system.equipped ? 2 : Number(!!item.system.carried);
  for (const section of sections) section.items.sort((a, b) => carried(b) - carried(a));
}

export function bindSkills(root, state) {
  const input = document.createElement("input");
  input.type = "text";
  input.dataset.khSearch = "skills";
  input.setAttribute("form", "");
  input.placeholder = localize("SearchSkills");
  input.value = state.skills;
  root.querySelector(".navigation").prepend(input);
  const rows = [...root.querySelectorAll("li.skill")];
  function search() {
    state.skills = input.value;
    const term = state.skills.trim().toLocaleLowerCase();
    for (const row of rows) row.hidden = !row.textContent.toLocaleLowerCase().includes(term);
  }
  input.addEventListener("input", search);
  search();
}

export function bindTraining(root, state) {
  const input = root.querySelector("[data-kh-search]");
  const select = root.querySelector("[data-training]");
  const filters = root.querySelectorAll("[data-discipline]");
  const lists = [...root.querySelectorAll(".kh-rank-list")].map(list => ({
    list, rows: [...list.querySelectorAll(".technique-row")].map(row => ({
      row, name: row.querySelector("h4").textContent.toLocaleLowerCase(),
    })),
  }));
  const controls = [...root.querySelectorAll("[data-filter]")];
  const all = lists.flatMap(list => list.rows);
  for (const control of controls) {
    const key = control.dataset.filter;
    if (key === "favorite") control.checked = !!state.favorite;
    else {
      for (const value of new Set(all.map(({row}) => row.dataset[key]).filter(Boolean))) {
        control.add(new Option(value, value));
      }
      control.value = state[key] ?? "";
      if (!control.value) control.selectedIndex = 0;
    }
    control.addEventListener("change", filter);
  }
  root.querySelector("[data-clear]").addEventListener("click", () => {
    input.value = "";
    state.discipline = select.value = "all";
    for (const el of controls) {
      if (el.type === "checkbox") el.checked = false;
      else el.selectedIndex = 0;
    }
    filter();
  });
  input.value = state.search;
  select.value = state.training;
  function filter() {
    state.search = input.value;
    state.training = select.value;
    const term = state.search.trim().toLocaleLowerCase();
    for (const el of controls) state[el.dataset.filter] = el.type === "checkbox" ? el.checked : el.value;
    let found = 0;
    for (const el of filters) el.classList.toggle("selected", el.dataset.discipline === state.discipline);
    for (const { list, rows } of lists) {
      let visible = false;
      for (const { row, name } of rows) {
        row.hidden = (state.discipline !== "all" && row.dataset.disc !== state.discipline) ||
          (state.training !== "all" && row.dataset.trainingState !== state.training) ||
          (state.favorite && row.dataset.favorite !== "true") ||
          (!!state.rank && row.dataset.rank !== state.rank) ||
          (!!state.activation && row.dataset.activation !== state.activation) || !name.includes(term);
        if (!row.hidden) { visible = true; found++; }
      }
      list.hidden = !visible;

    }
    root.querySelector("[data-count]").textContent = found + "/" + all.length;
    root.querySelector(".kh-no-match").hidden = found || !lists.length;
    const disc = DISCIPLINE_AXES.find(axis => axis.key === state.discipline);
    for (const link of root.querySelectorAll(".technique-create")) {
      link.dataset.disc = disc?.label.replace("ū", "u") ?? "";
    }
  }
  for (const el of filters) el.addEventListener("click", () => {
    state.discipline = el.dataset.discipline;
    filter();
  });
  input.addEventListener("input", filter);
  select.addEventListener("change", filter);
  filter();
}

export function updateNavigation(nav) {
  const menu = nav.querySelector("details");
  const active = menu.querySelector(".active");
  const selection = menu.querySelector("b");
  selection.textContent = active ? " · " + active.textContent : "";
  // Changing the active label must not push the More control out of reach.
  const extra = menu.querySelector("div");
  const tabs = [...nav.querySelectorAll(":scope > a")].filter(el => !PRIMARY.includes(el.dataset.tab));
  while (tabs.length && nav.scrollWidth > nav.clientWidth) extra.prepend(tabs.pop());
  menu.open = false;
}

// Measure the actual localized labels. Move, never clone, native actions so that
// drag/drop, context menus and selection still operate on the same elements.
export function fitNavigation(nav) {
  const menu = nav.querySelector("details");
  const extra = menu.querySelector("div");
  for (const tab of [...extra.children]) menu.before(tab);
  menu.hidden = true;
  const secondary = [...nav.querySelectorAll("a")].filter(el => !PRIMARY.includes(el.dataset.tab));
  if (nav.scrollWidth > nav.clientWidth) {
    menu.hidden = false;
    while (secondary.length && nav.scrollWidth > nav.clientWidth) extra.prepend(secondary.pop());
  }
  updateNavigation(nav);
}

export function fitShortcuts(root) {
  const strip = root.querySelector("ol");
  const menu = root.querySelector("details");
  const extra = menu.querySelector("ol");
  menu.hidden = true;
  const items = [...strip.children, ...extra.children];
  const size = 34;
  menu.hidden = items.length * size <= strip.clientWidth;
  const capacity = Math.max(1, Math.floor(strip.clientWidth / size));
  if (strip.children.length === Math.min(capacity, items.length)) return;
  strip.replaceChildren(...items.slice(0, capacity));
  extra.replaceChildren(...items.slice(capacity));
}

export function filterShortcuts(actions, hasChakra) {
  return hasChakra ? actions : actions.filter(action => action.type !== "naruto-d20.technique");
}

export function bindBook(root, actor, savePrivate, saveParty) {
  for (const field of root.querySelectorAll("textarea[data-note]")) {
    field.addEventListener("change", event => {
      event.stopPropagation();
      if (!actor.testUserPermission(game.user, "OBSERVER")) return;
      const save = field.dataset.note === "private" ? savePrivate : saveParty;
      const value = field.value;
      Promise.resolve(save(actor, value)).then(result => {
        // Private notes update the User and may leave this form mounted.
        if (result) field.defaultValue = value;
      }).catch(error => {
        console.error(MODULE_ID, error);
        ui.notifications.error(localize("NoteError"));
      });
    });
  }
}
