import type { NominatimResult } from '@/hooks/use-nominatim';
import type { SavedLocation } from '@/types/profile';

export interface SearchCenter {
  lat: number;
  lon: number;
}

export type SavedLocationMatch = SavedLocation;

export type SearchSuggestionItem = NominatimResult;

function isValidLatLon(lat: unknown, lon: unknown): lat is number {
  return (
    typeof lat === 'number' &&
    typeof lon === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180
  );
}

function normalizeText(value: string): string {
  return value.toLowerCase().replace(/\s+/g, ' ').trim();
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthRadiusKm = 6371.0;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return earthRadiusKm * c;
}

function hasSharedSignificantToken(a: string, b: string): boolean {
  const stopWords = new Set(['road', 'street', 'st', 'lane', 'ave', 'avenue', 'nagar', 'india', 'tamil', 'nadu']);
  const tokensA = new Set(
    a
      .split(/[\s,.-]+/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 3 && !stopWords.has(t))
  );
  if (tokensA.size === 0) return false;
  const tokensB = b
    .split(/[\s,.-]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 3 && !stopWords.has(t));
  return tokensB.some((t) => tokensA.has(t));
}

export function matchSavedLocations(
  locations: SavedLocation[],
  query: string
): SavedLocationMatch[] {
  if (!Array.isArray(locations) || locations.length === 0) {
    return [];
  }

  const trimmed = query.trim();
  if (!trimmed) {
    return [...locations].sort((a, b) => {
      if (a.is_primary !== b.is_primary) return a.is_primary ? -1 : 1;
      return a.label.localeCompare(b.label, undefined, { sensitivity: 'base' });
    });
  }

  const qLower = normalizeText(trimmed);
  const tokens = qLower.split(' ').filter(Boolean);

  const scored: Array<{ loc: SavedLocation; rank: number }> = [];

  for (const loc of locations) {
    const labelLower = normalizeText(loc.label || '');
    const addressLower = normalizeText(loc.address || '');
    const combined = `${labelLower} ${addressLower}`.trim();

    let rank: number | null = null;
    if (labelLower === qLower) {
      rank = 0;
    } else if (labelLower.startsWith(qLower)) {
      rank = 1;
    } else if (labelLower.includes(qLower)) {
      rank = 2;
    } else if (addressLower.includes(qLower)) {
      rank = 3;
    } else if (tokens.length > 1 && tokens.every((token) => combined.includes(token))) {
      rank = 4;
    }

    if (rank !== null) {
      scored.push({ loc, rank });
    }
  }

  scored.sort((a, b) => {
    if (a.rank !== b.rank) return a.rank - b.rank;
    if (a.loc.is_primary !== b.loc.is_primary) return a.loc.is_primary ? -1 : 1;
    return a.loc.label.localeCompare(b.loc.label, undefined, { sensitivity: 'base' });
  });

  return scored.map((entry) => entry.loc);
}

export function resolveSearchCenter(
  browserCoords: { lat: number; lon: number } | null | undefined,
  savedLocations: SavedLocation[]
): SearchCenter | undefined {
  if (browserCoords && isValidLatLon(browserCoords.lat, browserCoords.lon)) {
    return { lat: browserCoords.lat, lon: browserCoords.lon };
  }

  if (!Array.isArray(savedLocations) || savedLocations.length === 0) {
    return undefined;
  }

  const primary = savedLocations.find(
    (loc) => Boolean(loc?.is_primary) && isValidLatLon(loc.lat, loc.lon)
  );
  if (primary) {
    return { lat: primary.lat, lon: primary.lon };
  }

  const firstValid = savedLocations.find((loc) => loc && isValidLatLon(loc.lat, loc.lon));
  if (firstValid) {
    return { lat: firstValid.lat, lon: firstValid.lon };
  }

  return undefined;
}

export function mergeSavedAndGeocodeResults(
  savedMatches: SavedLocationMatch[],
  geocodeResults: NominatimResult[]
): SearchSuggestionItem[] {
  const seenSavedIds = new Set<string>();
  const normalizedSaved: Array<{
    loc: SavedLocationMatch;
    normAddress: string;
    normLabel: string;
    item: SearchSuggestionItem;
  }> = [];

  for (const loc of savedMatches || []) {
    if (!loc || seenSavedIds.has(loc.id)) continue;
    seenSavedIds.add(loc.id);
    normalizedSaved.push({
      loc,
      normAddress: normalizeText(loc.address || ''),
      normLabel: normalizeText(loc.label || ''),
      item: {
        place_id: `saved:${loc.id}`,
        display_name: loc.address,
        lat: String(loc.lat),
        lon: String(loc.lon),
        isSaved: true,
        savedLabel: loc.label,
      },
    });
  }

  const output: SearchSuggestionItem[] = normalizedSaved.map((entry) => entry.item);
  const seenPlaceIds = new Set<string>();

  for (const raw of geocodeResults || []) {
    if (!raw) continue;
    const placeKey = String(raw.place_id);
    if (seenPlaceIds.has(placeKey)) continue;

    const geoDisplay = String(raw.display_name || '');
    const normGeo = normalizeText(geoDisplay);
    const geoLat = parseFloat(String(raw.lat));
    const geoLon = parseFloat(String(raw.lon));
    const hasGeoCoords = isValidLatLon(geoLat, geoLon);

    const isDuplicateOfSaved = normalizedSaved.some(({ loc, normAddress, normLabel }) => {
      if (normAddress && normGeo === normAddress) {
        return true;
      }
      if (!hasGeoCoords || !isValidLatLon(loc.lat, loc.lon)) {
        return false;
      }
      const distKm = haversineKm(loc.lat, loc.lon, geoLat, geoLon);
      if (distKm > 0.08) {
        return false;
      }
      if (
        (normAddress && (normGeo.includes(normAddress) || normAddress.includes(normGeo))) ||
        (normLabel && normGeo.includes(normLabel)) ||
        (normAddress && hasSharedSignificantToken(normAddress, normGeo))
      ) {
        return true;
      }
      return false;
    });

    if (isDuplicateOfSaved) continue;

    seenPlaceIds.add(placeKey);
    output.push({
      ...raw,
      place_id: raw.place_id,
      display_name: geoDisplay,
      lat: String(raw.lat),
      lon: String(raw.lon),
      ...(typeof raw.distance_km === 'number' && Number.isFinite(raw.distance_km)
        ? { distance_km: raw.distance_km }
        : {}),
      ...(raw.scope === 'local' || raw.scope === 'global' ? { scope: raw.scope } : {}),
    });
  }

  return output;
}
