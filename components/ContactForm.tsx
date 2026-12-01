"use client";

import { useState } from "react";

export default function ContactForm() {
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [msg, setMsg] = useState("");

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setState("sending");
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: f.get("name"), contact: f.get("contact"), message: f.get("message") }),
      });
      const b = await res.json();
      if (!res.ok) {
        setMsg(b.error ?? "Could not send");
        setState("error");
        return;
      }
      setState("sent");
    } catch {
      setMsg("Network problem. Please try again.");
      setState("error");
    }
  }

  if (state === "sent") return <p role="status" className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-emerald-100">Thanks! We got your message and will get back to you.</p>;

  return (
    <form onSubmit={submit} className="glass space-y-4 p-6">
      <div>
        <label className="label" htmlFor="c-name">Name</label>
        <input id="c-name" name="name" className="field" required minLength={2} maxLength={80} autoComplete="name" />
      </div>
      <div>
        <label className="label" htmlFor="c-contact">Phone or email</label>
        <input id="c-contact" name="contact" className="field" required minLength={5} maxLength={120} />
      </div>
      <div>
        <label className="label" htmlFor="c-msg">Message</label>
        <textarea id="c-msg" name="message" className="field" rows={4} required minLength={5} maxLength={1000} />
      </div>
      {state === "error" && <p role="alert" className="text-red-300">{msg}</p>}
      <button className="btn-primary" disabled={state === "sending"}>{state === "sending" ? "Sending…" : "Send message"}</button>
    </form>
  );
}
