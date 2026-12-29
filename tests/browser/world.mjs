/* global game, document, pf1, foundry, console */
import { audit } from "./readability.mjs";
import { mkdirSync, writeFileSync } from "node:fs";
export async function run(
  page,
  phase = "after",
  types = ["changelog", "class", "feat", "weapon", "consumable", "buff"],
) {
  const dir = "docs/qa/v227";
  mkdirSync(dir, { recursive: true });
  const results = {};
  for (const type of types) {
    try {
      const id = await page.evaluate(async (type) => {
        if (type === "changelog") {
          const app = document.querySelector(".application.changelog");
          if (app) return app.id;
          const C = pf1.applications.ChangeLog;
          const log = new C();
          await log.render({ force: true });
          return log.element.id;
        }
        const actor = type.startsWith("actor-");
        const key = type.replace(/^actor-/, "");
        const collection = actor ? game.actors : game.items;
        const embedded =
          key === "spellcasting" &&
          game.actors.contents.flatMap((a) => a.items.contents).find((i) => i.type === key);
        const doc =
          embedded ||
          (type === "consumable" &&
            collection.find((d) => d.type === key && /paper bomb/i.test(d.name))) ||
          collection.find((d) => d.type === key) ||
          new collection.documentClass({
            system: key === "spellcasting" ? { identifier: "qa", name: "QA" } : {},
            _id: foundry.utils.randomID(),
            name: "QA " + key,
            type: key,
          });
        const app = doc.sheet;
        await app.render({ force: true });
        return app.element.id;
      }, type);
      await page.mouse.move(2, 2);
      const root = page.locator('[id="' + id + '"]');
      await root.waitFor({ timeout: 2500 });
      await page.waitForTimeout(250);
      const tabs = await root
        .locator("nav:is(.sheet-navigation,.kh-nav) [data-tab]:visible")
        .evaluateAll((nodes) => nodes.map((n) => n.dataset.tab));
      results[type] = {};
      for (const tab of [null, ...tabs]) {
        if (tab)
          await root
            .locator('nav:is(.sheet-navigation,.kh-nav) [data-tab="' + tab + '"]:visible')
            .first()
            .click({ timeout: 1200 });
        const result = await root.evaluate(audit);
        results[type][tab || "open"] = result;
        if (!tab || (["class","feat","weapon","buff","consumable"].includes(type) && ["advanced", "details"].includes(tab)))
          await root.screenshot({
            path: dir + "/" + phase + "-" + type + (tab ? "-" + tab : "") + ".png",
            timeout: 6000,
          });
      }
      if (type !== "changelog")
        await root.locator("[data-action=close]").first().click({ timeout: 1200 });
    } catch (e) {
      results[type] ??= {};
      results[type].error = e.message.slice(0, 180);
    }
    console.log(type, results[type].error || Object.keys(results[type]));
    writeFileSync(dir + "/" + phase + ".json", JSON.stringify(results, null, 2));
  }
  return results;
}
