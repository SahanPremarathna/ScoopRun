import { Suspense } from "react";
import { HostNav } from "@/components/host/HostNav";
import { Logo } from "@/components/ui/Logo";

export default function HostLayout({ children }: LayoutProps<"/host">) {
  return (
    <>
      <Suspense
        fallback={
          <header className="sticky top-0 z-30 flex h-16 items-center bg-night/85 px-4 backdrop-blur">
            <Logo href="/host" />
          </header>
        }
      >
        <HostNav />
      </Suspense>
      {children}
    </>
  );
}
