// scripts/sheets/databook-html.mjs
//
// Pure HTML-string builders for the databook sheet. No Foundry globals — the
// SVG/markup is produced from the view-model and injected by the sheet class.
// All caller-supplied text is escaped here.

import { axisPoints, valuePoints, pointsAttr } from "./radar.mjs";
import { portraitView } from "./portrait-frames.mjs";
import { villageCrest } from "./view-model.mjs";

export function esc(s) {
  const map = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return String(s ?? "").replace(/[&<>"']/g, (c) => map[c]);
}

const C = 100; // svg centre
const R = 70;  // svg max radius

function gridRings(count) {
  const outer = pointsAttr(axisPoints(count, C, C, R));
  const inner = pointsAttr(axisPoints(count, C, C, R / 2));
  return `<polygon class="db-radar__grid" points="${outer}"/><polygon class="db-radar__grid" points="${inner}"/>`;
}

function axisLabels(axes, iconBase) {
  const ends = axisPoints(axes.length, C, C, R + 14);
  const S = 22; // axis icon size
  return axes
    .map((a, i) => {
      const p = ends[i];
      const anchor = p.x < C - 1 ? "end" : p.x > C + 1 ? "start" : "middle";
      if (iconBase && a.icon) {
        // Place the slug text above the icon when in the upper half, below when lower.
        const textY = p.y < C ? Math.round(p.y - S / 2 - 4) : Math.round(p.y + S / 2 + 10);
        const slug = a.slug
          ? `<text class="db-radar__slug" x="${Math.round(p.x)}" y="${textY}" text-anchor="${anchor}">${esc(a.slug)}</text>`
          : "";
        return `<image class="db-radar__icon" href="${esc(iconBase)}/${esc(a.icon)}.svg" x="${Math.round(p.x - S / 2)}" y="${Math.round(p.y - S / 2)}" width="${S}" height="${S}"><title>${esc(a.label)}</title></image>${slug}`;
      }
      return `<text class="db-radar__axis" x="${Math.round(p.x)}" y="${Math.round(p.y)}" text-anchor="${anchor}">${esc(a.label)}</text>`;
    })
    .join("");
}

/** axes: [{label,value,icon?,slug?}]; opts: {max, variant, iconBase?}. With
 *  iconBase the discipline radar renders icon + slug text beside each axis. */
export function radarSvg(axes, { max, variant, iconBase } = {}) {
  const plot = pointsAttr(valuePoints(axes.map((a) => a.value), max, C, C, R));
  // Extra vertical space for slug labels above/below the icons.
  const viewBox = iconBase ? "-12 -12 224 224" : "-12 -8 224 218";
  return [
    `<svg class="db-radar" viewBox="${viewBox}" role="img" aria-label="${esc(variant)} radar">`,
    gridRings(axes.length),
    `<polygon class="db-radar__plot--${esc(variant)}" points="${plot}"/>`,
    axisLabels(axes, iconBase),
    `</svg>`,
  ].join("");
}

function backgroundImageStyle(src) {
  const cssUrl = src.replace(/["\\\n\r\f]/g, (char) => `\\${char.codePointAt(0).toString(16)} `);
  return `background-image: url(&quot;${esc(cssUrl)}&quot;)`;
}

export function renderPortrait(img, view = portraitView(), { editable = true, configureLabel = "", compact = false } = {}) {
  const src = String(img || "icons/svg/mystery-man.svg");
  const art = compact
    ? `<div class="db-portrait__compact-art" style="${backgroundImageStyle(src)}"></div>`
    : `<img loading="lazy" decoding="async" class="db-portrait__art" src="${esc(src)}" alt="" draggable="false"${editable ? ' data-edit="img" data-action="editImage"' : ""}>`;
  // Foundry waits for chat images before scrolling. Decorative backgrounds load independently.
  const frame = compact
    ? `<div class="db-portrait__compact-frame" style="${backgroundImageStyle(view.src)}"></div>`
    : `<img loading="lazy" decoding="async" class="db-portrait__frame" src="${esc(view.src)}" alt="" draggable="false">`;
  return [
    `<div class="db-portrait${compact ? " db-portrait--compact" : ""}" data-frame="${esc(view.frame)}" style="${esc(view.style)}"${configureLabel ? ` tabindex="0" title="${esc(configureLabel)}"` : ""}>`,
    `<div class="db-portrait__clip"><div class="db-portrait__opening">`,
    art,
    `</div></div>`,
    frame,
    `</div>`,
  ].join("");
}

export function renderIdentityDetails({ alias, village }) {
  const crest = villageCrest(village);
  const emblem = crest
    ? `<img class="db-badge__crest" src="modules/naruto-d20-kaihou/assets/theme/icons/villages/${crest}.svg" alt="">`
    : "";
  return [
    alias ? `<div class="db-band__alias">${esc(alias)}</div>` : "",
    village ? `<div class="db-band__badges"><span class="db-badge db-badge--village">${emblem}${esc(village)}</span></div>` : "",
  ].join("");
}
