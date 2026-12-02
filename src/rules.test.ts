import { describe, expect, it } from "vitest";
import { buildList, MAX_NIGHTS, normalizeTrip, tripSummary, type RawTrip } from "./rules";
import { CATEGORIES, type PackingItem } from "./types";

function list(partial: RawTrip = {}): PackingItem[] {
  return buildList({
    nights: 3,
    weather: ["mild"],
    activities: [],
    laundry: false,
    ...partial,
  });
}

function ids(items: PackingItem[]): string[] {
  return items.map((item) => item.id);
}

function qty(items: PackingItem[], id: string): number | undefined {
  return items.find((item) => item.id === id)?.quantity;
}

function entry(items: PackingItem[], id: string): PackingItem | undefined {
  return items.find((item) => item.id === id);
}

describe("normalizeTrip", () => {
  it("floors nights and clamps them into range", () => {
    expect(normalizeTrip({ nights: 4.8 }).nights).toBe(4);
    expect(normalizeTrip({ nights: -3 }).nights).toBe(0);
    expect(normalizeTrip({ nights: 90.2 }).nights).toBe(MAX_NIGHTS);
    expect(normalizeTrip({ nights: 1000 }).nights).toBe(90);
    expect(normalizeTrip({ nights: Number.NaN }).nights).toBe(0);
    expect(normalizeTrip({ nights: "8" }).nights).toBe(8);
    expect(normalizeTrip({}).nights).toBe(0);
  });

  it("keeps only known weather and activities, in first-seen order", () => {
    const trip = normalizeTrip({
      weather: ["hot", 1, "hot", "windy", null, "cold"],
      activities: ["spa", "hiking", "hiking", "formal"],
    });
    expect(trip.weather).toEqual(["hot", "cold"]);
    expect(trip.activities).toEqual(["hiking", "formal"]);
  });

  it("treats a non-array or missing selection as none", () => {
    expect(normalizeTrip({ weather: "hot", activities: null }).weather).toEqual([]);
    expect(normalizeTrip({ weather: "hot", activities: null }).activities).toEqual([]);
  });

  it("only accepts a real boolean for laundry", () => {
    expect(normalizeTrip({ laundry: true }).laundry).toBe(true);
    expect(normalizeTrip({ laundry: false }).laundry).toBe(false);
    expect(normalizeTrip({ laundry: "yes" }).laundry).toBe(false);
    expect(normalizeTrip({}).laundry).toBe(false);
  });

  it("does not write mild into the stored weather when nothing was picked", () => {
    expect(normalizeTrip({ nights: 2 }).weather).toEqual([]);
  });

  it("does not mutate the caller's arrays", () => {
    const weather = ["hot", "hot"];
    const activities = ["beach", "beach"];
    normalizeTrip({ weather, activities });
    expect(weather).toEqual(["hot", "hot"]);
    expect(activities).toEqual(["beach", "beach"]);
  });
});

