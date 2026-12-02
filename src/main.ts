import "./style.css";
import { combineItems, itemsByCategory, pieceCount, toPlainText } from "./format";
import { buildList, normalizeTrip, tripSummary } from "./rules";
import { blankTrip, loadStore, saveStore, type SavedTrip } from "./storage";
import {
  ACTIVITIES,
  ACTIVITY_LABELS,
  CATEGORIES,
  CATEGORY_LABELS,
  WEATHER,
  WEATHER_LABELS,
  type Activity,
  type Category,
  type PackingItem,
  type Weather,
} from "./types";

const saved = required<HTMLSelectElement>("saved");
const newTripBtn = required<HTMLButtonElement>("new-trip");
const deleteTripBtn = required<HTMLButtonElement>("delete-trip");
const form = required<HTMLFormElement>("trip");
const nameInput = required<HTMLInputElement>("name");
const nightsInput = required<HTMLInputElement>("nights");
const laundryInput = required<HTMLInputElement>("laundry");
const weatherBox = required<HTMLDivElement>("weather");
const activityBox = required<HTMLDivElement>("activities");
const heading = required<HTMLHeadingElement>("list-heading");
const summary = required<HTMLParagraphElement>("summary");
const groups = required<HTMLDivElement>("groups");
const customForm = required<HTMLFormElement>("custom");
const customName = required<HTMLInputElement>("custom-name");
const customQty = required<HTMLInputElement>("custom-qty");
const customCategory = required<HTMLSelectElement>("custom-category");
const copyBtn = required<HTMLButtonElement>("copy");
const printBtn = required<HTMLButtonElement>("print");
const resetBtn = required<HTMLButtonElement>("reset");
const status = required<HTMLParagraphElement>("status");

const store = loadStore(localStorage);
let statusTimer = 0;

buildChoices(weatherBox, WEATHER, WEATHER_LABELS);
buildChoices(activityBox, ACTIVITIES, ACTIVITY_LABELS);
for (const category of CATEGORIES) {
  const option = document.createElement("option");
  option.value = category;
  option.textContent = CATEGORY_LABELS[category];
  customCategory.append(option);
}

form.addEventListener("input", onEdit);
nightsInput.addEventListener("blur", () => {
  nightsInput.value = String(current().input.nights);
});
saved.addEventListener("change", () => {
  store.currentId = saved.value;
  persist();
  showCurrent();
});
newTripBtn.addEventListener("click", () => {
  const trip = blankTrip();
  store.trips.push(trip);
  store.currentId = trip.id;
  persist();
  renderSavedOptions();
  showCurrent();
  nameInput.focus();
});
deleteTripBtn.addEventListener("click", () => {
  const trip = current();
  const label = trip.name.trim() || "Untitled trip";
  if (!confirm(`Delete ${label}?`)) return;
  const index = store.trips.findIndex((entry) => entry.id === trip.id);
  store.trips.splice(index, 1);
  if (!store.trips.length) store.trips.push(blankTrip());
  const next = store.trips[Math.min(Math.max(index, 0), store.trips.length - 1)];
  if (!next) return;
  store.currentId = next.id;
  persist();
  renderSavedOptions();
  showCurrent();
});

groups.addEventListener("change", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLInputElement) || target.type !== "checkbox") return;
  const trip = current();
  if (target.checked) {
    if (!trip.checked.includes(target.value)) trip.checked.push(target.value);
  } else {
    trip.checked = trip.checked.filter((id) => id !== target.value);
  }
  target.closest("li")?.classList.toggle("checked", target.checked);
  persist();
});

customForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const name = customName.value.trim();
  if (!name) {
    customName.value = "";
    customName.focus();
    return;
  }
  const parsed = Math.floor(Number(customQty.value));
  current().custom.push({
    id: crypto.randomUUID(),
    name,
    category: customCategory.value as Category,
    quantity: Number.isFinite(parsed) ? Math.min(99, Math.max(1, parsed)) : 1,
  });
  customName.value = "";
  customQty.value = "1";
  persist();
  renderList();
  customName.focus();
});

copyBtn.addEventListener("click", () => {
  const trip = current();
  const items = itemsFor(trip);
  const text = toPlainText(trip.name, trip.input, items, new Set(trip.checked));
  void copyText(text).then((ok) => {
    setStatus(ok ? "Copied." : "Couldn't copy from this browser.");
  });
});

printBtn.addEventListener("click", () => {
  window.print();
});

resetBtn.addEventListener("click", () => {
  current().checked = [];
  persist();
  renderList();
  setStatus("Checks cleared.");
});

renderSavedOptions();
showCurrent();

function onEdit() {
  const trip = current();
  trip.name = nameInput.value.slice(0, 80);
  trip.input = normalizeTrip(buildListInput());
  syncSavedLabel();
  persist();
  renderList();
}

