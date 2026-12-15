'use client';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type {
  GraphQLMetroCorridorNode,
  GraphQLMetroStationSummary,
  GraphQLModeEtaComparison,
  GraphQLTransitSummary,
} from '@/lib/graphql/operations';
import { getCmrlLineStyle } from '@/lib/mode-colors';
import { Train } from 'lucide-react';
import React, { useMemo, useState } from 'react';

interface MetroRouteSvgProps {
  transitSummary: GraphQLTransitSummary;
  fromLabel?: string;
  toLabel?: string;
}

interface SchematicStation {
  key: string;
  stationIds: string[];
  name: string;
  shortName: string;
  lines: ('Blue' | 'Green')[];
  isInterchange: boolean;
  x: number;
  y: number;
  labelY: number;
  labelAnchor?: 'start' | 'middle' | 'end';
  lat: number;
  lon: number;
}

// Canonical 26 Blue Line stations (Wimco Nagar Depot -> Chennai Airport)
const BLUE_LINE_DEF: Array<{
  key: string;
  ids: string[];
  name: string;
  shortName: string;
  isInterchange?: boolean;
  lat: number;
  lon: number;
}> = [
  { key: 'wimco-depot', ids: ['CMRL_BLUE_00', 'WIMCO_DEPOT'], name: 'Wimco Nagar Depot', shortName: 'Wimco Depot', lat: 13.1846, lon: 80.3082 },
  { key: 'wimco-nagar', ids: ['CMRL_BLUE_01'], name: 'Wimco Nagar', shortName: 'Wimco Ngr', lat: 13.1795, lon: 80.3065 },
  { key: 'thiruvottriyur', ids: ['CMRL_BLUE_02'], name: 'Thiruvottriyur', shortName: 'Tiruvottiyur', lat: 13.1680, lon: 80.3025 },
  { key: 'theradi', ids: ['CMRL_BLUE_03'], name: 'Thiruvottriyur Theradi', shortName: 'Theradi', lat: 13.1586, lon: 80.2995 },
  { key: 'kaladipet', ids: ['CMRL_BLUE_04'], name: 'Kaladipet', shortName: 'Kaladipet', lat: 13.1496, lon: 80.2968 },
  { key: 'toll-gate', ids: ['CMRL_BLUE_05'], name: 'Toll Gate', shortName: 'Toll Gate', lat: 13.1415, lon: 80.2940 },
  { key: 'new-washermanpet', ids: ['CMRL_BLUE_06'], name: 'New Washermanpet', shortName: 'New Wash.', lat: 13.1333, lon: 80.2911 },
  { key: 'tondiarpet', ids: ['CMRL_BLUE_07'], name: 'Tondiarpet', shortName: 'Tondiarpet', lat: 13.1243, lon: 80.2882 },
  { key: 'theagaraya', ids: ['CMRL_BLUE_08'], name: 'Sir Theagaraya College', shortName: 'Theagaraya', lat: 13.1155, lon: 80.2845 },
  { key: 'washermanpet', ids: ['CMRL_BLUE_09'], name: 'Washermanpet', shortName: 'Washermnpt', lat: 13.1086, lon: 80.2804 },
  { key: 'mannadi', ids: ['CMRL_BLUE_10'], name: 'Mannadi', shortName: 'Mannadi', lat: 13.0956, lon: 80.2856 },
  { key: 'high-court', ids: ['CMRL_BLUE_11'], name: 'High Court', shortName: 'High Court', lat: 13.0875, lon: 80.2851 },
  { key: 'central-metro', ids: ['CMRL_INT_CENTRAL', 'CMRL_BLUE_12', 'CMRL_GREEN_01'], name: 'Central Metro', shortName: 'Central', isInterchange: true, lat: 13.0815, lon: 80.2728 },
  { key: 'govt-estate', ids: ['CMRL_BLUE_13'], name: 'Government Estate', shortName: 'Govt Est.', lat: 13.0695, lon: 80.2731 },
  { key: 'lic', ids: ['CMRL_BLUE_14'], name: 'LIC', shortName: 'LIC', lat: 13.0642, lon: 80.2660 },
  { key: 'thousand-lights', ids: ['CMRL_BLUE_15'], name: 'Thousand Lights', shortName: '1000 Lights', lat: 13.0583, lon: 80.2578 },
  { key: 'ag-dms', ids: ['CMRL_BLUE_16'], name: 'AG-DMS', shortName: 'AG-DMS', lat: 13.0445, lon: 80.2484 },
  { key: 'teynampet', ids: ['CMRL_BLUE_17'], name: 'Teynampet', shortName: 'Teynampet', lat: 13.0383, lon: 80.2464 },
  { key: 'nandanam', ids: ['CMRL_BLUE_18'], name: 'Nandanam', shortName: 'Nandanam', lat: 13.0315, lon: 80.2400 },
  { key: 'saidapet', ids: ['CMRL_BLUE_19'], name: 'Saidapet', shortName: 'Saidapet', lat: 13.0238, lon: 80.2282 },
  { key: 'little-mount', ids: ['CMRL_BLUE_20'], name: 'Little Mount', shortName: 'Little Mt', lat: 13.0148, lon: 80.2238 },
  { key: 'guindy', ids: ['CMRL_BLUE_21'], name: 'Guindy', shortName: 'Guindy', lat: 13.0089, lon: 80.2127 },
  { key: 'alandur', ids: ['CMRL_INT_ALANDUR', 'CMRL_BLUE_22', 'CMRL_GREEN_16'], name: 'Alandur', shortName: 'Alandur', isInterchange: true, lat: 13.0040, lon: 80.2012 },
  { key: 'ota-nanganallur', ids: ['CMRL_BLUE_23'], name: 'OTA-Nanganallur Road', shortName: 'Nanganallur', lat: 12.9999, lon: 80.1939 },
  { key: 'meenambakkam', ids: ['CMRL_BLUE_24'], name: 'Meenambakkam', shortName: 'Meenambkm', lat: 12.9877, lon: 80.1765 },
  { key: 'chennai-airport', ids: ['CMRL_BLUE_25'], name: 'Chennai Airport', shortName: 'Airport', lat: 12.9808, lon: 80.1636 },
];