describe("baseline list", () => {
  it("packs a short mild trip with the usual overnight kit", () => {
    const items = list();
    expect(ids(items)).toEqual([
      "underwear",
      "socks",
      "tshirts",
      "sweater",
      "trousers",
      "pajamas",
      "shoes",
      "toothbrush",
      "toothpaste",
      "deodorant",
      "wash-kit",
      "meds",
      "charger",
      "id",
      "cards",
      "bookings",
      "insurance",
    ]);
    expect(qty(items, "underwear")).toBe(4);
    expect(qty(items, "socks")).toBe(4);
    expect(qty(items, "tshirts")).toBe(3);
    expect(qty(items, "trousers")).toBe(1);
    expect(qty(items, "pajamas")).toBe(1);
  });

  it("leaves gear off a trip with nothing specific to do", () => {
    expect(ids(list()).some((id) => id === "daypack" || id === "umbrella")).toBe(false);
    expect(list().some((item) => item.category === "gear")).toBe(false);
  });

  it("stays in category order, with unique ids and whole quantities", () => {
    const items = list({
      nights: 12,
      laundry: true,
      weather: ["hot", "mild", "cold", "rainy", "snow"],
      activities: ["beach", "hiking", "business", "camping", "skiing", "swimming", "formal", "carry-on"],
    });
    expect(new Set(ids(items)).size).toBe(items.length);
    const order = items.map((item) => CATEGORIES.indexOf(item.category));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    for (const item of items) {
      expect(CATEGORIES).toContain(item.category);
      expect(item.name.trim().length).toBeGreaterThan(0);
      expect(Number.isInteger(item.quantity)).toBe(true);
      expect(item.quantity).toBeGreaterThan(0);
    }
  });

  it("returns the same list for the same input", () => {
    const input = { nights: 5, weather: ["rainy"], activities: ["hiking"], laundry: false };
    expect(buildList(input)).toEqual(buildList(input));
  });

  it("does not mutate the input", () => {
    const input = {
      nights: 3.2,
      weather: ["hot", "hot", "nope"],
      activities: ["beach", "beach"],
      laundry: false,
    };
    const snapshot = structuredClone(input);
    buildList(input);
    expect(input).toEqual(snapshot);
  });
});

describe("underwear, socks, and laundry", () => {
  it.each([
    [0, false, false, 1],
    [4, false, false, 5],
    [10, false, false, 11],
    [10, true, false, 5],
    [10, false, true, 5],
    [2, true, false, 3],
    [14, true, true, 5],
    [90, false, false, 91],
  ])("%i nights, laundry %s, carry-on %s → %i", (nights, laundry, carry, expected) => {
    const items = list({
      nights,
      laundry,
      activities: carry ? ["carry-on"] : [],
    });
    expect(qty(items, "underwear")).toBe(expected);
    expect(qty(items, "socks")).toBe(expected);
  });

  it("clamps a huge nights value before counting", () => {
    expect(qty(list({ nights: 1000 }), "underwear")).toBe(91);
    expect(qty(list({ nights: -4 }), "underwear")).toBe(1);
    expect(qty(list({ nights: 5.9 }), "underwear")).toBe(6);
  });

  it("does not cap toiletries or electronics just because laundry is available", () => {
    const items = list({ nights: 20, weather: ["hot"], laundry: true });
    expect(qty(items, "sunscreen")).toBe(1);
    expect(qty(items, "charger")).toBe(1);
    expect(qty(items, "underwear")).toBe(5);
  });
});

