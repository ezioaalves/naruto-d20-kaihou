import legacy from "./legacy-skills.json" with { type: "json" };

/** Normalize stored occupation and wizard IDs without rewriting saved answers. */
export function skillId(id) {
  if (!id) return id;
  const [base, ...suffix] = id.split(".");
  return [Object.hasOwn(legacy, base) ? legacy[base] : base, ...suffix].join(".");
}
