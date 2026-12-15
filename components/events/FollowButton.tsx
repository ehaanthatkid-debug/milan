"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Plus } from "lucide-react";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

/** Follow an organizer to see their events on your profile. Who follows whom stays private. */
export function FollowButton({
  organizerId,
  initialFollowing,
  signedIn,
  returnTo,
  className,
}: {
  organizerId: string;
  initialFollowing: boolean;
  signedIn: boolean;
  returnTo: string;
  className?: string;
}) {
  const router = useRouter();
  const [following, setFollowing] = useState(initialFollowing);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const base = cn(
    "inline-flex h-10 items-center gap-2 rounded-full px-5 text-sm font-medium transition-all active:scale-[0.97] disabled:opacity-60",
    className,
  );

  if (!signedIn) {
    return (
      <Link href={`/sign-in?next=${encodeURIComponent(returnTo)}`} className={cn(base, "bg-ink text-ivory hover:bg-maroon-ink")}>
        <Plus className="size-4" /> Follow
      </Link>
    );
  }

  async function toggle() {
    setBusy(true);
    setError(false);
    const supabase = createClient();
    const { error } = following
      ? await supabase.from("follows").delete().eq("organizer_id", organizerId)
      : await supabase.from("follows").insert({ organizer_id: organizerId });
    setBusy(false);
    if (error) return setError(true);
    setFollowing(!following);
    router.refresh();
  }

  return (
    <span className="inline-flex flex-col gap-1">
      <button
        type="button"
        onClick={toggle}
        disabled={busy}
        aria-pressed={following}
        className={cn(base, following ? "border border-sand bg-white text-ink hover:border-maroon/30" : "bg-ink text-ivory hover:bg-maroon-ink")}
      >
        {following ? <Check className="size-4" /> : <Plus className="size-4" />}
        {following ? "Following" : "Follow"}
      </button>
      {error && <span className="text-xs text-danger">That didn&apos;t save. Try again.</span>}
    </span>
  );
}
