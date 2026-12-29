/* global window, document, Handlebars, game, s, draw, requestAnimationFrame, fetch, structuredClone */
(async () => {
  const kh = "naruto-d20-kaihou",
    base = "modules/" + kh + "/",
    pf = "systems/pf1/templates/actors/";
  const json = async (path) => await (await fetch(path)).json();
  const text = async (path) => await (await fetch(path)).text();
  const h = Handlebars;
  const tables = {};
  for (const lang of ["en", "pt-BR"])
    tables[lang] = [
      await json(base + "lang/" + lang + ".json"),
      await json("modules/naruto-d20/lang/" + lang + ".json"),
      await json("systems/pf1/lang/" + lang.replace("-", "_") + ".json"),
      await json("systems/pf1/lang/en.json"),
      await json("modules/naruto-d20/lang/en.json"),
    ];
  window.game = {
    user: { isGM: true, getFlag: () => "my secret" },
    i18n: {
      lang: "en",
      localize: (k) => {
        if (!k) return "";
        for (const t of tables[game.i18n.lang]) {
          const v = t[k] ?? k.split(".").reduce((o, k) => o?.[k], t);
          if (typeof v === "string") return v;
        }
        return k;
      },
    },
  };
  h.registerHelper({
    localize: game.i18n.localize,
    eq: (a, b) => a === b,
    not: (x) => !x,
    or: (...args) => args.slice(0, -1).some(Boolean),
    and: (...args) => args.slice(0, -1).every(Boolean),
    gte: (a, b) => a >= b,
    gt: (a, b) => a > b,
    concat: (...a) => a.slice(0, -1).join(""),
    checked: (v) => (v ? "checked" : ""),
    disabled: (v) => (v ? "disabled" : ""),
    numberFormat: (v) => (v > 0 ? "+" + v : String(v)),
    convertDistance: (v) => (v ?? 0) + " ft",
    actionRange: () => "10 ft",
    actionDamage: () => "1d4 + 2",
    lookup: (obj, key) => obj?.[key],
  });
  const cache = {};
  async function loadTemplates(paths) {
    for (const p of paths)
      if (!cache[p]) {
        const t = await text(p);
        h.registerPartial(p, t);
        cache[p] = h.compile(t);
      }
  }
  const renderTemplate = async (path, ctx) => {
    await loadTemplates([path]);
    return cache[path](ctx);
  };
  window.foundry = {
    applications: { handlebars: { renderTemplate, loadTemplates } },
    utils: { deepClone: (x) => structuredClone(x) },
  };
  const mix = (await import("/client/applications/api/handlebars-application.mjs")).default;
  const labels = {
    summary: "PF1.Summary",
    combat: "PF1.Combat",
    chakra: "NarutoD20.ChakraTab.Label",
    skills: "PF1.Skill.many",
    inventory: "PF1.Inventory.Label",
    attributes: "PF1.Attributes",
    feats: "PF1.Feature.many",
    buffs: "PF1.Buffs",
    biography: "PF1.Biography",
    notes: "PF1.Notes",
    spells: "PF1.Spells",
  };
  const hero = "modules/naruto-d20/templates/actor/summary-stats.hbs";
  const icons = base + "assets/theme/icons/";
  const img = icons + "sword.png";
  let stats = 0;
  // The Foundry Handlebars mixin handles parsing, part replacement, state and scroll.
  // Supply synthetic PF1 context and Naruto rows without loading or updating any Documents.
  class Base extends mix(
    class {
      _tearDown() {}
      _configureRenderOptions() {}
      _onRender() {}
      _preRender() {}
      _toggleDisabled() {}
      changeTab(tab, group) {
        for (const el of this.element.querySelectorAll(".tabs a[data-tab],.tab[data-tab]"))
          el.classList.toggle("active", el.dataset.tab === tab);
        this.tabGroups[group] = tab;
      }
    },
  ) {
    static PARTS = {
      main: {
        root: true,
        templates: [
          "systems/pf1/templates/internal/header-notifications.hbs",
          "systems/pf1/templates/internal/item-search.hbs",
          pf + "parts/actor-item-nav-filters.hbs",
          pf + "parts/actor-level.hbs",
          pf + "parts/actor-defenses_tables.hbs",
        ],
      },
      ...Object.fromEntries(
        ["summary", "combat", "buffs", "skills"].map((id) => [
          id,
          {
            template: pf + "character/character-" + (id === "skills" ? "skills-tab" : id) + ".hbs",
            templates:
              id === "skills"
                ? [pf + "character/character-skill-list.hbs", pf + "character/character-skill.hbs"]
                : [],
          },
        ]),
      ),
      chakra: { scrollable: ["", ".techniques-body"] },
    };
    _getTabsConfig() {
      return { tabs: Object.entries(labels).map(([id, label]) => ({ id, label })) };
    }
    async _prepareContext() {
      const a = this.actor;
      const primary = Object.fromEntries(
        this._getTabsConfig("primary").tabs.map((t) => [
          t.id,
          { ...t, cssClass: this.tabGroups.primary === t.id ? "active" : "" },
        ]),
      );
      const sample = { id: "strong", name: "Strong Ninja", system: { level: 4 }, img, labels: {} };
      const atk = {
        ...sample,
        id: "knife",
        name: "Kunai",
        hasAttack: true,
        attackSummary: "+7",
        hasRange: true,
        hasAction: true,
        ammo: { used: true, left: 5 },
        defaultAction: { hasDamage: true },
        labels: { attacks: "+7" },
      };
      const attack = {
        id: "weapon",
        label: "Attacks",
        items: this.count ? [atk] : [],
        create: { type: "attack", system: {} },
        path: "combat.attack",
        interface: { create: true },
      };
      const buff = {
        ...sample,
        id: "buff",
        name: "Fleet step",
        system: {},
        type: "buff",
        labels: { duration: "4 rounds" },
        document: {},
        isActive: true,
      };
      return {
        genericAttacks: { melee: { modifier: 7 }, ranged: { modifier: 9 } },
        actor: a,
        system: a.system,
        editable: this.isEditable,
        edit: this.edit,
        play: this.isEditable && !this.edit,
        isCharacter: a.type === "character",
        flags: a.flags,
        characterLevel: 11,
        tabs: { primary, skills: { adventure: { cssClass: "active" } } },
        skills: { sets: { adventure: { skills: [] } } },
        ac: {
          normal: { total: 18, label: "AC" },
          touch: { total: 14, label: "Touch" },
          flatFooted: { total: 14, label: "Flat-footed" },
        },
        saves: {
          fort: { total: 5, label: "Fortitude" },
          ref: { total: 9, label: "Reflex" },
          will: { total: 4, label: "Will" },
        },
        labels: { cr: "5" },
        hasHD: true,
        showXpBar: true,
        levelUp: true,
        classes: [
          {
            label: "Classes",
            path: "classes.class",
            items: this.count
              ? [sample, { ...sample, id: "fast", name: "Fast Ninja", system: { level: 2 } }]
              : [],
          },
        ],
        attacks: [attack],
        abstractItems: [buff],
        items: [],
        conditions: Array.from({ length: 34 }, (_, i) => ({
          id: "prone" + i,
          img: icons + "conditions/prone.webp",
          label: "Prone " + i,
          active: !i,
        })),
        buffs: [{ ...attack, label: "Buffs", items: [buff] }],
      };
    }
    async _preparePartContext(id, c, o) {
      const ctx = await super._preparePartContext(id, c, o);
      if (id === "summary") ctx.quickActions = this.actor.getQuickActions();
      if (id === "chakra") return { ...ctx, techniques: { tabs: [{ groups: this.groups }] } };
      return ctx;
    }
    async _renderHTML(c, o) {
      const parts = await super._renderHTML(c, o);
      if (parts.summary) {
        // Simulate Naruto binding the action before insertion. Detect dropped or doubled listeners.
        const holder = parts.summary.querySelector(".quick-actions");
        holder.insertAdjacentHTML("beforebegin", await renderTemplate(hero, c));
        holder.previousElementSibling
          .querySelector(".naruto-action-point-roll")
          ?.addEventListener("click", () => stats++);
      }
      return parts;
    }
  }
  window.pf1 = {
    applications: { actor: { CharacterSheetPF: Base, NPCSheetPF: Base } },
    registry: {
      conditions: new Map([["prone", { name: "Prone", texture: icons + "conditions/prone.webp" }]]),
    },
  };
  const sheet = await import("/" + base + "scripts/sheets/kaihou-character-sheet.mjs");
  window.stats = () => stats;
  window.setup = async ({
    width = 800,
    height = 840,
    lang = "en",
    zen = true,
    theme = "dark",
    role = "gm",
    edit = false,
    chakra = true,
    count = 100,
    type = "character",
    reveals = {},
    keepOpen = false,
  } = {}) => {
    if (window.s && !keepOpen) {
      s._tearDown();
      s.element.remove();
    }
    game.i18n.lang = lang;
    game.user.isGM = role === "gm";
    document.body.className = "theme-" + theme + (zen ? " naruto-zen" : "");
    const Sheet = type === "npc" ? sheet.getKaihouNpcSheetClass() : sheet.getKaihouCharacterSheetClass();
    window.s = new Sheet();
    s.tabGroups = { primary: "summary" };
    s.groups = Array.from({ length: Math.ceil(count / 10) }, (_, i) => ({
      rank: i + 1,
      rows: Array.from({ length: 10 }, (_, j) => ({
        id: "tech" + i + j,
        img: icons + "fire.png",
        name: "Winter reed " + i + j,
        discipline: ["Chakra Control", "Ninjutsu", "Fuinjutsu", "Genjutsu", "Taijutsu"][j % 5],
        chakraCost: i + 1,
        activation: "Std",
        learning: { effectivelyLearned: j % 3 !== 0, progress: 2, targetProgress: 5 },
        canUse: j % 3 !== 0,
        hasActions: true,
      })),
    }));
    const items = [{ name: "Tsurugakure", flags: { [kh]: { wizard: { q1Village: true } } } }];
    items.get = () => ({ system: { mastery: 2 } });
    s.count = count;
    s.limited = role === "limited";
    s.edit = edit;
    s.isEditable = role === "gm" || role === "owner";
    s.actor = {
      type,
      name: "Aki Shirogane",
      img: icons + "actors/traditional-japanese-woman.svg",
      flags: {
        [kh]: {
          alias: "Winter Reed",
          favoriteTechniques: ["tech01","tech00"],
          info: "A courier who remembers the old river crossings.",
          rank: "Chūnin",
          allegiance: "River Watch",
          missions: { D: 12, C: 8, B: 3, A: 1 },
          clan: "Shirogane",
          publicNote: "party secret",
          bingoBookVisibility: reveals,
          showSpells: true,
        },
        "naruto-d20": {
          chakra: {
            pool: { value: 25, max: 38 },
            reserve: { value: 9, max: 12 },
            nature: { primary: "Fire", secondary: ["Wind"] },
          },
          actionPoints: 3,
          eps: 3,
          reputation: 4,
          wealth: 8,
          hasChakra: chakra,
          learn: Object.fromEntries(
            ["ckc", "gnj", "tai", "nin", "fui"].map((k) => [k, { total: 7, miscBonus: 1 }]),
          ),
        },
      },
      items,
      statuses: new Set(["prone"]),
      effects: [],
      system: {
        _getDefenseNotes: () => ({ eres: [{ text: "Fire 5" }] }),
        details: {
          age: 21,
          gender: "Female",
          height: "165 cm",
          weight: "54 kg",
          xp: { value: 17000, max: 23000, pct: 65 },
        },
        attributes: {
          bab: { total: 5 },
          cmb: { total: 7 },
          sr: { total: 12 },
          cmd: { total: 20, flatFootedTotal: 17 },
          hp: { value: 34, max: 42, temp: 2 },
          hd: { total: 6 },
          ac: { normal: { total: 18 } },
          init: { total: 7 },
          savingThrows: { fort: { total: 5 }, ref: { total: 9 }, will: { total: 4 } },
        },
        movement: { land: { total: 30 } },
        abilities: Object.fromEntries(
          ["str", "dex", "con", "int", "wis", "cha"].map((k, i) => [
            k,
            { total: [10, 18, 14, 16, 14, 9][i] },
          ]),
        ),
      },
      getSkillInfo: (k) => ({ mod: 8, rank: k === "nin" ? 9 : 5 }),
      getQuickActions: () =>
        Array.from({ length: count ? 40 : 0 }, (_, i) => ({
          id: "q" + i,
          img: icons + ["sword", "fire", "helm", "bamboo", "ninja"][i % 5] + ".png",
          name: "Quick " + i,
          type: "attack",
          isCharged: true,
          uses: 2,
          max: 4,
        })),
    };
    const form = document.createElement("form");
    form.className =
      "application sheet actor pf1 " +
      type +
      " kaihou-databook-form themed theme-" +
      theme +
      (zen ? " naruto-zen-target" : "") +
      (s.limited ? " limited" : "");
    form.style.cssText = "left:0;top:0;opacity:1;width:" + width + "px;height:" + height + "px";
    form.innerHTML =
      '<header class="window-header">Kaihou</header><section class="window-content"></section>';
    document.body.append(form);
    s.element = form;
    s.window = { content: form.lastChild };
    window.draw = async (parts) => {
      const o = { parts };
      s._configureRenderOptions(o);
      const c = await s._prepareContext(o);
      await s._preRender(c, o);
      const rendered = await s._renderHTML(c, o);
      s._replaceHTML(rendered, s.window.content, o);
      s._onRender(c, o);
    };
    await draw();
    await document.fonts.ready;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  };
  window.inspect = (tab) => {
    s.changeTab(tab, "primary");
    const el = s.parts[tab],
      nav = s.element.querySelector("nav");
    const rect = (e) => [e.offsetWidth, e.scrollWidth, e.offsetHeight, e.scrollHeight];
    return [
      rect(el),
      rect(nav),
      s.parts.band.offsetHeight,
      ...(tab === "summary"
        ? [
            rect(el.querySelector(".classes-body")),
            s.element.querySelector(".kh-shortcuts ol").children.length,
            stats,
          ]
        : []),
    ];
  };
})();
