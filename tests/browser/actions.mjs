/* global window, foundry, pf1, s, setup, requestAnimationFrame, MouseEvent */
(async () => {
  await setup({ width: 672, lang: "pt-BR" });
  // Invoke the installed PF1 static actions with isolated actor and item spies.
  window.Roll = class {};
  foundry.applications.api = { HandlebarsApplicationMixin: (x) => x };
  foundry.applications.sheets = { ActorSheet: class {} };
  const { ActorSheetPF } = await import("/pf1src/applications/actor/abstract/actor-sheet.mjs");
  const { BaseCharacterSheetPF } =
    await import("/pf1src/applications/actor/abstract/base-character-sheet.mjs");
  const actions = {
    ...ActorSheetPF.DEFAULT_OPTIONS.actions,
    ...BaseCharacterSheetPF.DEFAULT_OPTIONS.actions,
  };
  const counts = {};
  const record = (k) => (counts[k] = (counts[k] || 0) + 1);
  const handlers = {
    constructor: ActorSheetPF,
    _interactionBlock: () => false,
    isEdit: false,
    actor: {
      isOwner: true,
      rollSkill: (k) => record(k),
      rollSavingThrow: (k) => record(k),
      rollInitiative: () => record("init"),
      performRest: async () => record("rest"),
      system: { displayDefenseCard: () => record("defenses") },
      items: {
        get: (id) => ({ use: () => record("use." + id), sheet: { render: () => record("edit." + id) } }),
      },
    },
  };
  pf1.utils = { internal: { getSkipDialog: () => true } };
  pf1.applications.LevelUpForm = { increaseLevel: () => record("level") };
  for (const [selector, button = 0] of [
    [".kh-shortcuts li"],
    [".kh-shortcuts details li", 2],
    [".kh-ready-row button[data-action=useItem]"],
    [".level-up"],
    [".kh-shortcuts button"],
    ...Array.from(s.parts.band.querySelectorAll(".kh-rolls a"), (a) => [a]),
  ]) {
    const target = typeof selector === "string" ? s.element.querySelector(selector) : selector;
    const method = actions[target.dataset.action];
    await (method.handler ?? method).call(
      handlers,
      new MouseEvent("click", { button, shiftKey: true }),
      target,
    );
  }
  if (Object.keys(counts).length !== 11 || !Object.values(counts).every((n) => n === 1))
    throw Error(JSON.stringify(counts));
  const nav = s.element.querySelector(".kh-nav"),
    menu = nav.querySelector("details");
  const first = s.parts.band.querySelector("details");
  first.open = true;
  if (!first.querySelector("li").offsetWidth) throw Error("unreachable quick actions");
  for (const w of [1000, 672, 800, 672]) {
    s.element.style.width = w + "px";
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const ids = [...s.parts.band.querySelectorAll("li")].map((li) => li.dataset.itemId);
    if (ids.length !== 40 || ids.some((v, i) => v !== "q" + i)) throw Error("order");
  }
  if (!menu.hidden) {
    menu.open = true;
    const a = menu.querySelector("a");
    if (!a.offsetWidth) throw Error("menu");
    s.changeTab(a.dataset.tab, "primary");
    if (!menu.querySelector("b").textContent.includes(a.textContent)) throw Error("active tab");
  }
  await setup({ edit: true });
  if (s.element.querySelectorAll('[data-edit="img"]').length !== 1) throw Error("image");
  let edits = 0;
  s.parts.band.querySelector('[data-edit="img"]').addEventListener("click", () => edits++);
  s.parts.identity.querySelector("img.db-portrait__art").click();
  if (edits !== 1) throw Error("edit");
  await setup({
    role: "limited",
    reveals: { physical: true, affinities: true, affiliations: true, charts: true, missions: true },
  });
  if (
    s.element.querySelectorAll(".db-radar").length !== 2 ||
    s.element.querySelector("input,textarea,[data-action],.kh-band")
  )
    throw Error("reveals");
  return counts;
})();
