import { normalizeTrip } from "./rules";
import { CATEGORIES, type Category, type CustomItem, type TripInput } from "./types";

export const STORAGE_KEY = "packing-list.v1";

export interface SavedTrip {
  id: string;
  name: string;
  input: TripInput;
  custom: CustomItem[];
  checked: string[];
}

export interface TripStore {
  currentId: string;
  trips: SavedTrip[];
}

export function blankTrip(): SavedTrip {
  return {
    id: crypto.randomUUID(),
    name: "",
    input: {
      nights: 3,
      weather: ["mild"],
      activities: [],
      laundry: false,
    },
    custom: [],
    checked: [],
  };
}

export function loadStore(storage: Pick<Storage, "getItem">): TripStore {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return fresh();
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return fresh();
    const record = parsed as { currentId?: unknown; trips?: unknown };
    if (!Array.isArray(record.trips)) return fresh();

    const trips = record.trips.map(sanitizeTrip).filter((trip): trip is SavedTrip => trip !== null);
    if (!trips.length) return fresh();

    const requested = typeof record.currentId === "string" ? record.currentId : "";
    const currentId = trips.some((trip) => trip.id === requested) ? requested : trips[0].id;

    return { currentId, trips };
  } catch {
    return fresh();
  }
}

export function saveStore(storage: Pick<Storage, "setItem">, store: TripStore): void {
  storage.setItem(STORAGE_KEY, JSON.stringify(store));
}

function fresh(): TripStore {
  const trip = blankTrip();
  return { currentId: trip.id, trips: [trip] };
}

function sanitizeTrip(value: unknown): SavedTrip | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  if (typeof row.id !== "string" || row.id.trim() === "") return null;

  const input = row.input && typeof row.input === "object" ? (row.input as Record<string, unknown>) : {};
  return {
    id: row.id,
    name: typeof row.name === "string" ? row.name.slice(0, 80) : "",
    input: normalizeTrip({
      nights: input.nights,
      weather: input.weather,
      activities: input.activities,
      laundry: input.laundry,
    }),
    custom: sanitizeCustom(row.custom),
    checked: Array.isArray(row.checked)
      ? [...new Set(row.checked.filter((id): id is string => typeof id === "string"))]
      : [],
  };
}

function sanitizeCustom(value: unknown): CustomItem[] {
  if (!Array.isArray(value)) return [];
  const items: CustomItem[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object") continue;
    const row = entry as Record<string, unknown>;
    if (typeof row.id !== "string" || typeof row.name !== "string") continue;
    const name = row.name.trim();
    if (!name) continue;
    if (typeof row.category !== "string" || !(CATEGORIES as readonly string[]).includes(row.category)) continue;
    const parsed = Math.floor(Number(row.quantity));
    items.push({
      id: row.id,
      name: name.slice(0, 80),
      category: row.category as Category,
      quantity: Number.isFinite(parsed) ? Math.min(99, Math.max(1, parsed)) : 1,
    });
  }
  return items;
}
