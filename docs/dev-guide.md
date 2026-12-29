# naruto-d20-kaihou Developer Guide

## Module Anatomy

```
naruto-d20-kaihou/
├── module.json           — Foundry manifest; declares dep on naruto-d20 ≥ 3.2.3
├── scripts/
│   ├── kaihou.mjs        — Single entry point registered in module.json
│   ├── apps/wizard/      — 20 Questions wizard (ApplicationV2)
│   │   ├── twenty-questions-wizard.mjs   — App class; renders via HandlebarsApplicationMixin
│   │   ├── wizard-state.mjs              — State schema, defaultState(), loadFromActor(), diffStates()
│   │   ├── question-definitions.mjs      — All Q1–Q20 definitions (pickType, stateField, options)
│   │   ├── mechanic-applier.mjs          — Pure functions → { updates, creates, deletes } plans
│   │   ├── finish-orchestrator.mjs       — Batches plans, calls actor.update / createEmbeddedDocuments
│   │   ├── biography-renderer.mjs        — render / parse / splice 20Q HTML in actor biography
│   │   ├── browse.mjs                    — Compendium browser integration for drag-drop picks
│   │   └── heritage-table.mjs            — Q18 heritage roll table + modifier extraction
│   ├── grants/
│   │   ├── item-grants.mjs               — findCompendiumItemByName, buildEmbeddedGrantData
│   │   ├── school-apply.mjs              — Auto-apply school grants on item create
│   │   └── occupation-apply.mjs          — Auto-apply occupation grants on item create
│   └── theme/
│       └── main.mjs      — Zen scroll theme; gates everything under body.naruto-zen
├── templates/apps/tqw-v2/   — Handlebars partials for the wizard UI
├── packs/_source/            — Compendium JSON (source of truth; LevelDB built from these)
│   ├── questions/            — 20Q grant feats (Code Adherent, Parental Influence, etc.)
│   ├── villages/             — Village trait items
│   ├── schools/              — School feat items
│   └── occupations/          — Occupation feat items
├── generators/               — Python generators for the four identity packs
├── tests/wizard/             — Vitest unit tests
└── docs/                     — This guide and design specs
```

## Data Flow: Wizard Finish

```
Player clicks "Finish"
  │
  ▼
finishWizard(actor, state)          [finish-orchestrator.mjs]
  │
  ├─ validate(state)                [wizard-state.mjs] — required fields
  ├─ loadFromActor(actor)           [wizard-state.mjs] — original state snapshot
  ├─ diffStates(original, new)      [wizard-state.mjs] — which fields changed
  │
  ├─ for each changed field:
  │    planForField() →             [finish-orchestrator.mjs]
  │      applyQ*() / applyDragDropFeat()  [mechanic-applier.mjs]
  │      returns { updates, creates, deletes }
  │
  ├─ mergePlans()                   — merge all per-field plans into one
  ├─ confirm removals before writing any data
  ├─ persist narratives and migrate legacy biography region
  ├─ actor.update(updates)
  ├─ actor.createEmbeddedDocuments("Item", creates)
  ├─ actor.deleteEmbeddedDocuments("Item", deletes)
  │
  ├─ buildQ17Grant(actor)           — unconditional Parental Influence grant
  └─ actor.createEmbeddedDocuments("Item", [parentalInfluence])  (if missing)
```

## Wizard Marker Pattern

Every item created by the wizard carries a flag that identifies its source. This enables idempotent re-runs.

```js
// Flag path: flags["naruto-d20-kaihou"].wizard.<markerKey> = true
// Example — Q9 level-1 feat:
item.flags["naruto-d20-kaihou"].wizard.q9Level1Feat === true
```

`findItemIdByMarker(actor, markerKey)` — returns the `_id` of the first item with that marker. Used by revert functions to find and delete the item. Defined in `mechanic-applier.mjs` (private to that module).

`withWizardMarker(itemData, markerKey)` — clones itemData and stamps the flag. Used by all `apply*` functions before pushing to `plan.creates`.

## Recipe: Add a New Question Pick

Scenario: Q21 "What weapon do you carry?" grants a starting weapon from a drag-drop.

1. **Add state field** in `wizard-state.mjs` `defaultState()`:
   ```js
   q21_weapon_uuid: null,
   ```
   Add it to the `topFields` array in `diffStates()`.

2. **Add question definition** in `question-definitions.mjs`:
   ```js
   {
     id: "q21",
     pickType: "drag-drop",
     stateField: "q21_weapon_uuid",
     required: false,
     questionText: "What weapon do you carry?",
     sidebarLabel: "Weapon",
     narrativePrompt: "...",
     markerFlag: "q21Weapon",
     dropAccepts: {typeIn: ["weapon"]},
     browse: {kind: "compendium", pack: "pf1.items", label: "Browse Weapons"},
   }
   ```

