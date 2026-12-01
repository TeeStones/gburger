export const naira = (n: number) => "₦" + Math.round(n).toLocaleString("en-NG");

/** Returns +234XXXXXXXXXX or null if the number is not a valid Nigerian mobile number. */
export function normalizePhone(raw: string): string | null {
  const d = raw.replace(/[\s\-()]/g, "");
  if (/^0[789]\d{9}$/.test(d)) return "+234" + d.slice(1);
  if (/^\+234[789]\d{9}$/.test(d)) return d;
  if (/^234[789]\d{9}$/.test(d)) return "+" + d;
  return null;
}

export function timeLabel(ms: number): string {
  return new Date(ms).toLocaleString("en-NG", {
    timeZone: "Africa/Lagos",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}
