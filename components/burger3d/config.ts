/** The build order, copy and node names. Node names must match the ones in public/models/burger.glb. */
export type Step = { id: string; title: string; text: string; nodes: string[] };

export const STEPS: Step[] = [
  { id: "bottom-bun", title: "Bottom bun", text: "A soft base to carry everything above it.", nodes: ["bun_bottom"] },
  { id: "patty", title: "100% halal smashed beef patty", text: "Pressed hard on a hot grill for a crisp, caramelised edge.", nodes: ["patty"] },
  { id: "cheese", title: "Premium cheese", text: "A full slice, draped over the patty.", nodes: ["cheese_premium"] },
  { id: "coleslaw", title: "House coleslaw", text: "Cool, creamy crunch to balance the heat.", nodes: ["coleslaw"] },
  { id: "melted", title: "Melted cheese", text: "A second layer that melts down the edges.", nodes: ["cheese_melted"] },
  { id: "mayo", title: "Premium mustard mayo", text: "Tangy and smooth, drizzled across the top.", nodes: ["mustard_mayo"] },
  { id: "onions", title: "Seasoned grilled onions", text: "Sweet, softened and seasoned.", nodes: ["onions"] },
  { id: "vinaigrette", title: "Signature vinaigrette", text: "A bright, glossy dressing that cuts through the richness.", nodes: ["vinaigrette"] },
  { id: "chilli", title: "Texmex chilli and G sauce", text: "Chunky chilli with our G sauce swirled over it.", nodes: ["texmex_chilli", "g_sauce"] },
  { id: "salad", title: "Crisp salad", text: "Fresh and crunchy, right at the top.", nodes: ["salad"] },
  { id: "top-bun", title: "Top bun", text: "Lid on. Your burger is built.", nodes: ["bun_top", "sesame"] },
];

/** Nodes that are direct children of the burger root (moved/rotated by the scroll animation). Sesame rides on bun_top. */
export const TOP_LEVEL = new Set(STEPS.flatMap((s) => s.nodes).filter((n) => n !== "sesame"));

export const MODEL_URL = "/models/burger.glb";

/** Timeline layout, in GSAP time units. */
export const T = {
  intro: 0.6,
  stepStart: (k: number) => 0.6 + (k - 1) * 1.0, // k = 1..10
  stepLen: 1.1,
  finale: 0.6 + 9 * 1.0 + 1.1, // 10.7
  total: 0.6 + 9 * 1.0 + 1.1 + 2.0, // 12.7
};

/** The finale caption index (one past the last ingredient). */
export const FINALE = STEPS.length;

export function captionIndex(t: number): number {
  if (t < T.intro) return 0;
  if (t >= T.finale + 0.6) return FINALE;
  return Math.min(STEPS.length - 1, Math.floor(t - T.intro) + 1);
}

/** Values the GSAP timeline writes and the render loop reads. */
export type Rig = { l: Record<number, number>; spin: number; look: number; dist: number; elev: number };

export function makeRig(): Rig {
  const l: Record<number, number> = {};
  STEPS.forEach((_, i) => (l[i] = i === 0 ? 1 : 0));
  return { l, spin: 0, look: 0.3, dist: 6.6, elev: 1.7 };
}
