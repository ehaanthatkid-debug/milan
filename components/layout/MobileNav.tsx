"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { cn } from "@/lib/utils";
import { MOBILE_NAV, isActive, type NavViewer } from "./nav-items";

export function MobileNav({ viewer }: { viewer: NavViewer }) {
  const pathname = usePathname();
  // Forms get the whole screen on phones.
  if (pathname.startsWith("/organizer/") || pathname.startsWith("/sign-in")) return null;

  return (
    <nav aria-label="Primary" className="pb-safe fixed inset-x-0 bottom-0 z-50 px-3 pt-2 lg:hidden print:hidden">
      <div className="mx-auto mb-3 flex max-w-md items-center justify-between rounded-full border border-sand/80 bg-ivory/90 p-1.5 shadow-[0_12px_40px_-12px_rgb(54_9_20/0.35)] backdrop-blur-xl">
        {MOBILE_NAV.map((item) => {
          const isProfile = item.href === "/profile";
          const href = isProfile && !viewer ? "/sign-in?next=/profile" : item.href;
          const active = isActive(pathname, item.href) || (isProfile && pathname.startsWith("/sign-in"));
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={href}
              aria-current={active ? "page" : undefined}
              className="relative flex flex-1 flex-col items-center gap-0.5 rounded-full py-1.5 active:scale-95"
            >
              {active && (
                <motion.span
                  layoutId="mobile-nav-pill"
                  className="absolute inset-0 rounded-full bg-maroon"
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                />
              )}
              <span className="relative">
                {isProfile && viewer ? (
                  <UserAvatar name={viewer.name} photo={viewer.photo} size={20} className={cn(active && "ring-2 ring-ivory")} />
                ) : (
                  <Icon className={cn("size-5 transition-colors", active ? "text-ivory" : "text-ink-soft")} strokeWidth={active ? 2.2 : 1.8} />
                )}
              </span>
              <span className={cn("relative text-[0.66rem] font-medium tracking-wide transition-colors", active ? "text-ivory" : "text-ink-mute")}>
                {isProfile && !viewer ? "Sign in" : item.short}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
