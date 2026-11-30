import type { Metadata, Viewport } from "next";
import { Fraunces, Work_Sans } from "next/font/google";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { MobileNav } from "@/components/layout/MobileNav";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { MotionProvider } from "@/components/layout/MotionProvider";
import type { NavViewer } from "@/components/layout/nav-items";
import { getViewer } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import "./globals.css";

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["SOFT", "WONK", "opsz"],
});

const workSans = Work_Sans({
  variable: "--font-work-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "Milan — South Asian events in Seattle and the Eastside",
    template: "%s · Milan",
  },
  description:
    "Find garba nights, Eid festivals, Diwali melas, Vaisakhi, Holi, and more across Seattle, Bellevue, Redmond, Sammamish, and Kirkland. RSVP free, or list your own event.",
};

export const viewport: Viewport = {
  themeColor: "#FBF6EE",
};

/** The header's view of the visitor, plus how many items wait for an admin. */
async function navViewer(): Promise<NavViewer> {
  const viewer = await getViewer();
  if (!viewer) return null;
  let toReview = 0;
  if (viewer.role === "admin") {
    const supabase = await createClient();
    const [events, requests] = await Promise.all([
      supabase.from("events").select("id", { count: "exact", head: true }).eq("status", "pending"),
      supabase.from("organizer_requests").select("id", { count: "exact", head: true }).eq("status", "pending"),
    ]);
    toReview = (events.count ?? 0) + (requests.count ?? 0);
  }
  return { name: viewer.display_name || viewer.email || "", photo: viewer.avatar_url, role: viewer.role, toReview };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const viewer = await navViewer();
  return (
    <html lang="en" className={`${fraunces.variable} ${workSans.variable} antialiased`}>
      <body className="flex min-h-dvh flex-col">
        <MotionProvider>
          <SiteHeader viewer={viewer} />
          <main className="flex-1">{children}</main>
          <SiteFooter />
          <MobileNav viewer={viewer} />
        </MotionProvider>
      </body>
    </html>
  );
}
