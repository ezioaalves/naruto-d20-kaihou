// tests/sheets/databook-html.test.mjs
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it, expect } from "vitest";
import { radarSvg, renderIdentityDetails, renderPortrait } from "../../scripts/sheets/databook-html.mjs";
import { buildKaihouViewModel } from "../../scripts/sheets/view-model.mjs";
import { portraitView, PORTRAIT_FRAME_CHOICES } from "../../scripts/sheets/portrait-frames.mjs";

const vm = buildKaihouViewModel({
  system: {
    abilities: { str: { total: 16 }, dex: { total: 14 }, con: { total: 15 }, int: { total: 13 }, wis: { total: 12 }, cha: { total: 17 } },
    skills: { nin: { rank: 8 }, fui: { rank: 5 }, ckc: { rank: 9 }, tai: { rank: 6 }, gnj: { rank: 7 } },
    attributes: { hp: { value: 42, max: 50 }, ac: { normal: { total: 18 } }, hd: { total: 5 } },
  },
  flags: {
    "naruto-d20": { chakra: { pool: { value: 30, max: 40 }, nature: { primary: "Fire", secondary: ["Lightning"] } } },
    "naruto-d20-kaihou": { alias: "Crimson Mirage", rank: "Chūnin", missions: { C: 24, B: 11, A: 5, S: 1 }, advancedNature: { kanji: "木", label: "Mokuton" } },
  },
});

describe("radarSvg", () => {
  it("renders one polygon plot + N axis labels with the variant class", () => {
    const svg = radarSvg(vm.radars.abilities, { max: 20, variant: "ability" });
    expect(svg).toContain("db-radar__plot--ability");
    expect(svg).toContain(">STR<");
    expect((svg.match(/db-radar__axis/g) || []).length).toBe(6);
    expect(svg).not.toContain("NaN");
  });

  it("renders discipline axis icons (with label tooltip) when iconBase is given", () => {
    const svg = radarSvg(vm.radars.disciplines, { max: 10, variant: "discipline", iconBase: "modules/x/disc" });
    expect(svg).toContain("db-radar__plot--discipline");
    expect((svg.match(/<image/g) || []).length).toBe(5);
    expect(svg).toContain("disc/ninjutsu.svg");
    expect(svg).toContain("<title>Ninjutsu</title>");
    expect(svg).not.toContain("db-radar__axis"); // icons replace text labels
  });

  it("renders slug text labels beside discipline icons; gnj precedes tai in axis order", () => {
    const svg = radarSvg(vm.radars.disciplines, { max: 10, variant: "discipline", iconBase: "modules/x/disc" });
    expect(svg).toContain("db-radar__slug");
    expect(svg).toContain(">Nin<");
    expect(svg).toContain(">Gen<");
    expect(svg).toContain(">Tai<");
    const gnj = svg.indexOf("disc/genjutsu.svg");
    const tai = svg.indexOf("disc/taijutsu.svg");
    expect(gnj).toBeLessThan(tai); // gnj rendered before tai after the swap
    // Expanded viewBox to accommodate slug labels.
    expect(svg).toContain('viewBox="-12 -12 224 224"');
  });
});

describe("Databook portrait and identity", () => {
  it("escapes aliases and resolves village crests", () => {
    const html = renderIdentityDetails({ alias: "<b>Jonin</b>", village: "Kanigakure" });
    expect(html).toContain("&lt;b&gt;Jonin&lt;/b&gt;");
    expect(html).toContain("villages/crab.svg");
  });

  it("renders compact chat portraits without images that can block Foundry's scroll", () => {
    const html = renderPortrait("portrait.png", portraitView({}, { name: "Kanigakure" }), { compact: true });

    expect(html).not.toContain("<img");
    expect(html).toContain('class="db-portrait__compact-art" style="background-image: url(&quot;portrait.png&quot;)"');
    expect(html).toContain('class="db-portrait__compact-frame" style="background-image: url(&quot;modules/naruto-d20-kaihou/assets/portrait_frames/crab.png&quot;)"');
  });

  it("resolves saved origins and GM overrides to bundled frames", () => {
    for (const { value } of PORTRAIT_FRAME_CHOICES) {
      const { src } = portraitView({ frame: value });
      expect(readFileSync(resolve(src.replace("modules/naruto-d20-kaihou/", ""))).length).toBeGreaterThan(0);
    }
    expect(portraitView({}, { name: "Kamakirigakure" }).frame).toBe("mantis");
    expect(portraitView({}, { name: "Nukenin" }).src).toContain("ronin.png");
    const override = portraitView({ frame: "kirin", zoom: 9, x: -2, y: 65 }, { name: "Nukenin" });
    expect(override.src).toContain("kirin.png");
    expect(override.style).toContain("--db-portrait-x:0%;--db-portrait-y:65%;--db-portrait-zoom:4");
    expect(portraitView({ frame: "constructor" }).frame).toBe("common");
  });

});

describe("PF1 ApplicationV2 parts", () => {
  const read = file => readFileSync(resolve(import.meta.dirname, "../../templates/actor", file), "utf8");
  const root = read("kaihou-character-sheet.hbs");
  const identity = read("identity.hbs");

  it("leaves all tabs including Naruto and NPC actions to PF1", () => {
    expect(root).toContain("{{#each tabs.primary}}");
    expect(root).toContain('data-action="tab"');
    expect(root).toContain('data-application-part="band"');
    expect(root).toContain("{{#if (eq id 'feats')}}features{{else}}{{id}}{{/if}}");
    expect(root).not.toContain("actors/parts/");
    expect(root).not.toContain("<input");
    expect(read("header.hbs")).toContain("{{#each kaihou.gauges}}");
    expect(read("chakra.hbs")).toMatch(/chakra\.(pool|reserve)\.value/);
  });

  it("keeps notes out of form data and limits physical and identity fields to Edit mode", () => {
    for (const key of ["alias", "rank", "clan", "info", "missions"]) {
      expect(key === "missions" ? identity : read("profile.hbs")).toContain("flags.naruto-d20-kaihou." + key);
    }
    expect(identity).toContain('name="system.details.{{key}}"');
    expect(identity).toContain("{{#if @root.edit}}");
    expect(identity).toContain('data-note="private"');
    expect(identity).toContain('data-note="party"');
  });

  it("uses escaped wizard answers and never duplicates the Biography editor", () => {
    const answers = read("answers.hbs");
    expect(answers).toContain("{{narrative}}");
    expect(answers).not.toContain("{{{");
    expect(answers).not.toContain("system.details.biography");
    expect(answers.match(/tqw-sheet-button/g)).toHaveLength(1);
  });
});
