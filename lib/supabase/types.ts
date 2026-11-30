// The database's shape, matching supabase/migrations. If you change the schema,
// regenerate this with: npx supabase gen types typescript --project-id <id>

export type AppRole = "customer" | "organizer" | "admin";
export type EventStatus = "pending" | "approved" | "rejected";
export type AgeGroup = "all" | "kids" | "adults";
export type RsvpStatus = "going" | "interested";
export type RequestStatus = "pending" | "approved" | "declined";

type ProfileRow = {
  id: string;
  email: string | null;
  display_name: string;
  city: string | null;
  avatar_url: string | null;
  organization_name: string | null;
  role: AppRole;
  created_at: string;
};

type CategoryRow = {
  id: string;
  name: string;
  color: string;
  sort_order: number;
};

type EventRow = {
  id: string;
  slug: string;
  organizer_id: string | null;
  organizer_name: string;
  title: string;
  summary: string;
  description: string;
  category_id: string;
  age_group: AgeGroup;
  event_date: string;
  start_time: string;
  end_time: string | null;
  venue_name: string;
  address: string;
  city: string;
  price: number;
  ticket_url: string | null;
  image_path: string | null;
  image_url: string | null;
  status: EventStatus;
  review_note: string | null;
  is_sample: boolean;
  created_at: string;
  updated_at: string;
  reviewed_at: string | null;
  reviewed_by: string | null;
};

/** The fields organizers fill in; everything else is set by the database. */
export type EventInput = Pick<
  EventRow,
  | "organizer_name"
  | "title"
  | "summary"
  | "description"
  | "category_id"
  | "age_group"
  | "event_date"
  | "start_time"
  | "end_time"
  | "venue_name"
  | "address"
  | "city"
  | "price"
  | "ticket_url"
  | "image_path"
>;

type RsvpRow = {
  event_id: string;
  user_id: string;
  status: RsvpStatus;
  created_at: string;
};

type OrganizerRequestRow = {
  id: string;
  user_id: string;
  organization_name: string;
  website: string | null;
  about: string;
  status: RequestStatus;
  created_at: string;
  reviewed_at: string | null;
  reviewed_by: string | null;
};

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: ProfileRow;
        Insert: never;
        Update: Partial<Pick<ProfileRow, "display_name" | "city" | "avatar_url" | "organization_name">>;
        Relationships: [];
      };
      categories: {
        Row: CategoryRow;
        Insert: Omit<CategoryRow, "color" | "sort_order"> & Partial<Pick<CategoryRow, "color" | "sort_order">>;
        Update: Partial<CategoryRow>;
        Relationships: [];
      };
      events: {
        Row: EventRow;
        Insert: Omit<EventInput, "summary" | "description" | "age_group" | "end_time" | "price" | "ticket_url" | "image_path"> &
          Partial<EventInput>;
        Update: Partial<EventInput>;
        Relationships: [
          {
            foreignKeyName: "events_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "categories";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "events_organizer_id_fkey";
            columns: ["organizer_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      rsvps: {
        Row: RsvpRow;
        Insert: Pick<RsvpRow, "event_id" | "status">;
        Update: Pick<RsvpRow, "status">;
        Relationships: [
          {
            foreignKeyName: "rsvps_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
        ];
      };
      organizer_requests: {
        Row: OrganizerRequestRow;
        Insert: Pick<OrganizerRequestRow, "organization_name"> & Partial<Pick<OrganizerRequestRow, "website" | "about">>;
        Update: never;
        Relationships: [
          {
            foreignKeyName: "organizer_requests_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: Record<never, never>;
    Functions: {
      review_event: {
        Args: { target_event: string; approve: boolean; reason?: string | null };
        Returns: undefined;
      };
      review_organizer_request: {
        Args: { target_request: string; approve: boolean };
        Returns: undefined;
      };
      set_user_role: {
        Args: { target_user: string; new_role: AppRole };
        Returns: undefined;
      };
      event_rsvp_counts: {
        Args: { event_ids?: string[] | null };
        Returns: { event_id: string; going: number; interested: number }[];
      };
    };
    Enums: {
      app_role: AppRole;
      event_status: EventStatus;
      age_group: AgeGroup;
      rsvp_status: RsvpStatus;
      request_status: RequestStatus;
    };
    CompositeTypes: Record<never, never>;
  };
};

export type Profile = ProfileRow;
export type Category = CategoryRow;
export type EventRecord = EventRow;
export type OrganizerRequest = OrganizerRequestRow;
