"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/** Re-checks the page every few seconds while waiting for Stripe's confirmation. */
export function AutoRefresh({ seconds = 2, max = 20 }: { seconds?: number; max?: number }) {
  const router = useRouter();
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (tries >= max) return;
    const t = setTimeout(() => {
      router.refresh();
      setTries((n) => n + 1);
    }, seconds * 1000);
    return () => clearTimeout(t);
  }, [tries, max, seconds, router]);
  return tries >= max ? <p className="mt-3 text-sm text-ink-mute">Still waiting. Refresh the page in a minute, or check your profile.</p> : null;
}
