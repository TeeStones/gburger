import type { Metadata } from "next";
import ContactForm from "@/components/ContactForm";
import { siteSettings, telHref } from "@/lib/site-data";

export const metadata: Metadata = { title: "Contact", description: "Contact G Burger by Galaxy in Wuse 2, Abuja." };
export const dynamic = "force-dynamic";

export default async function Contact() {
  const s = await siteSettings();
  return (
    <div className="mx-auto max-w-3xl px-4 py-14">
      <h1 className="font-display text-4xl font-bold sm:text-5xl">Contact us</h1>
      <p className="mt-3 text-zinc-400">
        Phone orders and questions: <a className="text-amber-glow" href={telHref(s.orderPhone)}>{s.orderPhone}</a>
        {s.email && (
          <>
            {" "}
            · <a className="text-amber-glow" href={`mailto:${s.email}`}>{s.email}</a>
          </>
        )}
      </p>
      <p className="mt-1 text-zinc-400">{s.address}</p>
      <div className="mt-8">
        <ContactForm />
      </div>
    </div>
  );
}
