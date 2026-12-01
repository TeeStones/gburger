import { redis, parse, K } from "./redis";
import type {
  Availability,
  CatalogEntryView,
  Extra,
  ExtraView,
  Ingredient,
  MenuView,
  Product,
} from "./types";

// ---------------------------------------------------------------------------
// Seed data — taken from the owner's menu. PRICES ARE NOT SEEDED because none were supplied
// (only the two extras have prices). Products with no price cannot be ordered until the admin sets one.
// ---------------------------------------------------------------------------
const INGREDIENTS: Ingredient[] = [
  { id: "beef-patty", name: "Smashed beef patty", description: "Gburger-style, made in-house", unit: "patty" },
  { id: "cheese", name: "Melted cheese", unit: "slice" },
  { id: "coleslaw", name: "House coleslaw" },
  { id: "vinaigrette", name: "Signature vinaigrette" },
  { id: "grilled-onions", name: "Seasoned grilled onions" },
  { id: "mustard-mayo", name: "Premium mustard mayo" },
  { id: "g-sauce", name: "G sauce" },
  { id: "texmex-chilli", name: "Texmex chilli" },
  { id: "salad", name: "Crisp salad" },
  { id: "potato-bun", name: "Soft potato bun" },
  { id: "fries", name: "Premium fries" },
  { id: "ketchup", name: "Ketchup" },
];

const ess = (id: string) => ({ id, essential: true });
const opt = (id: string) => ({ id, essential: false });

const PRODUCTS: Product[] = [
  {
    id: "house-beef",
    name: "House Beef Burger",
    description:
      "Gburger style smashed beef patty, house coleslaw, signature vinaigrette seasoned grilled onions, premium mustard mayo on a soft potato bun.",
    category: "burgers",
    price: null,
    sort: 1,
    recipe: [ess("beef-patty"), ess("potato-bun"), opt("coleslaw"), opt("vinaigrette"), opt("grilled-onions"), opt("mustard-mayo")],
  },
  {
    id: "house-cheese",
    name: "House Cheese Burger",
    description:
      "Gburger style smashed beef patty, house coleslaw, signature vinaigrette seasoned grilled onions, premium mustard mayo, melted cheese on a soft potato bun.",
    category: "burgers",
    price: null,
    sort: 2,
    recipe: [ess("beef-patty"), ess("potato-bun"), ess("cheese"), opt("coleslaw"), opt("vinaigrette"), opt("grilled-onions"), opt("mustard-mayo")],
  },
  {
    id: "house-double",
    name: "House Double Burger",
    description:
      "Gburger style double smashed beef patty, house coleslaw, signature vinaigrette, seasoned grilled onions, premium mustard mayo on a soft potato bun.",
    category: "burgers",
    price: null,
    sort: 3,
    recipe: [ess("beef-patty"), ess("potato-bun"), opt("coleslaw"), opt("vinaigrette"), opt("grilled-onions"), opt("mustard-mayo")],
  },
  {
    id: "house-double-double",
    name: "House Double Double",
    description:
      "Gburger style double smashed beef patty, double melted cheese, house coleslaw, signature vinaigrette, seasoned grilled onions, premium mustard mayo on a soft potato bun.",
    category: "burgers",
    price: null,
    sort: 4,
    recipe: [ess("beef-patty"), ess("potato-bun"), ess("cheese"), opt("coleslaw"), opt("vinaigrette"), opt("grilled-onions"), opt("mustard-mayo")],
  },
  {
    id: "g-mex",
    name: "G-Mex Chilli Cheese Burger",
    description:
      "Gburger style smashed beef patty, premium cheese, G sauce, texmex chilli, crisp salad, seasoned grilled onions on a soft potato bun.",
    category: "burgers",
    price: null,
    sort: 5,
    recipe: [ess("beef-patty"), ess("potato-bun"), ess("cheese"), opt("g-sauce"), opt("texmex-chilli"), opt("salad"), opt("grilled-onions")],
  },
  {
    id: "big-g",
    name: "Big G",
    description:
      "Gburger style double smashed beef patty, premium cheese, G sauce, seasoned grilled onions, crisp salad on a soft potato bun, club cut.",
    category: "burgers",
    price: null,
    sort: 6,
    recipe: [ess("beef-patty"), ess("potato-bun"), ess("cheese"), opt("g-sauce"), opt("grilled-onions"), opt("salad")],
  },
  {
    id: "fries",
    name: "Fries",
    description: "Premium fries, deep fried, served with ketchup.",
    category: "sides",
    price: null,
    sort: 7,
    recipe: [ess("fries"), opt("ketchup")],
  },
  {
    id: "chilli-cheese-fries",
    name: "Chilli Cheese Fries",
    description:
      "Premium fries deep fried, topped with texmex chilli, house coleslaw, seasoned grilled onions, ketchup, signature vinaigrette sauce and melted cheese.",
    category: "sides",
    price: null,
    sort: 8,
    recipe: [ess("fries"), ess("cheese"), opt("texmex-chilli"), opt("coleslaw"), opt("grilled-onions"), opt("ketchup"), opt("vinaigrette")],
  },
];

