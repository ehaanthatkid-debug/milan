"use client";

import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

export function SignOutButton({ className, onDone }: { className?: string; onDone?: () => void }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await createClient().auth.signOut();
        onDone?.();
        router.push("/");
        router.refresh();
      }}
      className={cn("inline-flex items-center gap-2 disabled:opacity-60", className)}
    >
      <LogOut className="size-4" /> {busy ? "Signing out…" : "Sign out"}
    </button>
  );
}
