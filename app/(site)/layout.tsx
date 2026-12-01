import Link from "next/link";
import { CartProvider } from "@/components/cart";
import { CartBar, Header } from "@/components/SiteChrome";
import { ScrollBackdrop } from "@/components/motion";
import { siteSettings, telHref } from "@/lib/site-data";

export const dynamic = "force-dynamic";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const s = await siteSettings();
  return (
    <CartProvider>
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <ScrollBackdrop />
      <Header phone={s.orderPhone} tel={telHref(s.orderPhone)} />
      <main id="main">{children}</main>
      <CartBar />
      <footer className="mt-24 border-t border-white/10 px-4 py-12 pb-28">
        <div className="mx-auto grid max-w-6xl gap-8 text-sm text-zinc-400 md:grid-cols-3">
          <div>
            <p className="font-display text-lg font-bold text-white">
              <span className="text-amber-glow">G</span> BURGER by Galaxy
            </p>
            <p className="mt-2">{s.address}</p>
            <p className="mt-1">
              Phone orders: <a className="text-amber-glow" href={telHref(s.orderPhone)}>{s.orderPhone}</a>
            </p>
          </div>
          <nav aria-label="Footer" className="grid grid-cols-2 gap-2">
            <Link href="/menu">Menu</Link>
            <Link href="/location">Find us</Link>
            <Link href="/pickup-policy">Pickup &amp; refunds</Link>
            <Link href="/faq">FAQ</Link>
            <Link href="/privacy">Privacy policy</Link>
            <Link href="/terms">Terms &amp; conditions</Link>
          </nav>
          <p>
            Pickup only. No delivery.
            <br />© {new Date().getFullYear()} {s.name}
          </p>
        </div>
      </footer>
    </CartProvider>
  );
}
