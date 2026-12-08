import { Suspense } from "react";
import type { Metadata } from "next";
import { LoginForm } from "@/components/host/LoginForm";
import { ScreenSkeleton } from "@/components/ui/Skeleton";

export const metadata: Metadata = { title: "Host sign in" };

export default function LoginPage() {
  return (
    <Suspense fallback={<ScreenSkeleton />}>
      <LoginForm />
    </Suspense>
  );
}
