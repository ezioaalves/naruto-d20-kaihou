# Kaihou integration with PF1 12 and Naruto D20 3

## Actor sheets

PF1 owns the actor form, editability, permission checks, tab navigation and mechanical parts.
Kaihou registers subclasses of `CharacterSheetPF` and `NPCSheetPF` at init. Both use the
same sheet mixin and preserve the existing sheet name for saved configurations.

- Naruto extends the parent sheet parts and tabs at setup. Read `super.PARTS` dynamically
  and call the parent `_getTabsConfig` before adding Bingo-book (`identity`). Never edit the shared tab array.
- Keep the PF1 main root, notification partial, primary tab attributes and part slots. Naruto
  supplies Chakra, Hero Statistics, learn checks and Sync Techniques. Respect `hasChakra`.
- Add answers only when the Biography part renders for an owner. Its editor belongs to PF1.
  Bind events to each new part once. When PF1 selects Limited, render only the public
  Bingo-book projection. Keep the actor, notes and answers out of its template context.
- Only GMs configure `flags.naruto-d20-kaihou.bingoBookVisibility`. Omitted sections are private.
  The optional `flags.naruto-d20-kaihou.showSpells` controls tab visibility for existing spell
  profiles. Hiding the tab leaves PF1 spell data intact.
- Read discipline ranks through `actor.getSkillInfo(id)`. The five Naruto IDs remain
  `nin`, `gnj`, `tai`, `fui` and `ckc`. Store PF1 class skill IDs as arrays on items.

## Grants and downtime

Kaihou handles only items carrying its own flags. Naruto applies its own occupations and
cascades removal of PF1 supplements by compendium source. Record Kaihou provenance separately
in `schoolSources`, `schoolGrant` and `occupationGrant`. Revert only children of the removed
parent with explicit confirmation. Actor counters share a per-actor queue on the creating client.

Use `game.modules.get("naruto-d20").api` for technique queries and attempts. Socketlib routes
player submissions to the GM. Validate its sender against the open block, assigned character
and item owner. Calendaria supplies clock and block suggestions when available.
