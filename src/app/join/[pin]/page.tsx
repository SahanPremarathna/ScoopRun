import { Suspense } from "react";
import type { Metadata } from "next";
import { NameEntry } from "@/components/participant/NameEntry";
import { ScreenSkeleton } from "@/components/ui/Skeleton";

export const metadata: Metadata = { title: "Join a party" };

export default function JoinPinPage() {
  return (
    <Suspense fallback={<ScreenSkeleton />}>
      <NameEntry />
    </Suspense>
  );
}
