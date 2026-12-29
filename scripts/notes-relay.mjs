// scripts/notes-relay.mjs
//
// Collaborative character notes for the databook Identity tab.
//
//  - Private "My Notes": stored per-USER (game.user flags, keyed by actor id), so
//    every player keeps their own notes on any character regardless of whether
//    they own the actor.
//  - Public "Party Notes": stored on the ACTOR flag. Owners/GM write it directly;
//    a non-owner player's edit is relayed over a socket and applied by the active
//    GM's client (players can't write actor flags they don't own).

const MODULE_ID = "naruto-d20-kaihou";
let relay;
const PUBLIC_FLAG = "publicNote";

/** Per-user flag key holding this user's private note for a given actor. */
export function privateNoteKey(actorId) {
  return `notes.${actorId}`;
}

export function getPrivateNote(actor) {
  return game.user.getFlag(MODULE_ID, privateNoteKey(actor.id)) ?? "";
}

export function setPrivateNote(actor, text) {
  return game.user.setFlag(MODULE_ID, privateNoteKey(actor.id), text ?? "");
}

export function getPublicNote(actor) {
  return actor.flags?.[MODULE_ID]?.[PUBLIC_FLAG] ?? "";
}

/** Write the shared note: directly if we own the actor, else relay to the GM. */
export function setPublicNote(actor, text) {
  if (actor.isOwner) {
    return actor.setFlag(MODULE_ID, PUBLIC_FLAG, text ?? "");
  }
  if (!relay || !game.users.activeGM) {
    ui.notifications?.warn(game.i18n.localize("Kaihou.Sheet.NeedsGM"));
    return;
  }
  return relay.executeAsGM("setPublicNote", actor.id, text ?? "");
}

export function registerNotesRelay(socket) {
  relay = socket;
  socket.register("setPublicNote", async function (actorId, text) {
    const sender = game.users.get(this.socketdata?.userId);
    const actor = game.actors.get(actorId);
    if (!game.user.isGM || !sender || typeof text !== "string") return false;
    if (!actor?.testUserPermission(sender, "OBSERVER")) return false;
    await actor.setFlag(MODULE_ID, PUBLIC_FLAG, text);
    return true;
  });
}