3. **Add applier/reverter** in `mechanic-applier.mjs`:
   ```js
   // Re-uses the generic drag-drop functions; no custom applier needed:
   // applyDragDropFeat(itemData, "q21Weapon")
   // revertDragDropFeat(actor, "q21Weapon")
   ```

4. **Add orchestrator handler** in `finish-orchestrator.mjs` `planForField()`:
   ```js
   if (field === "q21_weapon_uuid" && wasSet && isObject) {
     const data = await fetchItemData(actor, newValue);
     return data ? applyDragDropFeat(data, "q21Weapon") : null;
   }
   ```

5. **Add test** in `tests/wizard/mechanic-applier.test.mjs`.

## Recipe: Add a Pack Item

1. Update the vault source and add a failing generator test.
2. Generate into a staging folder. Verify the inventory and deterministic item IDs against
   `packs/_source`. Check for missing inputs before replacing any existing content.
3. Run `npm run validate:compendia` and compile in a disposable checkout.

## Recipe: Change a Wizard Question's Browse Target

Change the `browse` key in the question definition in `question-definitions.mjs`:
- `{kind: "compendium", pack: "pf1.feats", filter: {subType: "feat"}, label: "Browse Feats"}` — standard PF1e compendium browser
- `{kind: "pack", id: "naruto-d20-kaihou.schools", label: "Browse Schools"}` — specific pack popup

Both kinds resolve in `browse.mjs`.

## Question-Feat Effects (`scripts/grants/question-effects.mjs`)

Question feats generated by `generators/generate-questions.py` carry their
mechanical payload as PF1e dictionary flags
(`system.flags.dictionary.{reputation, actionPoints, bonusSkillRank}`) plus a
`flags.naruto-d20-kaihou.questionFeat` marker. The engine applies the payload
to the hero-stat counters on `createItem` and reverts it on `deleteItem`, so
effects work whether the feat arrives via the wizard or a manual compendium
drag. PF1e `system.scriptCalls` cannot fire on acquisition (use/equip only) —
that is why the trigger is a hook. To add a new payload kind: extend
`translate_minor_benefit` in the generator, `effectDeltasFromItem` +
`buildEffectUpdates` in the engine, and the vitest/pytest pairs that cover
them.

## Hook Lifecycle

| Hook | Module use |
|------|-----------|
| `init` | Register Handlebars helpers; preload wizard partials |
| `ready` | Expose `game["naruto-d20-kaihou"].TwentyQuestionsWizard`; register grant hooks and downtime |
| `renderActorSheetPF` | Inject the two-column 20Q biography section (character + NPC sheets) |
| `createItem` | `school-apply.mjs` — apply feats and techniques from schools |
| `createItem` | `occupation-apply.mjs` — auto-apply occupation grants |
| `createItem` | `question-effects.mjs` — apply question-feat dictionary payloads |
| `deleteItem` | `occupation-apply.mjs` — auto-revert occupation grants |
| `deleteItem` | `question-effects.mjs` — revert question-feat dictionary payloads |

## PF1 12 conventions

See the [cross-module contract](cross-module-contract.md). In serialized pack sources,
`system.classSkills` is a list such as `["perception", "knowledge.history"]` and
`system.changes` is an object keyed by each change's `_id`. Preserve the original skill choice
flags and normalize their IDs at the PF1 boundary.

## Build and test

Foundry loads ESM directly. Use Node 22+, Python with pytest and PyYAML, and `npm ci`.

```sh
npm run build:css
npm run watch:css
npm run test:js:watch
npm run validate:manifest
npm run validate:compendia
npm run lint
npm test
```

Use `npm run pack:all` in a disposable checkout. It removes existing compiled packs.
Follow [RELEASE.md](../RELEASE.md) for packaging after testing on both fresh and migrated actors.

### Offline sheet regression check

Build the CSS first. The optional browser suite needs Playwright with Chromium installed and
three unpacked directories. Use the Foundry v14 application root containing `client/`, `public/`
and `node_modules/`, PF1 12.1 with `pf1.mjs.map`, and Naruto D20 3.2.3. If Playwright is installed
outside this repository, point `NODE_PATH` at its parent `node_modules` directory.

```sh
node tools/check-sheet.mjs /path/to/foundry /path/to/pf1 /path/to/naruto-d20
```

Chromium loads local templates and styles against fictional actors without connecting to a world.
The suite varies sheet size, permissions, language and theme, checks filter and edit state across
redraws, and exercises PF1 action handlers with instrumented stand-ins for documents. Timings cover
template redraws and tab layout only.

Before release, repeat the checks in an isolated licensed v14 world with fresh and migrated actors.
Verify rolls and resource consumption, saved edits after reopening, GM preview and player access,
portrait changes in chat and the directory, the wizard, occupation dialogs and downtime windows.
Measure opening, editing, technique execution and redraw times with the same actors on all three
sheet configurations.
