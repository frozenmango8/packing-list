import { tripSummary, type RawTrip } from "./rules";
import {
  CATEGORIES,
  CATEGORY_LABELS,
  type Category,
  type CustomItem,
  type PackingItem,
} from "./types";

export function combineItems(
  generated: PackingItem[],
  custom: readonly { id: string; name: string; category: string; quantity: number }[],
): PackingItem[] {
  const extras: PackingItem[] = [];
  for (const item of custom) {
    const name = item.name.trim();
    if (!name) continue;
    if (!(CATEGORIES as readonly string[]).includes(item.category)) continue;
    const category = item.category as CustomItem["category"];
    const parsed = Math.floor(Number(item.quantity));
    const quantity = Number.isFinite(parsed) ? Math.min(99, Math.max(1, parsed)) : 1;
    extras.push({
      id: item.id,
      name: name.slice(0, 80),
      category,
      quantity,
    });
  }
  return generated.concat(extras);
}

export function itemsByCategory(items: PackingItem[]): { category: Category; label: string; items: PackingItem[] }[] {
  return CATEGORIES.map((category) => ({
    category,
    label: CATEGORY_LABELS[category],
    items: items.filter((item) => item.category === category),
  })).filter((group) => group.items.length > 0);
}

export function pieceCount(items: PackingItem[]): number {
  return items.reduce((sum, item) => sum + item.quantity, 0);
}

export function toPlainText(
  name: string,
  input: RawTrip,
  items: PackingItem[],
  checked: ReadonlySet<string>,
): string {
  const lines = [name.trim() || "Packing list", tripSummary(input), ""];

  for (const group of itemsByCategory(items)) {
    lines.push(group.label);
    for (const item of group.items) {
      const mark = checked.has(item.id) ? "[x]" : "[ ]";
      let line = `${mark} ${item.name}`;
      if (item.quantity > 1) line += ` × ${item.quantity}`;
      if (item.note) line += ` (${item.note})`;
      lines.push(line);
    }
    lines.push("");
  }

  return lines.join("\n").trim() + "\n";
}
