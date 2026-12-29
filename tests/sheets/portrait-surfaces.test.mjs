import { afterEach, expect, it, vi } from "vitest";
import {
  renderActorDirectoryPortraits,
  disconnectDirectoryPortraits,
  refreshActorDirectoryPortrait,
} from "../../scripts/sheets/portrait-surfaces.mjs";

afterEach(() => vi.unstubAllGlobals());

it("defers portrait work until entries are visible and disconnects on redraw and close", () => {
  const observers = [];
  vi.stubGlobal("IntersectionObserver", class {
    constructor(callback) {
      this.callback = callback;
      observers.push(this);
    }
    observe = vi.fn();
    unobserve = vi.fn();
    disconnect = vi.fn();
  });
  const insertAdjacentHTML = vi.fn();
  const directory = { collection: { get: vi.fn(() => ({ visible: true, items: [] })) } };
  const entries = Array.from({ length: 156 }, (_, i) => ({
    isConnected: true,
    dataset: { entryId: String(i) },
    querySelector: selector => selector.endsWith(".entry-name") ? { insertAdjacentHTML } : null,
  }));
  const root = { querySelectorAll: () => entries };
  renderActorDirectoryPortraits(directory, root);
  observers[0].callback(entries.map((target, i) => ({ target, isIntersecting: i < 8 })));
  expect(directory.collection.get).toHaveBeenCalledTimes(8);
  expect(insertAdjacentHTML).toHaveBeenCalledTimes(8);
  expect(observers[0].unobserve).toHaveBeenCalledTimes(8);
  renderActorDirectoryPortraits(directory, root);
  expect(observers[0].disconnect).toHaveBeenCalledOnce();
  disconnectDirectoryPortraits(directory);
  expect(observers[1].disconnect).toHaveBeenCalledOnce();
});

it("skips DOM lookups for unrelated actor flags", () => {
  const actor = { visible: true };
  refreshActorDirectoryPortrait(actor, { flags: { "naruto-d20": { chakra: {} } } });
  refreshActorDirectoryPortrait(actor, { flags: { "naruto-d20-kaihou": { missions: {} } } });
});
