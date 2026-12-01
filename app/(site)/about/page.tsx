import type { Metadata } from "next";
import Prose from "@/components/Prose";
import { siteSettings } from "@/lib/site-data";

export const metadata: Metadata = {
  title: "About",
  description: "G Burger by Galaxy makes smashed beef burgers in Wuse 2, Abuja, from patties made in-house.",
};
export const dynamic = "force-dynamic";

export default async function About() {
  const s = await siteSettings();
  return (
    <Prose title="About G Burger" intro="G Burger by Galaxy is a burger spot in Wuse 2, Abuja.">
      <p>
        We make our burger patties ourselves from fresh, halal beef and smash them on the grill so every burger has a crisp, caramelised edge.
        Each burger is built with house coleslaw, seasoned grilled onions and our signature sauces on a soft potato bun.
      </p>
      <p>
        This site is for pickup orders only. Choose your burger, pick a collection time, pay by bank transfer and collect at {s.address}.
      </p>
    </Prose>
  );
}
