// tests/sheets/kaihou-character-sheet.test.mjs
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  getKaihouCharacterSheetClass,
  getKaihouNpcSheetClass,
  registerKaihouCharacterSheet,
} from "../../scripts/sheets/kaihou-character-sheet.mjs";

class CharacterBase {
  static PARTS = { main: { root: true }, summary: {} };
  _getTabsConfig() { return { tabs: [{ id: "summary" }, { id: "chakra" }] }; }
  async _prepareContext() { return { native: true }; }
}
class NpcBase {}

beforeEach(() => {
  globalThis.pf1 = {
    applications: {
      actor: {
        CharacterSheetPF: CharacterBase,
        NPCSheetPF: NpcBase,
      },
    },
  };
  globalThis.Actor = class Actor {};
  globalThis.foundry = {
    applications: { apps: { DocumentSheetConfig: { registerSheet: vi.fn() } } },
  };
  globalThis.game = {
    i18n: { localize: (key) => key },
    settings: { get: vi.fn(() => true) },
  };
});

describe("Kaihou actor sheet classes", () => {
  it("uses the PF1 character base for character actors", () => {
    const Sheet = getKaihouCharacterSheetClass();
    expect(Sheet.prototype).toBeInstanceOf(CharacterBase);
  });

  it("uses the PF1 NPC base for npc actors", () => {
    const Sheet = getKaihouNpcSheetClass();
    expect(Sheet.prototype).toBeInstanceOf(NpcBase);
  });



  it("inherits late Naruto parts and leaves native refresh behavior intact", () => {
    const Sheet = getKaihouCharacterSheetClass();
    CharacterBase.PARTS.chakra = { template: "chakra.hbs" };
    expect(Sheet.PARTS.chakra).toBe(CharacterBase.PARTS.chakra);
    expect(Sheet.PARTS.main.root).toBe(true);
    expect(Sheet.PARTS.identity.template).toContain("identity.hbs");
    expect(CharacterBase.PARTS.identity).toBeUndefined();
    expect(Object.hasOwn(Sheet.prototype, "render")).toBe(false);
    const sheet = new Sheet();
    expect(sheet._getTabsConfig("primary").tabs.map(t => t.id)).toEqual(["summary", "chakra", "identity"]);
    expect(sheet._getTabsConfig("skills").tabs).toHaveLength(2);
  });

  it("skips Databook work on unrelated partial renders", async () => {
    const sheet = new (getKaihouCharacterSheetClass())();
    expect(await sheet._prepareContext({ parts: ["inventory"] })).toEqual({ native: true });
  });

  it("preserves the limited sheet without exposing additional context", async () => {
    const sheet = new (getKaihouCharacterSheetClass())();
    sheet.limited = true;
    sheet.actor = { name: "Public", items: [], flags: {}, system: {} };
    const context = await sheet._prepareContext({});
    expect(context.kaihou.book.name).toBe("Public");
    expect(Object.keys(context)).toEqual(["limited", "editable", "kaihou"]);
    expect(sheet._getTabsConfig("primary").tabs).toHaveLength(0);
    expect(Object.keys(sheet._configureRenderParts({}))).toEqual(["limited"]);
  });

  it("registers the Kaihou sheet for characters and NPCs with the default setting", () => {
    registerKaihouCharacterSheet();

    const calls = globalThis.foundry.applications.apps.DocumentSheetConfig.registerSheet.mock.calls;
    expect(calls).toHaveLength(2);
    expect(calls[0][3]).toMatchObject({ types: ["character"], makeDefault: true });
    expect(calls[1][3]).toMatchObject({ types: ["npc"], makeDefault: true });
  });
});

it("prepares NPC damage and energy resistance without PF1's invalid actor reference", async () => {
  class Npc extends CharacterBase {
    async _prepareContext() { return { abstractItems: [] }; }
  }
  globalThis.pf1.applications.actor.NPCSheetPF = Npc;
  globalThis.pf1.utils = { internal: { parseResistances: (values,key) => [key + values[0]] } };
  const sheet = new (getKaihouNpcSheetClass())();
  sheet.actor = { items: [], effects: [], statuses: [], flags: {}, system: {
    traits: { dr: [5], eres: [10] },
    _getDefenseNotes({damageResistances}) {
      expect(damageResistances).toBe(false);
      return { immunities: [{ text: "sleep" }] };
    },
  } };
  const result = await sheet._prepareContext({parts:["combat"]});
  expect(result.kaihou.defenses).toEqual({
    dr:[{text:"dr5"}], eres:[{text:"eres10"}], immunities:[{text:"sleep"}],
  });
});
