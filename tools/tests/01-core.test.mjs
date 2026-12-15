// Part 1: accounts, roles, events, organizers, follows, RSVPs, photos.
import { check, eventInsert, setup, summary } from "./helpers.mjs";

const { users, user, as, denied, organizer } = await setup();
await user("admin", "admin");
await user("cora");

// Signed-out visitors
let r = await as("anon", "select count(*)::int n from public.events");
check("anon sees the 11 approved sample events", r[0].n === 11, r[0].n);
r = await as("anon", "select count(*)::int n from public.categories");
check("anon sees 8 categories", r[0].n === 8);
r = await as("anon", "select count(*)::int n from public.traditions");
check("anon sees 8 traditions", r[0].n === 8);
check("anon cannot read profiles", !!(await denied("anon", "select * from public.profiles")));
check("anon cannot RSVP", !!(await denied("anon", "insert into public.rsvps (event_id, status) select id, 'going' from public.events limit 1")));
check("anon cannot call review_event", !!(await denied("anon", "select public.review_event(gen_random_uuid(), true)")));
r = await as("anon", "select slug, lat, tradition_id from public.events where title = 'Kerala Christmas Carol Night'");
check("sample events have slugs, map coordinates, and traditions", /^kerala-christmas-carol-night-[0-9a-f]{6}$/.test(r[0].slug) && r[0].lat > 47 && r[0].tradition_id === "christian");

// Profiles
r = await as("cora", "select display_name, role, accepted_terms_at from public.profiles");
check("sign-up creates a customer profile and records the terms agreement", r[0].display_name === "Cora" && r[0].role === "customer" && !!r[0].accepted_terms_at);
check("customers cannot make themselves admin", !!(await denied("cora", "update public.profiles set role = 'admin' where id = auth.uid()")));
check("customers cannot make themselves a vendor", !!(await denied("cora", "update public.profiles set role = 'vendor' where id = auth.uid()")));
r = await as("cora", "update public.profiles set display_name = 'Cora T' where id = auth.uid() returning display_name");
check("people can rename themselves", r[0]?.display_name === "Cora T");
r = await as("admin", "select count(*)::int n from public.profiles");
check("admins see every profile", r[0].n === 2);

// Organizers
check("customers cannot submit events", !!(await denied("cora", eventInsert().sql, eventInsert().params)));
await organizer("olu", "admin");
r = await as("anon", "select name, slug from public.organizers");
check("approving an organizer creates a public organizer page", r.length === 1 && r[0].name === "olu Events" && /^olu-events-/.test(r[0].slug));
r = await as("olu", "select role from public.profiles");
check("approved organizers get the organizer role", r[0].role === "organizer");
r = await as("olu", "update public.organizers set bio = 'Garba every fall' where id = auth.uid() returning bio");
check("organizers edit their own page", r[0]?.bio === "Garba every fall");
r = await as("cora", "update public.organizers set bio = 'hacked' returning id");
check("others cannot edit an organizer page", r.length === 0);

// Events
const noSource = eventInsert({ source_url: null });
check("events need an official source link", /source link/.test(String(await denied("olu", noSource.sql, noSource.params))));
const ins = eventInsert({ age_note: "Ages 5+", lat: 47.61, lng: -122.2 });
const [evt] = await as("olu", ins.sql, ins.params);
check("organizers submit events; they start pending", evt.status === "pending" && evt.organizer_id === users.olu);
check("submitted events have no checked-on date yet", evt.checked_on === null);
const sneaky = eventInsert({ status: "approved" });
check("organizers cannot submit an event as approved", !!(await denied("olu", sneaky.sql, sneaky.params)));
const asOther = eventInsert({ organizer_id: users.cora });
check("organizers cannot submit as someone else", !!(await denied("olu", asOther.sql, asOther.params)));
check("organizers cannot set the checked-on date", !!(await denied("olu", "update public.events set checked_on = '2027-01-01' where id = $1", [evt.id])));
check("organizers cannot approve their own event", !!(await denied("olu", "select public.review_event($1, true)", [evt.id])));
r = await as("anon", "select count(*)::int n from public.events where id = $1", [evt.id]);
check("pending events are hidden from the public", r[0].n === 0);
check("nobody can RSVP to a pending event", !!(await denied("cora", "insert into public.rsvps (event_id, status) values ($1, 'going')", [evt.id])));

