import type { Metadata } from "next";
import Prose from "@/components/Prose";
import { siteSettings } from "@/lib/site-data";

export const metadata: Metadata = { title: "Privacy policy" };
export const dynamic = "force-dynamic";

export default async function Privacy() {
  const s = await siteSettings();
  return (
    <Prose title="Privacy policy" intro="How G Burger by Galaxy handles your personal data, in line with the Nigeria Data Protection Act 2023.">
      <h2>Who we are</h2>
      <p>{s.name}, {s.address}. We are the data controller for the information you give us on this website. Contact: {s.orderPhone}{s.email ? `, ${s.email}` : ""}.</p>
      <h2>What we collect</h2>
      <ul>
        <li>Your name and phone number (needed to prepare and hand over your order).</li>
        <li>Your email address, only if you choose to give it, to send order updates.</li>
        <li>Your order contents, pickup time, special instructions and payment status (including the sender name you optionally give for your transfer).</li>
        <li>Messages you send through the contact form.</li>
      </ul>
      <h2>Why we use it</h2>
      <p>To fulfil your order (contract), to confirm payments, to contact you about your order, and to keep business records. We do not sell your data and we do not use it for advertising.</p>
      <h2>Who sees it</h2>
      <p>Our staff, only as far as their job needs. Our website host and database provider process data for us under their terms. Your payment is made by bank transfer, so we never see or store your bank card details.</p>
      <h2>How long we keep it</h2>
      <p>Order records are kept for as long as we need them for accounting and dispute handling, then deleted or anonymised.</p>
      <h2>Your rights</h2>
      <p>You may ask us to access, correct or delete your data, or object to how we use it, by contacting us. You may also complain to the Nigeria Data Protection Commission.</p>
      <h2>Cookies and local storage</h2>
      <p>We use your browser&apos;s local storage to keep your cart and your order link. We don&apos;t use advertising or tracking cookies.</p>
    </Prose>
  );
}
