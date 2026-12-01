import { DEFAULT_SETTINGS, getSettings } from "./settings";
import type { BusinessSettings } from "./types";

/** Settings for server-rendered pages. Falls back to defaults if Redis is unreachable so public pages never crash. */
export async function siteSettings(): Promise<BusinessSettings & { degraded?: boolean }> {
  try {
    return await getSettings();
  } catch (e) {
    console.error("[site] could not read settings from Redis", e);
    return { ...DEFAULT_SETTINGS, degraded: true };
  }
}

export const telHref = (phone: string) => `tel:+234${phone.replace(/\D/g, "").replace(/^0/, "")}`;
