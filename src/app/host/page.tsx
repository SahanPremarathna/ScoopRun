import type { Metadata } from "next";
import { HostHome } from "@/components/host/HostHome";

export const metadata: Metadata = { title: "Your parties" };

export default function HostPage() {
  return <HostHome />;
}
