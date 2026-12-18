export type FilterType =
  | 'fastest'
  | 'cheapest'
  | 'eco'
  | 'public'
  | 'cars'
  | 'bikes'
  | 'autos';

export interface FilterableRide {
  id?: string;
  service: string;
  type: string;
  estimated_time: number;
  estimated_price: number;
  eco_friendly: boolean;
  is_public: boolean;
  operator?: string;
}

export const BIKE_PATTERN = /\b(bike|moto|scooty|two-wheeler)\b/i;
export const AUTO_PATTERN = /\b(auto|rickshaw|tuk)\b/i;

export function parseFilterParam(raw: string | null | undefined): FilterType {
  if (!raw) return 'fastest';
  const normalized = raw.trim().toLowerCase();
  switch (normalized) {
    case 'fastest':
    case 'cheapest':
    case 'eco':
    case 'public':
    case 'cars':
    case 'bikes':
    case 'autos':
      return normalized;
    case 'car':
      return 'cars';
    case 'bike':
      return 'bikes';
    case 'auto':
      return 'autos';
    default:
      return 'fastest';
  }
}
