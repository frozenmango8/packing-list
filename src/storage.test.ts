import { describe, expect, it } from "vitest";
import { STORAGE_KEY, blankTrip, loadStore, saveStore } from "./storage";

function memory() {
  const data = new Map<string, string>();
  return {
    getItem(key: string) {
      return data.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      data.set(key, value);
    },
  };
}

describe("loadStore", () => {
  it("starts a mild 3-night trip when nothing is saved", () => {
    const store = loadStore(memory());
    expect(store.trips).toHaveLength(1);
    expect(store.currentId).toBe(store.trips[0]?.id);
    expect(store.trips[0]?.name).toBe("");
    expect(store.trips[0]?.input).toEqual({
      nights: 3,
      weather: ["mild"],
      activities: [],
      laundry: false,
    });
    expect(store.trips[0]?.custom).toEqual([]);
    expect(store.trips[0]?.checked).toEqual([]);
  });

  it("round-trips a store", () => {
    const storage = memory();
    const store = loadStore(storage);
    store.trips[0].name = "Coast";
    store.trips[0].input.nights = 4;
    store.trips[0].checked = ["socks"];
    saveStore(storage, store);

    const again = loadStore(storage);
    expect(again.trips[0]?.name).toBe("Coast");
    expect(again.trips[0]?.input.nights).toBe(4);
    expect(again.trips[0]?.checked).toEqual(["socks"]);
    expect(again.currentId).toBe(store.currentId);
  });

  it("ignores corrupt JSON and an empty trip list", () => {
    const broken = memory();
    broken.setItem(STORAGE_KEY, "{");
    expect(loadStore(broken).trips).toHaveLength(1);

    const empty = memory();
    empty.setItem(STORAGE_KEY, JSON.stringify({ currentId: "x", trips: [] }));
    expect(loadStore(empty).trips).toHaveLength(1);

    const junk = memory();
    junk.setItem(STORAGE_KEY, JSON.stringify({ hello: true }));
    expect(loadStore(junk).trips).toHaveLength(1);
  });

  it("repairs a current id that does not match a trip", () => {
    const storage = memory();
    storage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        currentId: "missing",
        trips: [
          {
            id: "a",
            name: "A",
            input: { nights: 2, weather: ["hot"], activities: [], laundry: false },
            custom: [],
            checked: [],
          },
        ],
      }),
    );
    const store = loadStore(storage);
    expect(store.currentId).toBe("a");
    expect(store.trips[0]?.input.weather).toEqual(["hot"]);
  });

  it("drops junk weather, custom rows, and duplicate checks", () => {
    const storage = memory();
    storage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        currentId: "a",
        trips: [
          {
            id: "a",
            name: "x".repeat(100),
            input: { nights: 2.6, weather: ["hot", "hailing"], activities: "hiking", laundry: "yes" },
            custom: [
              { id: "c1", name: "  Book ", category: "documents", quantity: 1 },
              { id: "c2", name: "   ", category: "gear", quantity: 1 },
              { id: "c3", name: "Snacks", category: "food", quantity: 4 },
            ],
            checked: ["socks", "socks", 4],
          },
        ],
      }),
    );

    const trip = loadStore(storage).trips[0];
    expect(trip?.name).toHaveLength(80);
    expect(trip?.input).toEqual({ nights: 2, weather: ["hot"], activities: [], laundry: false });
    expect(trip?.custom).toEqual([{ id: "c1", name: "Book", category: "documents", quantity: 1 }]);
    expect(trip?.checked).toEqual(["socks"]);
  });
});

describe("blankTrip", () => {
  it("gives each new trip its own id", () => {
    const first = blankTrip();
    const second = blankTrip();
    expect(first.id).not.toBe(second.id);
  });
});
