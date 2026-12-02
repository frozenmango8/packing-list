export const WEATHER = ["hot", "mild", "cold", "rainy", "snow"] as const;
export type Weather = (typeof WEATHER)[number];

export const ACTIVITIES = [
  "beach",
  "hiking",
  "business",
  "camping",
  "skiing",
  "swimming",
  "formal",
  "carry-on",
] as const;
export type Activity = (typeof ACTIVITIES)[number];

export const CATEGORIES = [
  "clothes",
  "toiletries",
  "electronics",
  "documents",
  "gear",
] as const;
export type Category = (typeof CATEGORIES)[number];

export const WEATHER_LABELS: Record<Weather, string> = {
  hot: "Hot",
  mild: "Mild",
  cold: "Cold",
  rainy: "Rainy",
  snow: "Snow",
};

export const ACTIVITY_LABELS: Record<Activity, string> = {
  beach: "Beach",
  hiking: "Hiking",
  business: "Business",
  camping: "Camping",
  skiing: "Skiing",
  swimming: "Swimming",
  formal: "Formal event",
  "carry-on": "Flying with carry-on only",
};

export const CATEGORY_LABELS: Record<Category, string> = {
  clothes: "Clothes",
  toiletries: "Toiletries",
  electronics: "Electronics",
  documents: "Documents",
  gear: "Activity gear",
};

export interface TripInput {
  nights: number;
  weather: Weather[];
  activities: Activity[];
  laundry: boolean;
}

export interface PackingItem {
  id: string;
  name: string;
  category: Category;
  quantity: number;
  note?: string;
}

export interface CustomItem {
  id: string;
  name: string;
  category: Category;
  quantity: number;
}
