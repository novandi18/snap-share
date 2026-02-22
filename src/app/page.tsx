import { Suspense } from "react";
import SnapShareClient from "@/components/SnapShareClient";

export default function Home() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center min-h-dvh text-zinc-500 text-sm">
          Loading SnapShare…
        </div>
      }
    >
      <SnapShareClient />
    </Suspense>
  );
}
