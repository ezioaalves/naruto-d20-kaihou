import { skillId } from "./skills.mjs";
import {
  FEAT_PACK_IDS,
  MODULE_ID,
  TECHNIQUE_PACK_IDS,
  buildEmbeddedGrantData,
  findCompendiumItemByName,
  queueActorWrite,
  normalizeItemName,
} from "./item-grants.mjs";

const OCCUPATION_FLAG = "occupation";
const OCCUPATION_GRANT_FLAG = "occupationGrant";

export function registerOccupationAutoApply() {
  Hooks.on("createItem", async (item, _options, userId) => {
    if (game.user?.id !== userId) return;

    const actor = item.actor ?? (item.parent?.documentName === "Actor" ? item.parent : null);
    if (!actor) return;

    const occupation = item.getFlag?.(MODULE_ID, OCCUPATION_FLAG);
    if (!occupation?.slug) return;

    await applyOccupationFromItem(actor, item, occupation);
  });
}

export function registerOccupationAutoRevert() {
  Hooks.on("deleteItem", async (item, _options, userId) => {
    if (game.user?.id !== userId) return;

    const actor = item.actor ?? (item.parent?.documentName === "Actor" ? item.parent : null);
    if (!actor) return;

    const grant = item.getFlag?.(MODULE_ID, OCCUPATION_GRANT_FLAG);
    if (!grant?.applied) return;

    await revertOccupationFromItem(actor, item, grant);
  });
}

export async function revertOccupationFromItem(actor, occupationItem, grant) {
  const linked = Array.from(actor.items ?? []).filter((item) => {
    const marker = item.getFlag?.(MODULE_ID, OCCUPATION_GRANT_FLAG);
    return marker?.sourceOccupationItemId === occupationItem.id && marker.grantKind;
  });
  await queueActorWrite(actor, () => dispatchOccupationPlan(actor,
    planOccupationApplication(actor, grant, -1)));
  if (!linked.length) return;
  const confirmed = await foundry.applications.api.DialogV2.confirm({
    window: { title: game.i18n.localize("Kaihou.RemoveGrants") },
    content: linked.map(item => foundry.utils.escapeHTML(item.name)).join("<br>"),
    defaultYes: false,
  });
  if (confirmed) {
    const ids = linked.filter(item => actor.items.has(item.id)).map(item => item.id);
    if (ids.length) await actor.deleteEmbeddedDocuments("Item", ids);
  }
}

export async function applyOccupationFromItem(actor, occupationItem, occupation) {
  if (occupationItem.getFlag?.(MODULE_ID, `${OCCUPATION_GRANT_FLAG}.applied`)) return;

  const selections = await resolveOccupationSelections(occupationItem, occupation);
  if (!selections) {
    ui.notifications?.warn(`${occupationItem.name}: occupation application was cancelled.`);
    return;
  }

  const selectedFeatDoc = selections.featName
    ? await findCompendiumItemByName(selections.featName, FEAT_PACK_IDS, "feat")
    : null;
  if (selections.featName && !selectedFeatDoc) {
    console.warn(`${MODULE_ID} | occupation feat missing from compendia: ${selections.featName}`);
    ui.notifications?.warn(`${occupationItem.name}: could not find feat in compendia: ${selections.featName}`);
  }
  const selectedTechniqueDoc = selections.techniqueName
    ? await findCompendiumItemByName(selections.techniqueName, TECHNIQUE_PACK_IDS)
    : null;
  if (selections.techniqueName && !selectedTechniqueDoc) {
    console.warn(`${MODULE_ID} | occupation technique missing from compendia: ${selections.techniqueName}`);
    ui.notifications?.warn(
      `${occupationItem.name}: could not find technique in compendia: ${selections.techniqueName}`,
    );
  }

  if (!actor.items.has(occupationItem.id)) return;
  const grants = [];
  for (const [kind, doc] of [["feat", selectedFeatDoc], ["technique", selectedTechniqueDoc]]) {
    if (!doc || actorHasNamedItem(actor, doc.name)) continue;
    grants.push(buildEmbeddedGrantData(doc, `flags.${MODULE_ID}.${OCCUPATION_GRANT_FLAG}`, {
      sourceOccupationSlug: occupation.slug,
      sourceOccupationItemId: occupationItem.id,
      grantKind: kind,
      grantName: doc.name,
    }));
  }
  if (grants.length) await actor.createEmbeddedDocuments("Item", grants);
  await occupationItem.update(buildOccupationItemUpdate(
    occupationItem, occupation, selections, selectedFeatDoc, selectedTechniqueDoc,
  ));
  await queueActorWrite(actor, () => dispatchOccupationPlan(actor,
    planOccupationApplication(actor, occupation)));

  const appliedCount =
    mergedClassSkillKeys(occupation, selections).length +
    grants.length +
    (occupation.wealthBonus ? 1 : 0) +
    (occupation.reputationBonus ? 1 : 0);
  ui.notifications?.info(`${occupationItem.name}: applied ${appliedCount} occupation grant(s).`);
}

