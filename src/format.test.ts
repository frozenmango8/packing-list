import { describe, expect, it } from "vitest";
import { combineItems, itemsByCategory, pieceCount, toPlainText } from "./format";
import type { CustomItem, PackingItem } from "./types";

const clothes: PackingItem = { id: "underwear", name: "Underwear", category: "clothes", quantity: 4 };
const charger: PackingItem = { id: "charger", name: "Phone charger", category: "electronics", quantity: 1 };
const coat: PackingItem = {
  id: "coat",
  name: "Warm coat",
  category: "clothes",
  quantity: 1,
  note: "wear it on the plane",
};

describe("combineItems", () => {
  it("appends custom rows after the generated list", () => {
    const custom: CustomItem[] = [
      { id: "c1", name: "  Neck pillow ", category: "gear", quantity: 1 },
      { id: "c2", name: "Tea", category: "toiletries", quantity: 2.8 },
    ];
    expect(combineItems([clothes], custom)).toEqual([
      clothes,
      { id: "c1", name: "Neck pillow", category: "gear", quantity: 1 },
      { id: "c2", name: "Tea", category: "toiletries", quantity: 2 },
    ]);
  });

  it("drops blank names and unknown categories", () => {
    const custom = [
      { id: "c1", name: "   ", category: "gear", quantity: 1 },
      { id: "c2", name: "Snacks", category: "food", quantity: 1 },
    ];
    expect(combineItems([clothes], custom)).toEqual([clothes]);
  });

  it("clamps a missing or huge quantity", () => {
    const custom: CustomItem[] = [
      { id: "c1", name: "Batteries", category: "electronics", quantity: Number.NaN },
      { id: "c2", name: "Socks, the good ones", category: "clothes", quantity: 500 },
    ];
    const items = combineItems([], custom);
    expect(items.map((item) => item.quantity)).toEqual([1, 99]);
  });
});

describe("itemsByCategory", () => {
  it("skips empty categories and keeps item order", () => {
    const groups = itemsByCategory([coat, clothes, charger]);
    expect(groups.map((group) => group.label)).toEqual(["Clothes", "Electronics"]);
    expect(groups[0]?.items.map((item) => item.id)).toEqual(["coat", "underwear"]);
  });
});

describe("toPlainText", () => {
  const input = { nights: 3, weather: ["cold"], activities: ["carry-on"], laundry: true };

  it("renders a checklist with quantities, notes, and checks", () => {
    const text = toPlainText("Lisbon", input, [clothes, coat, charger], new Set(["charger"]));
    expect(text).toBe(
      [
        "Lisbon",
        "3 nights · cold · flying with carry-on only · laundry available",
        "",
        "Clothes",
        "[ ] Underwear × 4",
        "[ ] Warm coat (wear it on the plane)",
        "",
        "Electronics",
        "[x] Phone charger",
        "",
      ].join("\n"),
    );
  });

  it("falls back when the trip has no name", () => {
    expect(toPlainText("  ", { nights: 0 }, [], new Set())).toBe("Packing list\n0 nights · mild (assumed)\n");
  });

  it("counts pieces, not lines", () => {
    expect(pieceCount([clothes, charger])).toBe(5);
    expect(pieceCount([])).toBe(0);
  });
});
