'use client';

import type { GraphQLBusRouteMatch } from '@/lib/graphql/operations';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import API from '@/lib/api';

interface Props {
  from: string;
  to: string;
  fromLat: string;
  fromLon: string;
  toLat: string;
  toLon: string;
  polyline?: [number, number][];
  tripLoading?: boolean;
  activeBusRoute?: GraphQLBusRouteMatch | null;
}

const pinA = L.divIcon({
  html: `<div style="background:hsl(221,83%,53%);color:#fff;width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:13px;box-shadow:0 2px 6px rgba(0,0,0,.35)">A</div>`,
  className: '',
  iconSize: [28, 28],
  iconAnchor: [14, 28],
});

const pinB = L.divIcon({
  html: `<div style="background:hsl(0,72%,51%);color:#fff;width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:13px;box-shadow:0 2px 6px rgba(0,0,0,.35)">B</div>`,
  className: '',
  iconSize: [28, 28],
  iconAnchor: [14, 28],
});

function parseCoordPair(latStr: string, lonStr: string): [number, number] | null {
  if (!latStr || !lonStr) return null;
  const lat = parseFloat(latStr);
  const lon = parseFloat(lonStr);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  return [lat, lon];
}

async function geocodeViaBackend(query: string, signal?: AbortSignal): Promise<[number, number]> {
  try {
    const params = new URLSearchParams({ q: query, limit: '1' });
    const res = await fetch(`${API}/geocode/search?${params.toString()}`, { signal });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data[0]) {
        const lat = parseFloat(data[0].lat);
        const lon = parseFloat(data[0].lon);
        if (Number.isFinite(lat) && Number.isFinite(lon)) {
          return [lat, lon];
        }
      }
    }
  } catch {
    // ignore abort or transient network failures
  }
  return [20.5937, 78.9629];
}

// Last-resort OSRM degraded fallback hosts (public routed-car endpoints)
const OSRM_BASE_URLS = [
  'https://router.project-osrm.org/route/v1/driving',
  'https://routing.openstreetmap.de/routed-car/route/v1/driving',
];

const clientCooldowns: Record<string, number> = {};
const CLIENT_COOLDOWN_MS = 60000;

function isOsrmOnCooldown(): boolean {
  return Date.now() < (clientCooldowns.osrm || 0);
}

interface RouteResult {
  coords: [number, number][];
  distanceKm: number;
  durationMin: number;
}

async function fetchOsrmFallbackRoute(
  posA: [number, number],
  posB: [number, number],
  outerSignal?: AbortSignal
): Promise<RouteResult | null> {
  if (isOsrmOnCooldown()) return null;

  let allExhausted = true;
  for (const baseUrl of OSRM_BASE_URLS) {
    if (outerSignal?.aborted) return null;
    const controller = new AbortController();
    const onOuterAbort = () => controller.abort();
    outerSignal?.addEventListener('abort', onOuterAbort);
    const timer = setTimeout(() => controller.abort(), 8000);

    try {
      const url = `${baseUrl}/${posA[1]},${posA[0]};${posB[1]},${posB[0]}?overview=full&geometries=geojson`;
      const res = await fetch(url, { signal: controller.signal });
      if (res.ok) {
        const data = await res.json();
        if (data.code === 'Ok' && data.routes?.[0]?.geometry?.coordinates) {
          const route = data.routes[0];
          const coords: [number, number][] = route.geometry.coordinates.map(
            ([lon, lat]: [number, number]) => [lat, lon]
          );
          delete clientCooldowns.osrm;
          return {
            coords,
            distanceKm: parseFloat((route.distance / 1000).toFixed(1)),
            durationMin: Math.max(1, Math.round(route.duration / 60)),
          };
        }
      } else if (res.status !== 429 && res.status !== 503) {
        allExhausted = false;
      }
    } catch {
      // try next host
    } finally {
      clearTimeout(timer);
      outerSignal?.removeEventListener('abort', onOuterAbort);
    }
  }

  if (allExhausted && !outerSignal?.aborted) {
    clientCooldowns.osrm = Date.now() + CLIENT_COOLDOWN_MS;
  }
  return null;
}