// Canonical 17 Green Line stations (Central Metro -> St. Thomas Mount)
const GREEN_LINE_DEF: Array<{
  key: string;
  ids: string[];
  name: string;
  shortName: string;
  isInterchange?: boolean;
  lat: number;
  lon: number;
}> = [
  { key: 'central-metro', ids: ['CMRL_INT_CENTRAL', 'CMRL_BLUE_12', 'CMRL_GREEN_01'], name: 'Central Metro', shortName: 'Central', isInterchange: true, lat: 13.0815, lon: 80.2728 },
  { key: 'egmore', ids: ['CMRL_GREEN_02'], name: 'Egmore', shortName: 'Egmore', lat: 13.0793, lon: 80.2610 },
  { key: 'nehru-park', ids: ['CMRL_GREEN_03'], name: 'Nehru Park', shortName: 'Nehru Park', lat: 13.0785, lon: 80.2494 },
  { key: 'kilpauk', ids: ['CMRL_GREEN_04'], name: 'Kilpauk Medical College', shortName: 'Kilpauk', lat: 13.0778, lon: 80.2414 },
  { key: 'pachaiyappas', ids: ['CMRL_GREEN_05'], name: "Pachaiyappa's College", shortName: "Pachaiyappa's", lat: 13.0757, lon: 80.2323 },
  { key: 'shenoy-nagar', ids: ['CMRL_GREEN_06'], name: 'Shenoy Nagar', shortName: 'Shenoy Ngr', lat: 13.0788, lon: 80.2255 },
  { key: 'anna-nagar-east', ids: ['CMRL_GREEN_07'], name: 'Anna Nagar East', shortName: 'Anna Ngr E', lat: 13.0847, lon: 80.2187 },
  { key: 'anna-nagar-tower', ids: ['CMRL_GREEN_08'], name: 'Anna Nagar Tower', shortName: 'Tower', lat: 13.0851, lon: 80.2089 },
  { key: 'thirumangalam', ids: ['CMRL_GREEN_09'], name: 'Thirumangalam', shortName: 'Thirumanglm', lat: 13.0853, lon: 80.1999 },
  { key: 'koyambedu', ids: ['CMRL_GREEN_10'], name: 'Koyambedu', shortName: 'Koyambedu', lat: 13.0734, lon: 80.1948 },
  { key: 'cmbt', ids: ['CMRL_GREEN_11'], name: 'CMBT', shortName: 'CMBT', lat: 13.0686, lon: 80.2039 },
  { key: 'arumbakkam', ids: ['CMRL_GREEN_12'], name: 'Arumbakkam', shortName: 'Arumbakkam', lat: 13.0622, lon: 80.2116 },
  { key: 'vadapalani', ids: ['CMRL_GREEN_13'], name: 'Vadapalani', shortName: 'Vadapalani', lat: 13.0508, lon: 80.2121 },
  { key: 'ashok-nagar', ids: ['CMRL_GREEN_14'], name: 'Ashok Nagar', shortName: 'Ashok Ngr', lat: 13.0355, lon: 80.2114 },
  { key: 'ekkattuthangal', ids: ['CMRL_GREEN_15'], name: 'Ekkattuthangal', shortName: 'Ekkattuthgl', lat: 13.0170, lon: 80.2054 },
  { key: 'alandur', ids: ['CMRL_INT_ALANDUR', 'CMRL_BLUE_22', 'CMRL_GREEN_16'], name: 'Alandur', shortName: 'Alandur', isInterchange: true, lat: 13.0040, lon: 80.2012 },
  { key: 'st-thomas-mount', ids: ['CMRL_GREEN_17'], name: 'St. Thomas Mount', shortName: 'St. Thomas Mt', lat: 12.9949, lon: 80.1984 },
];

