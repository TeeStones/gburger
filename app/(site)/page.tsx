import Link from "next/link";
import BurgerExperience from "@/components/burger3d/BurgerExperience";
import { Reveal, Tilt } from "@/components/motion";
import { getMenuView } from "@/lib/menu";
import { isOpenNow } from "@/lib/time";
import { siteSettings, telHref } from "@/lib/site-data";
import { naira } from "@/lib/format";
import type { MenuView } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function Home() {
  const s = await siteSettings();
  let menu: MenuView | null = null;
  try {
    menu = await getMenuView();
  } catch {
    menu = null;
  }
  const open = isOpenNow(s);
  const featured = menu?.products.filter((p) => p.category === "burgers").slice(0, 3) ?? [];

  return (
    <>
      <section className="relative mx-auto max-w-6xl px-4 pb-10 pt-16 sm:pt-24">
        <Reveal>
          <p className="chip mb-5">
            <span className={`mr-2 inline-block h-2 w-2 rounded-full ${open ? "bg-emerald-400" : "bg-zinc-500"}`} aria-hidden="true" />
            {open ? "Open now · online pickup orders" : "Currently closed · you can still schedule a pickup"}
          </p>
          <h1 className="font-display text-5xl font-bold leading-[1.02] tracking-tight sm:text-7xl">
            Smashed beef.
            <br />
            <span className="bg-gradient-to-r from-amber-glow via-amber-hot to-volt bg-clip-text text-transparent">Zero waiting around.</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg text-zinc-300">
            {s.tagline} Order online, pay by bank transfer and collect at {s.locationNote || s.address}.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/menu" className="btn-primary">
              Order for pickup
            </Link>
            <a href={telHref(s.orderPhone)} className="btn-ghost">
              Or call {s.orderPhone}
            </a>
          </div>
        </Reveal>
      </section>

      <BurgerExperience />

      <section className="mx-auto max-w-6xl px-4 py-16" aria-labelledby="fav">
        <Reveal>
          <h2 id="fav" className="font-display text-3xl font-bold sm:text-4xl">
            House favourites
          </h2>
        </Reveal>
        <div className="mt-8 grid gap-5 md:grid-cols-3" style={{ perspective: "1200px" }}>
          {featured.length === 0 && (
            <p className="text-zinc-400">Our menu is loading. Please check the full menu.</p>
          )}
          {featured.map((p, i) => (
            <Reveal key={p.id} delay={i * 90}>
              <Tilt className="glass h-full p-6">
                <h3 className="font-display text-xl font-bold">{p.name}</h3>
                <p className="mt-2 text-sm text-zinc-400">{p.description}</p>
                <p className="mt-4 font-semibold text-amber-glow">{p.price === null ? "Price coming soon" : naira(p.price)}</p>
              </Tilt>
            </Reveal>
          ))}
        </div>
        <div className="mt-8">
          <Link href="/menu" className="btn-ghost">
            See the full menu
          </Link>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-10" aria-labelledby="how">
        <Reveal>
          <h2 id="how" className="font-display text-3xl font-bold sm:text-4xl">
            How pickup works
          </h2>
        </Reveal>
        <ol className="mt-8 grid gap-5 md:grid-cols-3">
          {[
            ["1", "Choose & pick a time", "Build your order and choose a pickup time that suits you."],
            ["2", "Pay by transfer", "Send the total to our Moniepoint account. Our team verifies it and confirms your order."],
            ["3", "Collect", "Show your order number at the counter. We'll mark it ready when it's hot."],
          ].map(([n, t, d], i) => (
            <li key={n}>
              <Reveal delay={i * 90}>
                <div className="glass h-full p-6">
                  <span className="font-display text-4xl font-bold text-volt">{n}</span>
                  <h3 className="mt-2 text-lg font-semibold">{t}</h3>
                  <p className="mt-1 text-sm text-zinc-400">{d}</p>
                </div>
              </Reveal>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-10">
        <Reveal>
          <div className="glass flex flex-col items-start justify-between gap-5 p-8 md:flex-row md:items-center">
            <div>
              <h2 className="font-display text-2xl font-bold">Find us in Wuse 2</h2>
              <p className="mt-1 text-zinc-400">{s.address}</p>
            </div>
            <Link href="/location" className="btn-primary">
              Map &amp; directions
            </Link>
          </div>
        </Reveal>
      </section>
    </>
  );
}