describe("shirts and pants", () => {
  it.each([
    [{ weather: ["hot"], nights: 6 }, 7],
    [{ weather: ["hot"], nights: 6, laundry: true }, 4],
    [{ weather: ["hot"], nights: 6, activities: ["carry-on"] }, 4],
    [{ weather: ["hot"], nights: 0 }, 1],
    [{ weather: ["cold"], nights: 8 }, 4],
    [{ weather: ["cold"], nights: 10 }, 5],
    [{ weather: ["cold"], nights: 10, laundry: true }, 4],
    [{ weather: ["cold"], nights: 0 }, 1],
    [{ weather: ["snow"], nights: 3 }, 2],
    [{ weather: ["mild"], nights: 3 }, 3],
    [{ weather: ["mild"], nights: 0 }, 1],
    [{ weather: ["hot", "cold"], nights: 6 }, 7],
  ])("t-shirts for %j", (partial, expected) => {
    expect(qty(list(partial), "tshirts")).toBe(expected);
  });

  it("packs button-downs for business and caps them when laundry or a carry-on is involved", () => {
    expect(entry(list(), "button-downs")).toBeUndefined();
    expect(qty(list({ activities: ["business"], nights: 0 }), "button-downs")).toBe(1);
    expect(qty(list({ activities: ["business"], nights: 5 }), "button-downs")).toBe(5);
    expect(qty(list({ activities: ["business"], nights: 5, laundry: true }), "button-downs")).toBe(3);
    expect(qty(list({ activities: ["business", "carry-on"], nights: 2 }), "button-downs")).toBe(2);
  });

  it("uses shorts in the heat and trousers the rest of the time", () => {
    expect(entry(list(), "shorts")).toBeUndefined();
    expect(qty(list({ weather: ["hot"], nights: 2 }), "shorts")).toBe(1);
    expect(qty(list({ weather: ["hot"], nights: 4 }), "shorts")).toBe(2);
    expect(qty(list({ weather: ["hot"], nights: 8 }), "shorts")).toBe(3);
    expect(qty(list({ weather: ["hot"], nights: 8, laundry: true }), "shorts")).toBe(2);
    expect(qty(list({ weather: ["hot"], nights: 8, activities: ["carry-on"] }), "shorts")).toBe(2);
    expect(qty(list({ activities: ["beach"], nights: 1 }), "shorts")).toBe(1);

    expect(qty(list({ nights: 3 }), "trousers")).toBe(1);
    expect(qty(list({ nights: 4 }), "trousers")).toBe(2);
    expect(qty(list({ nights: 10 }), "trousers")).toBe(2);
    expect(entry(list({ weather: ["hot"], activities: ["beach"] }), "trousers")).toBeUndefined();
    expect(entry(list({ weather: ["hot"], activities: ["business"] }), "trousers")).toBeDefined();
    expect(entry(list({ weather: [], nights: 2 }), "trousers")).toBeDefined();
  });

  it("skips pajamas on a day trip and adds a second pair on a long trip without laundry", () => {
    expect(entry(list({ nights: 0 }), "pajamas")).toBeUndefined();
    expect(qty(list({ nights: 1 }), "pajamas")).toBe(1);
    expect(qty(list({ nights: 5 }), "pajamas")).toBe(1);
    expect(qty(list({ nights: 6 }), "pajamas")).toBe(2);
    expect(qty(list({ nights: 8, laundry: true }), "pajamas")).toBe(1);
    expect(qty(list({ nights: 8, activities: ["carry-on"] }), "pajamas")).toBe(1);
  });
});