const SVG_WIDTH = 1480;
const SVG_HEIGHT = 360;
const BLUE_Y = 112;
const GREEN_Y = 266;

function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/puratchi thalaiv[ai]r?\s+dr\.?\s*m\.?g\.?\s*ramachandran\s*/gi, '')
    .replace(/puratchi thalaivi\s+dr\.?\s*j\.?\s*jayalalithaa\s*/gi, '')
    .replace(/arignar anna\s*/gi, '')
    .replace(/metro/gi, '')
    .replace(/[^a-z0-9]/g, '');
}

function buildSchematicLayout(): {
  stations: SchematicStation[];
  blueKeys: string[];
  greenKeys: string[];
  byKey: Record<string, SchematicStation>;
} {
  const startX = 64;
  const stepX = 54;

  const byKey: Record<string, SchematicStation> = {};
  const blueKeys: string[] = [];

  BLUE_LINE_DEF.forEach((st, idx) => {
    const x = startX + idx * stepX;
    const isInterchange = Boolean(st.isInterchange);
    const labelY = isInterchange ? BLUE_Y - 24 : idx % 2 === 0 ? BLUE_Y - 20 : BLUE_Y + 26;
    const node: SchematicStation = {
      key: st.key,
      stationIds: st.ids,
      name: st.name,
      shortName: st.shortName,
      lines: isInterchange ? ['Blue', 'Green'] : ['Blue'],
      isInterchange,
      x,
      y: BLUE_Y,
      labelY,
      labelAnchor: idx === 0 ? 'start' : idx === BLUE_LINE_DEF.length - 1 ? 'end' : 'middle',
      lat: st.lat,
      lon: st.lon,
    };
    byKey[st.key] = node;
    blueKeys.push(st.key);
  });

  // Green Line: starts at Central Metro (index 12 on Blue), branches down to GREEN_Y,
  // runs across 14 intermediate stations to Alandur (index 22 on Blue), then continues right-down to St. Thomas Mount.
  const centralX = byKey['central-metro'].x;
  const alandurX = byKey['alandur'].x;
  const greenOnlyDefs = GREEN_LINE_DEF.slice(1, -2); // 14 stations between Central Metro & Alandur
  const greenStartX = centralX + 26;
  const greenEndX = alandurX - 26;
  const greenSpan = greenEndX - greenStartX;
  const greenKeys: string[] = ['central-metro'];

  greenOnlyDefs.forEach((st, idx) => {
    const ratio = greenOnlyDefs.length > 1 ? idx / (greenOnlyDefs.length - 1) : 0.5;
    // Slight smooth step-out from Central and back into Alandur
    const x = Math.round(greenStartX + ratio * greenSpan);
    const labelY = idx % 2 === 0 ? GREEN_Y - 20 : GREEN_Y + 26;
    const node: SchematicStation = {
      key: st.key,
      stationIds: st.ids,
      name: st.name,
      shortName: st.shortName,
      lines: ['Green'],
      isInterchange: false,
      x,
      y: GREEN_Y,
      labelY,
      labelAnchor: 'middle',
      lat: st.lat,
      lon: st.lon,
    };
    byKey[st.key] = node;
    greenKeys.push(st.key);
  });

  greenKeys.push('alandur');

  const mountDef = GREEN_LINE_DEF[GREEN_LINE_DEF.length - 1];
  const mountNode: SchematicStation = {
    key: mountDef.key,
    stationIds: mountDef.ids,
    name: mountDef.name,
    shortName: mountDef.shortName,
    lines: ['Green'],
    isInterchange: false,
    x: alandurX + 68,
    y: GREEN_Y,
    labelY: GREEN_Y + 26,
    labelAnchor: 'middle',
    lat: mountDef.lat,
    lon: mountDef.lon,
  };
  byKey[mountDef.key] = mountNode;
  greenKeys.push(mountDef.key);

  const stations = [
    ...blueKeys.map((k) => byKey[k]),
    ...greenKeys.filter((k) => k !== 'central-metro' && k !== 'alandur').map((k) => byKey[k]),
  ];

  return { stations, blueKeys, greenKeys, byKey };
}

