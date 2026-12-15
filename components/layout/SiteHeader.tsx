"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { BriefcaseBusiness, CalendarPlus, Landmark, LogIn, MapPin, Menu, Search, Shirt, ShieldCheck, UserRound, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Logo } from "@/components/brand/Logo";
import { SignOutButton } from "@/components/auth/SignOutButton";
import { ButtonLink } from "@/components/ui/Button";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { cn } from "@/lib/utils";
import { DESKTOP_NAV, isActive, type NavViewer } from "./nav-items";

export function SiteHeader({ viewer }: { viewer: NavViewer }) {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const isAdmin = viewer?.role === "admin";

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const menuLinks = [
    ...DESKTOP_NAV,
    { href: "/organizer", label: viewer?.role === "organizer" || viewer?.role === "admin" ? "Your events" : "List an event", icon: CalendarPlus },
    { href: "/vendor", label: viewer?.role === "vendor" ? "Vendor dashboard" : "Apply as a vendor", icon: BriefcaseBusiness },
    { href: "/closet/mine", label: "My closet", icon: Shirt },
    ...(viewer ? [{ href: "/payouts", label: "Payouts", icon: Landmark }] : []),
    ...(isAdmin ? [{ href: "/admin", label: "Admin", icon: ShieldCheck }] : []),
  ];

  return (
    <header
      className={cn(
        "sticky top-0 z-50 transition-all duration-500 print:hidden",
        scrolled ? "border-b border-sand/70 bg-ivory/85 backdrop-blur-xl" : "border-b border-transparent bg-ivory",
      )}
    >
      <div className="mx-auto flex h-16 max-w-[1400px] items-center justify-between gap-4 px-4 sm:px-6 lg:h-20 lg:px-8">
        <Logo />

        <nav aria-label="Primary" className="hidden items-center gap-0.5 lg:flex">
          {DESKTOP_NAV.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "relative rounded-full px-3.5 py-2 text-[0.95rem] font-medium transition-colors xl:px-4",
                  active ? "text-maroon" : "text-ink-soft hover:text-ink",
                )}
              >
                {active && (
                  <motion.span
                    layoutId="nav-pill"
                    className="absolute inset-0 rounded-full bg-maroon-soft"
                    transition={{ type: "spring", stiffness: 380, damping: 32 }}
                  />
                )}
                <span className="relative">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-1.5">
          <span className="hidden items-center gap-1.5 rounded-full border border-sand px-3 py-1.5 text-sm text-ink-soft 2xl:inline-flex">
            <MapPin className="size-3.5 text-maroon" />
            Seattle &amp; Eastside
          </span>
          <Link href="/events" aria-label="Search events" className="grid size-10 place-items-center rounded-full text-ink transition-colors hover:bg-ink/5">
            <Search className="size-5" />
          </Link>
          {isAdmin && (
            <Link
              href="/admin"
              aria-label={viewer.toReview ? `Admin (${viewer.toReview} to review)` : "Admin"}
              className={cn(
                "relative hidden size-10 place-items-center rounded-full text-ink transition-colors hover:bg-ink/5 sm:grid",
                isActive(pathname, "/admin") && "bg-maroon-soft text-maroon",
              )}
            >
              <ShieldCheck className="size-5" />
              {viewer.toReview > 0 && (
                <span className="absolute -top-0.5 -right-0.5 grid min-w-5 place-items-center rounded-full bg-maroon px-1 text-[0.65rem] leading-5 font-bold text-ivory ring-2 ring-ivory">
                  {viewer.toReview}
                </span>
              )}
            </Link>
          )}
          {viewer ? (
            <Link
              href="/profile"
              aria-label="Your profile"
              className={cn(
                "hidden rounded-full ring-2 ring-transparent transition-all hover:ring-maroon/30 lg:block",
                isActive(pathname, "/profile") && "ring-maroon",
              )}
            >
              <UserAvatar name={viewer.name} photo={viewer.photo} size={36} />
            </Link>
          ) : (
            <Link
              href={`/sign-in?next=${encodeURIComponent(pathname)}`}
              className="hidden h-10 items-center gap-2 rounded-full px-3.5 text-[0.95rem] font-medium text-ink hover:bg-ink/5 lg:inline-flex"
            >
              Sign in
            </Link>
          )}
          <ButtonLink href="/organizer" size="sm" className="ml-1.5 hidden xl:inline-flex">
            List an event
          </ButtonLink>
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Open menu"
            aria-expanded={menuOpen}
            className="grid size-10 place-items-center rounded-full text-ink hover:bg-ink/5 lg:hidden"
          >
            <Menu className="size-5" />
          </button>
        </div>
      </div>

      <AnimatePresence>
        {menuOpen && (
          <motion.div
            className="fixed inset-0 z-[80] bg-ink/40 backdrop-blur-sm lg:hidden"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setMenuOpen(false)}
          >
            <motion.nav
              aria-label="Menu"
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", stiffness: 380, damping: 38 }}
              onClick={(e) => e.stopPropagation()}
              className="absolute inset-y-0 right-0 flex w-[min(20rem,85vw)] flex-col bg-ivory p-5 shadow-float"
            >
              <div className="flex items-center justify-between">
                <Logo />
                <button type="button" onClick={() => setMenuOpen(false)} aria-label="Close menu" className="grid size-10 place-items-center rounded-full hover:bg-ink/5">
                  <X className="size-5" />
                </button>
              </div>
              <Link
                href={viewer ? "/profile" : `/sign-in?next=${encodeURIComponent(pathname)}`}
                onClick={() => setMenuOpen(false)}
                className="mt-6 flex items-center gap-3 rounded-2xl bg-white/70 p-3 ring-1 ring-sand/70"
              >
                {viewer ? (
                  <UserAvatar name={viewer.name} photo={viewer.photo} size={44} />
                ) : (
                  <span className="grid size-11 place-items-center rounded-full bg-maroon-soft text-maroon">
                    <LogIn className="size-5" />
                  </span>
                )}
                <span>
                  <span className="block font-semibold text-ink">{viewer ? viewer.name || "Your profile" : "Sign in"}</span>
                  <span className="block text-sm text-ink-mute">{viewer ? "Your RSVPs and profile" : "To RSVP and list events"}</span>
                </span>
              </Link>
              <ul className="mt-4 space-y-1">
                {menuLinks.map(({ href, label, icon: Icon }) => (
                  <li key={href}>
                    <Link
                      href={href}
                      onClick={() => setMenuOpen(false)}
                      className={cn(
                        "flex h-12 items-center gap-3 rounded-xl px-3 font-medium transition-colors",
                        isActive(pathname, href) ? "bg-maroon-soft text-maroon" : "text-ink hover:bg-ink/5",
                      )}
                    >
                      <Icon className="size-5" /> {label}
                      {href === "/admin" && viewer && viewer.toReview > 0 && (
                        <span className="ml-auto grid min-w-5 place-items-center rounded-full bg-maroon px-1.5 text-xs leading-5 font-bold text-ivory">
                          {viewer.toReview}
                        </span>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
              <div className="mt-auto space-y-2">
                {viewer ? (
                  <SignOutButton
                    onDone={() => setMenuOpen(false)}
                    className="h-12 w-full justify-center rounded-full border border-sand font-medium text-ink hover:border-maroon/30"
                  />
                ) : (
                  <ButtonLink href="/organizer" className="w-full" onClick={() => setMenuOpen(false)}>
                    <UserRound className="size-4" /> List an event
                  </ButtonLink>
                )}
              </div>
            </motion.nav>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
