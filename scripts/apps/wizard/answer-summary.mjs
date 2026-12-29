import { skillId } from "../../grants/skills.mjs";
/**
 * Biography-panel answer summary — pure (node-testable) projection of an
 * actor's 20 Questions answers: mechanical picks from wizard marker items /
 * flags, narratives from module flags (legacy bio-region parse as fallback).
 */

import { QUESTION_DEFINITIONS, ALL_SKILL_OPTIONS, questionForOrigin } from "./question-definitions.mjs";
import { getOutcomeByRoll } from "./heritage-table.mjs";
import { parse as parseBiography } from "./biography-renderer.mjs";
import { villageChoice } from "./village-choices.mjs";

const MODULE_ID = "naruto-d20-kaihou";

export function indexWizardItems(actor) {
  const markers = new Map();
  for (const item of actor.items ?? []) {
    const wizard = item.flags?.[MODULE_ID]?.wizard;
    if (!wizard) continue;
    for (const [key, value] of Object.entries(wizard)) {
      if (value === true && !markers.has(key)) markers.set(key, item);
    }
  }
  return markers;
}

function wizardFlag(actor, key) {
  return actor.flags?.[MODULE_ID]?.wizard?.[key] ?? null;
}

function skillLabel(key) {
  return ALL_SKILL_OPTIONS.find((s) => skillId(s.value) === skillId(key))?.label ?? key;
}

function affinityLabel(value) {
  const q4 = QUESTION_DEFINITIONS.find((q) => q.id === "q4");
  return q4?.options?.find((o) => o.value === value)?.label ?? value;
}

function mechanicalSummary(actor, qid, markers) {
  const name = key => markers.get(key)?.name ?? null;
  switch (qid) {
    case "q1": return name("q1Village");
    case "q2": return name("q2OccupationItem");
    case "q3": return name("q3School");
    case "q4": {
      const v = actor.flags?.["naruto-d20"]?.chakra?.nature?.primary;
      return v ? affinityLabel(v) : null;
    }
    case "q7": {
      const loyalist = name("q7Loyalist");
      if (loyalist) return loyalist;
      const outsider = name("q7Outsider");
      if (!outsider) return null;
      const skill = wizardFlag(actor, "q7OutsiderClassSkill");
      return skill ? `${outsider} (${skillLabel(skill)})` : outsider;
    }
    case "q8": return name("q8Adherent") ?? name("q8Sceptic");
    case "q9": return name("q9Level1Feat");
    case "q10": {
      const flaw = name("q10Flaw");
      const bonus = name("q10BonusFeat");
      if (flaw && bonus) return `${flaw} + ${bonus}`;
      return flaw ?? bonus;
    }
    case "q13": {
      const tech = name("q13Mentor");
      if (!tech) return null;
      const skill = wizardFlag(actor, "q13ClassSkill");
      return skill ? `${tech} (${skillLabel(skill)})` : tech;
    }
    case "q16": return name("q16RestrictedItem");
    case "q18": {
      const snapshot = wizardFlag(actor, "q18Heritage");
      if (typeof snapshot?.roll !== "number") return null;
      const outcome = getOutcomeByRoll(snapshot.roll);
      return outcome ? `Namesake: ${outcome.name}` : null;
    }
    default: return null;
  }
}

export function buildAnswerRows(actor, markers = indexWizardItems(actor)) {
  const flagNarratives = actor.flags?.[MODULE_ID]?.wizard?.narratives ?? {};
  const hasFlagAnswers = Object.values(flagNarratives).some(
    (v) => typeof v === "string" && v.trim()
  );
  const narratives = hasFlagAnswers
    ? flagNarratives
    : parseBiography(actor.system?.details?.biography?.value ?? "").narratives;

  const rows = [];
  const origin = villageChoice(markers.get("q1Village"))?.value;
  for (const question of QUESTION_DEFINITIONS) {
    const q = questionForOrigin(question, origin);
    const mechanical = q.pickType === "none" ? null : mechanicalSummary(actor, q.id, markers);
    const narrative = (narratives?.[q.id] ?? "").trim();
    if (!mechanical && !narrative) continue;
    rows.push({
      qid: q.id,
      label: q.sidebarLabel,
      question: q.questionText,
      mechanical,
      narrative,
    });
  }
  return rows;
}
