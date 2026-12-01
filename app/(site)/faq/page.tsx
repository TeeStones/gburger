import type { Metadata } from "next";
import Prose from "@/components/Prose";
import { siteSettings } from "@/lib/site-data";

export const metadata: Metadata = { title: "FAQ", description: "Answers about ordering, paying by transfer and picking up at G Burger by Galaxy." };
export const dynamic = "force-dynamic";

export default async function FAQ() {
  const s = await siteSettings();
  const qa: [string, string][] = [
    ["Do you deliver?", "No. This website is for pickup only. Choose a pickup time at checkout and collect at our Wuse 2 location."],
    ["How do I pay?", `By bank transfer to our ${s.bank.bankName} account. After you place your order you'll see the account details and your order number to use as the narration. Our team confirms the transfer, then confirms your order.`],
    ["When is my order confirmed?", "Not automatically. A member of our team reviews every order, checks the transfer and confirms it. You'll see the status update on your order page."],
    ["What if something is out of stock?", "The menu updates live. If an ingredient runs out we hide the options that need it, and you can't check out with an unavailable item."],
    ["Can I change or cancel my order?", `Call us as soon as possible on ${s.orderPhone}. See our Pickup & refunds page for how cancellations and refunds work.`],
    ["Can I order by phone?", `Yes, call ${s.orderPhone}.`],
  ];
  return (
    <Prose title="Frequently asked questions">
      {qa.map(([q, a]) => (
        <div key={q}>
          <h2>{q}</h2>
          <p className="mt-2">{a}</p>
        </div>
      ))}
    </Prose>
  );
}
