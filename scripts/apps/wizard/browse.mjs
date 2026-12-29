/** Open the native pack. The v14 search field matches names, not item subtypes. */
export function openBrowse({ id }) {
  const pack = game.packs.get(id);
  if (!pack) {
    ui.notifications?.warn(`Compendium pack not found: ${id}`);
    return;
  }
  return pack.render(true);
}
