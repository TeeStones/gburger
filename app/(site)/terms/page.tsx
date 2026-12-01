import type { Metadata } from "next";
import Prose from "@/components/Prose";
import { siteSettings } from "@/lib/site-data";

export const metadata: Metadata = { title: "Terms & conditions" };
export const dynamic = "force-dynamic";

export default async function Terms() {
  const s = await siteSettings();
  return (
    <Prose title="Terms & conditions">
      <h2>Ordering</h2>
      <p>Orders placed on this website are requests until our team confirms them. We may reject an order, for example if an item has run out or we are too busy, and we will tell you why.</p>
      <h2>Prices and payment</h2>
      <p>Prices are in Nigerian naira and are those shown at checkout. Payment is by bank transfer to {s.bank.bankName}, account name &quot;{s.bank.accountName}&quot;. Please use your order number as the narration. Only pay to the account shown on your order page.</p>
      <h2>Pickup only</h2>
      <p>We do not deliver. Please collect your order at the time you chose. Orders left uncollected for a long time may be discarded.</p>
      <h2>Availability</h2>
      <p>Menu items and ingredients can sell out. The menu updates as stock changes, and we may leave out unavailable optional ingredients.</p>
      <h2>Refunds</h2>
      <p>See our Pickup &amp; refunds page.</p>
      <h2>Allergens</h2>
      <p>Our kitchen handles several ingredients in the same space. If you have an allergy, call {s.orderPhone} before ordering.</p>
      <h2>Governing law</h2>
      <p>These terms are governed by the laws of the Federal Republic of Nigeria.</p>
    </Prose>
  );
}
