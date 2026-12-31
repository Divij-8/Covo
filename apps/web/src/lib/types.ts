export type MemberRole = "owner" | "admin" | "member";

export type InvitationStatus =
  | "pending"
  | "accepted"
  | "declined"
  | "revoked"
  | "expired";

export interface UserProfile {
  id: string;
  display_name: string;
  avatar_url: string | null;
  created_at: string;
}

export interface Group {
  id: string;
  name: string;
  description: string | null;
  is_private: boolean;
  owner_id: string;
  role: MemberRole;
  member_count: number;
  created_at: string;
  updated_at: string;
}

export interface GroupMember {
  user_id: string;
  display_name: string;
  avatar_url: string | null;
  role: MemberRole;
  joined_at: string;
}

export interface GroupInvitation {
  reusable: boolean;
  id: string;
  group_id: string;
  role: MemberRole;
  status: InvitationStatus;
  invited_by_id: string | null;
  expires_at: string;
  responded_at: string | null;
  created_at: string;
}

export interface InvitationCreated {
  reusable: boolean;
  id: string;
  group_id: string;
  role: MemberRole;
  token: string;
  expires_at: string;
  created_at: string;
}

export interface InvitationPreview {
  reusable: boolean;
  group_name: string;
  group_description: string | null;
  member_count: number;
  inviter_display_name: string | null;
  role: MemberRole;
  status: InvitationStatus;
  valid: boolean;
  expires_at: string;
}

export type DiscoveryCategory =
  | "food"
  | "cafes"
  | "activities"
  | "viewpoints"
  | "hidden_gems"
  | "ride_destinations";

export interface AttributionRead {
  provider: string;
  text: string;
  url: string | null;
  is_fixture: boolean;
}

export interface ProviderDetailsRead {
  provider: string;
  provider_place_id: string;
  name: string;
  address: string | null;
  area: string | null;
  city: string | null;
  latitude: number | null;
  longitude: number | null;
  rating: number | null;
  rating_count: number | null;
  photo_refs: string[];
  attribution: AttributionRead;
  fetched_at: string | null;
  stored: boolean;
}

export interface PlaceSummary {
  place_id: string | null;
  provider: string;
  provider_place_id: string;
  name: string;
  category: DiscoveryCategory;
  address: string | null;
  area: string | null;
  city: string | null;
  latitude: number | null;
  longitude: number | null;
  rating: number | null;
  rating_count: number | null;
  photo_ref: string | null;
  weekly_growth?: number | null;
  is_fixture: boolean;
  attribution: AttributionRead;
}

export interface SearchResponse {
  google_enabled?: boolean;
  autocomplete_enabled?: boolean;
  results: PlaceSummary[];
  count: number;
  provider: string;
  is_fixture: boolean;
  attribution: AttributionRead;
  query: string | null;
  category: DiscoveryCategory | null;
  location: string;
}

export interface PlaceView {
  place_id: string | null;
  category: DiscoveryCategory;
  persisted: boolean;
  created_at: string | null;
  updated_at: string | null;
  provider_data: ProviderDetailsRead | null;
}

export interface SavedPlaceRead extends PlaceView {
  group_id: string;
  saved_at: string;
  saved_by_user_id: string | null;
}
