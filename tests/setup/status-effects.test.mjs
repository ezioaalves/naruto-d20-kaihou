import { describe, it, expect, vi } from "vitest";
import { remapStatusEffectIcons, registerStatusEffects } from "../../scripts/setup/status-effects.mjs";

const BASE = "modules/naruto-d20-kaihou/assets/theme/icons/conditions/";

describe("remapStatusEffectIcons", () => {
  it("replaces icon for a known condition", () => {
    const effects = [{ id: "prone", img: "icons/conditions/prone.png", label: "Prone" }];
    const result = remapStatusEffectIcons(effects);
    expect(result[0].img).toBe(`${BASE}prone.webp`);
    expect(result[0].id).toBe("prone");
    expect(result[0].label).toBe("Prone");
  });

  it("leaves a deferred condition unchanged", () => {
    const effects = [{ id: "unknownCondition", img: "icons/conditions/unknownCondition.png", label: "Shaken" }];
    const result = remapStatusEffectIcons(effects);
    expect(result[0].img).toBe("icons/conditions/unknownCondition.png");
  });

  it("does not mutate the input objects", () => {
    const original = { id: "prone", img: "old.png" };
    remapStatusEffectIcons([original]);
    expect(original.img).toBe("old.png");
  });

  it("maps all 12 active conditions", () => {
    const ids = [
      "dying", "unconscious", "exhausted", "stunned", "nauseated",
      "confused", "paralyzed", "entangled", "prone",
      "bleeding", "burning", "silenced",
    ];
    const effects = ids.map((id) => ({ id, img: "old.png" }));
    const result = remapStatusEffectIcons(effects);
    for (const r of result) {
      expect(r.img).toContain("naruto-d20-kaihou");
      expect(r.img).toContain(".webp");
    }
  });

  it("returns a new array, not the original", () => {
    const effects = [{ id: "prone", img: "old.png" }];
    const result = remapStatusEffectIcons(effects);
    expect(result).not.toBe(effects);
  });
});

it("updates PF1's condition registry and Foundry HUD without changing mechanics", () => {
  const prone = { texture: "old", mechanics: { penalty: 2 } };
  const other = { texture: "original" };
  vi.stubGlobal("Hooks", { once: (event, callback) => { if (event === "ready") callback(); } });
  vi.stubGlobal("CONFIG", { statusEffects: [{ id: "prone", img: "old" }] });
  vi.stubGlobal("pf1", { registry: { conditions: new Map([["prone", prone], ["other", other]]) } });
  try {
    registerStatusEffects();
    expect(prone.texture).toBe(BASE + "prone.webp");
    expect(globalThis.CONFIG.statusEffects[0].img).toBe(prone.texture);
    expect(prone.mechanics).toEqual({ penalty: 2 });
    expect(other.texture).toBe("original");
  } finally {
    vi.unstubAllGlobals();
  }
});