const EXTRAS: Extra[] = [
  { id: "extra-patty", name: "Extra beef patty", price: 1500, ingredientId: "beef-patty", sort: 1 },
  { id: "extra-cheese", name: "Extra cheese", price: 1000, ingredientId: "cheese", sort: 2 },
];

/** Seeds the menu once. Safe to call repeatedly. */
export async function seedMenuIfEmpty(): Promise<boolean> {
  const r = redis();
  const claimed = await r.set(K.seeded, String(Date.now()), { nx: true });
  if (!claimed) return false;
  const p = r.multi();
  for (const i of INGREDIENTS) p.hset(K.ingredients, { [i.id]: JSON.stringify(i) });
  for (const x of PRODUCTS) p.hset(K.products, { [x.id]: JSON.stringify(x) });
  for (const e of EXTRAS) p.hset(K.extras, { [e.id]: JSON.stringify(e) });
  await p.exec();
  return true;
}

// ---------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------
async function readHash<T>(key: string): Promise<T[]> {
  const raw = (await redis().hgetall(key)) as Record<string, unknown> | null;
  if (!raw) return [];
  return Object.values(raw)
    .map((v) => parse<T>(v))
    .filter((v): v is T => v !== null);
}

export async function getAvailabilityMap(): Promise<Record<string, Availability>> {
  const raw = (await redis().hgetall(K.availability)) as Record<string, string> | null;
  return (raw ?? {}) as Record<string, Availability>;
}

export async function getCatalog() {
  const [products, extras, ingredients, availability] = await Promise.all([
    readHash<Product>(K.products),
    readHash<Extra>(K.extras),
    readHash<Ingredient>(K.ingredients),
    getAvailabilityMap(),
  ]);
  products.sort((a, b) => a.sort - b.sort);
  extras.sort((a, b) => a.sort - b.sort);
  ingredients.sort((a, b) => a.name.localeCompare(b.name));
  return { products, extras, ingredients, availability };
}

export const avail = (map: Record<string, Availability>, key: string): Availability => map[key] ?? "available";

const STATUS_TEXT: Record<Availability, string> = {
  available: "",
  unavailable: "Unavailable right now",
  out_of_stock: "Out of stock",
};

/**
 * The single source of truth for what a customer can order right now.
 * Used by the public menu AND re-checked by the order service, so a stale browser tab can never place an invalid order.
 */
export function buildMenuView(cat: Awaited<ReturnType<typeof getCatalog>>): MenuView {
  const ingName = new Map(cat.ingredients.map((i) => [i.id, i.name]));
  const ingOk = (id: string) => avail(cat.availability, `ingredient:${id}`) === "available";

  const products: CatalogEntryView[] = cat.products.map((p) => {
    const own = avail(cat.availability, `product:${p.id}`);
    const missingEssential = p.recipe.filter((l) => l.essential && !ingOk(l.id));
    const without = p.recipe.filter((l) => !l.essential && !ingOk(l.id)).map((l) => ingName.get(l.id) ?? l.id);
    let reason: string | undefined;
    if (p.price === null) reason = "Price coming soon";
    else if (own !== "available") reason = STATUS_TEXT[own];
    else if (missingEssential.length) reason = `Unavailable: ${missingEssential.map((l) => ingName.get(l.id) ?? l.id).join(", ")} ${missingEssential.length > 1 ? "are" : "is"} out`;
    return {
      id: p.id,
      name: p.name,
      description: p.description,
      category: p.category,
      price: p.price,
      available: !reason,
      reason,
      removable: p.recipe
        .filter((l) => !l.essential && ingOk(l.id))
        .map((l) => ({ id: l.id, name: ingName.get(l.id) ?? l.id })),
      without,
    };
  });

  const extras: ExtraView[] = cat.extras.map((e) => {
    const own = avail(cat.availability, `extra:${e.id}`);
    let reason: string | undefined;
    if (own !== "available") reason = STATUS_TEXT[own];
    else if (e.ingredientId && !ingOk(e.ingredientId)) reason = "Unavailable right now";
    return { id: e.id, name: e.name, price: e.price, available: !reason, reason };
  });

  return { products, extras, generatedAt: Date.now() };
}

export async function getMenuView(): Promise<MenuView> {
  return buildMenuView(await getCatalog());
}

// ---------------------------------------------------------------------------
// Writes (callers must authorise + audit)
// ---------------------------------------------------------------------------
export async function setAvailability(
  kind: "product" | "extra" | "ingredient",
  id: string,
  status: Availability,
): Promise<void> {
  // HSET on a single field is atomic, so two staff toggling different items never overwrite each other.
  await redis().hset(K.availability, { [`${kind}:${id}`]: status });
}

export async function updateProduct(id: string, patch: Partial<Pick<Product, "name" | "description" | "price" | "sort">>) {
  const cur = parse<Product>(await redis().hget(K.products, id));
  if (!cur) return null;
  const next: Product = { ...cur, ...patch };
  await redis().hset(K.products, { [id]: JSON.stringify(next) });
  return next;
}

export async function updateExtra(id: string, patch: Partial<Pick<Extra, "name" | "price">>) {
  const cur = parse<Extra>(await redis().hget(K.extras, id));
  if (!cur) return null;
  const next: Extra = { ...cur, ...patch };
  await redis().hset(K.extras, { [id]: JSON.stringify(next) });
  return next;
}
