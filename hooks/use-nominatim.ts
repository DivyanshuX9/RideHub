'use client';

import { useEffect, useRef, useState } from 'react';
import API from '@/lib/api';

export interface NominatimResult {
  place_id: string | number;
  display_name: string;
  lat: string;
  lon: string;
  distance_km?: number;
  scope?: 'local' | 'global';
  isSaved?: boolean;
  savedLabel?: string;
}

function isLocalResult(item: NominatimResult): boolean {
  if (item.scope === 'local') return true;
  if (item.scope === 'global') return false;
  return typeof item.distance_km === 'number' && Number.isFinite(item.distance_km) && item.distance_km <= 50;
}

export function useNominatim(query: string, enabled = true, userCoords?: { lat: number; lon: number }) {
  const [results, setResults] = useState<NominatimResult[]>([]);
  const [loading, setLoading] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestIdRef = useRef(0);

  const userLat = userCoords?.lat;
  const userLon = userCoords?.lon;

  useEffect(() => {
    const trimmed = query.trim();
    const currentReqId = ++requestIdRef.current;

    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }

    if (!enabled || trimmed.length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }

    timerRef.current = setTimeout(async () => {
      const controller = new AbortController();
      abortRef.current = controller;

      setLoading(true);
      try {
        const hasCoords =
          typeof userLat === 'number' &&
          typeof userLon === 'number' &&
          Number.isFinite(userLat) &&
          Number.isFinite(userLon);
        const params = new URLSearchParams({
          q: trimmed,
          limit: '10',
        });
        if (hasCoords) {
          params.set('lat', String(userLat));
          params.set('lon', String(userLon));
        }

        const res = await fetch(`${API}/geocode/search?${params.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) {
          throw new Error(`Geocode search failed with status ${res.status}`);
        }
        const payload = await res.json();
        const rawItems: Record<string, unknown>[] = Array.isArray(payload) ? payload : [];

        let data: NominatimResult[] = rawItems
          .filter((item) => item && item.display_name != null && item.lat != null && item.lon != null)
          .map((item) => ({
            place_id:
              typeof item.place_id === 'string' || typeof item.place_id === 'number'
                ? item.place_id
                : String(item.display_name),
            display_name: String(item.display_name),
            lat: String(item.lat),
            lon: String(item.lon),
            ...(typeof item.distance_km === 'number' && Number.isFinite(item.distance_km)
              ? { distance_km: item.distance_km }
              : {}),
            ...(item.scope === 'local' || item.scope === 'global' ? { scope: item.scope } : {}),
          }));

        // Prioritize local-scoped (<= 50 km) results ahead of global results, sorted by distance
        if (hasCoords && data.length > 1) {
          data = [...data]
            .sort((a, b) => {
              const aLocal = isLocalResult(a);
              const bLocal = isLocalResult(b);
              if (aLocal !== bLocal) return aLocal ? -1 : 1;

              const aHasDist = typeof a.distance_km === 'number' && Number.isFinite(a.distance_km);
              const bHasDist = typeof b.distance_km === 'number' && Number.isFinite(b.distance_km);
              if (aHasDist && bHasDist) {
                return (a.distance_km as number) - (b.distance_km as number);
              }

              const distA = Math.hypot(parseFloat(a.lat) - userLat!, parseFloat(a.lon) - userLon!);
              const distB = Math.hypot(parseFloat(b.lat) - userLat!, parseFloat(b.lon) - userLon!);
              return distA - distB;
            })
            .slice(0, 6);
        }

        if (requestIdRef.current === currentReqId && !controller.signal.aborted) {
          setResults(data);
        }
      } catch (e: unknown) {
        const isAbort = e instanceof DOMException && e.name === 'AbortError';
        if (!isAbort && requestIdRef.current === currentReqId) {
          setResults([]);
        }
      } finally {
        if (requestIdRef.current === currentReqId) {
          setLoading(false);
        }
      }
    }, 220);

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      if (abortRef.current) {
        abortRef.current.abort();
        abortRef.current = null;
      }
    };
  }, [query, enabled, userLat, userLon]);

  return { results, loading };
}

export async function reverseGeocode(lat: number, lon: number, signal?: AbortSignal): Promise<string> {
  const fallback = `${lat.toFixed(4)}, ${lon.toFixed(4)}`;
  try {
    const params = new URLSearchParams({
      lat: String(lat),
      lon: String(lon),
    });
    const res = await fetch(`${API}/geocode/reverse?${params.toString()}`, { signal });
    if (!res.ok) return fallback;
    const data = await res.json();
    return data?.display_name || fallback;
  } catch {
    return fallback;
  }
}
