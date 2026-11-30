import type { Metadata } from "next";
import Image from "next/image";
import { redirect } from "next/navigation";
import { photos } from "@/data/images";
import { AuthForm } from "@/components/auth/AuthForm";
import { Eyebrow } from "@/components/ui/SectionHeading";
import { getViewer } from "@/lib/queries";
import { safeNext } from "@/lib/safe-next";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

export default async function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  const sp = await searchParams;
  const next = safeNext(typeof sp.next === "string" ? sp.next : null, "/profile");
  if (await getViewer()) redirect(next);
  const linkError = sp.error === "link" ? "That sign-in link didn't work or has expired. Try again." : undefined;

  return (
    <section className="mx-auto grid max-w-[1400px] grid-cols-1 items-center gap-10 px-4 pt-6 sm:px-6 lg:grid-cols-2 lg:gap-16 lg:px-8 lg:pt-12">
      <div className="mx-auto w-full max-w-md lg:mx-0">
        <Eyebrow>Your Milan account</Eyebrow>
        <h1 className="font-display mt-3 text-[2.6rem] leading-[1.02] text-ink sm:text-5xl">
          Sign in to <em className="text-maroon">RSVP</em> and list events
        </h1>
        <p className="mt-4 text-ink-soft">Free for everyone. Organizers use the same account to submit events.</p>
        <div className="mt-8">
          <AuthForm next={next} initialError={linkError} />
        </div>
      </div>
      <div className="relative hidden aspect-[4/5] overflow-hidden rounded-[2rem] shadow-lift lg:block">
        <Image src={photos.garbaDiyasHero} alt="" fill sizes="700px" className="object-cover" />
      </div>
    </section>
  );
}
