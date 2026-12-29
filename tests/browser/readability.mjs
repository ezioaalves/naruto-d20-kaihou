/* global getComputedStyle */
// Executed in the page via locator.evaluate. Composite from the text outwards.
export function audit(root) {
  const problems = [],
    review = new Set();
  const rgba = (value) => {
    const [r, g, b, a = 1] = value.match(/[\d.]+/g).map(Number);
    return [r, g, b, a];
  };
  function over([r, g, b, a], [x, y, z, t]) {
    const alpha = a + t * (1 - a);
    return alpha
      ? [r, g, b].map((v, i) => (v * a + [x, y, z][i] * t * (1 - a)) / alpha).concat(alpha)
      : [0, 0, 0, 0];
  }
  function light(c) {
    return c.slice(0, 3).reduce((sum, n, i) => {
      n /= 255;
      return (
        sum +
        [0.2126, 0.7152, 0.0722][i] * (n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4)
      );
    }, 0.05);
  }
  for (const el of root.querySelectorAll("*")) {
    const rect = el.getBoundingClientRect(),
      style = getComputedStyle(el);
    if (!rect.height || style.visibility === "hidden") continue;
    const name = el.getAttribute("name") || el.className || el.tagName;
    if (el.matches("img") && el.complete && !el.naturalWidth)
      problems.push(["image", el.getAttribute("src")]);
    if (el.matches(".window-title,.header-details input,.header-details .item-name")) {
      if (rect.width < 12 || el.scrollHeight > el.clientHeight + 2) problems.push(["layout", name]);
    }
    const icon = el.matches("i,button.icon");
    if (
      !icon &&
      !el.matches("input:not([type=checkbox],[type=radio]),select") &&
      !Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim())
    )
      continue;
    if (!rect.width) continue;
    let complex = false,
      ink = rgba(style.color),
      surface = [0, 0, 0, 0];
    for (let node = el; node; node = node.parentElement) {
      const s = getComputedStyle(node);
      if (s.backgroundImage !== "none" && surface[3] < 1) {
        complex = true;
        review.add(String(node.className));
      }
      const bg = rgba(s.backgroundColor);
      ink = over(ink, bg);
      surface = over(surface, bg);
      ink[3] *= Number(s.opacity);
      surface[3] *= Number(s.opacity);
    }
    if (surface[3] < 1) {
      review.add(String(name));
      continue;
    }
    const ratio = light(ink) / light(surface);
    const size = parseFloat(style.fontSize);
    const min = icon || size >= 24 || (size >= 18.667 && Number(style.fontWeight) >= 700) ? 3 : 4.5;
    if (Math.max(ratio, 1 / ratio) < min)
      problems.push([
        complex ? "estimate" : "contrast",
        String(name),
        +Math.max(ratio, 1 / ratio).toFixed(2),
        min,
      ]);
  }
  const title = root.querySelector(".window-title");
  if (title) {
    const box = title.getBoundingClientRect(),
      header = title.parentElement.getBoundingClientRect();
    if (box.height === 0 || box.top < header.top - 1 || box.bottom > header.bottom + 1)
      problems.push(["layout", "title bounds"]);
  }
  const fields = Array.from(
    root.querySelectorAll(".sheet-header .header-details input,.sheet-header .content-source"),
  ).filter((el) => el.getClientRects().length);
  for (const [i, field] of fields.entries()) {
    const a = field.getBoundingClientRect();
    if (field.matches("[name=name]") && (a.width < 80 || a.height < 15))
      problems.push(["layout", "collapsed name"]);
    for (const other of fields.slice(i + 1)) {
      const b = other.getBoundingClientRect();
      if (
        Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
        Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1
      )
        problems.push(["overlap", field.name, other.name]);
    }
  }
  return { problems, review: [...review] };
}
