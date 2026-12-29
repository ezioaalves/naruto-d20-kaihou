# Kaihou 2.1.27 · UI verification

Local release candidate, 29 December 2026. No live deployment or publication.

## Reported layouts

The left column shows the installed 2.1.26 stylesheet. The right shows the rebuilt theme.
Screenshots use actual PF1 windows. Reopened windows can retain the last selected tab.

| Installed | Candidate |
| --- | --- |
| ![Original changelog](before-changelog.png) | ![Rotis title, parchment tabs, deep red links and selection](after-changelog.png) |
| ![Collapsed class name](before-class.png) | ![Editable class name with separate summary and level](after-class.png) |
| ![Weapon header and effects](before-weapon-advanced.png) | ![Identified and unidentified names, units and effects](after-weapon-advanced.png) |
| ![Consumable actions](before-consumable-details.png) | ![Charge icon, action controls and Add Note](after-consumable-details.png) |
| ![Feat Advanced](before-feat-advanced.png) | ![Name, dictionary flags and active effects](after-feat-advanced.png) |
| ![Trap labels before](before-trap.png) | ![Corrected information headers](after-trap.png) |

The feat example is a template using the common feature layout. Source labels can truncate to fit
their allotted width. The weapon art appeared after copying the world item assets to the test
environment. That change is independent of CSS. Three Paper Bomb records refer to
`systems/pf2e/icons/equipment/consumables/fulus/fulu-fancy.webp`. PF2e is absent.
The package leaves these records alone. A campaign editor can assign a locally available image.

## Environment and scope

Foundry Node 14.371 ran in a private network namespace with PF1 12.1, Naruto D20, Kaihou,
Calendaria and socketlib. Copied campaign collections included actors, items, folders, journals
and settings. The test world used a fresh GM account. Scenes, user credentials, most world art
and external libraries were excluded. Missing images in the audit may reflect this reduced copy.

- Actual Chromium session, English GM, dark, 1600 × 1000 at default zoom.
- All five actor sheets opened. Character and NPC each accepted 11 primary tab clicks.
  Vehicle, haunt and trap used native tabs. Empty sheets were instantiated for missing types.
- Native items covered class, race, feat, attack, spell, weapon, equipment, implant, consumable,
  loot, container, buff, ammo, skill and actor-owned spellcasting. The Naruto technique sheet
  included Automation. The primary navigation sweep excludes hidden tabs and most nested controls.
- Confirmed duplicate, rename, blur, close, reopen, persisted value and deletion on a copied feat.
  A copied character completed four Play/Edit switches before deletion.
- Opened Changelog, Help, Item Browser, Troubleshooter, Experience Distributor, Point Buy,
  core settings, image picker, PF1 journal, Kaihou wizard and downtime GM console.
  The journal screenshot succeeded but its automated close timed out. No settings were saved.
- The existing isolated actor fixture covered 96 combinations of three sizes, English and
  Brazilian Portuguese, both themes, theme on/off and GM, owner, observer and limited roles.
  Repeated with CSS zoom at 125% and 150% using a 1640 × 1480 viewport. Set
  KAIHOU_CSS_ZOOM to 1.25 or 1.5 when running tools/check-sheet.mjs to reproduce.
  All 288 fixture combinations passed. The existing effects and resistance controls test passed in both themes.
  The separate interaction harness checked mocked roll dispatch, filters and folds.
- Automated suite passed 355 JavaScript tests and 61 Python tests with one skip.
  Manifest validation and CSS freshness passed.

## Automated findings

The [combined audit](audit.json) records 22 windows and 119 opening and tab observations.
The host interrupted the continuous run. Results combine two batches and a final rerun of
the five affected surfaces. The first sweep found dark headers at 3.21 to 1 on spellcasting,
vehicle, haunt and trap sheets, and a technique hint at 2.32 to 1. Both fixes passed retesting.
No solid-background contrast or checked geometry failures remain in the combined data.
Image flags and complex surface estimates remain for review. The first batch ended before
its final page-error assertion, so uncaught exceptions are not fully ruled out.

The five reported title bars measured at least 9.76 to 1 using the ivory token and the brightest
sample at x=450, y=5 through 29 in each after image. This samples the gradient away from text.

## Coverage limits

The [template inventory](inventory.md) marks untested PF1 applications. Live permission, language and zoom
combinations remain incomplete. The fixture matrix does not exercise real access control.
Still unverified are every editor and nested control, real roll outcomes, resource and favorite
persistence, long-name stress, full overlap and tooltip behavior, browser zoom at 125% and
150%, chat, directories, core compendium workflows, confirmation dialogs, the downtime player
prompt and Calendaria windows. Campaign Codex was absent. Roll Bonuses and Cinematic Cut-ins
were disabled. Their required lib-wrapper and glitchsmith-lib were absent in the v14 copy.

## Reproduction

Use a disposable, isolated server on 127.0.0.1 port 32145 with the copied kaihou world,
a passwordless Gamemaster and the candidate installed. From the source checkout run
`npm ci`, install Playwright Chromium and run `npm run test:visual -- --disposable`.
Omitting the last flag skips the saved feat test. Output goes to docs/qa/v227.
The audit composites foregrounds and backgrounds up the DOM tree. Image and gradient surfaces
require manual review. Numeric estimates on those surfaces are not pass/fail measurements.
Nonzero exit means at least one browser, rendering, layout or solid contrast check needs review.

## Installation and rollback

Keep the archive local until deployment is approved. Stop Foundry and back up the entire existing
naruto-d20-kaihou directory and world before replacing the directory with the extracted archive.
The manifest belongs directly inside the module directory. Restart and hard refresh.
To roll back, stop Foundry, restore the complete previous directory, restart and refresh.
No migration is required by these theme changes. The release URLs in the manifest are prospective.

Source, ZIP and raw HTTP zen.css SHA-256
`b3760b942ae9161f080cb23f82d13ebd19676424efe2746437ce66dd134e25b6`.
Chromium strips the UTF-8 byte-order mark on decode. The browser test checks that decoded content separately.