await as("admin", "select public.review_event($1, false, 'Please add the full address')", [evt.id]);
r = await as("olu", "select status, review_note from public.events where id = $1", [evt.id]);
check("admins reject with a reason", r[0].status === "rejected" && r[0].review_note === "Please add the full address");
await as("olu", "update public.events set address = '1 Main St, Bellevue, WA 98004' where id = $1", [evt.id]);
r = await as("olu", "select status from public.events where id = $1", [evt.id]);
check("editing a rejected event resubmits it", r[0].status === "pending");
await as("admin", "select public.review_event($1, true)", [evt.id]);
r = await as("anon", "select status, checked_on from public.events where id = $1", [evt.id]);
check("approving makes it live and sets the checked-on date", r[0]?.status === "approved" && !!r[0].checked_on);
check("non-admins cannot mark events checked", !!(await denied("olu", "select public.mark_event_checked($1)", [evt.id])));
await as("olu", "update public.events set title = 'Big Garba Night' where id = $1", [evt.id]);
r = await as("anon", "select count(*)::int n from public.events where id = $1", [evt.id]);
check("editing a live event sends it back to review", r[0].n === 0);
await as("admin", "select public.review_event($1, true)", [evt.id]);
r = await as("cora", "update public.events set title = 'Hijacked' where id = $1 returning id", [evt.id]);
check("people cannot edit someone else's event", r.length === 0);
r = await as("olu", "update public.events set title = 'Hijacked sample' where is_sample returning id");
check("organizers cannot edit sample events", r.length === 0);

// Follows
const [page] = await as("anon", "select id from public.organizers");
await as("cora", "insert into public.follows (organizer_id) values ($1)", [page.id]);
r = await as("cora", "select organizer_id from public.follows");
check("people can follow an organizer", r.length === 1);
r = await as("olu", "select count(*)::int n from public.follows");
check("who follows whom stays private", r[0].n === 0);
check("organizers cannot follow themselves", !!(await denied("olu", "insert into public.follows (organizer_id) values ($1)", [page.id])));
check("people cannot follow on someone else's behalf", !!(await denied("cora", "insert into public.follows (user_id, organizer_id) values ($1, $2)", [users.olu, page.id])));
await as("cora", "delete from public.follows where organizer_id = $1", [page.id]);
r = await as("cora", "select count(*)::int n from public.follows");
check("people can unfollow", r[0].n === 0);

// RSVPs
await as("cora", "insert into public.rsvps (event_id, status) values ($1, 'going')", [evt.id]);
r = await as("anon", "select going::int from public.event_rsvp_counts(array[$1]::uuid[])", [evt.id]);
check("RSVP counts are public", r[0]?.going === 1);
r = await as("olu", "select count(*)::int n from public.rsvps");
check("who RSVP'd stays private", r[0].n === 0);

// Roles
check("admins cannot remove their own admin role", !!(await denied("admin", "select public.set_user_role($1, 'customer')", [users.admin])));
await as("admin", "select public.set_user_role($1, 'vendor')", [users.cora]);
r = await as("cora", "select role from public.profiles");
check("admins can change roles, including to vendor", r[0].role === "vendor");
check("non-admins cannot change roles", !!(await denied("olu", "select public.set_user_role($1, 'admin')", [users.olu])));

// Photos
r = await as("olu", "insert into storage.objects (bucket_id, name) values ('event-images', $1) returning id", [`${users.olu}/a.jpg`]);
check("organizers upload event photos to their own folder", r.length === 1);
check("organizers cannot upload into someone else's folder", !!(await denied("olu", "insert into storage.objects (bucket_id, name) values ('event-images', $1)", [`${users.cora}/a.jpg`])));
check("non-organizers cannot upload event photos", !!(await denied("cora", "insert into storage.objects (bucket_id, name) values ('event-images', $1)", [`${users.cora}/a.jpg`])));

// Cancelled events
await as("service", "update public.events set status = 'cancelled' where id = $1", [evt.id]);
check("cancelled events can't be edited by organizers", !!(await denied("olu", "update public.events set title = 'Back again' where id = $1", [evt.id])));
r = await as("anon", "select status from public.events where id = $1", [evt.id]);
check("cancelled events stay visible so people see they're cancelled", r[0]?.status === "cancelled");
await user("dee");
check("nobody can RSVP to a cancelled event", !!(await denied("dee", "insert into public.rsvps (event_id, status) values ($1, 'going')", [evt.id])));

process.exitCode = summary("Part 1") ? 1 : 0;
