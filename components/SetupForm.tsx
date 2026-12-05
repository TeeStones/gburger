"use client";

import { useState } from "react";

export default function SetupForm() {
  const [token, setToken] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [staffPassword, setStaffPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setResult(null);
    try {
      const res = await fetch("/api/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-setup-token": token.trim() },
        body: JSON.stringify({
          adminPassword: adminPassword || undefined,
          staffPassword: staffPassword || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setResult({ ok: false, text: data.error ?? "Setup failed" });
      } else {
        const accounts = (data.accounts as string[] | undefined)?.join(", ") || "no passwords changed";
        setResult({
          ok: true,
          text: `Done. Menu ${data.seeded ? "loaded" : "was already loaded"}. Accounts: ${accounts}. You can now sign in at /admin and /staff.`,
        });
        setAdminPassword("");
        setStaffPassword("");
      }
    } catch {
      setResult({ ok: false, text: "Network problem. Please try again." });
    }
    setBusy(false);
  }

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <form onSubmit={submit} className="glass space-y-4 p-6">
        <h1 className="font-display text-2xl font-bold">One-time setup</h1>
        <p className="text-sm text-zinc-400">
          Loads the menu and sets the admin and staff panel passwords. You can run it again later to reset a password.
        </p>
        <div>
          <label className="label" htmlFor="tok">Setup token (the SETUP_TOKEN you saved in Vercel)</label>
          <input id="tok" className="field" type="password" autoComplete="off" required value={token} onChange={(e) => setToken(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="ap">Admin panel password (12+ characters)</label>
          <input id="ap" className="field" type="password" autoComplete="new-password" minLength={12} value={adminPassword} onChange={(e) => setAdminPassword(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="sp">Staff panel password (10+ characters)</label>
          <input id="sp" className="field" type="password" autoComplete="new-password" minLength={10} value={staffPassword} onChange={(e) => setStaffPassword(e.target.value)} />
        </div>
        {result && (
          <p role={result.ok ? "status" : "alert"} className={`rounded-xl border p-3 text-sm ${result.ok ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-100" : "border-red-500/40 bg-red-500/10 text-red-200"}`}>
            {result.text}
          </p>
        )}
        <button className="btn-primary w-full" disabled={busy || !token || (!adminPassword && !staffPassword)}>
          {busy ? "Working…" : "Run setup"}
        </button>
      </form>
    </div>
  );
}
