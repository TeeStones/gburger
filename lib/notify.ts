import type { Order } from "./types";
import { naira } from "./format";

/**
 * Email via Resend's HTTPS API. If RESEND_API_KEY / RESEND_FROM are not set this does nothing and returns false.
 * Email notifications must be treated as NOT operational until a real test order reaches a real inbox.
 */
export function emailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.RESEND_FROM);
}

async function send(to: string, subject: string, html: string): Promise<boolean> {
  if (!emailConfigured()) return false;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.RESEND_FROM, to: [to], subject, html }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const STATUS_COPY: Record<string, string> = {
  pending_confirmation: "We received your order and the team will confirm it shortly.",
  confirmed: "Your order is confirmed.",
  processing: "We are preparing your order now.",
  ready: "Your order is ready for pickup.",
  completed: "Thanks for picking up your order. Enjoy!",
  rejected: "Sorry, we could not accept your order.",
  cancelled: "Your order was cancelled.",
};

export async function emailCustomerStatus(order: Order, siteUrl: string): Promise<void> {
  if (!order.customer.email) return;
  const copy = STATUS_COPY[order.status] ?? "Your order was updated.";
  const extra =
    order.status === "rejected" && order.rejectReason ? `<p>Reason: ${esc(order.rejectReason)}</p>` : "";
  const refund =
    order.payment.status === "refund_due"
      ? "<p>You already paid, so a refund is due. The team will contact you to complete it.</p>"
      : "";
  const link = `${siteUrl}/order/${order.id}?t=${order.trackToken}`;
  await send(
    order.customer.email,
    `Order ${order.id}: ${order.status.replace(/_/g, " ")}`,
    `<p>Hi ${esc(order.customer.name)},</p><p>${copy}</p>${extra}${refund}<p>Pickup: ${esc(order.pickup.slotLabel)}<br/>Total: ${naira(order.total)}</p><p><a href="${link}">Track your order</a></p>`,
  );
}

export async function emailStaffNewOrder(order: Order): Promise<void> {
  const to = process.env.STAFF_NOTIFY_EMAIL;
  if (!to) return;
  await send(to, `New order ${order.id} (${naira(order.total)})`, `<p>New pickup order ${order.id} from ${esc(order.customer.name)} for ${esc(order.pickup.slotLabel)}.</p>`);
}
