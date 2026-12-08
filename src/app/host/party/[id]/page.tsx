import { Suspense } from "react";
import type { Metadata } from "next";
import { HostParty } from "@/components/host/party/HostParty";
import { ScreenSkeleton } from "@/components/ui/Skeleton";

export const metadata: Metadata = { title: "Party" };

export default function HostPartyPage() {
  return (
    <Suspense fallback={<ScreenSkeleton label="Loading party…" />}>
      <HostParty />
    </Suspense>
  );
}