function buildListInput() {
  return {
    nights: Number(nightsInput.value),
    laundry: laundryInput.checked,
    weather: selected(weatherBox) as Weather[],
    activities: selected(activityBox) as Activity[],
  };
}

function showCurrent() {
  const trip = current();
  nameInput.value = trip.name;
  nightsInput.value = String(trip.input.nights);
  laundryInput.checked = trip.input.laundry;
  for (const input of weatherBox.querySelectorAll<HTMLInputElement>("input")) {
    input.checked = trip.input.weather.includes(input.value as Weather);
  }
  for (const input of activityBox.querySelectorAll<HTMLInputElement>("input")) {
    input.checked = trip.input.activities.includes(input.value as Activity);
  }
  renderList();
}

function renderList() {
  const trip = current();
  const items = itemsFor(trip);
  const valid = new Set(items.map((item) => item.id));
  const checked = trip.checked.filter((id) => valid.has(id));
  if (checked.length !== trip.checked.length) {
    trip.checked = checked;
    persist();
  }

  const label = trip.name.trim() || "Untitled trip";
  heading.textContent = label;
  document.title = trip.name.trim() ? `${label} · Packing list` : "Packing list";
  const pieces = pieceCount(items);
  summary.textContent = `${tripSummary(trip.input)} · ${pieces} ${pieces === 1 ? "piece" : "pieces"}`;

  const checkedSet = new Set(checked);
  const customIds = new Set(trip.custom.map((item) => item.id));
  groups.replaceChildren();
  for (const group of itemsByCategory(items)) {
    const section = document.createElement("section");
    section.className = "group";
    const h3 = document.createElement("h3");
    h3.textContent = group.label;
    const ul = document.createElement("ul");
    for (const item of group.items) {
      ul.append(renderItem(item, checkedSet.has(item.id), customIds.has(item.id)));
    }
    section.append(h3, ul);
    groups.append(section);
  }
}

function renderItem(item: PackingItem, checked: boolean, custom: boolean): HTMLLIElement {
  const li = document.createElement("li");
  if (checked) li.classList.add("checked");

  const label = document.createElement("label");
  const box = document.createElement("input");
  box.type = "checkbox";
  box.value = item.id;
  box.checked = checked;
  const name = document.createElement("span");
  name.className = "name";
  name.textContent = item.quantity > 1 ? `${item.name} × ${item.quantity}` : item.name;
  if (item.note) {
    const note = document.createElement("span");
    note.className = "note";
    note.textContent = ` (${item.note})`;
    name.append(note);
  }
  label.append(box, name);
  li.append(label);

  if (custom) {
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "remove";
    remove.textContent = "Remove";
    remove.addEventListener("click", () => {
      const trip = current();
      trip.custom = trip.custom.filter((entry) => entry.id !== item.id);
      trip.checked = trip.checked.filter((id) => id !== item.id);
      persist();
      renderList();
    });
    li.append(remove);
  }

  return li;
}

function renderSavedOptions() {
  saved.replaceChildren();
  for (const trip of store.trips) {
    const option = document.createElement("option");
    option.value = trip.id;
    option.textContent = trip.name.trim() || "Untitled trip";
    saved.append(option);
  }
  saved.value = current().id;
}

function syncSavedLabel() {
  const trip = current();
  const option = [...saved.options].find((entry) => entry.value === trip.id);
  if (option) option.textContent = trip.name.trim() || "Untitled trip";
}

function itemsFor(trip: SavedTrip): PackingItem[] {
  return combineItems(buildList(trip.input), trip.custom);
}

function current(): SavedTrip {
  const trip = store.trips.find((entry) => entry.id === store.currentId);
  if (trip) return trip;
  if (!store.trips[0]) store.trips.push(blankTrip());
  const fallback = store.trips[0];
  if (!fallback) throw new Error("no trip");
  store.currentId = fallback.id;
  return fallback;
}

function selected(container: HTMLElement): string[] {
  return [...container.querySelectorAll<HTMLInputElement>("input:checked")].map((input) => input.value);
}

function buildChoices<T extends string>(
  container: HTMLElement,
  values: readonly T[],
  labels: Record<T, string>,
) {
  for (const value of values) {
    const label = document.createElement("label");
    const input = document.createElement("input");
    input.type = "checkbox";
    input.value = value;
    label.append(input, document.createTextNode(labels[value]));
    container.append(label);
  }
}

function persist() {
  try {
    saveStore(localStorage, store);
  } catch {
    setStatus("Couldn't save this trip in the browser.");
  }
}

function setStatus(message: string) {
  status.textContent = message;
  window.clearTimeout(statusTimer);
  if (!message) return;
  statusTimer = window.setTimeout(() => {
    status.textContent = "";
  }, 2500);
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.left = "-999px";
    document.body.append(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      // Some browsers throw instead of returning false.
    }
    area.remove();
    return ok;
  }
}

function required<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`missing #${id}`);
  return node as T;
}
