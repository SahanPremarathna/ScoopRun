import type { Metadata } from "next";
import { PinEntry } from "@/components/participant/PinEntry";

export const metadata: Metadata = { title: "Join a party" };

export default function JoinPage() {
  return <PinEntry />;
}
