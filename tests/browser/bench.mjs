/* global document, Handlebars, foundry, s, setup, draw, performance */
(async () => {
  // Presentation only. No document preparation, hook timings, dice, sockets or persistence.
  await setup({ width: 800, height: 840 });
  const ctx = await s._prepareContext({ parts: Object.keys(s.constructor.PARTS) });
  const main = "systems/pf1/templates/actors/character-sheet.hbs";
  const chakra = "modules/naruto-d20/templates/actor/chakra-tab.hbs";
  const hero = "modules/naruto-d20/templates/actor/summary-stats.hbs";
  Handlebars.registerHelper("nd20-eq", (a, b) => a === b);
  const render = foundry.applications.handlebars.renderTemplate;
  const stock = { ...ctx, quickActions: s.actor.getQuickActions() };
  const tabs = [
    { key: "all", label: "All", groups: s.groups },
    ...["Chakra Control", "Fuinjutsu", "Genjutsu", "Ninjutsu", "Taijutsu"].map((label) => ({
      key: label.toLowerCase().replace(" ", "-"),
      label,
      groups: s.groups.map((g) => ({ ...g, rows: g.rows.filter((r) => r.discipline === label) })),
    })),
  ];
  stock.techniques = { tabs, count: 100 };
  const root = s.window.content;
  const profiles = {};
  async function time(name, redraw) {
    const samples = [];
    for (let i = 0; i < 15; i++) {
      const start = performance.now();
      await redraw();
      root.offsetHeight;
      samples.push(performance.now() - start);
    }
    profiles[name] = samples.slice(3).sort((a, b) => a - b)[6];
  }
  s.element.classList.remove("kaihou-databook-form");
  for (const withNaruto of [false, true]) {
    await time(withNaruto ? "Naruto" : "PF1", async () => {
      const temp = document.createElement("div");
      temp.innerHTML = await render(main, stock);
      const frame = temp.firstElementChild;
      for (const id of ["summary", "combat", "skills", "buffs", ...(withNaruto ? ["chakra"] : [])]) {
        temp.innerHTML = await render(
          id === "chakra" ? chakra : s.constructor.PARTS[id].template,
          stock,
        );
        const el = temp.firstElementChild;
        if (id === "summary" && withNaruto)
          el.querySelector(".quick-actions").insertAdjacentHTML(
            "beforebegin",
            await render(hero, stock),
          );
        el.dataset.applicationPart = id;
        frame.querySelector("[data-application-part=" + id + "]").replaceWith(el);
      }
      root.replaceChildren(...frame.children);
    });
  }
  s.element.classList.add("kaihou-databook-form");
  await draw();
  await time("Kaihou", draw.bind(null, undefined));
  return profiles;
})();
