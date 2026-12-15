// Part 2: vendor applications, services, availability, bookings, reviews.
import { check, setup, summary } from "./helpers.mjs";

const { users, user, as, denied } = await setup();
await user("admin", "admin");
await user("vee"); // vendor applicant
await user("cam"); // customer
await user("dax"); // another customer

const apply = (who, name = "Vee Mehndi") =>
  as(
    who,
    `insert into public.vendors (business_name, category, tagline, base_city, service_areas, instagram_url)
     values ($1, 'mehndi', 'Bridal and party mehndi', 'Redmond', '{Redmond,Bellevue,Kirkland}', 'https://instagram.com/vee.mehndi') returning *`,
    [name],
  );

let r;
const [vendor] = await apply("vee");
check("anyone signed in can apply as a vendor; it starts pending", vendor.status === "pending" && vendor.owner_id === users.vee && /^vee-mehndi-/.test(vendor.slug));
check("one vendor profile per person", !!(await denied("vee", "insert into public.vendors (business_name, category, base_city) values ('Second', 'dj', 'Seattle')")));
check("applicants cannot approve themselves", !!(await denied("vee", "update public.vendors set status = 'approved' where id = $1", [vendor.id])));
check("instagram links must be real instagram profile links", !!(await denied("dax", "insert into public.vendors (business_name, category, base_city, instagram_url) values ('X', 'dj', 'Seattle', 'https://evil.example/x')")));
r = await as("anon", "select count(*)::int n from public.vendors");
check("pending vendors are hidden", r[0].n === 0);

await as("vee", "insert into public.vendor_services (vendor_id, name, price_cents, unit) values ($1, 'Bridal mehndi', 35000, 'event'), ($1, 'Party guests', 2500, 'person')", [vendor.id]);
check("vendors add services to their own profile", (await as("vee", "select count(*)::int n from public.vendor_services"))[0].n === 2);
check("others cannot add services to a vendor", !!(await denied("cam", "insert into public.vendor_services (vendor_id, name, price_cents) values ($1, 'Fake', 1)", [vendor.id])));
r = await as("anon", "select count(*)::int n from public.vendor_services");
check("services of pending vendors are hidden", r[0].n === 0);
check("nobody can book a pending vendor", !!(await denied("cam", "insert into public.bookings (vendor_id, event_date, event_city) values ($1, '2027-05-01', 'Bellevue')", [vendor.id])));
check("non-admins cannot review vendors", !!(await denied("vee", "select public.review_vendor($1, 'approved')", [vendor.id])));

await as("admin", "select public.review_vendor($1, 'approved')", [vendor.id]);
r = await as("anon", "select status from public.vendors where id = $1", [vendor.id]);
check("approved vendors are public", r[0]?.status === "approved");
r = await as("vee", "select role from public.profiles");
check("approval gives the vendor role", r[0].role === "vendor");
r = await as("anon", "select count(*)::int n from public.vendor_services");
check("services of approved vendors are public", r[0].n === 2);

await as("vee", "insert into public.vendor_blocked_dates (vendor_id, day) values ($1, '2027-05-02')", [vendor.id]);
check("people cannot block a vendor's dates", !!(await denied("cam", "insert into public.vendor_blocked_dates (vendor_id, day) values ($1, '2027-05-03')", [vendor.id])));
r = await as("anon", "select day from public.vendor_blocked_dates");
check("availability is public", r.length === 1);

// Bookings
const [svcEvent] = await as("anon", "select id from public.vendor_services where unit = 'event'");
const [svcPerson] = await as("anon", "select id from public.vendor_services where unit = 'person'");
check("vendors cannot book themselves", !!(await denied("vee", "insert into public.bookings (vendor_id, event_date, event_city) values ($1, '2027-05-01', 'Bellevue')", [vendor.id])));
check("nobody can book a blocked date", /available/.test(String(await denied("cam", "insert into public.bookings (vendor_id, event_date, event_city) values ($1, '2027-05-02', 'Bellevue')", [vendor.id]))));
check("nobody can book a date in the past", /passed/.test(String(await denied("cam", "insert into public.bookings (vendor_id, event_date, event_city) values ($1, '2020-01-01', 'Bellevue')", [vendor.id]))));
const [b1] = await as(
  "cam",
  "insert into public.bookings (vendor_id, service_id, event_date, event_city, event_address, customer_note) values ($1, $2, '2027-05-01', 'Bellevue', '1 Private Rd', 'Wedding on Saturday') returning *",
  [vendor.id, svcEvent.id],
);
check("customers request a booking; price comes from the service", b1.status === "requested" && b1.price_cents === 35000 && b1.service_name === "Bridal mehndi");
const [b2] = await as("cam", "insert into public.bookings (vendor_id, service_id, event_date, quantity, event_city) values ($1, $2, '2027-05-01', 20, 'Bellevue') returning *", [vendor.id, svcPerson.id]);
check("per-person prices multiply by the number of guests", b2.price_cents === 50000, String(b2.price_cents));
check("customers cannot set their own price", !!(await denied("cam", "insert into public.bookings (vendor_id, event_date, event_city, price_cents) values ($1, '2027-05-01', 'Bellevue', 1)", [vendor.id])));
check("customers cannot change a booking's status directly", !!(await denied("cam", "update public.bookings set status = 'completed' where id = $1", [b1.id])));
r = await as("vee", "select event_address from public.bookings where id = $1", [b1.id]);
check("the vendor sees the request, including the private address", r[0]?.event_address === "1 Private Rd");
r = await as("dax", "select count(*)::int n from public.bookings");
check("other people cannot see someone's bookings", r[0].n === 0);
check("customers cannot accept their own request", !!(await denied("cam", "select public.respond_to_booking($1, true)", [b1.id])));
r = await as("vee", "select * from public.booking_contacts($1)", [b1.id]);
check("emails stay hidden until the vendor accepts", r.length === 0);
r = await as("vee", "select customer_name from public.bookings where id = $1", [b1.id]);
check("the vendor sees the customer's name on the request", r[0]?.customer_name === "Cam");

