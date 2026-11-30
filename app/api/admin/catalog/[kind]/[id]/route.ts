import { z } from "zod";
import { route, json, readJson, HttpError } from "@/lib/http";
import { requireAccount } from "@/lib/auth";
import { updateExtra, updateProduct } from "@/lib/menu";
import { audit } from "@/lib/audit";

const money = z.number().int().min(0).max(1_000_000);
const productPatch = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().max(400).optional(),
  price: money.nullable().optional(),
  sort: z.number().int().min(0).max(999).optional(),
});
const extraPatch = z.object({ name: z.string().trim().min(2).max(80).optional(), price: money.optional() });

export const PATCH = route<{ kind: string; id: string }>(async (req, { params }) => {
  const me = await requireAccount("admin");
  const body = await readJson(req);
  if (params.kind === "products") {
    const patch = productPatch.parse(body);
    const next = await updateProduct(params.id, patch);
    if (!next) throw new HttpError(404, "Product not found");
    await audit(me, "product.update", params.id, JSON.stringify(patch));
    return json({ product: next });
  }
  if (params.kind === "extras") {
    const patch = extraPatch.parse(body);
    const next = await updateExtra(params.id, patch);
    if (!next) throw new HttpError(404, "Extra not found");
    await audit(me, "extra.update", params.id, JSON.stringify(patch));
    return json({ extra: next });
  }
  throw new HttpError(404, "Not found");
});
