export type EventRow = {
  id: string;
  name: string;
  url: string | null;
  starts_at: string | null;
  city: string | null;
  is_virtual: boolean | null;
  registration_status: string | null;
  guest_list_visible: boolean | null;
  guest_count: number | null;
  scanned_at: string | null;
  attendees: number;
  good_fits: number;
};

export type Attendee = {
  event_id: string;
  event: string;
  starts_at: string | null;
  person_id: string;
  full_name: string;
  title: string | null;
  bio: string | null;
  linkedin_url: string | null;
  status: "queued" | "judged" | "rejected";
  icp_score: number | null;
  icp_reason: string | null;
  account_id: string | null;
  account_name: string | null;
};
