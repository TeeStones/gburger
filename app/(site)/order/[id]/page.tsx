import type { Metadata } from "next";
import OrderTracker from "@/components/OrderTracker";
import { siteSettings } from "@/lib/site-data";

export const metadata: Metadata = { title: "Your order", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function OrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ t?: string }>;
}) {
  const [{ id }, { t }] = await Promise.all([params, searchParams]);
  const settings = await siteSettings();
  return <OrderTracker id={id} token={t ?? ""} settings={settings} />;
}
