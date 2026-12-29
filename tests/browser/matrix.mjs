/* global document, s, setup, inspect, draw, stats, performance, Event, game */
(async () => {
  const issues = [],
    check = (test, detail) => {
      if (!test) issues.push([key, detail]);
    };
  let key,
    n = 0;
  const t = [];
  for (const [width, height] of [
    [672, 736],
    [800, 840],
    [1000, 910],
  ])
    for (const lang of ["en", "pt-BR"])
      for (const zen of [true, false])
        for (const theme of ["light", "dark"])
          for (const role of ["gm", "owner", "observer", "limited"]) {
            const edit = role === "gm",
              type = zen ? "npc" : "character",
              chakra = theme === "dark",
              count = lang === "pt-BR" && role === "owner" ? 0 : 100;
            key = [width, lang, zen, theme, role];
            await setup({ width, height, role, lang, theme, zen, type, edit, count, chakra });
            n++;
            const f = s.element;
            if (s.limited) {
              check(
                !f.querySelector("input,textarea,.kh-band,nav,.db-radar,[data-action]") &&
                  !f.innerText.includes("secret"),
                "privacy",
              );
              continue;
            }
            const nav = f.querySelector(".kh-nav"),
              band = s.parts.band;
            check(
              f.querySelectorAll('[data-edit="img"]').length === +edit,
              "single portrait editor",
            );
            check(band.offsetHeight <= 150, "header " + band.offsetHeight);
            check(
              nav.scrollWidth <= nav.clientWidth + 1,
              "nav " + nav.scrollWidth + " vs " + nav.clientWidth,
            );
            check(
              f.querySelectorAll('[name="system.attributes.hp.value"]').length === +s.isEditable,
              "HP",
            );
            check(!!s.parts.chakra === chakra, "chakra");
            check(
              f.querySelectorAll('[name="flags.naruto-d20.chakra.pool.value"]').length ===
                +chakra,
              "pool",
            );
            check(f.querySelectorAll(".kh-shortcuts li").length === (count ? 40 : 0), "quick");
            check(
              [...f.querySelectorAll(".kh-shortcuts li")].every(
                (e, i) => e.dataset.itemId === "q" + i,
              ),
              "order",
            );
            check(
              f.querySelectorAll(".technique-row").length === (chakra ? count : 0),
              "catalogue",
            );
            check(
              f.querySelectorAll(".kh-ready-row").length === (chakra && count ? 2 : 0),
              "learning",
            );
            check(f.querySelectorAll(".db-radar").length === 2, "radars");
            check(
              f.querySelectorAll('[name*="bingoBookVisibility"]').length === (edit ? 5 : 0),
              "visibility",
            );
            if (role === "observer")
              check(
                !f.querySelector(
                  '.kh-band [data-action],.shinobi-technique-use,.kh-ready [data-action="useItem"]',
                ),
                "observer",
              );
            for (const tab of [
              "summary",
              "buffs",
              "identity",
              "combat",
              "skills",
              ...(chakra ? ["chakra"] : []),
            ]) {
              const start = performance.now();
              inspect(tab);
              t.push(performance.now() - start);
              const e = s.parts[tab];
              if (tab === "buffs") e.querySelector("details").open = true;
              if (tab === "summary")
                check(e.querySelector(".classes-body").offsetHeight > 10, "classes");
              check(
                e.scrollWidth <= e.clientWidth + 1,
                "wide " + tab + " " + e.scrollWidth + "/" + e.clientWidth,
              );
              check(nav.scrollWidth <= nav.clientWidth + 1, "wide menu " + tab);
            }
          }
  await setup({ width: 672, height: 736, lang: "pt-BR" });
  const first = s.parts.chakra;
  inspect("chakra");
  first.querySelector("[data-discipline=nin]").click();
  const select = first.querySelector("[data-training]");
  select.value = "learned";
  select.dispatchEvent(new Event("change"));
  const search = first.querySelector("[data-kh-search]");
  search.focus();
  search.value = "reed";
  search.dispatchEvent(new Event("input"));
  first.querySelector("[data-sync=checks]").open = true;
  first.querySelector(".techniques-body").scrollTop = 40;
  await draw();
  check(
    s.parts.chakra.querySelectorAll(".technique-row:not([hidden])").length === 10,
    "combined filter",
  );
  check(s.parts.chakra.querySelector("[data-sync=checks]").open, "checks");
  check(s.parts.chakra.querySelector(".techniques-body").scrollTop === 40, "scroll");
  check(document.activeElement === s.parts.chakra.querySelector("[data-kh-search]"), "focus");
  check(s.parts.chakra.querySelectorAll(".shinobi-roll").length === 5, "learn");
  check(
    s.parts.chakra.querySelectorAll(".kh-fold input[name$=miscBonus]").length === 5,
    "learn bonuses",
  );
  s.element.querySelector(".naruto-action-point-roll").click();
  check(stats() === 1, "AP roll");
  await draw(["summary"]);
  s.element.querySelector(".naruto-action-point-roll").click();
  check(stats() === 2, "AP after redraw");
  const previous = s;
  await setup({ keepOpen: true, type: "npc", lang: "pt-BR" });
  check(
    s.parts.chakra.querySelectorAll(".technique-row:not([hidden])").length === 100,
    "new sheet",
  );
  check(
    previous.parts.chakra.querySelectorAll(".technique-row:not([hidden])").length === 10,
    "first sheet",
  );
  previous._tearDown();
  previous.element.remove();
  const writes = [];
  game.user.setFlag = (module, key, value) => writes.push(value);
  s.actor.testUserPermission = () => true;
  const note = s.parts.identity.querySelector('[data-note="private"]');
  const initial = note.value;
  for (const value of ["new note", initial]) {
    note.value = value;
    note.dispatchEvent(new Event("change", { bubbles: true }));
    await Promise.resolve();
    check(note.defaultValue === value, "saved note");
  }
  check(writes.length === 2 && writes[1] === initial, "restore note");
  return {
    n,
    issues: issues.slice(0, 22),
    total: issues.length,
    tabP95: t.sort((a, b) => a - b)[Math.floor(t.length * 0.95)],
  };
})();
