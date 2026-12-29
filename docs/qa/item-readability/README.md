# Isolated sheet QA — 29 December 2026

Foundry 14.371, PF1 12.1 and Campaign Codex 7.1.2 ran in a private network namespace. The test world used copies of actor, item, folder and journal data from the 27 December backup. It did not reproduce the entire live module list or asset library.

| Chakra Growth | Installed CSS | Updated CSS |
| --- | --- | --- |
| Changes | [Before](changes-before.png) | [After](changes-zen.png) |
| Advanced | [Before](advanced-before.png) | [After](advanced-zen.png) |

The Changes controls went from pale yellow to dark red. The Advanced effects header now uses ivory on brown. The name field went from zero to 425 pixels wide at the tested window size. Renaming, leaving the field, closing and reopening preserved the new name. The original name was restored. The source editor opened from the header.

## Coverage

- Opened copied technique, feat, class, equipment, weapon, consumable and loot items, a PF1 journal, a Kaihou NPC and Calendaria’s large calendar.
- Opened Campaign Codex NPC, Location, Region, Shop, Group, Tag and Quest journals. Location passed on retry after a screenshot timeout. Group and Tag use an external sidebar. Verified the active Group icon uses ivory on dark red.
- Checked PF1 item control and effects header contrast in both theme modes with the browser harness. The harness checks text at 4.5 to 1 and controls at 3 to 1.
- These opening checks do not cover every edit, module action or player permission. Only the copied buff received the rename and reopen test. No live deployment.
