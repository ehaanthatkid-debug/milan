// Part 4: Festive Closet listings and orders.
import { check, setup, summary } from "./helpers.mjs";

const { users, user, as, denied } = await setup();
await user("admin", "admin");
await user("lila"); // lender
await user("rae"); // renter
await user("sam"); // someone else

let r;
const list = (who, extra = "") =>
  as(
    who,
    `insert into public.closet_listings (title, garment_type, size_label, mode, rent_price_cents, rental_days, deposit_cents, city, photo_paths${extra ? ", " + extra.split("=")[0] : ""})
     values ('Red bridal lehenga', 'lehenga', 'M', 'rent', 12000, 4, 30000, 'Bellevue', '{a.jpg}'${extra ? ", " + extra.split("=")[1] : ""}) returning *`,
  );

const [listing] = await list("lila");
check("anyone can list an outfit; it starts pending", listing.status === "pending" && listing.owner_id === users.lila);
check("rentals are capped at 4 days", !!(await denied("lila", "insert into public.closet_listings (title, garment_type, size_label, mode, rent_price_cents, rental_days, city, photo_paths) values ('Long rental', 'saree', 'S', 'rent', 5000, 7, 'Seattle', '{a.jpg}')")));
check("rental listings need a price and rental length", !!(await denied("lila", "insert into public.closet_listings (title, garment_type, size_label, mode, city, photo_paths) values ('No price', 'saree', 'S', 'rent', 'Seattle', '{a.jpg}')")));
check("listings need at least one photo", !!(await denied("lila", "insert into public.closet_listings (title, garment_type, size_label, mode, sale_price_cents, city, photo_paths) values ('No photo', 'saree', 'S', 'sell', 5000, 'Seattle', '{}')")));
check("listings need pickup or shipping", !!(await denied("lila", "insert into public.closet_listings (title, garment_type, size_label, mode, sale_price_cents, city, photo_paths, allows_pickup) values ('No handoff', 'saree', 'S', 'sell', 5000, 'Seattle', '{a.jpg}', false)")));
check("owners cannot approve their own listing", !!(await denied("lila", "update public.closet_listings set status = 'approved' where id = $1", [listing.id])));
check("owners cannot mark a listing sold", !!(await denied("lila", "update public.closet_listings set sold = true where id = $1", [listing.id])));
r = await as("anon", "select count(*)::int n from public.closet_listings");
check("pending listings are hidden", r[0].n === 0);
check("non-admins cannot review listings", !!(await denied("lila", "select public.review_closet_listing($1, 'approved')", [listing.id])));
await as("admin", "select public.review_closet_listing($1, 'approved')", [listing.id]);
r = await as("anon", "select title from public.closet_listings");
check("approved listings are public", r[0]?.title === "Red bridal lehenga");
r = await as("sam", "update public.closet_listings set title = 'Hijacked' returning id");
check("people cannot edit someone else's listing", r.length === 0);

// Orders are server-only
const orderSql = `insert into public.closet_orders (listing_id, buyer_id, seller_id, kind, start_date, end_date, handoff, price_cents, deposit_cents, status)
  values ($1, $2, $3, 'rental', $4, $5, 'pickup', 12000, 30000, $6) returning id`;
check("people cannot create closet orders themselves", !!(await denied("rae", orderSql, [listing.id, users.rae, users.lila, "2027-05-01", "2027-05-04", "paid"])));
const [o1] = await as("service", orderSql, [listing.id, users.rae, users.lila, "2027-05-01", "2027-05-04", "paid"]);
check("the server creates rental orders", !!o1.id);
check("the same outfit can't be rented on overlapping days", !!(await denied("service", orderSql, [listing.id, users.sam, users.lila, "2027-05-03", "2027-05-06", "requested"])));
const [o2] = await as("service", orderSql, [listing.id, users.sam, users.lila, "2027-05-05", "2027-05-08", "requested"]);
check("back-to-back rentals are fine", !!o2.id);
await as("service", "update public.closet_orders set status = 'cancelled' where id = $1", [o2.id]);
const [o3] = await as("service", orderSql, [listing.id, users.sam, users.lila, "2027-05-05", "2027-05-08", "requested"]);
check("cancelled rentals free their dates", !!o3.id);
r = await as("anon", "select start_date, end_date from public.closet_booked_ranges($1) order by start_date", [listing.id]);
check("anyone can see which days are booked (but not by whom)", r.length === 2 && r[0].start_date === "2027-05-01");

r = await as("rae", "select status from public.closet_orders");
check("buyers see their own orders", r.length === 1 && r[0].status === "paid");
r = await as("lila", "select count(*)::int n from public.closet_orders");
check("sellers see orders for their outfits", r[0].n === 3);
r = await as("admin", "select count(*)::int n from public.closet_orders where buyer_id = $1", [users.sam]);
check("admins see all orders", r[0].n === 2);
r = await as("sam", "select count(*)::int n from public.closet_orders where buyer_id = $1", [users.rae]);
check("people can't see others' orders", r[0].n === 0);
check("buyers cannot change an order's status", !!(await denied("rae", "update public.closet_orders set status = 'deposit_released' where id = $1", [o1.id])));

check("listings with orders can't be deleted", !!(await denied("lila", "delete from public.closet_listings where id = $1", [listing.id])));

// Photos
r = await as("rae", "insert into storage.objects (bucket_id, name) values ('closet-photos', $1) returning id", [`${users.rae}/x.jpg`]);
check("people upload outfit photos to their own folder", r.length === 1);
check("...and not into anyone else's", !!(await denied("rae", "insert into storage.objects (bucket_id, name) values ('closet-photos', $1)", [`${users.lila}/x.jpg`])));

process.exitCode = summary("Part 4") ? 1 : 0;