describe("weather", () => {
  it("assumes mild weather when none is selected", () => {
    const items = buildList({ nights: 2, laundry: false });
    expect(entry(items, "sweater")).toBeDefined();
    expect(entry(items, "coat")).toBeUndefined();
    expect(entry(items, "sunscreen")).toBeUndefined();
    expect(tripSummary({ nights: 2 })).toBe("2 nights · mild (assumed)");
  });

  it("adds heat gear without a coat", () => {
    const items = list({ weather: ["hot"] });
    expect(entry(items, "shorts")?.category).toBe("clothes");
    expect(entry(items, "sandals")).toBeDefined();
    expect(entry(items, "sunscreen")?.category).toBe("toiletries");
    expect(entry(items, "sunglasses")?.category).toBe("gear");
    expect(entry(items, "coat")).toBeUndefined();
    expect(entry(items, "sweater")).toBeUndefined();
  });

  it("adds a coat, hat, and gloves for cold or snow", () => {
    for (const weather of [["cold"], ["snow"]] as const) {
      const items = list({ weather: [...weather] });
      expect(entry(items, "coat")).toMatchObject({ quantity: 1 });
      expect(entry(items, "coat")).not.toHaveProperty("note");
      expect(entry(items, "hat")).toBeDefined();
      expect(entry(items, "gloves")).toBeDefined();
    }
    expect(entry(list({ weather: ["snow"] }), "base-layers")).toBeDefined();
    expect(entry(list({ weather: ["cold"] }), "base-layers")).toBeUndefined();
  });

  it("tells you to wear the coat when it will not fit in a carry-on", () => {
    const items = list({ weather: ["cold"], activities: ["carry-on"] });
    expect(entry(items, "coat")?.note).toBe("wear it on the plane");
  });

  it("packs a shell for rain or hiking, and an umbrella only in town", () => {
    expect(entry(list({ weather: ["rainy"] }), "rain-jacket")).toBeDefined();
    expect(entry(list({ weather: ["rainy"] }), "umbrella")?.category).toBe("gear");
    expect(entry(list({ activities: ["hiking"] }), "rain-jacket")).toBeDefined();
    expect(entry(list({ weather: ["rainy"], activities: ["hiking"] }), "umbrella")).toBeUndefined();
    expect(entry(list({ weather: ["rainy"], activities: ["camping"] }), "umbrella")).toBeUndefined();
    expect(entry(list(), "rain-jacket")).toBeUndefined();
  });

  it("puts the wear-it note on the rain jacket only when there is no coat", () => {
    const rainy = list({ weather: ["rainy"], activities: ["carry-on"] });
    expect(entry(rainy, "rain-jacket")?.note).toBe("wear it on the plane");
    const both = list({ weather: ["rainy", "cold"], activities: ["carry-on"] });
    expect(entry(both, "rain-jacket")).not.toHaveProperty("note");
    expect(entry(both, "coat")?.note).toBe("wear it on the plane");
  });

  it("includes both shorts and a coat when the forecast is mixed", () => {
    const items = list({ weather: ["hot", "cold"] });
    expect(entry(items, "shorts")).toBeDefined();
    expect(entry(items, "coat")).toBeDefined();
  });

  it("keeps wool socks at two pairs unless the bag is a carry-on", () => {
    expect(entry(list(), "wool-socks")).toBeUndefined();
    expect(qty(list({ weather: ["cold"] }), "wool-socks")).toBe(2);
    expect(qty(list({ weather: ["cold"], laundry: true }), "wool-socks")).toBe(2);
    expect(qty(list({ activities: ["hiking"] }), "wool-socks")).toBe(2);
    expect(qty(list({ activities: ["hiking", "carry-on"] }), "wool-socks")).toBe(1);
  });

  it("adds a second base layer only on a long snow trip you cannot wash", () => {
    expect(qty(list({ weather: ["snow"], nights: 3 }), "base-layers")).toBe(1);
    expect(qty(list({ weather: ["snow"], nights: 6 }), "base-layers")).toBe(2);
    expect(qty(list({ weather: ["snow"], nights: 8, laundry: true }), "base-layers")).toBe(1);
    expect(qty(list({ weather: ["snow"], nights: 8, activities: ["carry-on"] }), "base-layers")).toBe(1);
  });
});