async function fetchRoadRoute(
  posA: [number, number],
  posB: [number, number],
  fromName?: string,
  toName?: string,
  signal?: AbortSignal
): Promise<RouteResult | null> {
  // 1. Try backend route API (server-side cached routing chain)
  try {
    const res = await fetch(`${API}/route/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify({
        from_lat: posA[0],
        from_lon: posA[1],
        to_lat: posB[0],
        to_lon: posB[1],
        from_name: fromName || '',
        to_name: toName || '',
      }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.polyline && Array.isArray(data.polyline) && data.polyline.length >= 2) {
        return {
          coords: data.polyline,
          distanceKm: data.distance_km || 0,
          durationMin: data.duration_min || 0,
        };
      }
    }
  } catch {
    if (signal?.aborted) return null;
  }

  // 2. Last-resort degraded OSRM fallback
  return fetchOsrmFallbackRoute(posA, posB, signal);
}

function createSafePopupElement(label: string): HTMLElement {
  const el = document.createElement('span');
  el.textContent = label;
  return el;
}

export default function LeafletMap({
  from,
  to,
  fromLat,
  fromLon,
  toLat,
  toLon,
  polyline,
  tripLoading = false,
  activeBusRoute = null,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const busLayerRef = useRef<L.LayerGroup | null>(null);
  const activeBusRouteRef = useRef<GraphQLBusRouteMatch | null>(activeBusRoute);
  activeBusRouteRef.current = activeBusRoute;

  const syncBusOverlay = (map: L.Map | null, routeData: GraphQLBusRouteMatch | null) => {
    if (!map) return;
    if (busLayerRef.current) {
      busLayerRef.current.remove();
      busLayerRef.current = null;
    }
    if (!routeData || !Array.isArray(routeData.stops) || routeData.stops.length < 2) {
      return;
    }

    const layer = L.layerGroup().addTo(map);
    busLayerRef.current = layer;

    const stopCoords: [number, number][] = routeData.stops.map((st) => [st.lat, st.lon]);
    L.polyline(stopCoords, {
      color: '#10b981',
      weight: 4,
      opacity: 0.9,
      dashArray: '6 4',
    }).addTo(layer);

    routeData.stops.forEach((st, idx) => {
      const isEndpoint = idx === 0 || idx === routeData.stops.length - 1;
      const marker = L.circleMarker([st.lat, st.lon], {
        radius: isEndpoint ? 7 : 4.5,
        color: '#065f46',
        fillColor: isEndpoint ? '#10b981' : '#34d399',
        fillOpacity: 0.95,
        weight: isEndpoint ? 2.5 : 1.5,
      });
      const role = idx === 0 ? 'Board: ' : idx === routeData.stops.length - 1 ? 'Alight: ' : 'Stop: ';
      marker.bindPopup(createSafePopupElement(`${role}${st.name} (+${st.offsetMin} min)`));
      marker.addTo(layer);
    });
  };

  useEffect(() => {
    if (!containerRef.current) return;
    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
      busLayerRef.current = null;
    }

    const controller = new AbortController();
    let cancelled = false;
    const alive = () => !cancelled && !controller.signal.aborted && containerRef.current !== null;

    async function init() {
      const parsedA = parseCoordPair(fromLat, fromLon);
      const parsedB = parseCoordPair(toLat, toLon);

      const posA: [number, number] = parsedA ?? (await geocodeViaBackend(from || 'India', controller.signal));
      if (!alive()) return;

      const posB: [number, number] = parsedB ?? (await geocodeViaBackend(to || 'India', controller.signal));
      if (!alive()) return;

      const container = containerRef.current!;
      const map = L.map(container, { zoomControl: true }).setView(posA, 13);
      mapRef.current = map;

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(map);

      L.marker(posA, { icon: pinA }).addTo(map).bindPopup(createSafePopupElement(from || 'Pickup'));
      L.marker(posB, { icon: pinB }).addTo(map).bindPopup(createSafePopupElement(to || 'Dropoff'));

      // 1. If backend GraphQL tripSearch provided polyline, render it directly
      if (polyline && polyline.length >= 2) {
        L.polyline(polyline, { color: '#2563eb', weight: 5, opacity: 0.9 }).addTo(map);
        map.fitBounds(polyline, { padding: [50, 50] });
        syncBusOverlay(map, activeBusRouteRef.current);
        return;
      }

      // 2. Wait for tripSearch to finish before falling back to /route/
      if (tripLoading) {
        map.fitBounds([posA, posB], { padding: [60, 60] });
        syncBusOverlay(map, activeBusRouteRef.current);
        return;
      }

      // 3. Fallback to backend /route/ or degraded OSRM
      const route = await fetchRoadRoute(posA, posB, from, to, controller.signal);
      if (!alive()) return;

      if (route && route.coords.length >= 2) {
        L.polyline(route.coords, { color: '#2563eb', weight: 5, opacity: 0.9 }).addTo(map);
        map.fitBounds(route.coords, { padding: [50, 50] });
      } else {
        L.polyline([posA, posB], { color: '#2563eb', weight: 4, dashArray: '8 6' }).addTo(map);
        map.fitBounds([posA, posB], { padding: [60, 60] });
      }
      syncBusOverlay(map, activeBusRouteRef.current);
    }

    init();

    return () => {
      cancelled = true;
      controller.abort();
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        busLayerRef.current = null;
      }
    };
  }, [from, to, fromLat, fromLon, toLat, toLon, polyline, tripLoading]);

  // Render or clear the Chennai MTC GTFS bus stop-by-stop overlay independently of map init
  useEffect(() => {
    syncBusOverlay(mapRef.current, activeBusRoute);
  }, [activeBusRoute, polyline]);

  return <div ref={containerRef} style={{ height: '100%', width: '100%' }} />;
}
