import { z } from "zod";
import { route, json, readJson } from "@/lib/http";
import { requireAccount } from "@/lib/auth";
import { getSettings, saveSettings } from "@/lib/settings";
import { audit } from "@/lib/audit";

export const dynamic = "force-dynamic";

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use 24-hour time like 11:00");
const day = z.object({ closed: z.boolean(), open: hhmm, close: hhmm });

const schema = z.object({
  name: z.string().trim().min(2).max(80),
  tagline: z.string().trim().max(160),
  orderPhone: z.string().trim().min(7).max(20),
  whatsappNumber: z.string().regex(/^\d{10,15}$/, "Digits only, with country code, e.g. 2348039928099"),
  email: z.string().trim().email().or(z.literal("")),
  address: z.string().trim().min(5).max(200),
  lat: z.number().min(-90).max(90).nullable(),
  lng: z.number().min(-180).max(180).nullable(),
  placeId: z.string().trim().max(200),
  mapsUrl: z.string().trim().max(500).refine((v) => v === "" || /^https:\/\/(www\.)?(google\.[a-z.]+\/maps|maps\.app\.goo\.gl|goo\.gl\/maps)/.test(v), "Must be a Google Maps link"),
  locationNote: z.string().trim().max(300),
  pickupInstructions: z.string().trim().max(500),
  prepMinutes: z.number().int().min(5).max(180),
  slotIntervalMin: z.number().int().min(5).max(60),
  maxOrdersPerSlot: z.number().int().min(1).max(100),
  acceptingOrders: z.boolean(),
  requirePaymentBeforePreparing: z.boolean(),
  hours: z.object({ sun: day, mon: day, tue: day, wed: day, thu: day, fri: day, sat: day }),
  bank: z.object({
    bankName: z.string().trim().min(2).max(60),
    accountNumber: z.string().regex(/^\d{10}$/, "Account number must be 10 digits"),
    accountName: z.string().trim().min(2).max(80),
  }),
  instagram: z.string().trim().max(60),
});

export const GET = route(async () => {
  await requireAccount("admin");
  return json({ settings: await getSettings() });
});

export const PUT = route(async (req) => {
  const me = await requireAccount("admin");
  const next = schema.parse(await readJson(req));
  if ((next.lat === null) !== (next.lng === null)) {
    return json({ error: "Enter both latitude and longitude, or leave both empty." }, 400);
  }
  const before = await getSettings();
  await saveSettings(next);
  const changed = (Object.keys(next) as (keyof typeof next)[]).filter((k) => JSON.stringify(next[k]) !== JSON.stringify(before[k]));
  await audit(me, "settings.update", undefined, changed.join(", "));
  return json({ settings: next });
});
