# Naruto D20 — Kaihou Campaign Content

> **PT-BR primeiro / English below**

## Português (Brasil)

Módulo de conteúdo dedicado à campanha **Kaihou — Silk, Steel and Seal** (Naruto D20 em PF1e).

A versão em desenvolvimento requer **Foundry 14.371**, **PF1 12.1**, **Naruto D20 3.2.3**
e **socketlib**. Use Calendaria para os períodos de atividade. O módulo inclui o Bingo-book,
o assistente de 20 Perguntas, origens, escolas e ocupações da campanha.

Faça uma cópia do mundo antes de migrar. Após a migração, reative as dependências e o Kaihou.
Para continuar no Foundry 13, mantenha a última versão compatível e o mundo original.

Na ficha Kaihou, use **Visão geral** para gerenciar classes e **Biografia** para iniciar as
20 Perguntas. Em modo de edição, a Visão geral permite exibir a aba de magias se houver um
perfil. No **Bingo-book**, o mestre escolhe quais seções aparecem na visão limitada.
Clique com o botão direito no retrato para ajustar a moldura e o recorte como mestre.

## English

The development version targets **Foundry 14.371**, **PF1 12.1**,
[**Naruto D20 3.2.3**](https://github.com/joel-fmjr/naruto-d20) and **socketlib**.
Install Calendaria for downtime block scheduling. Kaihou adds the Bingo-book sheet, 20 Questions
wizard, downtime, village origins, schools and homebrew occupations.

Back up the world first. After the core migration, re-enable dependencies and allow their GM
migrations to finish before testing Kaihou. Choose the Kaihou Bingo-book on a character or NPC
and open Biography to start the wizard. Keep the previous release and original data for v13.

### Using the sheet

- Click current HP, chakra or reserve to enter a value or a relative adjustment such as `-3`.
  Right-click a quick action to open its item. Overflow actions and tabs appear under **More**.
- In **Edit** mode, open **Overview** for class management and the per-actor Spells toggle.
  Spells requires an existing PF1 profile. Hiding the tab preserves profiles and spells.
- Open **Chakra** for training, mastery details, affinities and learn checks. **Combat** lists
  techniques Naruto permits the character to use. The actor's **Has Chakra** setting controls both.
- Open **Bingo-book** for physical details, mission counts, party observations and personal notes.
  **Notes** keeps the PF1 editor. The GM can right-click the portrait to set the frame and crop.
- Limited viewers see the portrait, name, alias, rank, village and public profile. In **Edit** mode
  the GM can reveal additional sections in **Bingo-book** and preview them from the window menu.
  These controls govern the rendered sheet. Foundry document permissions still govern data access.

[Open the interactive design study](docs/design/mockups/06-v14-bingo-book.html) in a local browser
to try the sample views without a running world.

## Bundled Zen Scroll Theme

Starting with v2.0.0, this module bundles the **Zen Scroll** sumi-e/parchment theme that was previously distributed as the standalone `naruto-d20-zen-theme` module. The theme restyles Foundry's chrome, PF1e sheets, and the naruto-d20 module's UI surfaces.

The theme is toggleable via a world setting (**Game Settings → Module Settings → Naruto D20 — Kaihou → Zen Scroll Theme — Enabled**). It defaults to ON. Disabling instantly reverts to vanilla Foundry chrome with no world reload.

### Migrating from `naruto-d20-zen-theme`

If you had the standalone `naruto-d20-zen-theme` module installed alongside Kaihou:

1. Update `naruto-d20-kaihou` to v2.0.0+.
2. **Disable** the `naruto-d20-zen-theme` module in **Game Settings → Manage Modules**.
3. (Optional) Uninstall `naruto-d20-zen-theme` entirely.

If you leave both modules enabled, Kaihou v2.0.0 fires a persistent warning notification on world load nudging you to disable the standalone theme. Duplicate styling is otherwise harmless (CSS just applies twice with identical effect).

## Development

Run `npm ci`, install pytest and PyYAML, then run `npm test` and `npm run lint`.
Use `npm run build:css` after SCSS changes. Run `npm run build` in an isolated checkout
because it replaces the four LevelDB packs. See the [developer guide](docs/dev-guide.md)
and [module contract](docs/cross-module-contract.md).
