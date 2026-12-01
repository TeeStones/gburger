import { z } from "zod";
import { HttpError } from "./http";
import { audit, pushNotice } from "./audit";
import { buildMenuView, getCatalog, setAvailability } from "./menu";
import { K } from "./redis";
import type { Account } from "./types";

export const availabilitySchema = z.object({
  kind: z.enum(["product", "extra", "ingredient"]),
  id: z.string().min(1).max(60),
  status: z.enum(["available", "unavailable", "out_of_stock"]),
});

/** Raw items + current status for the toggle screens (staff and admin share this shape). */
export async function availabilityOverview() {
  const cat = await getCatalog();
  const view = buildMenuView(cat);
  return {
    ingredients: cat.ingredients.map((i) => ({ id: i.id, name: i.name })),
    products: cat.products.map((p) => ({
      id: p.id,
      name: p.name,
      priced: p.price !== null,
      effective: view.products.find((v) => v.id === p.id)?.reason ?? null,
    })),
    extras: cat.extras.map((e) => ({ id: e.id, name: e.name })),
    availability: cat.availability,
  };
}

/**
 * Persists the change in Redis (the customer menu reads the same hash, so the change is live on the next menu fetch),
 * records WHO changed it, and tells the admin. Returns the products that are affected.
 */
export async function applyAvailabilityChange(actor: Account, input: z.infer<typeof availabilitySchema>) {
  const before = await getCatalog();
  const exists =
    (input.kind === "product" && before.products.some((p) => p.id === input.id)) ||
    (input.kind === "extra" && before.extras.some((e) => e.id === input.id)) ||
    (input.kind === "ingredient" && before.ingredients.some((i) => i.id === input.id));
  if (!exists) throw new HttpError(404, "Item not found");

  const beforeView = buildMenuView(before);
  await setAvailability(input.kind, input.id, input.status);
  const after = await getCatalog();
  const afterView = buildMenuView(after);

  const changed = afterView.products
    .filter((p) => beforeView.products.find((b) => b.id === p.id)?.available !== p.available)
    .map((p) => ({ id: p.id, name: p.name, available: p.available }));

  const label =
    input.kind === "ingredient"
      ? before.ingredients.find((i) => i.id === input.id)?.name
      : input.kind === "product"
        ? before.products.find((p) => p.id === input.id)?.name
        : before.extras.find((e) => e.id === input.id)?.name;

  await audit(actor, "availability.set", `${input.kind}:${input.id}`, `${label} -> ${input.status}`);
  await pushNotice(K.notifAdmin, {
    kind: "availability",
    text: `${actor.name} set ${label} to ${input.status.replace(/_/g, " ")}${changed.length ? ` (affects ${changed.map((c) => c.name).join(", ")})` : ""}`,
  });
  return { ok: true, status: input.status, affected: changed };
}
