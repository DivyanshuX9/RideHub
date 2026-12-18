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

function isPublicType(type: string | undefined): boolean {
  return (type ?? '').trim().toLowerCase() === 'public';
}

function buildMatchTarget(r: { type?: string; service?: string; operator?: string }): string {
  return `${r.type ?? ''} ${r.service ?? ''} ${r.operator ?? ''}`;
}

export function isBike(
  r: Pick<FilterableRide, 'is_public' | 'type' | 'service' | 'operator'>
): boolean {
  if (r.is_public || isPublicType(r.type)) return false;
  return BIKE_PATTERN.test(buildMatchTarget(r));
}

export function isAuto(
  r: Pick<FilterableRide, 'is_public' | 'type' | 'service' | 'operator'>
): boolean {
  if (r.is_public || isPublicType(r.type)) return false;
  return AUTO_PATTERN.test(buildMatchTarget(r));
}

export function isCar(
  r: Pick<FilterableRide, 'is_public' | 'type' | 'service' | 'operator'>
): boolean {
  if (r.is_public || isPublicType(r.type)) return false;
  return !isBike(r) && !isAuto(r);
}

function compareByPriceThenTime(a: FilterableRide, b: FilterableRide): number {
  return a.estimated_price - b.estimated_price || a.estimated_time - b.estimated_time;
}

function compareByTimeThenPrice(a: FilterableRide, b: FilterableRide): number {
  return a.estimated_time - b.estimated_time || a.estimated_price - b.estimated_price;
}

export function applyRideFilter<T extends FilterableRide>(
  rides: readonly T[],
  filter: FilterType
): T[] {
  switch (filter) {
    case 'fastest':
      return rides.filter((r) => !r.is_public).sort(compareByTimeThenPrice);
    case 'cheapest':
      return rides.filter((r) => !r.is_public).sort(compareByPriceThenTime);
    case 'eco':
      return rides.filter((r) => r.eco_friendly === true);
    case 'public':
      return rides.filter((r) => r.is_public === true);
    case 'cars':
      return rides.filter(isCar).sort(compareByPriceThenTime);
    case 'bikes':
      return rides.filter(isBike).sort(compareByPriceThenTime);
    case 'autos':
      return rides.filter(isAuto).sort(compareByPriceThenTime);
    default:
      return [...rides];
  }
}
