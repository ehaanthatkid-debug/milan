import Image from "next/image";
import { CalendarPlus, ClipboardCheck, Megaphone } from "lucide-react";
import { photos } from "@/data/images";
import { ButtonLink } from "@/components/ui/Button";
import { Reveal } from "@/components/ui/Reveal";
import { SectionHeading } from "@/components/ui/SectionHeading";

const steps = [
  { icon: Megaphone, title: "Ask to organize", text: "Tell us about your group. An admin approves each organizer once." },
  { icon: CalendarPlus, title: "Submit your event", text: "Date, venue, price, category, and a photo. It takes a few minutes." },
  { icon: ClipboardCheck, title: "We review it", text: "Every event is checked before it goes live, so listings stay trustworthy." },
];

export function OrganizerBand() {
  return (
    <section className="mx-auto max-w-[1400px] px-4 pt-24 sm:px-6 lg:px-8 lg:pt-32">
      <div className="relative overflow-hidden rounded-[2rem] bg-maroon-ink text-ivory lg:rounded-[2.5rem]">
        <Image src={photos.seattleNight} alt="" fill sizes="(min-width: 1400px) 1400px, 100vw" className="object-cover opacity-30" />
        <div className="absolute inset-0 bg-gradient-to-br from-maroon-ink via-maroon-ink/85 to-maroon/60" />
        <div className="relative px-6 py-14 sm:px-12 lg:px-16 lg:py-20">
          <SectionHeading
            tone="light"
            eyebrow="For organizers"
            title={
              <>
                Hosting something? <em>List it free.</em>
              </>
            }
            description="Temples, masjids, gurdwaras, churches, student groups, and community associations: put your event where the community looks."
            action={
              <ButtonLink href="/organizer" variant="gold" size="lg">
                List an event
              </ButtonLink>
            }
          />
          <div className="mt-12 grid grid-cols-1 gap-4 md:grid-cols-3">
            {steps.map(({ icon: Icon, title, text }, i) => (
              <Reveal key={title} delay={i * 0.06}>
                <div className="h-full rounded-2xl bg-ivory/[0.07] p-5 ring-1 ring-ivory/15 backdrop-blur-sm">
                  <span className="grid size-10 place-items-center rounded-full bg-saffron text-maroon-ink">
                    <Icon className="size-5" />
                  </span>
                  <p className="font-display mt-4 text-2xl">{title}</p>
                  <p className="mt-1.5 text-sm leading-relaxed text-ivory/70">{text}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
