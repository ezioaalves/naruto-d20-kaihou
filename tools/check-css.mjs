import { readFileSync } from "node:fs";
import { compile } from "sass";

// Compare the working files without rewriting them or consulting the Git index.
for (const [source, output] of [
  ["scss/kaihou.scss", "styles/theme/zen.css"],
  ["scss/apps/_twenty-questions-wizard.scss", "styles/apps/twenty-questions-wizard.css"],
  ["scss/apps/_downtime.scss", "styles/apps/downtime.css"],
]) {
  const { css } = compile(source, { style: "compressed", loadPaths: ["scss"] });
  if (readFileSync(output, "utf8").trimEnd() !== css.trimEnd()) {
    console.error(`${output} is stale. Run npm run build:css.`);
    process.exitCode = 1;
  }
}
