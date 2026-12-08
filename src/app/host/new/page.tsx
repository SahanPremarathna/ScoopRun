import { Suspense } from "react";
import type { Metadata } from "next";
import { NewPartyForm } from "@/components/host/NewPartyForm";
import { ScreenSkeleton } from "@/components/ui/Skeleton";

export const metadata: Metadata = { title: "Start a party" };

export default function NewPartyPage() {
  return (
    <Suspense fallback={<ScreenSkeleton />}>
      <NewPartyForm />
    </Suspense>
  );
}
