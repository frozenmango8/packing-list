import {
  ACTIVITIES,
  ACTIVITY_LABELS,
  type Activity,
  type Category,
  type PackingItem,
  type TripInput,
  WEATHER,
  WEATHER_LABELS,
  type Weather,
} from "./types";

export const MAX_NIGHTS = 90;

export type RawTrip = {
  nights?: unknown;
  weather?: unknown;
  activities?: unknown;
  laundry?: unknown;
};

interface Rule {
  id: string;
  name: string;
  category: Category;
  when?: (trip: TripInput) => boolean;
  quantity: (trip: TripInput) => number;
  note?: (trip: TripInput) => string | undefined;
}

export function normalizeTrip(input: RawTrip = {}): TripInput {
  const parsed = typeof input.nights === "number" ? input.nights : Number(input.nights);
  const nights = Number.isFinite(parsed)
    ? Math.min(MAX_NIGHTS, Math.max(0, Math.floor(parsed)))
    : 0;

  return {
    nights,
    laundry: input.laundry === true,
    weather: onlyKnown(input.weather, WEATHER),
    activities: onlyKnown(input.activities, ACTIVITIES),
  };
}

function onlyKnown<T extends string>(value: unknown, allowed: readonly T[]): T[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<T>();
  for (const entry of value) {
    if (typeof entry !== "string") continue;
    if (!(allowed as readonly string[]).includes(entry)) continue;
    seen.add(entry as T);
  }
  return [...seen];
}

// No weather picked yet: pack as if it's mild, but don't pretend the user chose it.
function effectiveWeather(trip: TripInput): Weather[] {
  return trip.weather.length ? trip.weather : ["mild"];
}

function hasWeather(trip: TripInput, ...kinds: Weather[]): boolean {
  const weather = effectiveWeather(trip);
  return kinds.some((kind) => weather.includes(kind));
}

function hasActivity(trip: TripInput, ...kinds: Activity[]): boolean {
  return kinds.some((kind) => trip.activities.includes(kind));
}

function carryOn(trip: TripInput): boolean {
  return hasActivity(trip, "carry-on");
}

function limited(trip: TripInput): boolean {
  return trip.laundry || carryOn(trip);
}

// One extra for the travel day. Laundry or a carry-on stops the pile growing.
function spares(trip: TripInput, cap: number): number {
  const raw = trip.nights + 1;
  return limited(trip) ? Math.min(raw, cap) : raw;
}

function shirtCount(trip: TripInput): number {
  let raw: number;
  if (hasWeather(trip, "hot")) raw = trip.nights + 1;
  else if (hasWeather(trip, "cold", "snow")) raw = Math.max(1, Math.ceil(trip.nights / 2));
  else raw = Math.max(1, trip.nights);
  if (limited(trip)) raw = Math.min(raw, 4);
  return Math.max(1, raw);
}

function dressShirtCount(trip: TripInput): number {
  const raw = Math.max(1, trip.nights);
  return limited(trip) ? Math.min(raw, 3) : raw;
}

function shortCount(trip: TripInput): number {
  if (trip.nights <= 3) return 1;
  if (limited(trip)) return 2;
  return trip.nights >= 8 ? 3 : 2;
}

function baseLayerCount(trip: TripInput): number {
  if (limited(trip) || trip.nights < 6) return 1;
  return 2;
}

function onlyDressy(trip: TripInput): boolean {
  const kinds = trip.activities.filter((activity) => activity !== "carry-on");
  if (!kinds.length) return false;
  return kinds.every((activity) => activity === "business" || activity === "formal");
}

