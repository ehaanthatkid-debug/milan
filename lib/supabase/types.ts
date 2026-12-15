// Friendly names for the generated database types (see database.types.ts).
import type { Enums, Tables, TablesInsert } from "./database.types";

export type { Database, Json } from "./database.types";

export type AppRole = Enums<"app_role">;
export type EventStatus = Enums<"event_status">;
export type AgeGroup = Enums<"age_group">;
export type RsvpStatus = Enums<"rsvp_status">;
export type RequestStatus = Enums<"request_status">;

export type Profile = Tables<"profiles">;
export type Category = Tables<"categories">;
export type Tradition = Tables<"traditions">;
export type Organizer = Tables<"organizers">;
export type OrganizerRequest = Tables<"organizer_requests">;
export type EventRecord = Tables<"events">;

/** The fields organizers fill in; everything else is set by the database. */
export type EventInput = Pick<
  TablesInsert<"events">,
  | "organizer_name"
  | "title"
  | "summary"
  | "description"
  | "category_id"
  | "tradition_id"
  | "age_group"
  | "age_note"
  | "event_date"
  | "start_time"
  | "end_time"
  | "venue_name"
  | "address"
  | "city"
  | "lat"
  | "lng"
  | "price"
  | "ticket_url"
  | "source_url"
  | "image_path"
  | "ticketing"
>;
