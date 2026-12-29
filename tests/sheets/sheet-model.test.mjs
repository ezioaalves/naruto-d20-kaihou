import { beforeEach, describe, expect, it, vi } from "vitest";
import { MODULE_ID, sheetModel, sheetTabs, catalogue, effectList } from "../../scripts/sheets/sheet-model.mjs";
import { filterShortcuts, prioritizeInventory } from "../../scripts/sheets/presentation.mjs";

function fixture(visibility = {}) {
  return {
    name: "Aki", img: "aki.webp",
    system: { details: { gender: "Female", age: 21 }, attributes: { hp: { value: 29, max: 35 } } },
    flags: {
      [MODULE_ID]: {
        alias: "Reed", rank: "Chūnin", info: "Courier", allegiance: "Watch", clan: "Private clan",
        publicNote: "Party secret", missions: { B: 5 }, bingoBookVisibility: visibility,
        wizard: { q1: "secret answer" },
      },
      "naruto-d20": { chakra: { nature: { primary: "Fire" } } },
    },
    getSkillInfo: vi.fn(() => ({ rank: 4, mod: 7 })),
  };
}
const markers = new Map([["q1Village", { name: "Tsurugakure" }], ["q3School", { name: "Hidden school" }]]);
const project = actor => sheetModel(actor, markers, { parts: ["limited"], limited: true, edit: true });

beforeEach(() => {
  globalThis.game = { user: { isGM: true, getFlag: vi.fn(() => "Private notes") }, i18n: { localize: k => k } };
});

describe("Bingo-book disclosure", () => {
  it("projects only the public profile and framed artwork, even in a GM preview", () => {
    const actor = fixture({ physical: "true", charts: 1 });
    const data = project(actor);
    expect(data).toEqual({ book: {
      name: "Aki", alias: "Reed", rank: "Chūnin", village: "Tsurugakure", crest: "crane",
      info: "Courier", portrait: expect.stringContaining("crane.png"),
    } });
    expect(data.book.portrait).not.toMatch(/data-edit|data-action/);
    expect(actor.getSkillInfo).not.toHaveBeenCalled();
    expect(globalThis.game.user.getFlag).not.toHaveBeenCalled();
  });

  it.each([["affiliations", "affiliations"], ["affinities", "emblems"], ["physical", "physical"],
    ["missions", "missions"], ["charts", "abilityRadar"]])("only reveals the GM-selected %s", (key, field) => {
    const { book } = project(fixture({ [key]: true }));
    expect(book[field]).toBeTruthy();
    for (const optional of ["affiliations", "emblems", "physical", "missions", "abilityRadar"]) {
      if (optional !== field) expect(book).not.toHaveProperty(optional);
    }
    expect(!!book.disciplineRadar).toBe(key === "charts");
    expect(JSON.stringify(book)).not.toMatch(/secret|notes|resources|wizard|reveals/i);
  });

  it("shows reveal controls exclusively for editing GMs", () => {
    const view = edit => sheetModel(fixture(), markers, { parts: ["identity"], edit }).book;
    expect(view(true).reveals).toHaveLength(5);
    expect(view(false).reveals).toBeUndefined();
    globalThis.game.user.isGM = false;
    expect(view(true).reveals).toBeUndefined();
    expect(view(false).partyNote).toBe("Party secret");
  });
});

describe("sheet presentation", () => {
  it("keeps third party tabs and requires both a profile and strict opt-in for Spells", () => {
    const actor = fixture();
    const tabs = ["feats", "spells", "inventory", "summary", "skills", "chakra", "combat", "extra"].map(id => ({ id }));
    const nav = () => sheetTabs(tabs, actor).map(t => t.id);
    expect(nav()).toEqual(["summary", "combat", "chakra", "skills", "inventory", "identity", "feats", "extra"]);
    actor.flags[MODULE_ID].showSpells = true;
    expect(nav()).toContain("spells");
    expect(sheetTabs([], actor).map(t => t.id)).not.toContain("spells");
    actor.flags["naruto-d20"].hasChakra = false;
    expect(nav()).not.toContain("chakra");
    expect(tabs).toHaveLength(8);
  });

  it("uses a single editable path for each resource and hides chakra shortcuts when disabled", () => {
    const actor = fixture();
    const header = () => sheetModel(actor, markers, { parts: ["band"] });
    expect(header().gauges.map(g => g.path)).toEqual([
      "system.attributes.hp.value", "flags.naruto-d20.chakra.pool.value", "flags.naruto-d20.chakra.reserve.value",
    ]);
    actor.flags["naruto-d20"].hasChakra = false;
    expect(header().gauges).toHaveLength(1);
    expect(header().emblems).toEqual([]);
    const shortcuts = [{ type: "attack" }, { type: "naruto-d20.technique" }, { type: "feat" }];
    expect(filterShortcuts(shortcuts, false)).toEqual([shortcuts[0], shortcuts[2]]);
  });

  it("renders 100 techniques once and only readies actions allowed by Naruto", () => {
    const rows = Array.from({ length: 100 }, (_, id) => ({
      id, discipline: id % 2 ? "Chakra Control" : "Fuinjutsu",
      hasActions: id !== 0, canUse: id % 3 !== 1, learning: { effectivelyLearned: false },
    }));
    const groups = [{ rank: 1, rows: rows.slice(0, 50) }, { rank: 2, rows: rows.slice(50) }];
    const result = catalogue({ tabs: [{ groups }, { groups }] }, { items: new Map() });
    expect(result.groups.map(g => g.rank)).toEqual([1, 2]);
    expect(result.groups.flatMap(g => g.rows)).toHaveLength(100);
    expect(result.ready).toHaveLength(66);
    expect(result.ready.every(a => a.hasActions && a.canUse)).toBe(true);
    expect(result.ready[0].disc).toBe("fui");
    expect(result.ready[1].disc).toBe("ckc");
  });

  it("shows tracked remaining durations and omits inactive buffs", () => {
    const buff = { name: "Fleet", type: "buff", isActive: true, labels: { duration: "1 minute" },
      system: { effect: { isTemporary: true, duration: { label: "3 rounds" } } } };
    const effects = effectList({ abstractItems: [buff, { ...buff, isActive: false }] }, { statuses: [], effects: [] });
    expect(effects.map(e => e.duration)).toEqual(["3 rounds"]);
  });

  it("keeps PF1 item order within each equipment state", () => {
    const items = [{ system: {} }, { system: { carried: true } }, { system: { equipped: true } }, { system: { carried: true } }];
    const inventory = [{ create: { type: "loot" }, items: [] }, { create: { type: "weapon" }, items: [...items] }];
    prioritizeInventory(inventory);
    expect(inventory[0].items).toEqual([items[2], items[1], items[3], items[0]]);
  });
});

it("shows starred training and usable rows in ascending order, ignoring stale ids", () => {
  const actor = fixture();
  actor.items = new Map();
  actor.flags[MODULE_ID].favoriteTechniques = ["b","deleted","a"];
  const groups = ["a","b","c"].map((id,i) => ({ rank:i+1, rows:[{ id, discipline:"Ninjutsu", hasActions:true, canUse:i>0 }] }));
  const result = catalogue({tabs:[{groups}]},actor);
  expect(result.favorites.map(row=>[row.id,row.canUse])).toEqual([["a",false],["b",true]]);
});
