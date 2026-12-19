export const PRESET_LOCATION_LABELS = ['Home', 'Office', 'Gym', 'Airport'] as const;

export type PresetLocationLabel = (typeof PRESET_LOCATION_LABELS)[number];

export interface SavedLocation {
  id: string;
  user_id: string;
  label: string;
  address: string;
  lat: number;
  lon: number;
  is_primary: boolean;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface SavedLocationPayload {
  label: string;
  address: string;
  lat: number;
  lon: number;
  is_primary?: boolean;
}

export type SavedLocationCreate = SavedLocationPayload;

export interface SavedLocationUpdate {
  label?: string;
  address?: string;
  lat?: number;
  lon?: number;
  is_primary?: boolean;
}

export interface ProfileData {
  id: string;
  username: string;
  display_name: string | null;
  created_at?: string | null;
  saved_locations: SavedLocation[];
}

export type UserProfile = ProfileData;
