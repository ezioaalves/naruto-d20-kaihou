import TwentyQuestionsWizard from "./apps/wizard/twenty-questions-wizard.mjs";
import { buildAnswerRows } from "./apps/wizard/answer-summary.mjs";
import { registerSchoolAutoApply } from "./grants/school-apply.mjs";
import {
  registerOccupationAutoApply,
  registerOccupationAutoRevert,
} from "./grants/occupation-apply.mjs";
import { registerQuestionFeatEffects } from "./grants/question-effects.mjs";
import { registerStatusEffects } from "./setup/status-effects.mjs";
import { registerKaihouCharacterSheet } from "./sheets/kaihou-character-sheet.mjs";
import {
  disconnectDirectoryPortraits,
  refreshActorDirectoryPortrait,
  renderActorDirectoryPortraits,
  renderChatSpeakerPortrait,
} from "./sheets/portrait-surfaces.mjs";
import { registerNotesRelay } from "./notes-relay.mjs";
import { registerDowntimeSettings, registerDowntimeKernel, registerDowntimeSocket } from "./downtime/kernel.mjs";

// Theme layer — registers its own Hooks.once("init", ...) so must be loaded
// at module-import time, before any Hooks.once events fire. Pure side-effect
// import (no exports consumed here).
import "./theme/main.mjs";

const MODULE_ID = "naruto-d20-kaihou";

// Explicitly registered so {{> "path"}} resolves — Foundry's module.json
// `preloadTemplates` is unreliable for partials referenced by name in
// HandlebarsApplicationMixin PARTS templates.
const WIZARD_PARTIALS = [
  "modules/naruto-d20-kaihou/templates/apps/tqw-v2/header.hbs",
  "modules/naruto-d20-kaihou/templates/apps/tqw-v2/progress.hbs",
  "modules/naruto-d20-kaihou/templates/apps/tqw-v2/content.hbs",
  "modules/naruto-d20-kaihou/templates/apps/tqw-v2/footer.hbs",
  "modules/naruto-d20-kaihou/templates/apps/tqw-v2/pick-none.hbs",
  "modules/naruto-d20-kaihou/templates/apps/tqw-v2/pick-radio.hbs",
  "modules/naruto-d20-kaihou/templates/apps/tqw-v2/pick-select.hbs",
  "modules/naruto-d20-kaihou/templates/apps/tqw-v2/pick-nested.hbs",
  "modules/naruto-d20-kaihou/templates/apps/tqw-v2/pick-dragdrop.hbs",
  "modules/naruto-d20-kaihou/templates/apps/tqw-v2/pick-dragdrop-coupled.hbs",
  "modules/naruto-d20-kaihou/templates/apps/tqw-v2/pick-rolltable.hbs",
];

let socketRegistered = false;
function connectSocket() {
  if (socketRegistered || !globalThis.socketlib) return;
  const socket = socketlib.registerModule(MODULE_ID);
  registerDowntimeSocket(socket);
  registerNotesRelay(socket);
  socketRegistered = true;
}

registerStatusEffects();
Hooks.on("renderActorDirectory", renderActorDirectoryPortraits);
Hooks.on("closeActorDirectory", disconnectDirectoryPortraits);
Hooks.on("updateActor", refreshActorDirectoryPortrait);
Hooks.on("renderChatMessageHTML", renderChatSpeakerPortrait);
Hooks.once("socketlib.ready", connectSocket);

Hooks.once("init", () => {
  if (!Handlebars.helpers.eq) Handlebars.registerHelper("eq", (a, b) => a === b);
  foundry.applications.handlebars.loadTemplates(WIZARD_PARTIALS).catch(error => {
    console.error(MODULE_ID, "Wizard template loading failed", error);
  });
  game.settings.register(MODULE_ID, "kaihouSheetDefault", {
    name: "Kaihou.Settings.SheetDefault.Name",
    hint: "Kaihou.Settings.SheetDefault.Hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
  });
  registerKaihouCharacterSheet();
  registerDowntimeSettings();
});

Hooks.once("ready", () => {
  console.log(`${MODULE_ID} | ready`);
  game[MODULE_ID] = game[MODULE_ID] || {};
  game[MODULE_ID].TwentyQuestionsWizard = TwentyQuestionsWizard;

  registerSchoolAutoApply();
  registerOccupationAutoApply();
  registerOccupationAutoRevert();
  registerQuestionFeatEffects();
  connectSocket();
  registerDowntimeKernel();
});

// Works on the stock and Databook sheets. The part is replaced on partial renders.
Hooks.on("renderActorSheetPF", async (app, _element, context, options) => {
  if (!options.parts.includes("biography") || !app.actor.isOwner || app.limited) return;
  if (!["character", "npc"].includes(app.actor.type)) return;
  const tab = app.parts.biography;
  const answers = await foundry.applications.handlebars.renderTemplate(
    `modules/${MODULE_ID}/templates/actor/answers.hbs`, { rows: buildAnswerRows(app.actor, context.kaihouMarkers) },
  );
  if (tab !== app.parts.biography || tab.querySelector(".kh-answers")) return;
  tab.classList.add("kh-biography");
  tab.insertAdjacentHTML("beforeend", answers);
  tab.querySelector(".tqw-sheet-button").addEventListener("click", () => {
    new TwentyQuestionsWizard(app.actor).render({ force: true });
  });
});
