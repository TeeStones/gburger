import { route, json, readJson } from "@/lib/http";
import { requireAccount } from "@/lib/auth";
import { applyAvailabilityChange, availabilityOverview, availabilitySchema } from "@/lib/availability";

export const dynamic = "force-dynamic";

export const GET = route(async () => {
  await requireAccount("admin");
  return json(await availabilityOverview());
});

export const POST = route(async (req) => {
  const me = await requireAccount("admin");
  const body = availabilitySchema.parse(await readJson(req));
  return json(await applyAvailabilityChange(me, body));
});
