import type { ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import { Eyebrow } from "@/components/ui/SectionHeading";

/** Layout for policy pages. Every one is a plain-English draft until a lawyer reviews it. */
export function LegalPage({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  return (
    <article className="mx-auto max-w-3xl px-4 pt-6 sm:px-6 lg:pt-12">
      <Eyebrow>Milan policies</Eyebrow>
      <h1 className="font-display mt-3 text-[2.6rem] leading-[1.02] text-ink sm:text-5xl">{title}</h1>
      <p className="mt-3 text-sm text-ink-mute">Draft last updated {updated}</p>
      <p className="mt-6 flex gap-3 rounded-2xl border border-gold/50 bg-saffron-soft px-4 py-3 text-sm leading-relaxed text-maroon-ink">
        <AlertTriangle className="mt-0.5 size-4 shrink-0" />
        <span>
          <strong>Draft: needs lawyer review.</strong> This is a plain-English draft written to explain how Milan works. It hasn&apos;t been reviewed by a lawyer yet
          and may change before Milan launches.
        </span>
      </p>
      <div className="mt-8 space-y-4 text-[1.02rem] leading-relaxed text-ink-soft [&_h2]:font-display [&_h2]:mt-10 [&_h2]:text-2xl [&_h2]:text-ink [&_li]:ml-5 [&_li]:list-disc [&_strong]:text-ink">
        {children}
      </div>
    </article>
  );
}
