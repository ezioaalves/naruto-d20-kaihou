import { afterEach, expect, it, vi } from "vitest";
import { registerNotesRelay } from "../../scripts/notes-relay.mjs";

afterEach(() => vi.unstubAllGlobals());

it("checks the socket sender's observer permission before saving party notes", async () => {
  const player = { id: "player" };
  const actor = { testUserPermission: vi.fn(), setFlag: vi.fn() };
  vi.stubGlobal("game", {
    user: { isGM: true },
    users: new Map([[player.id, player]]),
    actors: new Map([["npc", actor]]),
  });
  const register = vi.fn();
  registerNotesRelay({ register });
  const handler = register.mock.calls[0][1];
  const request = { socketdata: { userId: player.id } };
  expect(await handler.call(request, "npc", "hidden")).toBe(false);
  expect(actor.setFlag).not.toHaveBeenCalled();
  actor.testUserPermission.mockReturnValue(true);
  expect(await handler.call(request, "npc", "shared")).toBe(true);
  expect(actor.testUserPermission).toHaveBeenCalledWith(player, "OBSERVER");
  expect(actor.setFlag).toHaveBeenCalledWith("naruto-d20-kaihou", "publicNote", "shared");
});
