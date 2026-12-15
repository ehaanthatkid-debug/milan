import type { Enums, Tables } from "@/lib/supabase/database.types";
import { storageUrl } from "@/lib/vendors";

export type ClosetListing = Tables<"closet_listings">;
export type ClosetOrder = Tables<"closet_orders">;
export type GarmentType = Enums<"garment_type">;
export type ClosetStatus = Enums<"closet_status">;

export const CLOSET_PHOTO_BUCKET = "closet-photos";

export const GARMENTS: { id: GarmentType; label: string }[] = [
  { id: "lehenga", label: "Lehenga" },
  { id: "saree", label: "Saree" },
  { id: "sherwani", label: "Sherwani" },
  { id: "kurta", label: "Kurta set" },
  { id: "anarkali", label: "Anarkali" },
  { id: "kids_wear", label: "Kids' wear" },
  { id: "other", label: "Other" },
];
export const GARMENT_LABEL = Object.fromEntries(GARMENTS.map((g) => [g.id, g.label])) as Record<GarmentType, string>;

export const CONDITION_LABEL: Record<Enums<"garment_condition">, string> = { new: "New", like_new: "Like new", gently_used: "Gently used" };

export const CLOSET_STATUS: Record<ClosetStatus, { label: string; tone: "gold" | "leaf" | "ink" | "danger" }> = {
  requested: { label: "Requested (checkout open)", tone: "gold" },
  paid: { label: "Paid", tone: "leaf" },
  handed_off: { label: "Shipped or picked up", tone: "leaf" },
  returned: { label: "Returned", tone: "leaf" },
  deposit_released: { label: "Deposit released", tone: "leaf" },
  completed: { label: "Completed", tone: "leaf" },
  cancelled: { label: "Cancelled", tone: "ink" },
  refunded: { label: "Refunded", tone: "ink" },
};

export const DEPOSIT_LABEL: Record<Enums<"deposit_status">, string> = {
  none: "No hold yet",
  held: "Held on the renter's card",
  released: "Released",
  captured: "Kept for damage",
  failed: "Hold didn't go through",
  expired: "Hold expired",
};

export const CLOSET_COLUMNS =
  "id, owner_id, slug, title, garment_type, description, size_label, size_notes, color, condition, mode, rent_price_cents, rental_days, deposit_cents, sale_price_cents, city, allows_pickup, allows_shipping, shipping_cents, photo_paths, sold, status, review_note, created_at, updated_at, reviewed_at, reviewed_by" as const;

export function closetPhotos(l: Pick<ClosetListing, "photo_paths">) {
  return l.photo_paths.map((p) => storageUrl(CLOSET_PHOTO_BUCKET, p));
}

export const canRent = (l: Pick<ClosetListing, "mode" | "sold">) => (l.mode === "rent" || l.mode === "both") && !l.sold;
export const canBuy = (l: Pick<ClosetListing, "mode" | "sold">) => (l.mode === "sell" || l.mode === "both") && !l.sold;