describe("activities", () => {
  it("packs beach and swimming kit once", () => {
    const beach = list({ activities: ["beach"] });
    expect(qty(beach, "swimsuit")).toBe(1);
    expect(entry(beach, "beach-towel")).toBeDefined();
    expect(entry(beach, "swim-towel")).toBeUndefined();
    expect(entry(beach, "water-bottle")).toBeDefined();

    const swim = list({ activities: ["swimming"] });
    expect(entry(swim, "swim-goggles")).toBeDefined();
    expect(entry(swim, "swim-towel")).toBeDefined();
    expect(entry(swim, "beach-towel")).toBeUndefined();

    const both = list({ activities: ["beach", "swimming"] });
    expect(qty(both, "swimsuit")).toBe(1);
    expect(entry(both, "beach-towel")).toBeDefined();
    expect(entry(both, "swim-towel")).toBeUndefined();
    expect(entry(both, "swim-goggles")).toBeDefined();
  });

  it("notes a thin towel when the beach trip is carry-on only", () => {
    const items = list({ activities: ["beach", "carry-on"] });
    expect(entry(items, "beach-towel")?.note).toBe("a thin travel towel is enough");
  });

  it("packs hiking kit, including boots you wear onto the trail", () => {
    const items = list({ activities: ["hiking"] });
    expect(entry(items, "hiking-boots")).toMatchObject({ note: "wear them", category: "clothes" });
    expect(entry(items, "daypack")).toBeDefined();
    expect(entry(items, "headlamp")).toBeDefined();
    expect(entry(items, "water-bottle")).toBeDefined();
    expect(entry(items, "bug-spray")).toBeDefined();
    expect(entry(items, "shoes")).toBeDefined();
  });

  it("drops the extra shoes and the bulky camp kit when hiking or camping with a carry-on", () => {
    const hiking = list({ activities: ["hiking", "carry-on"] });
    expect(entry(hiking, "shoes")).toBeUndefined();
    expect(entry(hiking, "hiking-boots")).toBeDefined();
    expect(entry(hiking, "daypack")?.note).toBe("your carry-on can do this job");

    const camping = list({ activities: ["camping"] });
    expect(entry(camping, "sleeping-bag")?.category).toBe("gear");
    expect(entry(camping, "tent")).toBeDefined();
    expect(entry(camping, "headlamp")).toBeDefined();
    expect(entry(camping, "camp-rental")).toBeUndefined();

    const light = list({ activities: ["camping", "carry-on"] });
    expect(entry(light, "sleeping-bag")).toBeUndefined();
    expect(entry(light, "tent")).toBeUndefined();
    expect(entry(light, "camp-rental")).toMatchObject({
      name: "Sleeping bag and tent",
      note: "won't fit in a carry-on — rent or ship them",
    });
    expect(entry(light, "headlamp")).toBeDefined();
  });

  it("packs a work trip separately from a formal one", () => {
    const work = list({ activities: ["business"], nights: 5 });
    expect(qty(work, "button-downs")).toBe(5);
    expect(entry(work, "blazer")).toBeDefined();
    expect(entry(work, "belt")).toBeDefined();
    expect(entry(work, "dress-shoes")).toBeDefined();
    expect(entry(work, "laptop")).toMatchObject({ category: "electronics", note: "and the charger" });
    expect(entry(work, "formal-outfit")).toBeUndefined();
    expect(entry(work, "shoes")).toBeUndefined();

    const formal = list({ activities: ["formal"] });
    expect(entry(formal, "formal-outfit")).toBeDefined();
    expect(entry(formal, "blazer")).toBeUndefined();
    expect(entry(formal, "dress-shoes")).toBeDefined();
    expect(entry(formal, "belt")).toBeDefined();
    expect(entry(formal, "shoes")).toBeUndefined();

    const mixed = list({ activities: ["business", "beach"] });
    expect(entry(mixed, "shoes")).toBeDefined();
    expect(entry(mixed, "dress-shoes")).toBeDefined();
  });

  it("tells you to wear dress shoes on a carry-on work trip", () => {
    const items = list({ activities: ["business", "carry-on"] });
    expect(entry(items, "dress-shoes")?.note).toBe("wear them");
  });

  it("packs skis unless they have to fly as a carry-on", () => {
    const ski = list({ activities: ["skiing"], weather: ["snow"] });
    expect(entry(ski, "goggles")?.category).toBe("gear");
    expect(entry(ski, "base-layers")).toBeDefined();
    expect(entry(ski, "skis")?.note).toBe("unless you're renting");
    expect(entry(ski, "ski-rental")).toBeUndefined();

    const flying = list({ activities: ["skiing", "carry-on"], weather: ["snow"] });
    expect(entry(flying, "skis")).toBeUndefined();
    expect(entry(flying, "ski-rental")?.category).toBe("documents");
    expect(entry(flying, "goggles")).toBeDefined();
  });

  it("adds the flying extras for a carry-on", () => {
    const items = list({ activities: ["carry-on"] });
    expect(entry(items, "boarding-pass")).toMatchObject({
      category: "documents",
      note: "save an offline copy",
    });
    expect(entry(items, "liquids-bag")?.category).toBe("toiletries");
    expect(entry(items, "headphones")?.category).toBe("electronics");
    expect(entry(items, "shoes")?.note).toBe("wear the bulkier pair");
    expect(entry(list(), "boarding-pass")).toBeUndefined();
  });

  it("brings bug spray on warm hikes and camping, not in the snow", () => {
    expect(entry(list({ activities: ["hiking"] }), "bug-spray")).toBeDefined();
    expect(entry(list({ activities: ["camping"], weather: ["hot"] }), "bug-spray")).toBeDefined();
    expect(entry(list({ activities: ["hiking"], weather: ["snow"] }), "bug-spray")).toBeUndefined();
    expect(entry(list({ activities: ["hiking"], weather: ["cold"] }), "bug-spray")).toBeUndefined();
    expect(entry(list({ activities: ["hiking"], weather: ["mild", "snow"] }), "bug-spray")).toBeUndefined();
    expect(entry(list({ activities: ["hiking"], weather: [] }), "bug-spray")).toBeDefined();
    expect(entry(list({ activities: ["beach"] }), "bug-spray")).toBeUndefined();
  });
});

