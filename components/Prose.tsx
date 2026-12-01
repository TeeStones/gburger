export default function Prose({ title, intro, children }: { title: string; intro?: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-14">
      <h1 className="font-display text-4xl font-bold sm:text-5xl">{title}</h1>
      {intro && <p className="mt-3 text-lg text-zinc-400">{intro}</p>}
      <div className="mt-8 space-y-5 leading-relaxed text-zinc-300 [&_h2]:mt-10 [&_h2]:font-display [&_h2]:text-2xl [&_h2]:font-bold [&_h2]:text-white [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-6 [&_a]:text-amber-glow [&_a]:underline">
        {children}
      </div>
    </div>
  );
}
