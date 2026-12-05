import type { Metadata } from "next";
import SetupForm from "@/components/SetupForm";

export const metadata: Metadata = { title: "Setup", robots: { index: false, follow: false } };

export default function SetupPage() {
  return <SetupForm />;
}