function matchSchematicKey(
  target: GraphQLMetroStationSummary | GraphQLMetroCorridorNode | null | undefined,
  stations: SchematicStation[]
): string | null {
  if (!target) return null;
  const byId = stations.find((s) => s.stationIds.includes(target.stationId));
  if (byId) return byId.key;
  const norm = normalizeName(target.name);
  if (!norm) return null;
  const exactMatch = stations.find((s) => normalizeName(s.name) === norm);
  if (exactMatch) return exactMatch.key;
  const partialMatch = stations.find(
    (s) => normalizeName(s.name).includes(norm) || norm.includes(normalizeName(s.name))
  );
  return partialMatch?.key ?? null;
}

function buildGraphEdges(blueKeys: string[], greenKeys: string[]): Record<string, string[]> {
  const adj: Record<string, string[]> = {};
  const addEdge = (a: string, b: string) => {
    if (!adj[a]) adj[a] = [];
    if (!adj[b]) adj[b] = [];
    if (!adj[a].includes(b)) adj[a].push(b);
    if (!adj[b].includes(a)) adj[b].push(a);
  };
  for (let i = 0; i < blueKeys.length - 1; i++) {
    addEdge(blueKeys[i], blueKeys[i + 1]);
  }
  for (let i = 0; i < greenKeys.length - 1; i++) {
    addEdge(greenKeys[i], greenKeys[i + 1]);
  }
  return adj;
}