export function planOccupationApplication(actor, occupation, sign = 1) {
  const updates = {};

  const wealthBonus = Number(occupation.wealthBonus ?? 0) || 0;
  if (wealthBonus) {
    const current = Number(foundry.utils.getProperty(actor, "flags.naruto-d20.wealth") ?? 0) || 0;
    updates["flags.naruto-d20.wealth"] = current + sign * wealthBonus;
  }

  const reputationBonus = Number(occupation.reputationBonus ?? 0) || 0;
  if (reputationBonus) {
    const current = Number(foundry.utils.getProperty(actor, "flags.naruto-d20.reputation") ?? 0) || 0;
    updates["flags.naruto-d20.reputation"] = current + sign * reputationBonus;
  }

  return { updates, creates: [], deletes: [] };
}

async function dispatchOccupationPlan(actor, plan) {
  if (Object.keys(plan.updates).length) {
    await actor.update(plan.updates);
  }
}

function buildOccupationItemUpdate(occupationItem, occupation, selections, selectedFeatDoc, selectedTechniqueDoc) {
  // Naruto cascades deletions by supplement UUID, including unrelated copies.
  // Our grants are identified by their specific parent item instead.
  return {
    "system.classSkills": mergedClassSkillKeys(occupation, selections),
    "system.links.supplements": [],
    [`flags.${MODULE_ID}.${OCCUPATION_GRANT_FLAG}`]: {
      applied: true,
      sourceOccupationSlug: occupation.slug,
      fixedClassSkillKeys: fixedClassSkillKeys(occupation),
      selectedClassSkillKeys: selections.classSkillKeys,
      selectedFeatName: selections.featName ?? null,
      selectedFeatUuid: selectedFeatDoc?.uuid ?? null,
      selectedTechniqueName: selections.techniqueName ?? null,
      selectedTechniqueUuid: selectedTechniqueDoc?.uuid ?? null,
      wealthBonus: occupation.wealthBonus ?? 0,
      reputationBonus: occupation.reputationBonus ?? 0,
      sourceOccupationItemId: occupationItem.id,
    },
  };
}

async function resolveOccupationSelections(occupationItem, occupation) {
  const classSkillOptions = occupation.classSkillOptions ?? [];
  const skillSelectCount = Number(occupation.skillSelectCount ?? 0) || 0;
  const featOptions = occupation.featOptions ?? [];
  const techniqueOptions = occupation.techniqueOptions ?? [];
  const needsSkillPicker = skillSelectCount > 0;
  const needsFeatPicker = featOptions.length > 1;
  const needsTechniquePicker = techniqueOptions.length > 1;

  if (!needsSkillPicker && !needsFeatPicker && !needsTechniquePicker) {
    return {
      classSkillKeys: [],
      featName: featOptions[0] ?? null,
      techniqueName: techniqueOptions[0] ?? null,
    };
  }

  return promptOccupationSelections(occupationItem, {
    classSkillOptions,
    skillSelectCount,
    featOptions,
    techniqueOptions,
  });
}

async function promptOccupationSelections(
  occupationItem,
  { classSkillOptions, skillSelectCount, featOptions, techniqueOptions },
) {
  const content = renderOccupationSelectionContent({
    classSkillOptions,
    skillSelectCount,
    featOptions,
    techniqueOptions,
  });

  const result = await foundry.applications.api.DialogV2.wait({
    window: { title: `${occupationItem.name}: Select Occupation Grants` },
    position: { width: 520 },
    content,
    buttons: [
      {
        action: "apply",
        label: "Apply",
        default: true,
        callback: (_event, _button, dialog) => {
          const root =
            dialog.element.querySelector(".kaihou-occupation-selector") ?? dialog.element;
          const selectedSkillKeys = [
            ...root.querySelectorAll("input[name='classSkill']:checked"),
          ].map((input) => input.value);
          const selectedFeat =
            root.querySelector("input[name='featOption']:checked")?.value ?? null;
          const selectedTechnique =
            root.querySelector("input[name='techniqueOption']:checked")?.value ?? null;
          return {
            classSkillKeys: selectedSkillKeys,
            featName: selectedFeat ?? featOptions[0] ?? null,
            techniqueName: selectedTechnique ?? techniqueOptions[0] ?? null,
          };
        },
      },
      {
        action: "cancel",
        label: "Cancel",
        callback: () => null,
      },
    ],
    render: (_event, dialog) => {
      // DialogV2 invokes render as render(event, dialog) — the second arg is the
      // DialogV2 instance, not an element. Use dialog.element for DOM work.
      wireOccupationDialogConstraints(dialog.element, {
        skillSelectCount,
        requireFeat: featOptions.length > 1,
        requireTechnique: techniqueOptions.length > 1,
      });
      centerOccupationDialog(dialog, 520);
    },
    rejectClose: false,
  });

  return result ?? null;
}

