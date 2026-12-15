// Part 5: contact messages and the email log.
import { check, setup, summary } from "./helpers.mjs";

const { users, user, as, denied } = await setup();
await user("admin", "admin");
await user("ana");

let r;
await as("anon", "insert into public.contact_messages (name, email, message) values ('Visitor', 'v@example.test', 'Hello, a question about listing.')");
check("anyone can send a contact message, even signed out", true);
await as("ana", "insert into public.contact_messages (name, email, topic, message) values ('Ana', 'ana@example.test', 'payment', 'My payment question is here.')");
r = await as("admin", "select count(*)::int n from public.contact_messages");
check("admins read contact messages", r[0].n === 2);
r = await as("admin", "select user_id from public.contact_messages where topic = 'payment'");
check("messages from signed-in people are linked to their account", r[0].user_id === users.ana);
check("people can't read the inbox", !!(await denied("ana", "select * from public.contact_messages")) || (await as("ana", "select count(*)::int n from public.contact_messages"))[0].n === 0);
check("messages need a real-looking email", !!(await denied("anon", "insert into public.contact_messages (name, email, message) values ('X', 'not-an-email', 'Long enough message')")));
check("messages can't be marked handled by the sender", !!(await denied("anon", "insert into public.contact_messages (name, email, message, handled) values ('X', 'x@example.test', 'Long enough message', true)")));
check("people can't link a message to someone else's account", !!(await denied("anon", "insert into public.contact_messages (name, email, message, user_id) values ('X', 'x@example.test', 'Long enough message', $1)", [users.ana])));
await as("admin", "update public.contact_messages set handled = true");
r = await as("admin", "select bool_and(handled) as all from public.contact_messages");
check("admins mark messages handled", r[0].all === true);

check("people can't write to the email log", !!(await denied("ana", "insert into public.email_log (template, subject, status) values ('x', 'y', 'sent')")));
await as("service", "insert into public.email_log (to_user_id, template, related_id, subject, status) values ($1, 'reminder', 'evt-1', 'Tomorrow', 'sent')", [users.ana]);
check("the same reminder can't be logged twice", !!(await denied("service", "insert into public.email_log (to_user_id, template, related_id, subject, status) values ($1, 'reminder', 'evt-1', 'Tomorrow', 'sent')", [users.ana])));
r = await as("ana", "select count(*)::int n from public.email_log");
check("people can't read the email log", r[0].n === 0);
r = await as("admin", "select count(*)::int n from public.email_log");
check("admins can read the email log", r[0].n === 1);

process.exitCode = summary("Part 5") ? 1 : 0;
