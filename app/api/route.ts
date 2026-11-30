import { route, json } from "@/lib/http";
import { getMenuView } from "@/lib/menu";
import { getSettings } from "@/lib/settings";
import { generateSlots, isOpenNow } from "@/lib/time";

export const dynamic = "force-dynamic";

// Public: live menu (availability), settings the customer needs, and pickup slots.
export const GET = route(async () => {
  const [menu, settings] = await Promise.all([getMenuView(), getSettings()]);
  return json({
    menu,
    settings,
    slots: generateSlots(settings),
    openNow: isOpenNow(settings),
  });
});
