/* global game */
import assert from "node:assert/strict";

// For a private test world only. Never update or delete the original.
export async function exerciseCopy(page) {
  const id = await page.evaluate(async () => {
    const source = game.items.find((i) => i.type === "feat");
    const copy = await source.clone({ name: "QA duplicate" }, { save: true });
    if (!copy.id || copy.id === source.id) throw Error("Expected a distinct saved document");
    return copy.id;
  });
  const open = async () => {
    const app = await page.evaluate(async (id) => {
      const sheet = game.items.get(id).sheet;
      await sheet.render({ force: true });
      return sheet.element.id;
    }, id);
    return page.locator('[id="' + app + '"]');
  };
  try {
    const sheet = await open();
    const name = sheet.locator(".sheet-header input[name=name]");
    await name.fill("QA revised feat", { timeout: 3000 });
    await name.press("Tab");
    await page.waitForFunction((id) => game.items.get(id).name === "QA revised feat", id, {
      timeout: 5000,
    });
    await sheet.locator("[data-action=close]").click();
    await sheet.waitFor({ state: "detached" });
    const again = await open();
    assert.equal(
      await again.locator(".sheet-header input[name=name]").inputValue(),
      "QA revised feat",
    );
    await again.locator("[data-action=close]").click();
  } finally {
    await page.evaluate((id) => game.items.get(id)?.delete(), id);
  }
  assert.equal(await page.evaluate((id) => game.items.has(id), id), false);
}