function findShortestStationPath(
  originKey: string | null,
  destKey: string | null,
  adj: Record<string, string[]>
): string[] {
  if (!originKey || !destKey) return [];
  if (originKey === destKey) return [originKey];
  const queue: string[][] = [[originKey]];
  const visited = new Set<string>([originKey]);
  while (queue.length > 0) {
    const path = queue.shift()!;
    const curr = path[path.length - 1];
    for (const next of adj[curr] || []) {
      if (next === destKey) return [...path, next];
      if (!visited.has(next)) {
        visited.add(next);
        queue.push([...path, next]);
      }
    }
  }
  return [];
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function MetroRouteSvg({ transitSummary, fromLabel, toLabel }: MetroRouteSvgProps) {
  const layout = useMemo(() => buildSchematicLayout(), []);
  const adjacency = useMemo(() => buildGraphEdges(layout.blueKeys, layout.greenKeys), [layout]);

  const originKey = useMemo(
    () => matchSchematicKey(transitSummary.nearestMetroOrigin, layout.stations),
    [transitSummary.nearestMetroOrigin, layout.stations]
  );
  const destKey = useMemo(
    () => matchSchematicKey(transitSummary.nearestMetroDest, layout.stations),
    [transitSummary.nearestMetroDest, layout.stations]
  );

  const activePathKeys = useMemo(
    () => findShortestStationPath(originKey, destKey, adjacency),
    [originKey, destKey, adjacency]
  );

  const activePathSet = useMemo(() => new Set(activePathKeys), [activePathKeys]);

  const [inspectedKey, setInspectedKey] = useState<string | null>(null);
  const effectiveInspectedKey = inspectedKey ?? originKey ?? destKey ?? 'central-metro';
  const inspectedStation = layout.byKey[effectiveInspectedKey] ?? layout.byKey['central-metro'];

  const metroOnly: GraphQLModeEtaComparison = transitSummary.metroOnly;
  const busPlusMetro: GraphQLModeEtaComparison = transitSummary.busPlusMetro;
  const metroAvailable = Boolean(metroOnly?.available);

  // Determine interchange station along active path (if switching Blue <-> Green)
  const interchangeActiveKey = useMemo(() => {
    if (activePathKeys.length < 3) return null;
    for (let i = 1; i < activePathKeys.length - 1; i++) {
      const prev = layout.byKey[activePathKeys[i - 1]];
      const curr = layout.byKey[activePathKeys[i]];
      const next = layout.byKey[activePathKeys[i + 1]];
      if (!prev || !curr || !next || !curr.isInterchange) continue;
      const prevLine = prev.lines[0];
      const nextLine = next.lines[0];
      if (prevLine !== nextLine) return curr.key;
    }
    return null;
  }, [activePathKeys, layout.byKey]);

  // Build SVG path strings for Blue Line & Green Line
  const bluePathD = useMemo(() => {
    return layout.blueKeys
      .map((k, idx) => `${idx === 0 ? 'M' : 'L'} ${layout.byKey[k].x} ${layout.byKey[k].y}`)
      .join(' ');
  }, [layout]);

  const greenPathD = useMemo(() => {
    const pts = layout.greenKeys.map((k) => layout.byKey[k]);
    if (pts.length < 3) return '';
    const cmds: string[] = [`M ${pts[0].x} ${pts[0].y}`];
    // Smooth curve from Central Metro down to Green corridor
    cmds.push(`C ${pts[0].x} ${pts[0].y + 88}, ${pts[1].x - 24} ${pts[1].y}, ${pts[1].x} ${pts[1].y}`);
    for (let i = 2; i < pts.length - 2; i++) {
      cmds.push(`L ${pts[i].x} ${pts[i].y}`);
    }
    // Smooth curve from last green-only station up to Alandur
    const lastBeforeAlandur = pts[pts.length - 3];
    const alandur = pts[pts.length - 2];
    const mount = pts[pts.length - 1];
    cmds.push(
      `C ${lastBeforeAlandur.x + 22} ${lastBeforeAlandur.y}, ${alandur.x - 16} ${alandur.y + 88}, ${alandur.x} ${alandur.y}`
    );
    // Curve from Alandur down-right to St. Thomas Mount
    cmds.push(`C ${alandur.x + 20} ${alandur.y + 88}, ${mount.x - 22} ${mount.y}, ${mount.x} ${mount.y}`);
    return cmds.join(' ');
  }, [layout]);

  // Build active corridor segment polyline points
  const activeCorridorSegments = useMemo(() => {
    const segs: Array<{ x1: number; y1: number; x2: number; y2: number; line: 'Blue' | 'Green' }> = [];
    for (let i = 0; i < activePathKeys.length - 1; i++) {
      const a = layout.byKey[activePathKeys[i]];
      const b = layout.byKey[activePathKeys[i + 1]];
      if (!a || !b) continue;
      const line: 'Blue' | 'Green' =
        a.lines.includes('Green') && b.lines.includes('Green') && !(a.isInterchange && b.lines.includes('Blue') && !b.isInterchange)
          ? 'Green'
          : 'Blue';
      segs.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, line });
    }
    return segs;
  }, [activePathKeys, layout.byKey]);

  const feederAnnotation = useMemo(() => {
    if (metroAvailable) return null;
    if (busPlusMetro?.available && busPlusMetro.transferStation) {
      return `Feeder Bus to ${busPlusMetro.transferStation}`;
    }
    return metroOnly?.unavailableReason || 'Outside 2.5 km Metro walk radius';
  }, [metroAvailable, busPlusMetro, metroOnly]);

  const inspectedDistanceLabel = useMemo(() => {
    if (!inspectedStation) return '';
    const orig = transitSummary.nearestMetroOrigin;
    const dest = transitSummary.nearestMetroDest;
    if (orig && matchSchematicKey(orig, [inspectedStation])) {
      return `${orig.walkKm.toFixed(1)} km from ${fromLabel || 'pickup'} (${orig.walkMin} min walk)`;
    }
    if (dest && matchSchematicKey(dest, [inspectedStation])) {
      return `${dest.walkKm.toFixed(1)} km from ${toLabel || 'dropoff'} (${dest.walkMin} min walk)`;
    }
    if (orig) {
      const km = haversineKm(orig.lat, orig.lon, inspectedStation.lat, inspectedStation.lon);
      return `${km.toFixed(1)} km along corridor from ${orig.name}`;
    }
    return 'Chennai Metro CMRL Station';
  }, [inspectedStation, transitSummary.nearestMetroOrigin, transitSummary.nearestMetroDest, fromLabel, toLabel]);

  const inspectedLineStyle = getCmrlLineStyle(inspectedStation.lines);

  return (
    <Card className="w-full min-w-0 border-border bg-card">
      <CardHeader className="pb-2 flex flex-row flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Train className="h-5 w-5 text-mode-metro shrink-0" />
          <CardTitle className="text-base font-semibold">
            Chennai Metro Overhead Route Map (CMRL)
          </CardTitle>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border border-metro-blue/40 bg-metro-blue/10 text-metro-blue font-medium">
            <span className="h-2.5 w-2.5 rounded-full bg-metro-blue" />
            Blue Line (26)
          </span>
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border border-metro-green/40 bg-metro-green/10 text-metro-green font-medium">
            <span className="h-2.5 w-2.5 rounded-full bg-metro-green" />
            Green Line (17)
          </span>
          {!metroAvailable && (
            <Badge variant="outline" className="text-xs border-mode-bus/50 text-mode-bus bg-mode-bus/10">
              {feederAnnotation}
            </Badge>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-3 pt-1">
        <div className="w-full min-w-0 overflow-x-auto rounded-lg border border-border bg-background/60 p-2">
          <svg
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            className="w-full min-w-[1040px] h-auto select-none"
            role="img"
            aria-label="Chennai Metro Blue Line and Green Line overhead route diagram"
          >
            {/* Subtle background grid / track bands */}
            <rect
              x={0}
              y={0}
              width={SVG_WIDTH}
              height={SVG_HEIGHT}
              rx={10}
              fill="hsl(var(--card))"
            />

            {/* Corridor labels */}
            <text
              x={24}
              y={34}
              fontSize={12}
              fontWeight={700}
              fill="hsl(var(--metro-blue-line))"
            >
              BLUE LINE · Wimco Nagar Depot ↔ Chennai Airport (26 stations)
            </text>
            <text
              x={24}
              y={SVG_HEIGHT - 16}
              fontSize={12}
              fontWeight={700}
              fill="hsl(var(--metro-green-line))"
            >
              GREEN LINE · Central Metro ↔ St. Thomas Mount (17 stations) · Interchanges: Central Metro & Alandur
            </text>

            {/* Base Blue Line track */}
            <path
              d={bluePathD}
              fill="none"
              stroke="hsl(var(--metro-blue-line))"
              strokeWidth={5}
              strokeOpacity={activePathKeys.length > 0 ? 0.35 : 0.85}
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Base Green Line track */}
            <path
              d={greenPathD}
              fill="none"
              stroke="hsl(var(--metro-green-line))"
              strokeWidth={5}
              strokeOpacity={activePathKeys.length > 0 ? 0.35 : 0.85}
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Active corridor path highlight */}
            {activeCorridorSegments.map((seg, i) => {
              const strokeColor =
                seg.line === 'Green'
                  ? 'hsl(var(--metro-green-line))'
                  : 'hsl(var(--metro-blue-line))';
              return (
                <g key={`seg-${i}`} opacity={metroAvailable ? 1 : 0.45}>
                  <line
                    x1={seg.x1}
                    y1={seg.y1}
                    x2={seg.x2}
                    y2={seg.y2}
                    stroke={strokeColor}
                    strokeWidth={10}
                    strokeOpacity={0.22}
                    strokeLinecap="round"
                  />
                  <line
                    x1={seg.x1}
                    y1={seg.y1}
                    x2={seg.x2}
                    y2={seg.y2}
                    stroke={strokeColor}
                    strokeWidth={5}
                    strokeDasharray={metroAvailable ? undefined : '7 5'}
                    strokeLinecap="round"
                  />
                </g>
              );
            })}

            {/* Feeder bus gap annotation inside SVG when metro-only is unavailable */}
            {!metroAvailable && feederAnnotation && originKey && layout.byKey[originKey] && (
              <g>
                <rect
                  x={Math.max(16, Math.min(SVG_WIDTH - 320, layout.byKey[originKey].x - 110))}
                  y={layout.byKey[originKey].y + 42}
                  width={260}
                  height={24}
                  rx={6}
                  fill="hsl(var(--mode-bus) / 0.14)"
                  stroke="hsl(var(--mode-bus))"
                  strokeWidth={1.2}
                />
                <text
                  x={Math.max(16, Math.min(SVG_WIDTH - 320, layout.byKey[originKey].x - 110)) + 130}
                  y={layout.byKey[originKey].y + 58}
                  textAnchor="middle"
                  fontSize={12}
                  fontWeight={600}
                  fill="hsl(var(--mode-bus))"
                >
                  {feederAnnotation.length > 34
                    ? `${feederAnnotation.slice(0, 32)}…`
                    : feederAnnotation}
                </text>
              </g>
            )}

            {/* Station nodes */}
            {layout.stations.map((st) => {
              const isOrigin = st.key === originKey;
              const isDest = st.key === destKey;
              const isInspected = st.key === effectiveInspectedKey;
              const isOnPath = activePathSet.has(st.key);
              const isSwitchPoint = st.key === interchangeActiveKey;

              const primaryStroke = st.lines.includes('Green') && !st.lines.includes('Blue')
                ? 'hsl(var(--metro-green-line))'
                : 'hsl(var(--metro-blue-line))';

              const nodeRadius = st.isInterchange ? 7.5 : isOrigin || isDest ? 7 : 5;

              return (
                <g
                  key={st.key}
                  className="cursor-pointer focus:outline-none"
                  tabIndex={0}
                  role="button"
                  aria-label={`${st.name} (${st.lines.join(' & ')} Line)${isOrigin ? ' - Nearest Origin Metro' : ''}${isDest ? ' - Nearest Destination Metro' : ''}`}
                  onMouseEnter={() => setInspectedKey(st.key)}
                  onFocus={() => setInspectedKey(st.key)}
                  onClick={() => setInspectedKey(st.key)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setInspectedKey(st.key);
                    }
                  }}
                >
                  {/* Invisible hit target for easy touch/hover */}
                  <circle cx={st.x} cy={st.y} r={16} fill="transparent" />

                  {/* Active inspection halo */}
                  {isInspected && (
                    <circle
                      cx={st.x}
                      cy={st.y}
                      r={13}
                      fill="none"
                      stroke="hsl(var(--foreground))"
                      strokeWidth={1.5}
                      strokeDasharray="3 2"
                    />
                  )}

                  {/* Origin / Destination highlight ring */}
                  {(isOrigin || isDest) && (
                    <circle
                      cx={st.x}
                      cy={st.y}
                      r={11.5}
                      fill="none"
                      stroke={isOrigin ? 'hsl(var(--mode-metro))' : 'hsl(var(--mode-combo))'}
                      strokeWidth={2.5}
                      strokeOpacity={metroAvailable ? 1 : 0.55}
                    />
                  )}

                  {/* Double-ring interchange marker for Central Metro & Alandur */}
                  {st.isInterchange && (
                    <circle
                      cx={st.x}
                      cy={st.y}
                      r={10.5}
                      fill="hsl(var(--card))"
                      stroke="hsl(var(--metro-green-line))"
                      strokeWidth={2.2}
                    />
                  )}

                  {/* Core station dot */}
                  <circle
                    cx={st.x}
                    cy={st.y}
                    r={nodeRadius}
                    fill={isOnPath ? primaryStroke : 'hsl(var(--card))'}
                    stroke={primaryStroke}
                    strokeWidth={2.5}
                  />

                  {/* Station label (minimum 12px) */}
                  <text
                    x={st.x}
                    y={st.labelY}
                    textAnchor={st.labelAnchor || 'middle'}
                    fontSize={12}
                    fontWeight={isOrigin || isDest || st.isInterchange || isInspected ? 700 : 500}
                    fill={
                      isOrigin || isDest || isInspected
                        ? 'hsl(var(--foreground))'
                        : 'hsl(var(--muted-foreground))'
                    }
                  >
                    {st.shortName}
                  </text>

                  {/* Origin walk callout */}
                  {isOrigin && transitSummary.nearestMetroOrigin && (
                    <g>
                      <rect
                        x={st.x - 56}
                        y={st.y - 54}
                        width={112}
                        height={20}
                        rx={5}
                        fill="hsl(var(--mode-metro))"
                      />
                      <text
                        x={st.x}
                        y={st.y - 40}
                        textAnchor="middle"
                        fontSize={12}
                        fontWeight={700}
                        fill="hsl(var(--mode-metro-foreground))"
                      >
                        {`Start · ${transitSummary.nearestMetroOrigin.walkKm.toFixed(1)}km/${transitSummary.nearestMetroOrigin.walkMin}m`}
                      </text>
                    </g>
                  )}

                  {/* Destination walk callout */}
                  {isDest && transitSummary.nearestMetroDest && !isOrigin && (
                    <g>
                      <rect
                        x={st.x - 56}
                        y={st.y + 34}
                        width={112}
                        height={20}
                        rx={5}
                        fill="hsl(var(--mode-combo))"
                      />
                      <text
                        x={st.x}
                        y={st.y + 48}
                        textAnchor="middle"
                        fontSize={12}
                        fontWeight={700}
                        fill="hsl(var(--mode-combo-foreground))"
                      >
                        {`End · ${transitSummary.nearestMetroDest.walkKm.toFixed(1)}km/${transitSummary.nearestMetroDest.walkMin}m`}
                      </text>
                    </g>
                  )}

                  {/* Interchange transfer indicator */}
                  {isSwitchPoint && (
                    <text
                      x={st.x}
                      y={st.y - 40}
                      textAnchor="middle"
                      fontSize={12}
                      fontWeight={700}
                      fill="hsl(var(--metro-green-line))"
                    >
                      ⇄ Switch Line
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>

        {/* Accessible station inspection status bar (>= 12px, tabular-nums) */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-secondary/40 px-3 py-2 text-xs tabular-nums"
          aria-live="polite"
        >
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="font-semibold text-foreground">{inspectedStation.name}</span>
            <Badge
              variant="outline"
              className={`text-xs ${inspectedLineStyle.textClass} ${inspectedLineStyle.borderClass} ${inspectedLineStyle.bgSoftClass}`}
            >
              {inspectedLineStyle.label}
            </Badge>
            {inspectedStation.isInterchange && (
              <Badge variant="secondary" className="text-xs">
                Interchange
              </Badge>
            )}
          </div>
          <span className="text-muted-foreground">{inspectedDistanceLabel}</span>
        </div>
      </CardContent>
    </Card>
  );
}
