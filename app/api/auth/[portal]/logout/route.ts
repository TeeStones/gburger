import { route, json, HttpError } from "@/lib/http";
import { endSession } from "@/lib/auth";

export const POST = route<{ portal: string }>(async (_req, { params }) => {
  if (params.portal !== "staff" && params.portal !== "admin") throw new HttpError(404, "Not found");
  await endSession(params.portal);
  return json({ ok: true });
});
