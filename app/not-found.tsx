import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-xl px-4 py-32 text-center">
      <h1 className="font-display text-5xl font-bold">Page not found</h1>
      <p className="mt-3 text-zinc-400">That page doesn&apos;t exist.</p>
      <Link href="/" className="btn-primary mt-8">Back to home</Link>
    </main>
  );
}
