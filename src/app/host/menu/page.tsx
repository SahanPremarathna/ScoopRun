import type { Metadata } from "next";
import { MenuLibrary } from "@/components/host/MenuLibrary";

export const metadata: Metadata = { title: "Menu library" };

export default function MenuPage() {
  return <MenuLibrary />;
}
