import { indexWizardItems } from "../apps/wizard/answer-summary.mjs";
import { findActorVillage } from "./portrait-frames.mjs";
import { editPortrait } from "./portrait-editor.mjs";
import { setPrivateNote, setPublicNote } from "../notes-relay.mjs";
import { MODULE_ID, TEMPLATES, catalogue, effectList, sheetModel, sheetTabs } from "./sheet-model.mjs";
import {
  bindBook, bindSkills, bindTraining, filterShortcuts, fitNavigation, fitShortcuts,
  presentParts, prioritizeInventory, updateNavigation,
} from "./presentation.mjs";

export { MODULE_ID };
const template = name => `${TEMPLATES}/${name}.hbs`;
const book = { template: template("identity"), templates: [template("emblems")], scrollable: [""] };

function withDatabook(Base) {
  return class KaihouActorSheet extends Base {
    static DEFAULT_OPTIONS = { classes: ["kaihou-databook-form"] };

    #filters = { search: "", discipline: "all", training: "all", skills: "" };
    #observer;
    #saving = false;

    async _renderFrame(options) {
      const frame = await super._renderFrame(options);
      const mode = frame.querySelector("button.toggle-mode");
      mode?.addEventListener("click", event => {
        if (event.target !== mode || !this.isEditable || this.limited) return;
        if (!mode.matches(".play, .edit")) return;
        mode.querySelector(
          mode.classList.contains("play") ? ".play-mode" : ".edit-mode"
        )?.click();
      });
      return frame;
    }
    #events;

    // Naruto extends the parent PARTS at setup, after sheet registration.
    static get PARTS() {
      const parts = super.PARTS;
      return {
        ...parts,
        main: {
          ...parts.main, template: template("kaihou-character-sheet"),
          templates: [...(parts.main.templates ?? []), ...["overview", "effects", "resistances", "combat-techniques"].map(template)],
        },
        summary: { ...parts.summary, scrollable: [""] },
        combat: { ...parts.combat, scrollable: ["", ".kh-ready"] },
        buffs: { ...parts.buffs, scrollable: [""] },
        identity: book,
        band: { template: template("header"), templates: [template("quick-actions"), template("emblems")] },
      };
    }

    _getTabsConfig(group) {
      const config = super._getTabsConfig(group);
      if (group !== "primary") return config;
      return { ...config, tabs: this.limited ? [] : sheetTabs(config.tabs, this.actor) };
    }

    _configureRenderParts(options) {
      if (this.limited) {
        options.parts = ["limited"];
        return { limited: { ...book } };
      }
      const parts = super._configureRenderParts(options);
      const tabs = this._getTabsConfig("primary").tabs;
      if (!tabs.some(tab => tab.id === "spells")) delete parts.spells;
      if (!tabs.some(tab => tab.id === "chakra")) delete parts.chakra;
      if (parts.chakra) parts.chakra.template = template("chakra");
      if (!tabs.some(tab => tab.id === this.tabGroups.primary)) this.tabGroups.primary = "summary";
      if (options.parts) {
        const ids = new Set(options.parts.filter(id => parts[id]));
        if (ids.has("summary")) { ids.add("band"); ids.add("combat"); }
        if (ids.has("chakra")) ids.add("combat");
        options.parts = [...ids];
      }
      return parts;
    }

    *_headerControlButtons() {
      for (const control of super._headerControlButtons()) {
        if (control.action === "toggleLimitedView" && !game.user.isGM) continue;
        if (this.limited && control.action !== "toggleLimitedView") continue;
        yield control;
      }
    }

    _focusTabByItem(item) {
      if (item.type === "spell" && !this._getTabsConfig("primary").tabs.some(tab => tab.id === "spells")) return;
      super._focusTabByItem(item);
    }

    async _prepareContext(options) {
      if (this.limited) {
        const markers = indexWizardItems(this.actor);
        return { limited: true, editable: false, kaihou: sheetModel(this.actor, markers, { limited: true, parts: ["limited"] }) };
      }
      const context = await super._prepareContext(options);
      const { parts } = options;
      if (!parts.some(id => ["band", "summary", "features", "identity", "biography", "combat", "buffs", "chakra"].includes(id))) {
        return context;
      }
      const markers = parts.some(id => ["band", "summary", "features", "identity", "biography"].includes(id))
        ? indexWizardItems(this.actor) : new Map();
      context.kaihouMarkers = markers;
      context.kaihou = sheetModel(this.actor, markers, { parts, edit: context.edit });
      if (parts.some(id => ["summary", "combat", "buffs"].includes(id))) {
        context.kaihou.effects = effectList(context, this.actor);
        // PF1 12.1 dereferences this.actor on the actor model for DR and energy resistance.
        const system = this.actor.system;
        const defenses = system._getDefenseNotes({ damageResistances: false });
        for (const key of ["dr", "eres"]) {
          const values = system.traits?.[key];
          if (values?.length) defenses[key] = pf1.utils.internal.parseResistances(values, key).map(text => ({ text }));
        }
        context.kaihou.defenses = defenses;
      }
      return context;
    }

    async _preparePartContext(id, context, options) {
      // PF1's default Limited part enriches the full biography. Never render it here.
      if (id === "limited") return context;
      const part = await super._preparePartContext(id, context, options);
      const data = context.kaihou;
      if (id === "inventory") prioritizeInventory(part.inventory);
      if (id === "summary") {
        data.shortcuts = filterShortcuts(part.quickActions, data.hasChakra);
        data.frequent = data.shortcuts.filter(a => ["attack", "weapon", "naruto-d20.technique"].includes(a.type)).slice(0, 6);
        // Leave Naruto's insertion point, without rendering the shortcuts twice.
        return { ...part, quickActions: [] };
      }
      if (id === "band") data.shortcuts ??= filterShortcuts(this.actor.getQuickActions(), data.hasChakra);
      if (id === "chakra") data.catalogue = catalogue(part.techniques, this.actor);
      return part;
    }

    async _renderHTML(context, options) {
      const parts = await super._renderHTML(context, options);
      if (this.limited) return parts;
      if (parts.combat && context.kaihou.hasChakra && !context.kaihou.catalogue) {
        const chakra = await super._preparePartContext("chakra", { ...context }, options);
        context.kaihou.catalogue = catalogue(chakra.techniques, this.actor);
      }
      await presentParts(parts, context);
      if (parts.skills) bindSkills(parts.skills, this.#filters);
      if (parts.chakra) bindTraining(parts.chakra, this.#filters);
      return parts;
    }

    _toggleDisabled(disabled) {
      super._toggleDisabled(disabled);
      if (!disabled || this.isEditable || this.limited) return;
      for (const field of this.window.content.querySelectorAll("textarea[data-note], [data-kh-search], [data-training], [data-filter], [data-clear]")) {
        field.disabled = false;
      }
    }

    _preSyncPartState(id, next, prior, state) {
      super._preSyncPartState(id, next, prior, state);
      if (id !== "biography" && id !== "identity" && id !== "skills" && id !== "chakra" && id !== "band") return;
      const field = prior.querySelector("textarea[data-note]:focus, [data-kh-search]:focus, [name^='flags.naruto-d20-kaihou.']:focus, [name^='system.details.']:focus, [name='name']:focus");
      if (!field) return;
      if (field.dataset.note) state.focus = `[data-note="${field.dataset.note}"]`;
      if (field.dataset.khSearch) state.focus = "[data-kh-search]";
      if (field.type !== "checkbox" && field.value !== field.defaultValue) {
        state.draft = { value: field.value, start: field.selectionStart, end: field.selectionEnd };
      }
    }

    async _syncPartState(id, next, prior, state) {
      await super._syncPartState(id, next, prior, state);
      if (!state.draft || !state.focus) return;
      const field = next.querySelector(state.focus);
      if (!field) return;
      const { value, start, end } = state.draft;
      field.value = value;
      if (start !== null) field.setSelectionRange(start, end);
      // A value restored programmatically doesn't emit change on blur.
      let saved = false;
      field.addEventListener("change", () => { saved = true; }, { once: true });
      field.addEventListener("blur", () => {
        if (!saved && !field.dataset.khSearch && field.isConnected && field.value !== field.defaultValue) {
          field.dispatchEvent(new Event("change", { bubbles: true }));
        }
      }, { once: true });
    }

    changeTab(tab, group, options) {
      super.changeTab(tab, group, options);
      if (group === "primary" && !this.limited) updateNavigation(this.window.content.querySelector(".kh-nav"));
    }

    _onRender(context, options) {
      super._onRender(context, options);
      this.#events?.abort();
      this.#observer?.disconnect();
      if (this.limited) return;
      const root = this.window.content;
      const nav = root.querySelector(".kh-nav");
      const shortcuts = root.querySelector(".kh-shortcuts");
      if (options.parts.includes("identity")) {
        bindBook(this.parts.identity, this.actor, setPrivateNote, setPublicNote);
        // Foundry serializes the first [data-edit] per path. Keep one image editor
        // in the header and open that same picker from the large portrait.
        if (context.edit) this.parts.identity.querySelector(".db-portrait__art").addEventListener("click", () => {
          this.parts.band.querySelector('[data-edit="img"]')?.click();
        });
      }
      this.#events = new AbortController();
      const { signal } = this.#events;
      if (game.user.isGM) {
        root.addEventListener("contextmenu", event => {
          if (!event.target.closest(".db-portrait")) return;
          event.preventDefault();
          editPortrait(this.actor, findActorVillage(this.actor)).catch(error => {
            console.error(MODULE_ID, error);
            ui.notifications.error(game.i18n.localize("Kaihou.Sheet.Portrait.SaveError"));
          });
        }, { signal });
      }
      root.addEventListener("click", async event => {
        const resource = event.target.closest("[data-resource]");
        if (resource && this.isEditable) {
          this.changeTab("chakra", "primary");
          const input = this.parts.chakra?.querySelector(`input[name="${resource.dataset.resource}"]`);
          input?.focus();
          input?.select();
          return;
        }
        const target = event.target.closest("[data-kh-action]");
        if (!target) return;
        const { khAction, id } = target.dataset;
        if (khAction === "effect") return this.actor.effects.get(id)?.sheet?.render(true);
        const item = this.actor.items.get(id);
        if (!item) return;
        if (khAction === "open") return item.sheet.render(true);
        if (!this.isEditable || item.type !== "naruto-d20.technique") return;
        if (khAction === "learn") return game.modules.get("naruto-d20").api.attemptLearnTechnique(item);
        if (khAction !== "star" || this.#saving) return;
        this.#saving = true;
        try {
          const ids = new Set((this.actor.getFlag(MODULE_ID, "favoriteTechniques") ?? [])
            .filter(key => this.actor.items.get(key)?.type === item.type));
          if (!ids.delete(id)) ids.add(id);
          await this.actor.setFlag(MODULE_ID, "favoriteTechniques", [...ids]);
        } catch (error) {
          ui.notifications.error(error.message);
        } finally { this.#saving = false; }
      }, { signal });
      root.addEventListener("click", event => {
        for (const menu of root.querySelectorAll(".kh-nav details[open], .kh-shortcuts details[open]")) {
          if (!menu.querySelector("summary").contains(event.target)) menu.open = false;
        }
      }, { signal });
      root.addEventListener("keydown", event => {
        if (event.target.matches("[data-kh-action=star]") && ["Enter", " "].includes(event.key)) { event.preventDefault(); event.target.click(); }
        if (event.key === "Enter" && event.target.matches(".kh-gauge span[tabindex]")) {
          event.preventDefault();
          event.target.click();
        }
      }, { signal });
      this.#observer = new ResizeObserver(() => {
        fitNavigation(nav);
        fitShortcuts(shortcuts);
      });
      this.#observer.observe(root);
    }

    _tearDown(options) {
      this.#observer?.disconnect();
      this.#events?.abort();
      super._tearDown(options);
    }
  };
}

export function getKaihouCharacterSheetClass() {
  return withDatabook(pf1.applications.actor.CharacterSheetPF);
}

export function getKaihouNpcSheetClass() {
  return withDatabook(pf1.applications.actor.NPCSheetPF);
}

export function registerKaihouCharacterSheet() {
  const { DocumentSheetConfig } = foundry.applications.apps;
  for (const [type, Sheet] of [["character", getKaihouCharacterSheetClass()], ["npc", getKaihouNpcSheetClass()]]) {
    DocumentSheetConfig.registerSheet(Actor, MODULE_ID, Sheet, {
      types: [type],
      label: "Kaihou.Sheet.Label",
      makeDefault: game.settings.get(MODULE_ID, "kaihouSheetDefault"),
    });
  }
}
