import { route, json } from "@/lib/http";
import { requireAccount } from "@/lib/auth";
import { getCatalog } from "@/lib/menu";

export const dynamic = "force-dynamic";

export const GET = route(async () => {
  await requireAccount("admin");
  return json(await getCatalog());
});