describe("toiletries and small electronics", () => {
  it("skips the wash kit on a dry day trip", () => {
    expect(entry(list({ nights: 0 }), "wash-kit")).toBeUndefined();
    expect(entry(list({ nights: 1 }), "wash-kit")).toBeDefined();
    expect(entry(list({ nights: 0, activities: ["beach"] }), "wash-kit")).toBeDefined();
    expect(entry(list({ nights: 0, activities: ["swimming"] }), "wash-kit")).toBeDefined();
  });

  it("packs sun and lip protection for the conditions that need them", () => {
    expect(entry(list({ weather: ["hot"] }), "sunscreen")).toBeDefined();
    expect(entry(list({ weather: ["snow"] }), "sunscreen")).toBeDefined();
    expect(entry(list({ activities: ["skiing"] }), "sunscreen")).toBeDefined();
    expect(entry(list({ activities: ["swimming"] }), "sunscreen")).toBeDefined();
    expect(entry(list(), "sunscreen")).toBeUndefined();
    expect(entry(list({ weather: ["cold"] }), "sunscreen")).toBeUndefined();

    expect(entry(list({ weather: ["cold"] }), "lip-balm")).toBeDefined();
    expect(entry(list({ weather: ["snow"] }), "lip-balm")).toBeDefined();
    expect(entry(list({ activities: ["skiing"] }), "lip-balm")).toBeDefined();
    expect(entry(list(), "lip-balm")).toBeUndefined();
  });

  it("mentions extra medication only past a week", () => {
    expect(entry(list({ nights: 7 }), "meds")).not.toHaveProperty("note");
    expect(entry(list({ nights: 8 }), "meds")?.note).toBe("bring a few extra days");
  });

  it("adds a power bank for longer trips and for days away from an outlet", () => {
    expect(entry(list({ nights: 3 }), "power-bank")).toBeUndefined();
    expect(entry(list({ nights: 4 }), "power-bank")).toBeDefined();
    expect(entry(list({ nights: 1, activities: ["hiking"] }), "power-bank")).toBeDefined();
    expect(entry(list({ nights: 1, activities: ["camping"] }), "power-bank")).toBeDefined();
    expect(entry(list({ nights: 1, activities: ["skiing"] }), "power-bank")).toBeDefined();
  });
});

describe("tripSummary", () => {
  it("uses the singular for one night and keeps the user's order", () => {
    expect(tripSummary({ nights: 1, weather: ["snow", "hot"], laundry: false })).toBe("1 night · snow, hot");
    expect(
      tripSummary({
        nights: 4,
        weather: ["cold", "snow"],
        activities: ["skiing"],
        laundry: true,
      }),
    ).toBe("4 nights · cold, snow · skiing · laundry available");
  });

  it("writes activity labels in plain language", () => {
    expect(
      tripSummary({
        nights: 1,
        weather: ["mild"],
        activities: ["formal", "carry-on"],
        laundry: true,
      }),
    ).toBe("1 night · mild · formal event, flying with carry-on only · laundry available");
  });

  it("says when the weather was assumed", () => {
    expect(tripSummary({ nights: 0 })).toBe("0 nights · mild (assumed)");
  });
});
