import { describe, expect, it, vi, afterEach } from "vitest";
import { skillId } from "../../scripts/grants/skills.mjs";
import { queueActorWrite } from "../../scripts/grants/item-grants.mjs";
import { applyOccupationFromItem, revertOccupationFromItem } from "../../scripts/grants/occupation-apply.mjs";

afterEach(() => vi.unstubAllGlobals());

describe("PF1 skill migration", () => {
  it.each([
    ["acr", "acrobatics"], ["kar", "knowledge.arcana"], ["lor", "lore"],
    ["crf.alchemy", "craft.alchemy"], ["gen", "gnj"], ["fuj", "fui"],
    ["taj", "tai"], ["cha", "ckc"], ["nin", "nin"], ["kn3", "knowledge.geography"],
  ])("converts %s once", (legacy, expected) => {
    expect(skillId(legacy)).toBe(expected);
    expect(skillId(expected)).toBe(expected);
  });
});

it("serializes competing counter changes and recovers after failed writes", async () => {
  const actor = { value: 0 };
  async function add() {
    const before = actor.value;
    await Promise.resolve();
    actor.value = before + 1;
  }
  const results = await Promise.allSettled([
    queueActorWrite(actor, add),
    queueActorWrite(actor, () => { throw new Error("write failed"); }),
    queueActorWrite(actor, add),
  ]);
  expect(results.map(r => r.status)).toEqual(["fulfilled", "rejected", "fulfilled"]);
  expect(actor.value).toBe(2);
});

it("applies canonical class skills without granting an independently owned feat twice", async () => {
  const parent = { id: "parent", name: "Scout", update: vi.fn() };
  const actor = { items: [{ name: "Alertness" }], createEmbeddedDocuments: vi.fn() };
  actor.items.has = id => id === parent.id;
  vi.stubGlobal("ui", { notifications: { info: vi.fn() } });
  const feat = { name: "Alertness", type: "feat", uuid: "Compendium.pf1.feats.Item.abc" };
  vi.stubGlobal("game", { packs: new Map([["pf1.feats", {
    getIndex: async () => [feat], getDocument: async () => feat,
  }]]) });
  await applyOccupationFromItem(actor, parent, {
    slug: "scout", fixedClassSkills: [{ key: "per" }, { key: "perception" }], featOptions: ["Alertness"],
  });
  expect(parent.update).toHaveBeenCalledWith(expect.objectContaining({
    "system.classSkills": ["perception"],
    "system.links.supplements": [],
  }));
  expect(actor.createEmbeddedDocuments).not.toHaveBeenCalled();
});

it.each([true, false])("removes only grants of the specified parent after consent = %s", async approved => {
  vi.stubGlobal("game", { i18n: { localize: key => key } });
  vi.stubGlobal("foundry", {
    applications: { api: { DialogV2: { confirm: async () => approved } } },
    utils: { escapeHTML: String },
  });
  const actor = { items: ["parent", "other", null].map((sourceOccupationItemId, i) => ({
    id: String(i), name: "Feat", getFlag: () => ({ sourceOccupationItemId, grantKind: "feat" }),
  })), deleteEmbeddedDocuments: vi.fn() };
  actor.items.has = id => actor.items.some(item => item.id === id);
  await revertOccupationFromItem(actor, { id: "parent" }, {});
  if (approved) expect(actor.deleteEmbeddedDocuments).toHaveBeenCalledWith("Item", ["0"]);
  else expect(actor.deleteEmbeddedDocuments).not.toHaveBeenCalled();
});
