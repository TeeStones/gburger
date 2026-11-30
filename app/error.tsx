"use client";

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto max-w-xl px-4 py-32 text-center">
      <h1 className="font-display text-4xl font-bold">Something went wrong</h1>
      <p className="mt-3 text-zinc-400">Please try again. If it keeps happening, call us to order.</p>
      <button className="btn-primary mt-8" onClick={reset}>Try again</button>
    </main>
  );
}
