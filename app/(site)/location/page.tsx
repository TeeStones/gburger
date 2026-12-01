import type { Metadata } from "next";
import { mapsLinks } from "@/lib/maps";
import { siteSettings, telHref } from "@/lib/site-data";
import { isOpenNow, DAYS } from "@/lib/time";

export const metadata: Metadata = {
  title: "Find us",
  description: "G Burger by Galaxy location, opening hours and directions in Wuse 2, Abuja.",
};
export const dynamic = "force-dynamic";

const DAY_NAMES: Record<(typeof DAYS)[number], string> = { sun: "Sunday", mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday" };
const ORDER = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

function t12(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
}

export default async function LocationPage() {
  const s = await siteSettings();
  const links = mapsLinks(s);
  const open = isOpenNow(s);

  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <h1 className="font-display text-4xl font-bold sm:text-5xl">Find us</h1>
      <p className="mt-2 text-zinc-400">Pickup only. Collect your order here.</p>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="glass overflow-hidden">
          {links.embed ? (
            <iframe
              title={`Map showing ${s.name}`}
              src={links.embed}
              className="h-[380px] w-full border-0 sm:h-[460px]"
              loading="lazy"
              allowFullScreen
              referrerPolicy="no-referrer-when-downgrade"
            />
          ) : (
            <div className="grid h-[380px] place-items-center p-6 text-center sm:h-[460px]">
              <div>
                <p className="font-display text-2xl font-bold">{s.name}</p>
                <p className="mt-2 text-zinc-300">{s.address}</p>
                <p className="mt-4 text-sm text-zinc-400">The interactive map isn&apos;t switched on yet, but the buttons below open Google Maps directly.</p>
              </div>
            </div>
          )}
        </div>

        <div className="glass p-6">
          <p className={`chip ${open ? "text-emerald-300" : ""}`}>{open ? "Open now" : "Closed now"}</p>
          <h2 className="mt-3 font-display text-2xl font-bold">{s.name}</h2>
          <address className="mt-2 not-italic text-zinc-300">{s.address}</address>
          {s.locationNote && <p className="mt-1 text-sm text-zinc-400">{s.locationNote}</p>}
          <p className="mt-3 text-sm">
            Phone orders: <a className="text-amber-glow" href={telHref(s.orderPhone)}>{s.orderPhone}</a>
          </p>

          <div className="mt-5 flex flex-wrap gap-3">
            <a className="btn-primary" href={links.directions} target="_blank" rel="noopener noreferrer">
              Get Directions
            </a>
            <a className="btn-ghost" href={links.open} target="_blank" rel="noopener noreferrer">
              Open in Google Maps
            </a>
          </div>

          <h3 className="mt-8 font-display text-lg font-bold">Opening hours</h3>
          <table className="mt-2 w-full text-sm">
            <tbody>
              {ORDER.map((d) => (
                <tr key={d} className="border-b border-white/5">
                  <th scope="row" className="py-1.5 pr-4 text-left font-normal text-zinc-400">
                    {DAY_NAMES[d]}
                  </th>
                  <td className="py-1.5 text-right">{s.hours[d].closed ? "Closed" : `${t12(s.hours[d].open)} – ${t12(s.hours[d].close)}`}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <h3 className="mt-6 font-display text-lg font-bold">Pickup instructions</h3>
          <p className="mt-1 text-sm text-zinc-300">{s.pickupInstructions}</p>
        </div>
      </div>
    </div>
  );
}