const RULES: Rule[] = [
  { id: "underwear", name: "Underwear", category: "clothes", quantity: (trip) => spares(trip, 5) },
  { id: "socks", name: "Socks", category: "clothes", quantity: (trip) => spares(trip, 5) },
  {
    id: "wool-socks",
    name: "Wool socks",
    category: "clothes",
    when: (trip) => hasWeather(trip, "cold", "snow") || hasActivity(trip, "hiking", "skiing"),
    quantity: (trip) => (carryOn(trip) ? 1 : 2),
  },
  { id: "tshirts", name: "T-shirts", category: "clothes", quantity: shirtCount },
  {
    id: "button-downs",
    name: "Button-down shirts",
    category: "clothes",
    when: (trip) => hasActivity(trip, "business"),
    quantity: dressShirtCount,
  },
  {
    id: "sweater",
    name: "Sweater",
    category: "clothes",
    when: (trip) => hasWeather(trip, "mild", "cold", "snow"),
    quantity: () => 1,
  },
  {
    id: "coat",
    name: "Warm coat",
    category: "clothes",
    when: (trip) => hasWeather(trip, "cold", "snow"),
    quantity: () => 1,
    note: (trip) => (carryOn(trip) ? "wear it on the plane" : undefined),
  },
  {
    id: "rain-jacket",
    name: "Rain jacket",
    category: "clothes",
    when: (trip) => hasWeather(trip, "rainy") || hasActivity(trip, "hiking"),
    quantity: () => 1,
    note: (trip) => {
      if (!carryOn(trip) || hasWeather(trip, "cold", "snow")) return undefined;
      return "wear it on the plane";
    },
  },
  {
    id: "shorts",
    name: "Shorts",
    category: "clothes",
    when: (trip) => hasWeather(trip, "hot") || hasActivity(trip, "beach"),
    quantity: shortCount,
  },
  {
    id: "trousers",
    name: "Trousers",
    category: "clothes",
    when: (trip) =>
      hasWeather(trip, "mild", "cold", "rainy", "snow") ||
      hasActivity(trip, "business", "hiking", "formal", "camping", "skiing"),
    quantity: (trip) => (trip.nights < 4 ? 1 : 2),
  },
  {
    id: "pajamas",
    name: "Pajamas",
    category: "clothes",
    when: (trip) => trip.nights >= 1,
    quantity: (trip) => (limited(trip) || trip.nights < 6 ? 1 : 2),
  },
  {
    id: "swimsuit",
    name: "Swimsuit",
    category: "clothes",
    when: (trip) => hasActivity(trip, "beach", "swimming"),
    quantity: () => 1,
  },
  {
    id: "formal-outfit",
    name: "Formal outfit",
    category: "clothes",
    when: (trip) => hasActivity(trip, "formal"),
    quantity: () => 1,
  },
  {
    id: "blazer",
    name: "Blazer",
    category: "clothes",
    when: (trip) => hasActivity(trip, "business"),
    quantity: () => 1,
  },
  {
    id: "belt",
    name: "Belt",
    category: "clothes",
    when: (trip) => hasActivity(trip, "business", "formal"),
    quantity: () => 1,
  },
  {
    id: "shoes",
    name: "Everyday shoes",
    category: "clothes",
    when: (trip) => !onlyDressy(trip) && !(hasActivity(trip, "hiking") && carryOn(trip)),
    quantity: () => 1,
    note: (trip) => (carryOn(trip) ? "wear the bulkier pair" : undefined),
  },
  {
    id: "dress-shoes",
    name: "Dress shoes",
    category: "clothes",
    when: (trip) => hasActivity(trip, "business", "formal"),
    quantity: () => 1,
    note: (trip) => (carryOn(trip) ? "wear them" : undefined),
  },
  {
    id: "hiking-boots",
    name: "Hiking boots",
    category: "clothes",
    when: (trip) => hasActivity(trip, "hiking"),
    quantity: () => 1,
    note: () => "wear them",
  },
  {
    id: "sandals",
    name: "Sandals",
    category: "clothes",
    when: (trip) => hasWeather(trip, "hot") || hasActivity(trip, "beach", "swimming"),
    quantity: () => 1,
  },
  {
    id: "hat",
    name: "Warm hat",
    category: "clothes",
    when: (trip) => hasWeather(trip, "cold", "snow") || hasActivity(trip, "skiing"),
    quantity: () => 1,
  },
  {
    id: "gloves",
    name: "Gloves",
    category: "clothes",
    when: (trip) => hasWeather(trip, "cold", "snow") || hasActivity(trip, "skiing"),
    quantity: () => 1,
  },
  {
    id: "base-layers",
    name: "Base layers",
    category: "clothes",
    when: (trip) => hasWeather(trip, "snow") || hasActivity(trip, "skiing"),
    quantity: baseLayerCount,
  },

  { id: "toothbrush", name: "Toothbrush", category: "toiletries", quantity: () => 1 },
  { id: "toothpaste", name: "Toothpaste", category: "toiletries", quantity: () => 1 },
  { id: "deodorant", name: "Deodorant", category: "toiletries", quantity: () => 1 },
  {
    id: "wash-kit",
    name: "Shampoo and soap",
    category: "toiletries",
    when: (trip) => trip.nights >= 1 || hasActivity(trip, "beach", "swimming"),
    quantity: () => 1,
  },
  {
    id: "sunscreen",
    name: "Sunscreen",
    category: "toiletries",
    when: (trip) =>
      hasWeather(trip, "hot", "snow") || hasActivity(trip, "beach", "swimming", "skiing"),
    quantity: () => 1,
  },
  {
    id: "lip-balm",
    name: "Lip balm",
    category: "toiletries",
    when: (trip) => hasWeather(trip, "cold", "snow") || hasActivity(trip, "skiing"),
    quantity: () => 1,
  },
  {
    id: "meds",
    name: "Personal medications",
    category: "toiletries",
    quantity: () => 1,
    note: (trip) => (trip.nights > 7 ? "bring a few extra days" : undefined),
  },
  {
    id: "bug-spray",
    name: "Insect repellent",
    category: "toiletries",
    when: (trip) =>
      hasActivity(trip, "hiking", "camping") && hasWeather(trip, "hot", "mild") && !hasWeather(trip, "snow"),
    quantity: () => 1,
  },
  {
    id: "liquids-bag",
    name: "Quart-size liquids bag",
    category: "toiletries",
    when: (trip) => carryOn(trip),
    quantity: () => 1,
  },

  { id: "charger", name: "Phone charger", category: "electronics", quantity: () => 1 },
  {
    id: "power-bank",
    name: "Power bank",
    category: "electronics",
    when: (trip) => hasActivity(trip, "hiking", "camping", "skiing") || trip.nights >= 4,
    quantity: () => 1,
  },
  {
    id: "headphones",
    name: "Headphones",
    category: "electronics",
    when: (trip) => carryOn(trip),
    quantity: () => 1,
  },
  {
    id: "laptop",
    name: "Laptop",
    category: "electronics",
    when: (trip) => hasActivity(trip, "business"),
    quantity: () => 1,
    note: () => "and the charger",
  },

  { id: "id", name: "Photo ID", category: "documents", quantity: () => 1 },
  { id: "cards", name: "Cards and some cash", category: "documents", quantity: () => 1 },
  { id: "bookings", name: "Booking confirmations", category: "documents", quantity: () => 1 },
  {
    id: "boarding-pass",
    name: "Boarding pass",
    category: "documents",
    when: (trip) => carryOn(trip),
    quantity: () => 1,
    note: () => "save an offline copy",
  },
  { id: "insurance", name: "Insurance card", category: "documents", quantity: () => 1 },
  {
    id: "ski-rental",
    name: "Ski rental confirmation",
    category: "documents",
    when: (trip) => hasActivity(trip, "skiing") && carryOn(trip),
    quantity: () => 1,
  },

  {
    id: "sunglasses",
    name: "Sunglasses",
    category: "gear",
    when: (trip) => hasWeather(trip, "hot", "snow") || hasActivity(trip, "beach", "skiing"),
    quantity: () => 1,
  },
  {
    id: "umbrella",
    name: "Umbrella",
    category: "gear",
    when: (trip) => hasWeather(trip, "rainy") && !hasActivity(trip, "hiking", "camping"),
    quantity: () => 1,
  },
  {
    id: "beach-towel",
    name: "Beach towel",
    category: "gear",
    when: (trip) => hasActivity(trip, "beach"),
    quantity: () => 1,
    note: (trip) => (carryOn(trip) ? "a thin travel towel is enough" : undefined),
  },
  {
    id: "swim-towel",
    name: "Quick-dry towel",
    category: "gear",
    when: (trip) => hasActivity(trip, "swimming") && !hasActivity(trip, "beach"),
    quantity: () => 1,
  },
  {
    id: "daypack",
    name: "Daypack",
    category: "gear",
    when: (trip) => hasActivity(trip, "hiking", "camping"),
    quantity: () => 1,
    note: (trip) => (carryOn(trip) ? "your carry-on can do this job" : undefined),
  },
  {
    id: "water-bottle",
    name: "Water bottle",
    category: "gear",
    when: (trip) => hasActivity(trip, "hiking", "camping", "beach", "skiing"),
    quantity: () => 1,
  },
  {
    id: "headlamp",
    name: "Headlamp",
    category: "gear",
    when: (trip) => hasActivity(trip, "hiking", "camping"),
    quantity: () => 1,
  },
  {
    id: "sleeping-bag",
    name: "Sleeping bag",
    category: "gear",
    when: (trip) => hasActivity(trip, "camping") && !carryOn(trip),
    quantity: () => 1,
  },
  {
    id: "tent",
    name: "Tent",
    category: "gear",
    when: (trip) => hasActivity(trip, "camping") && !carryOn(trip),
    quantity: () => 1,
  },
  {
    id: "camp-rental",
    name: "Sleeping bag and tent",
    category: "gear",
    when: (trip) => hasActivity(trip, "camping") && carryOn(trip),
    quantity: () => 1,
    note: () => "won't fit in a carry-on — rent or ship them",
  },
  {
    id: "goggles",
    name: "Ski goggles",
    category: "gear",
    when: (trip) => hasActivity(trip, "skiing"),
    quantity: () => 1,
  },
  {
    id: "swim-goggles",
    name: "Swim goggles",
    category: "gear",
    when: (trip) => hasActivity(trip, "swimming"),
    quantity: () => 1,
  },
  {
    id: "skis",
    name: "Skis or snowboard",
    category: "gear",
    when: (trip) => hasActivity(trip, "skiing") && !carryOn(trip),
    quantity: () => 1,
    note: () => "unless you're renting",
  },
];

export function buildList(input: RawTrip = {}): PackingItem[] {
  const trip = normalizeTrip(input);
  const items: PackingItem[] = [];

  for (const rule of RULES) {
    if (rule.when && !rule.when(trip)) continue;
    const quantity = Math.round(rule.quantity(trip));
    if (!Number.isFinite(quantity) || quantity <= 0) continue;
    const item: PackingItem = {
      id: rule.id,
      name: rule.name,
      category: rule.category,
      quantity,
    };
    const note = rule.note?.(trip);
    if (note) item.note = note;
    items.push(item);
  }

  return items;
}

export function tripSummary(input: RawTrip = {}): string {
  const trip = normalizeTrip(input);
  const nights = trip.nights === 1 ? "1 night" : `${trip.nights} nights`;
  const weather = effectiveWeather(trip).map((kind) => WEATHER_LABELS[kind].toLowerCase());
  const weatherText = trip.weather.length ? weather.join(", ") : `${weather.join(", ")} (assumed)`;
  const parts = [nights, weatherText];
  if (trip.activities.length) {
    parts.push(trip.activities.map((activity) => ACTIVITY_LABELS[activity].toLowerCase()).join(", "));
  }
  if (trip.laundry) parts.push("laundry available");
  return parts.join(" · ");
}
