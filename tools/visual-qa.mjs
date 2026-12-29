/* global game, document */
import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { run } from "../tests/browser/world.mjs";
import { exerciseCopy } from "../tests/browser/disposable.mjs";

const url = "http://127.0.0.1:32145";
const errors = [];
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const expected = hash(readFileSync("styles/theme/zen.css"));
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  page.on("pageerror", (error) => errors.push(error.message));
  const css = page.waitForResponse(
    (r) => r.url().includes("/naruto-d20-kaihou/styles/theme/zen.css"),
    { timeout: 90000 },
  );
  await page.goto(url + "/join");
  await page.selectOption("#join-username", { label: "Gamemaster" });
  await page.click("button[name=join]");
  await page.waitForFunction(() => globalThis.game?.ready, null, { timeout: 120000 });
  // Chromium strips the UTF-8 BOM from decoded stylesheet responses.
  const response = await css;
  const raw = await (await page.request.get(response.url())).body();
  assert.equal(hash(raw), expected, "Unexpected served CSS");
  const decoded = (bytes) => hash(bytes.toString("utf8").replace(/^\uFEFF/, ""));
  assert.equal(decoded(await response.body()), decoded(raw), "Stale browser CSS");
  console.log("zen.css SHA-256", expected);
  assert.equal(
    await page.evaluate(
      () =>
        game.release.build === 371 &&
        game.world.id === "kaihou" &&
        document.body.classList.contains("naruto-zen"),
    ),
    true,
  );
  const types = await page.evaluate(() => [
    "changelog",
    ...game.documentTypes.Item.filter((t) => t !== "base"),
    ...game.documentTypes.Actor.filter((t) => t !== "base").map((t) => "actor-" + t),
  ]);
  const results = await run(page, "audit", types);
  if (process.argv.includes("--disposable")) await exerciseCopy(page);
  for (const [type, views] of Object.entries(results)) {
    if (views.error) errors.push(type + " " + views.error);
    for (const [tab, result] of Object.entries(views)) {
      for (const issue of result.problems || []) {
        if (issue[0] === "image") continue;
        if (issue[0] === "estimate") continue;
        errors.push([type, tab, ...issue].join(" "));
      }
    }
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