export function renderOccupationSelectionContent({ classSkillOptions, skillSelectCount, featOptions, techniqueOptions }) {
  const skillRows = classSkillOptions
    .map((option) => {
      const label = escapeHtml(option.label);
      const key = escapeHtml(option.key);
      return `<label class="kaihou-choice"><input type="checkbox" name="classSkill" value="${key}"> ${label}</label>`;
    })
    .join("");
  const featRows = featOptions
    .map((name, index) => {
      const checked = featOptions.length === 1 || index === 0 ? " checked" : "";
      const value = escapeHtml(name);
      return `<label class="kaihou-choice"><input type="radio" name="featOption" value="${value}"${checked}> ${value}</label>`;
    })
    .join("");
  const techniqueRows = techniqueOptions
    .map((name, index) => {
      const checked = techniqueOptions.length === 1 || index === 0 ? " checked" : "";
      const value = escapeHtml(name);
      return `<label class="kaihou-choice"><input type="radio" name="techniqueOption" value="${value}"${checked}> ${value}</label>`;
    })
    .join("");

  return `
    <form class="kaihou-occupation-selector">
      ${
        skillSelectCount
          ? `<section><h3>Class Skills</h3><p>Select exactly ${skillSelectCount}.</p><div class="kaihou-choice-grid">${skillRows}</div></section>`
          : ""
      }
      ${
        featOptions.length
          ? `<section><h3>Bonus Feat</h3><div class="kaihou-choice-grid">${featRows}</div></section>`
          : ""
      }
      ${
        techniqueOptions.length
          ? `<section><h3>Technique Link</h3><div class="kaihou-choice-grid">${techniqueRows}</div></section>`
          : ""
      }
    </form>
  `;
}

// DialogV2.wait() never sets an explicit left/top, so the positioned <dialog>
// renders at the top-left corner ("pinned") once our theme CSS clears the UA
// inset anchors (`dialog.application { inset: unset }`). Centre it through the
// ApplicationV2 position API — this keeps the app's position state in sync so
// the title-bar drag still works. Width/left can be set immediately; the height
// is only known after the content lays out at the new width, so centre the top
// edge on the next frame.
function centerOccupationDialog(dialog, width) {
  if (!dialog?.setPosition) return;

  dialog.setPosition({
    width,
    left: Math.max(0, Math.round((window.innerWidth - width) / 2)),
  });

  requestAnimationFrame(() => {
    const height = dialog.element?.getBoundingClientRect?.().height || 0;
    if (!height) return;
    dialog.setPosition({ top: Math.max(0, Math.round((window.innerHeight - height) / 2)) });
  });
}

function wireOccupationDialogConstraints(root, { skillSelectCount, requireFeat, requireTechnique }) {
  const skillBoxes = [...root.querySelectorAll("input[name='classSkill']")];
  const featRadios = [...root.querySelectorAll("input[name='featOption']")];
  const techniqueRadios = [...root.querySelectorAll("input[name='techniqueOption']")];

  // Apply button lives in the dialog's footer (V2: .application, data-action)
  const applyButton =
    root.closest(".application")?.querySelector("button[data-action='apply']") ??
    root.parentElement?.querySelector("button[data-action='apply']");

  const refresh = () => {
    const checked = skillBoxes.filter((cb) => cb.checked).length;
    const atLimit = skillSelectCount > 0 && checked >= skillSelectCount;
    for (const cb of skillBoxes) {
      cb.disabled = atLimit && !cb.checked;
      cb.parentElement?.classList.toggle("kaihou-choice-disabled", cb.disabled);
    }

    const skillsOk = skillSelectCount === 0 || checked === skillSelectCount;
    const featOk = !requireFeat || featRadios.some((r) => r.checked);
    const techniqueOk = !requireTechnique || techniqueRadios.some((r) => r.checked);
    if (applyButton) {
      applyButton.disabled = !(skillsOk && featOk && techniqueOk);
    }
  };

  for (const cb of skillBoxes) cb.addEventListener("change", refresh);
  for (const r of featRadios) r.addEventListener("change", refresh);
  for (const r of techniqueRadios) r.addEventListener("change", refresh);
  refresh();
}

function actorHasNamedItem(actor, name) {
  const grantKey = normalizeItemName(name);
  return Array.from(actor.items ?? []).some((item) => normalizeItemName(item.name) === grantKey);
}

function fixedClassSkillKeys(occupation) {
  return (occupation.fixedClassSkills ?? []).map((option) => option.key).filter(Boolean);
}

function mergedClassSkillKeys(occupation, selections) {
  return [...new Set([...fixedClassSkillKeys(occupation), ...(selections?.classSkillKeys ?? [])].map(skillId))];
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
