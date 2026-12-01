import type { Metadata } from "next";
import MenuClient from "@/components/MenuClient";

export const metadata: Metadata = {
  title: "Menu",
  description: "G Burger by Galaxy menu: House burgers, G-Mex Chilli Cheese, Big G, fries and chilli cheese fries. Order for pickup in Wuse 2, Abuja.",
};

export default function MenuPage() {
  return <MenuClient />;
}
