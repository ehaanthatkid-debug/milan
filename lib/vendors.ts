import type { Enums, Tables } from "@/lib/supabase/database.types";

export type Vendor = Tables<"vendors">;
export type VendorService = Tables<"vendor_services">;
export type Booking = Tables<"bookings">;
export type Review = Tables<"reviews">;
export type VendorCategory = Enums<"vendor_category">;
export type PriceUnit = Enums<"price_unit">;
export type BookingStatus = Enums<"booking_status">;
export type Ratings = Record<string, { average: number; total: number }>;

export const VENDOR_CATEGORIES: { id: VendorCategory; label: string; plural: string }[] = [
  { id: "catering", label: "Catering", plural: "Caterers" },
  { id: "dj", label: "DJ", plural: "DJs" },
  { id: "dhol", label: "Dhol", plural: "Dhol players" },
  { id: "mehndi", label: "Mehndi", plural: "Mehndi artists" },
  { id: "makeup", label: "Makeup", plural: "Makeup artists" },
  { id: "decorator", label: "Decor", plural: "Decorators" },
  { id: "photographer", label: "Photography", plural: "Photographers" },
  { id: "planner", label: "Planning", plural: "Planners" },
  { id: "boutique", label: "Boutique", plural: "Boutiques" },
];
export const CATEGORY_LABEL = Object.fromEntries(VENDOR_CATEGORIES.map((c) => [c.id, c.label])) as Record<VendorCategory, string>;

export const UNIT_LABEL: Record<PriceUnit, string> = { event: "per event", hour: "per hour", person: "per person", day: "per day" };
/** What the quantity on a booking means for each kind of price. */
export const QUANTITY_LABEL: Record<PriceUnit, string | null> = { event: null, hour: "Hours", person: "Guests", day: "Days" };

export const BOOKING_STATUS: Record<BookingStatus, { label: string; tone: "gold" | "leaf" | "ink" | "danger" }> = {
  requested: { label: "Waiting for the vendor", tone: "gold" },
  accepted: { label: "Accepted", tone: "leaf" },
  declined: { label: "Declined", tone: "ink" },
  cancelled: { label: "Cancelled", tone: "ink" },
  paid: { label: "Paid and confirmed", tone: "leaf" },
  completed: { label: "Completed", tone: "leaf" },
  refunded: { label: "Refunded", tone: "ink" },
};

export const VENDOR_PHOTO_BUCKET = "vendor-photos";

export const VENDOR_COLUMNS =
  "id, owner_id, slug, business_name, category, tagline, description, base_city, service_areas, instagram_url, website_url, photo_paths, status, review_note, created_at, updated_at, reviewed_at, reviewed_by" as const;

export function storageUrl(bucket: string, path: string) {
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${bucket}/${path}`;
}

export function vendorPhotos(v: Pick<Vendor, "photo_paths">) {
  return v.photo_paths.map((p) => storageUrl(VENDOR_PHOTO_BUCKET, p));
}

const wholeDollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const withCents = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** $350 for whole dollars, $42.40 otherwise. */
export function formatCents(cents: number) {
  return cents % 100 === 0 ? wholeDollars.format(cents / 100) : withCents.format(cents / 100);
}

/** Every area a vendor covers, including their home city. */
export function vendorAreas(v: Pick<Vendor, "base_city" | "service_areas">) {
  return Array.from(new Set([v.base_city, ...v.service_areas]));
}
