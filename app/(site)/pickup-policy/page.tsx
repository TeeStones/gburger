import type { Metadata } from "next";
import Prose from "@/components/Prose";
import { siteSettings } from "@/lib/site-data";

export const metadata: Metadata = { title: "Pickup & refunds", description: "How pickup, cancellations and refunds work at G Burger by Galaxy." };
export const dynamic = "force-dynamic";

export default async function PickupPolicy() {
  const s = await siteSettings();
  return (
    <Prose title="Pickup & refunds" intro="Pickup only. We do not offer delivery.">
      <h2>Pickup</h2>
      <p>
        Collect from {s.address}. {s.pickupInstructions} We aim to have orders ready about {s.prepMinutes} minutes after confirmation, at or before your chosen pickup time.
      </p>
      <h2>Payment</h2>
      <p>Payment is by bank transfer. An order isn&apos;t treated as paid until our team has seen the transfer in our account.</p>
      <h2>If we can&apos;t accept your order</h2>
      <p>
        If we reject or cancel an order after you&apos;ve paid, the order is flagged for a refund and our team will contact you to send it back to the account you paid from. We don&apos;t keep payment for an order we can&apos;t fulfil.
      </p>
      <h2>If you need to cancel</h2>
      <p>Call {s.orderPhone} as soon as you can. Once preparation has started we may not be able to cancel.</p>
      <h2>Problems with your food</h2>
      <p>Tell us at the counter or call {s.orderPhone} straight away so we can put it right.</p>
    </Prose>
  );
}
