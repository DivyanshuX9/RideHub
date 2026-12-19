'use client';

import type {
  GraphQLBusRouteMatch,
  GraphQLMetroCorridorNode,
  GraphQLTransitSummary,
} from '@/lib/graphql/operations';
import { getLeafletModeColors } from '@/lib/mode-colors';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useTheme } from 'next-themes';
import { useEffect, useRef, useState } from 'react';
import API from '@/lib/api';

interface Props {
  from: string;
  to: string;
  fromLat: string;
  fromLon: string;
  toLat: string;
  toLon: string;
  fallbackCenterLat?: number;
  fallbackCenterLon?: number;
  polyline?: [number, number][];
  tripLoading?: boolean;
  activeBusRoute?: GraphQLBusRouteMatch | null;
  transitSummary?: GraphQLTransitSummary | null;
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

async function geocodeViaBackend(
  query: string,
  signal?: AbortSignal,
  center?: { lat: number; lon: number }
): Promise<[number, number]> {
  try {
    const params = new URLSearchParams({ q: query, limit: '1' });
    if (
      center &&
      Number.isFinite(center.lat) &&
      Number.isFinite(center.lon)
    ) {
      params.set('lat', String(center.lat));
      params.set('lon', String(center.lon));
    }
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

function orderGreenLineNodes(nodes: GraphQLMetroCorridorNode[]): GraphQLMetroCorridorNode[] {
  const greenNodes = nodes.filter((n) => n.lines.some((l) => l.toLowerCase().includes('green')));
  if (greenNodes.length < 2) return greenNodes;

  const central = greenNodes.find((n) => n.name.toLowerCase().includes('central'));
  const alandur = greenNodes.find((n) => n.name.toLowerCase().includes('alandur'));
  const stThomas = greenNodes.find((n) => n.name.toLowerCase().includes('thomas'));
  const middle = greenNodes.filter(
    (n) => n !== central && n !== alandur && n !== stThomas
  );

  const ordered: GraphQLMetroCorridorNode[] = [];
  if (central) ordered.push(central);
  ordered.push(...middle);
  if (alandur) ordered.push(alandur);
  if (stThomas) ordered.push(stThomas);
  return ordered;
}

export default function LeafletMap({
  from,
  to,
  fromLat,
  fromLon,
  toLat,
  toLon,
  fallbackCenterLat,
  fallbackCenterLon,
  polyline,
  tripLoading = false,
  activeBusRoute = null,
  transitSummary = null,
}: Props) {
  const { resolvedTheme } = useTheme();
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const roadLayerRef = useRef<L.LayerGroup | null>(null);
  const busLayerRef = useRef<L.LayerGroup | null>(null);
  const metroLayerRef = useRef<L.LayerGroup | null>(null);
  const coordsRef = useRef<{ posA: [number, number]; posB: [number, number] } | null>(null);
  const roadCoordsRef = useRef<{ coords: [number, number][]; dashed: boolean } | null>(null);
  const resolvedThemeRef = useRef<string | undefined>(resolvedTheme);
  resolvedThemeRef.current = resolvedTheme;
  const fallbackCenterRef = useRef<{ lat: number; lon: number } | undefined>(undefined);
  fallbackCenterRef.current =
    typeof fallbackCenterLat === 'number' &&
    typeof fallbackCenterLon === 'number' &&
    Number.isFinite(fallbackCenterLat) &&
    Number.isFinite(fallbackCenterLon)
      ? { lat: fallbackCenterLat, lon: fallbackCenterLon }
      : undefined;

  const [mapReadyTick, setMapReadyTick] = useState(0);

  // 1. Map-init useEffect: depends ONLY on origin/destination location props.
  // Never tears down L.map() when tripLoading or polyline updates.
  useEffect(() => {
    if (!containerRef.current) return;
    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
      roadLayerRef.current = null;
      busLayerRef.current = null;
      metroLayerRef.current = null;
      coordsRef.current = null;
      roadCoordsRef.current = null;
    }

    const controller = new AbortController();
    let cancelled = false;
    const alive = () => !cancelled && !controller.signal.aborted && containerRef.current !== null;

    async function initMap() {
      const parsedA = parseCoordPair(fromLat, fromLon);
      const parsedB = parseCoordPair(toLat, toLon);

      const posA: [number, number] =
        parsedA ?? (await geocodeViaBackend(from || 'India', controller.signal, fallbackCenterRef.current));
      if (!alive()) return;

      const toCenter =
        parsedA || posA[0] !== 20.5937 || posA[1] !== 78.9629
          ? { lat: posA[0], lon: posA[1] }
          : fallbackCenterRef.current;

      const posB: [number, number] =
        parsedB ?? (await geocodeViaBackend(to || 'India', controller.signal, toCenter));
      if (!alive()) return;

      const container = containerRef.current!;
      const map = L.map(container, { zoomControl: true }).setView(posA, 13);
      mapRef.current = map;
      coordsRef.current = { posA, posB };

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(map);

      metroLayerRef.current = L.layerGroup().addTo(map);
      busLayerRef.current = L.layerGroup().addTo(map);
      roadLayerRef.current = L.layerGroup().addTo(map);

      L.marker(posA, { icon: pinA }).addTo(map).bindPopup(createSafePopupElement(from || 'Pickup'));
      L.marker(posB, { icon: pinB }).addTo(map).bindPopup(createSafePopupElement(to || 'Dropoff'));

      map.fitBounds([posA, posB], { padding: [60, 60] });
      setMapReadyTick((t) => t + 1);
    }

    initMap();

    return () => {
      cancelled = true;
      controller.abort();
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        roadLayerRef.current = null;
        busLayerRef.current = null;
        metroLayerRef.current = null;
        coordsRef.current = null;
        roadCoordsRef.current = null;
      }
    };
  }, [from, to, fromLat, fromLon, toLat, toLon]);

  // 2. Road-route useEffect: paints GraphQL polyline or falls back to backend /route/ -> OSRM.
  useEffect(() => {
    const map = mapRef.current;
    const roadLayer = roadLayerRef.current;
    const coords = coordsRef.current;
    if (!map || !roadLayer || !coords) return;

    const colors = getLeafletModeColors(resolvedThemeRef.current === 'light' ? 'light' : 'dark');
    const controller = new AbortController();
    let cancelled = false;

    const paintRoad = (pts: [number, number][], dashed: boolean) => {
      roadLayer.clearLayers();
      roadCoordsRef.current = { coords: pts, dashed };
      L.polyline(pts, {
        color: colors.road,
        weight: dashed ? 4 : 5,
        opacity: 0.9,
        ...(dashed ? { dashArray: '8 6' } : {}),
      }).addTo(roadLayer);
      map.fitBounds(pts, { padding: dashed ? [60, 60] : [50, 50] });
    };

    if (polyline && polyline.length >= 2) {
      paintRoad(polyline, false);
      return () => {
        cancelled = true;
        controller.abort();
      };
    }

    if (tripLoading) {
      roadLayer.clearLayers();
      roadCoordsRef.current = null;
      return () => {
        cancelled = true;
        controller.abort();
      };
    }

    async function loadFallbackRoad() {
      const route = await fetchRoadRoute(coords!.posA, coords!.posB, from, to, controller.signal);
      if (cancelled || controller.signal.aborted || !mapRef.current || !roadLayerRef.current) return;

      if (route && route.coords.length >= 2) {
        paintRoad(route.coords, false);
      } else {
        paintRoad([coords!.posA, coords!.posB], true);
      }
    }

    loadFallbackRoad();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [mapReadyTick, polyline, tripLoading, from, to, fromLat, fromLon, toLat, toLon]);

  // 3. Transit-overlay & Theme useEffect: updates Metro, Bus, and Road colors on data or theme change.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const colors = getLeafletModeColors(resolvedTheme === 'light' ? 'light' : 'dark');

    // Repaint existing road line with theme-matched color
    if (roadLayerRef.current && roadCoordsRef.current) {
      const { coords, dashed } = roadCoordsRef.current;
      roadLayerRef.current.clearLayers();
      L.polyline(coords, {
        color: colors.road,
        weight: dashed ? 4 : 5,
        opacity: 0.9,
        ...(dashed ? { dashArray: '8 6' } : {}),
      }).addTo(roadLayerRef.current);
    }

    // Repaint Bus GTFS overlay in Amber-Orange (--mode-bus)
    if (busLayerRef.current) {
      busLayerRef.current.clearLayers();
      if (activeBusRoute && Array.isArray(activeBusRoute.stops) && activeBusRoute.stops.length >= 2) {
        const stopCoords: [number, number][] = activeBusRoute.stops.map((st) => [st.lat, st.lon]);
        L.polyline(stopCoords, {
          color: colors.bus,
          weight: 4,
          opacity: 0.92,
          dashArray: '6 4',
        }).addTo(busLayerRef.current);

        activeBusRoute.stops.forEach((st, idx) => {
          const isEndpoint = idx === 0 || idx === activeBusRoute.stops.length - 1;
          const marker = L.circleMarker([st.lat, st.lon], {
            radius: isEndpoint ? 7 : 4.5,
            color: colors.bus,
            fillColor: colors.bus,
            fillOpacity: isEndpoint ? 0.95 : 0.75,
            weight: isEndpoint ? 2.5 : 1.5,
          });
          const role =
            idx === 0 ? 'Board Bus: ' : idx === activeBusRoute.stops.length - 1 ? 'Alight Bus: ' : 'Bus Stop: ';
          marker.bindPopup(createSafePopupElement(`${role}${st.name} (+${st.offsetMin} min)`));
          marker.addTo(busLayerRef.current!);
        });
      }
    }

    // Repaint Metro CMRL overlay in Sky-Blue / Green Line
    if (metroLayerRef.current) {
      metroLayerRef.current.clearLayers();
      if (transitSummary && transitSummary.inChennaiCoverage) {
        const nodes = transitSummary.metroCorridorStations || [];
        const blueNodes = nodes.filter((n) => n.lines.some((l) => l.toLowerCase().includes('blue')));
        const greenNodes = orderGreenLineNodes(nodes);

        if (blueNodes.length >= 2) {
          L.polyline(
            blueNodes.map((n) => [n.lat, n.lon] as [number, number]),
            {
              color: colors.metroBlue,
              weight: 3.5,
              opacity: 0.7,
            }
          ).addTo(metroLayerRef.current);
        }

        if (greenNodes.length >= 2) {
          L.polyline(
            greenNodes.map((n) => [n.lat, n.lon] as [number, number]),
            {
              color: colors.metroGreen,
              weight: 3.5,
              opacity: 0.7,
            }
          ).addTo(metroLayerRef.current);
        }

        nodes.forEach((st) => {
          const isGreenOnly =
            st.lines.some((l) => l.toLowerCase().includes('green')) &&
            !st.lines.some((l) => l.toLowerCase().includes('blue'));
          const lineColor = isGreenOnly ? colors.metroGreen : colors.metroBlue;
          const marker = L.circleMarker([st.lat, st.lon], {
            radius: st.isInterchange ? 5.5 : 3.5,
            color: lineColor,
            fillColor: lineColor,
            fillOpacity: 0.75,
            weight: st.isInterchange ? 2 : 1,
          });
          marker.bindPopup(
            createSafePopupElement(`CMRL ${st.name} (${st.lines.join(' & ')} Line)`)
          );
          marker.addTo(metroLayerRef.current!);
        });

        const highlightStation = (
          station: GraphQLTransitSummary['nearestMetroOrigin'],
          prefix: string
        ) => {
          if (!station) return;
          const isGreenOnly =
            station.lines.some((l) => l.toLowerCase().includes('green')) &&
            !station.lines.some((l) => l.toLowerCase().includes('blue'));
          const color = isGreenOnly ? colors.metroGreen : colors.metroBlue;
          const marker = L.circleMarker([station.lat, station.lon], {
            radius: 8,
            color,
            fillColor: color,
            fillOpacity: 0.95,
            weight: 3,
          });
          marker.bindPopup(
            createSafePopupElement(
              `${prefix}: ${station.name} (${station.walkKm.toFixed(1)} km · ${station.walkMin} min walk)`
            )
          );
          marker.addTo(metroLayerRef.current!);
        };

        highlightStation(transitSummary.nearestMetroOrigin, 'Nearest Origin Metro');
        highlightStation(transitSummary.nearestMetroDest, 'Nearest Dest Metro');
      }
    }
  }, [mapReadyTick, activeBusRoute, transitSummary, resolvedTheme]);

  return <div ref={containerRef} style={{ height: '100%', width: '100%' }} />;
}
