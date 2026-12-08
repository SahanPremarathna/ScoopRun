import { Suspense } from "react";
import type { Metadata } from "next";
import { ParticipantParty } from "@/components/participant/ParticipantParty";
import { ScreenSkeleton } from "@/components/ui/Skeleton";

export const metadata: Metadata = { title: "Pick your scoop" };

export default function PlayPage() {
  return (
    <Suspense fallback={<ScreenSkeleton label="Loading the menu…" />}>
      <ParticipantParty />
    </Suspense>
  );
}
