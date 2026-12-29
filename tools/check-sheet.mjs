// Optional local integration check. Use the installed v14 client and source maps.
// No server, user account, game data, network downloads or world writes.
import { readFileSync, existsSync } from "node:fs";
import { resolve, join } from "node:path";
import { createRequire } from "node:module";
import assert from "node:assert/strict";

const [foundry, pf1, naruto] = process.argv.slice(2);
if (!naruto) throw new Error("Usage: node tools/check-sheet.mjs FOUNDRY_ROOT PF1_ROOT NARUTO_ROOT");
const { chromium } = createRequire(import.meta.url)("playwright");
const kaihou = resolve(import.meta.dirname, "..");
const map = JSON.parse(readFileSync(join(pf1, "pf1.mjs.map"), "utf8"));
const files = {
  "modules/naruto-d20-kaihou/": kaihou,
  "modules/naruto-d20/": naruto,
  "systems/pf1/": pf1,
  "client/": join(foundry, "client"),
  "node_modules/": join(foundry, "node_modules"),
  "": join(foundry, "public"),
};
const styles = [
  "fonts/fontawesome/css/all.min.css",
  "css/foundry2.css",
  "systems/pf1/pf1.css",
  ...["summary-stats", "chakra-tab", "technique-list"].map(
    (name) => `modules/naruto-d20/styles/actor/${name}.css`,
  ),
  "modules/naruto-d20-kaihou/styles/theme/zen.css",
];
const html = `<!doctype html><html><head><meta charset="utf-8">
  <script type="importmap">{"imports":{"@dice/":"/pf1src/dice/"}}</script>
  ${styles.map((file) => `<link rel="stylesheet" href="/${file}">`).join("")}
  </head><body><script src="/node_modules/handlebars/dist/handlebars.js"></script></body></html>`;

async function serveFixture(route) {
  const url = new URL(route.request().url());
  if (url.origin !== "http://fixture") return route.abort();
  const name = url.pathname.slice(1);
  if (!name) return route.fulfill({ contentType: "text/html", body: html });
  if (name.startsWith("pf1src/")) {
    const index = map.sources.indexOf(name.replace("pf1src/", "../module/"));
    assert.ok(index >= 0, name);
    return route.fulfill({ contentType: "text/javascript", body: map.sourcesContent[index] });
  }
  const prefix = Object.keys(files).find((key) => name.startsWith(key));
  const path = join(files[prefix], name.slice(prefix.length));
  if (!existsSync(path)) return route.fulfill({ status: 404, body: "" });
  return route.fulfill({ path, ...(path.endsWith(".mjs") ? { contentType: "text/javascript" } : {}) });
}

const browser = await chromium.launch({ executablePath: process.env.KAIHOU_CHROMIUM || undefined });
try {
  const page = await browser.newPage({ viewport: { width: 1060, height: 950 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/*", serveFixture);
  await page.goto("http://fixture/");
  const run = (name) =>
    page.evaluate(readFileSync(join(kaihou, "tests/browser", name + ".mjs"), "utf8"));
  await run("fixture");
  if (process.env.KAIHOU_CSS_ZOOM) {
    const zoom = Number(process.env.KAIHOU_CSS_ZOOM);
    assert.ok([1, 1.25, 1.5].includes(zoom));
    await page.setViewportSize({ width: 1640, height: 1480 });
    await page.evaluate((scale) => { globalThis.document.documentElement.style.zoom = scale; }, zoom);
  }
  console.log(await run("item-contrast"));
  console.log("PF1 action calls", await run("actions"));
  console.log("Median warmed template redraws in ms", await run("bench"));
  const result = await run("matrix");
  console.log(result);
  assert.equal(result.total, 0, JSON.stringify(result.issues));
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
