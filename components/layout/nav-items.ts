import { CalendarDays, House, Info, Shirt, Store, Ticket, UserRound, type LucideIcon } from "lucide-react";
import type { AppRole } from "@/lib/supabase/types";

export type NavItem = { href: string; label: string; short: string; icon: LucideIcon };

/** What the header knows about the signed-in visitor. */
export type NavViewer = { name: string; photo: string | null; role: AppRole; toReview: number } | null;

/** Top navigation on desktop. */
export const DESKTOP_NAV: NavItem[] = [
  { href: "/events", label: "Events", short: "Events", icon: Ticket },
  { href: "/vendors", label: "Vendors", short: "Vendors", icon: Store },
  { href: "/closet", label: "Festive Closet", short: "Closet", icon: Shirt },
  { href: "/calendar", label: "Calendar", short: "Calendar", icon: CalendarDays },
  { href: "/about", label: "About", short: "About", icon: Info },
];

/** Bottom tab bar on phones. */
export const MOBILE_NAV: NavItem[] = [
  { href: "/", label: "Home", short: "Home", icon: House },
  { href: "/events", label: "Events", short: "Events", icon: Ticket },
  { href: "/vendors", label: "Vendors", short: "Vendors", icon: Store },
  { href: "/closet", label: "Festive Closet", short: "Closet", icon: Shirt },
  { href: "/profile", label: "Profile", short: "Profile", icon: UserRound },
];

export function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}
