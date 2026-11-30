"use client";

import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { EVENT_IMAGE_BUCKET } from "@/lib/events";

export function DeleteEventButton({ id, title, imagePath }: { id: string; title: string; imagePath: string | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function remove() {
    if (!window.confirm(`Delete "${title}"? Its RSVPs are deleted too, and this can't be undone.`)) return;
    setBusy(true);
    const supabase = createClient();
    const { error } = await supabase.from("events").delete().eq("id", id);
    if (error) {
      setBusy(false);
      window.alert("That didn't delete. Try again.");
      return;
    }
    if (imagePath) await supabase.storage.from(EVENT_IMAGE_BUCKET).remove([imagePath]);
    router.refresh();
  }

  return (
    <button
      type="button"
      onClick={remove}
      disabled={busy}
      className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-ink-soft transition-colors hover:bg-danger/[0.08] hover:text-danger disabled:opacity-50"
    >
      <Trash2 className="size-4" /> {busy ? "Deleting…" : "Delete"}
    </button>
  );
}
