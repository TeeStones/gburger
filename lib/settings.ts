import { redis, parse, K } from "./redis";
import type { BusinessSettings, DayHours } from "./types";

const day = (open = "11:00", close = "22:00"): DayHours => ({ closed: false, open, close });

/**
 * Defaults. Hours are PLACEHOLDERS taken from a public listing and must be confirmed by the owner in the admin portal.
 * Coordinates are intentionally null: the admin must enter them (we do not invent them).
 */
export const DEFAULT_SETTINGS: BusinessSettings = {
  name: "G Burger by Galaxy",
  tagline: "Smashed beef patties. Made fresh. Ready when you are.",
  orderPhone: "0803 992 8099",
  whatsappNumber: "2348039928099",
  email: "",
  address: "55 Kumasi Crescent, Wuse 2, Abuja",
  lat: null,
  lng: null,
  placeId: "",
  mapsUrl: "",
  locationNote: "Wuse 2, Abuja",
  pickupInstructions:
    "Collect at the G Burger counter. Please quote your order number (for example GB-00012) when you arrive.",
  prepMinutes: 20,
  slotIntervalMin: 15,
  maxOrdersPerSlot: 6,
  acceptingOrders: true,
  requirePaymentBeforePreparing: true,
  hours: {
    sun: day(),
    mon: day(),
    tue: day(),
    wed: day(),
    thu: day(),
    fri: day(),
    sat: day(),
  },
  bank: { bankName: "Moniepoint", accountNumber: "8224998551", accountName: "Galaxy burger" },
  instagram: "",
};

export async function getSettings(): Promise<BusinessSettings> {
  const stored = parse<Partial<BusinessSettings>>(await redis().get(K.settings));
  if (!stored) return DEFAULT_SETTINGS;
  return {
    ...DEFAULT_SETTINGS,
    ...stored,
    hours: { ...DEFAULT_SETTINGS.hours, ...(stored.hours ?? {}) },
    bank: { ...DEFAULT_SETTINGS.bank, ...(stored.bank ?? {}) },
  };
}

export async function saveSettings(next: BusinessSettings): Promise<void> {
  await redis().set(K.settings, JSON.stringify(next));
}

/** Settings that are safe to show to anyone. (Bank details are shown to customers because they must pay to them.) */
export function publicSettings(s: BusinessSettings) {
  return s;
}