await as("vee", "select public.respond_to_booking($1, true, 'See you there!', 32000, true)", [b1.id]);
r = await as("cam", "select status, vendor_note, price_cents from public.bookings where id = $1", [b1.id]);
check("vendors accept with a note and a final price", r[0].status === "accepted" && r[0].vendor_note === "See you there!" && r[0].price_cents === 32000);
r = await as("anon", "select count(*)::int n from public.vendor_blocked_dates where day = '2027-05-01'");
check("accepting can block that date", r[0].n === 1);
r = await as("cam", "select * from public.booking_contacts($1)", [b1.id]);
check("after accepting, both sides see each other's email to confirm details", r[0]?.customer_email === "cam@example.test" && r[0]?.vendor_email === "vee@example.test");
r = await as("dax", "select * from public.booking_contacts($1)", [b1.id]);
check("nobody else can see those emails", r.length === 0);
check("a request can only be answered once", !!(await denied("vee", "select public.respond_to_booking($1, false)", [b1.id])));
await as("vee", "select public.respond_to_booking($1, false, 'Fully booked that weekend')", [b2.id]);
r = await as("cam", "select status from public.bookings where id = $1", [b2.id]);
check("vendors decline with a note", r[0].status === "declined");

check("bookings can't be completed before the event day", /event day/.test(String(await denied("vee", "select public.complete_booking($1)", [b1.id]))));

// Reviews require a completed booking
check("no reviews before the booking is completed", !!(await denied("cam", "insert into public.reviews (booking_id, vendor_id, rating, body) values ($1, $2, 5, 'Great')", [b1.id, vendor.id])));
await as("service", "update public.bookings set event_date = current_date - 1 where id = $1", [b1.id]);
await as("vee", "select public.complete_booking($1)", [b1.id]);
r = await as("cam", "select status from public.bookings where id = $1", [b1.id]);
check("vendors mark the booking completed after the event", r[0].status === "completed");
check("people without a booking cannot review", !!(await denied("dax", "insert into public.reviews (booking_id, vendor_id, rating, body) values ($1, $2, 5, 'Fake')", [b1.id, vendor.id])));
check("vendors cannot review themselves", !!(await denied("vee", "insert into public.reviews (booking_id, vendor_id, rating, body) values ($1, $2, 5, 'Me')", [b1.id, vendor.id])));
await user("zed");
const [other] = await apply("zed", "Zed Beats");
await as("admin", "select public.review_vendor($1, 'approved')", [other.id]);
check("a review can't be pinned on a different vendor than the one booked", !!(await denied("cam", "insert into public.reviews (booking_id, vendor_id, rating) values ($1, $2, 1)", [b1.id, other.id])));
await as("cam", "insert into public.reviews (booking_id, vendor_id, rating, body) values ($1, $2, 5, 'Beautiful work')", [b1.id, vendor.id]);
r = await as("anon", "select author_name, rating from public.reviews");
check("the customer of a completed booking can review; their name shows as a first name", r[0]?.author_name === "Cam" && r[0].rating === 5);
check("one review per booking", !!(await denied("cam", "insert into public.reviews (booking_id, vendor_id, rating) values ($1, $2, 1)", [b1.id, vendor.id])));
r = await as("anon", "select average::float, total::int from public.vendor_ratings(array[$1]::uuid[])", [vendor.id]);
check("ratings come only from real reviews", r[0]?.average === 5 && r[0]?.total === 1);
await as("admin", "select public.remove_review(id) from public.reviews");
r = await as("anon", "select count(*)::int n from public.reviews");
check("admins can remove a review", r[0].n === 0);

// Edits go back to review; removal is final
await as("vee", "update public.vendors set tagline = 'New tagline' where id = $1", [vendor.id]);
r = await as("anon", "select count(*)::int n from public.vendors where id = $1", [vendor.id]);
check("editing a live vendor profile sends it back to review", r[0].n === 0);
await as("admin", "select public.review_vendor($1, 'removed', 'Policy violation')", [vendor.id]);
check("removed vendors can't edit their profile", !!(await denied("vee", "update public.vendors set tagline = 'Back' where id = $1", [vendor.id])));

// Photos
r = await as("cam", "insert into storage.objects (bucket_id, name) values ('vendor-photos', $1) returning id", [`${users.cam}/p.jpg`]);
check("applicants can upload photos to their own folder", r.length === 1);
check("nobody can upload into someone else's folder", !!(await denied("cam", "insert into storage.objects (bucket_id, name) values ('vendor-photos', $1)", [`${users.vee}/p.jpg`])));

process.exitCode = summary("Part 2") ? 1 : 0;
