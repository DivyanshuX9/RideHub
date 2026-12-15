import type {
  GraphQLMetroCorridorNode,
  GraphQLMetroStationSummary,
  GraphQLModeEtaComparison,
  GraphQLTransitSummary,
  GraphQLUpcomingBusSummary,
} from '@/lib/graphql/operations';

export interface RedirectInput {
  service: string;
  type?: string;
  from: string;
  to: string;
  fromLat?: number | null;
  fromLon?: number | null;
  toLat?: number | null;
  toLon?: number | null;
}

export interface ProviderRedirect {
  url: string;
  label: string;
}

export interface FallbackRideOption {
  id: string;
  service: string;
  type: string;
  estimated_time: number;
  estimated_price: number;
  distance: number;
  eco_friendly: boolean;
  is_public: boolean;
  operator: string;
  is_estimate: boolean;
  fare_note: string;
  redirect_url: string;
  redirect_label: string;
}

export function isSafeRedirectUrl(url: string): boolean {
  if (!url || typeof url !== 'string') return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function getRedirectLabel(service: string): string {
  const s = (service || '').trim().toLowerCase();
  if (s === 'uber') return 'Book on Uber';
  if (s === 'ola') return 'Book on Ola';
  if (s === 'rapido') return 'Book on Rapido';
  if (s === 'namma yatri' || s === 'nammayatri') return 'Book on Namma Yatri';
  if (s === 'metro' || s === 'bus') return 'View Transit Route';
  return 'Open Provider';
}

export function buildChaloRedirectUrl(): ProviderRedirect {
  return {
    url: 'https://chalo.com/',
    label: 'Open in Chalo',
  };
}

function hasValidCoord(lat?: number | null, lon?: number | null): boolean {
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

export function buildProviderRedirectUrl(input: RedirectInput): ProviderRedirect {
  const s = (input.service || '').trim().toLowerCase();
  const fromText = (input.from || '').trim();
  const toText = (input.to || '').trim();
  const hasFromCoords = hasValidCoord(input.fromLat, input.fromLon);
  const hasToCoords = hasValidCoord(input.toLat, input.toLon);
  const label = getRedirectLabel(input.service);

  if (s === 'uber') {
    const params = new URLSearchParams({ action: 'setPickup' });
    if (hasFromCoords) {
      params.set('pickup[latitude]', String(input.fromLat));
      params.set('pickup[longitude]', String(input.fromLon));
    }
    if (fromText) {
      params.set('pickup[formatted_address]', fromText);
    }
    if (hasToCoords) {
      params.set('dropoff[latitude]', String(input.toLat));
      params.set('dropoff[longitude]', String(input.toLon));
    }
    if (toText) {
      params.set('dropoff[formatted_address]', toText);
    }
    return { url: `https://m.uber.com/ul/?${params.toString()}`, label };
  }

  if (s === 'ola') {
    const params = new URLSearchParams();
    if (hasFromCoords) {
      params.set('lat', String(input.fromLat));
      params.set('lng', String(input.fromLon));
    }
    if (fromText) {
      params.set('pickup_name', fromText);
    }
    if (hasToCoords) {
      params.set('drop_lat', String(input.toLat));
      params.set('drop_lng', String(input.toLon));
    }
    if (toText) {
      params.set('drop_name', toText);
    }
    params.set('utm_source', 'ridehub');
    return { url: `https://book.olacabs.com/?${params.toString()}`, label };
  }

  if (s === 'rapido') {
    return { url: 'https://www.rapido.bike/', label };
  }

  if (s === 'namma yatri' || s === 'nammayatri') {
    return { url: 'https://nammayatri.in/', label };
  }

  if (s === 'metro' || s === 'bus') {
    const params = new URLSearchParams({
      api: '1',
      travelmode: 'transit',
    });
    const origin = hasFromCoords ? `${input.fromLat},${input.fromLon}` : fromText;
    const destination = hasToCoords ? `${input.toLat},${input.toLon}` : toText;
    if (origin) params.set('origin', origin);
    if (destination) params.set('destination', destination);
    return { url: `https://www.google.com/maps/dir/?${params.toString()}`, label };
  }

  const params = new URLSearchParams({ api: '1', travelmode: 'driving' });
  const origin = hasFromCoords ? `${input.fromLat},${input.fromLon}` : fromText;
  const destination = hasToCoords ? `${input.toLat},${input.toLon}` : toText;
  if (origin) params.set('origin', origin);
  if (destination) params.set('destination', destination);
  return { url: `https://www.google.com/maps/dir/?${params.toString()}`, label };
}

export function openSafeRedirect(url: string): boolean {
  if (!isSafeRedirectUrl(url)) return false;
  if (typeof window !== 'undefined') {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
  return true;
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function getIstTimeMultiplier(referenceDate?: Date): { multiplier: number; label: string } {
  const now = referenceDate ?? new Date();
  const utcMinutes = now.getUTCHours() * 60 + now.getUTCMinutes();
  const istMinutes = (utcMinutes + 330) % 1440;
  const isPeak =
    (istMinutes >= 8 * 60 + 30 && istMinutes <= 11 * 60) ||
    (istMinutes >= 17 * 60 + 30 && istMinutes <= 21 * 60);
  if (isPeak) {
    return { multiplier: 1.15, label: 'Peak-hour adjustment included' };
  }
  const isNight = istMinutes >= 23 * 60 || istMinutes < 5 * 60;
  if (isNight) {
    return { multiplier: 1.25, label: 'Night charge included' };
  }
  return { multiplier: 1.0, label: 'Standard fare estimate' };
}

function computeMetroSlabFare(distanceKm: number): number {
  if (distanceKm <= 2) return 10;
  if (distanceKm <= 5) return 20;
  if (distanceKm <= 12) return 30;
  if (distanceKm <= 21) return 40;
  if (distanceKm <= 32) return 50;
  return 60;
}

function computeBusSlabFare(distanceKm: number): number {
  if (distanceKm <= 4) return 10;
  if (distanceKm <= 10) return 15;
  if (distanceKm <= 18) return 20;
  if (distanceKm <= 28) return 25;
  return 30;
}

export function computeFallbackRideOptions(params: {
  from: string;
  to: string;
  distanceKm?: number;
  fromLat?: number | null;
  fromLon?: number | null;
  toLat?: number | null;
  toLon?: number | null;
  isInterstate?: boolean;
  referenceDate?: Date;
}): FallbackRideOption[] {
  let distance: number | null =
    params.distanceKm !== undefined &&
    params.distanceKm !== null &&
    Number.isFinite(params.distanceKm) &&
    params.distanceKm >= 0
      ? params.distanceKm
      : null;

  if (distance === null) {
    if (hasValidCoord(params.fromLat, params.fromLon) && hasValidCoord(params.toLat, params.toLon)) {
      distance = parseFloat(
        (haversineKm(params.fromLat!, params.fromLon!, params.toLat!, params.toLon!) * 1.25).toFixed(1)
      );
    } else {
      distance = 10.0;
    }
  }

  const timeFactor = getIstTimeMultiplier(params.referenceDate);

  const catalog = [
    { id: '1', service: 'Rapido', type: 'Bike', operator: 'Rapido Bike', base: 15, perKm: 6.5, perMin: 1.0, minFare: 25, speedKmh: 36, eco: true, isPublic: false, multiplier: timeFactor.multiplier },
    { id: '2', service: 'Ola', type: 'Auto', operator: 'Ola Auto', base: 30, perKm: 12.0, perMin: 1.2, minFare: 35, speedKmh: 28, eco: false, isPublic: false, multiplier: timeFactor.multiplier },
    { id: '3', service: 'Namma Yatri', type: 'Auto', operator: 'ONDC Zero-Commission', base: 30, perKm: 12.0, perMin: 1.2, minFare: 35, speedKmh: 28, eco: false, isPublic: false, multiplier: timeFactor.multiplier * 0.95 },
    { id: '4', service: 'Ola', type: 'Mini', operator: 'Ola Mini', base: 40, perKm: 13.5, perMin: 1.5, minFare: 55, speedKmh: 30, eco: false, isPublic: false, multiplier: timeFactor.multiplier },
    { id: '5', service: 'Uber', type: 'UberX', operator: 'Uber Go / UberX', base: 45, perKm: 14.0, perMin: 1.6, minFare: 60, speedKmh: 30, eco: false, isPublic: false, multiplier: timeFactor.multiplier },
    { id: '6', service: 'Ola', type: 'Prime Sedan', operator: 'Ola Prime Sedan', base: 55, perKm: 16.5, perMin: 1.8, minFare: 75, speedKmh: 30, eco: false, isPublic: false, multiplier: timeFactor.multiplier },
    { id: '7', service: 'Uber', type: 'UberXL', operator: 'UberXL / SUV', base: 80, perKm: 21.0, perMin: 2.2, minFare: 110, speedKmh: 28, eco: false, isPublic: false, multiplier: timeFactor.multiplier },
    { id: '8', service: 'Metro', type: 'Public', operator: 'City Metro', base: 0, perKm: 0, perMin: 0, minFare: 10, speedKmh: 40, eco: true, isPublic: true, multiplier: 1.0 },
    { id: '9', service: 'Bus', type: 'Public', operator: 'City Bus', base: 0, perKm: 0, perMin: 0, minFare: 10, speedKmh: 22, eco: true, isPublic: true, multiplier: 1.0 },
  ];

  const filteredCatalog = params.isInterstate
    ? catalog.filter((item) => !item.isPublic)
    : catalog;

  return filteredCatalog.map((item) => {
    const travelMin = Math.max(4, Math.round((distance / item.speedKmh) * 60));
    const etaMin = item.isPublic ? travelMin + (item.service === 'Metro' ? 6 : 10) : travelMin;

    let price: number;
    let fareNote: string;
    if (item.service === 'Metro') {
      price = computeMetroSlabFare(distance);
      fareNote = 'Offline Estimate · Metro slab fare · ~6 min headway';
    } else if (item.service === 'Bus') {
      price = computeBusSlabFare(distance);
      fareNote = 'Offline Estimate · City bus slab fare · ~10 min headway';
    } else {
      const rawFare = (item.base + item.perKm * distance + item.perMin * travelMin) * item.multiplier;
      price = Math.round(Math.max(item.minFare, rawFare));
      fareNote =
        item.service === 'Namma Yatri'
          ? `Offline Estimate · Zero-commission estimate · ${timeFactor.label}`
          : `Offline Estimate · ${timeFactor.label}`;
    }

    const redirect = buildProviderRedirectUrl({
      service: item.service,
      type: item.type,
      from: params.from,
      to: params.to,
      fromLat: params.fromLat,
      fromLon: params.fromLon,
      toLat: params.toLat,
      toLon: params.toLon,
    });

    return {
      id: item.id,
      service: item.service,
      type: item.type,
      estimated_time: etaMin,
      estimated_price: price,
      distance: parseFloat(distance.toFixed(1)),
      eco_friendly: item.eco,
      is_public: item.isPublic,
      operator: item.operator,
      is_estimate: true,
      fare_note: fareNote,
      redirect_url: redirect.url,
      redirect_label: redirect.label,
    };
  });
}

export const CMRL_CORRIDOR_STATIONS: ReadonlyArray<GraphQLMetroCorridorNode> = [
  // Blue Line (Corridor 1, 26 stations)
  { stationId: 'CMRL_BLUE_00', name: 'Wimco Nagar Depot', lines: ['Blue'], lat: 13.18428, lon: 80.30911, isInterchange: false },
  { stationId: 'CMRL_BLUE_01', name: 'Wimco Nagar', lines: ['Blue'], lat: 13.1795, lon: 80.3065, isInterchange: false },
  { stationId: 'CMRL_BLUE_02', name: 'Thiruvottriyur', lines: ['Blue'], lat: 13.1680, lon: 80.3025, isInterchange: false },
  { stationId: 'CMRL_BLUE_03', name: 'Thiruvottriyur Theradi', lines: ['Blue'], lat: 13.1586, lon: 80.2995, isInterchange: false },
  { stationId: 'CMRL_BLUE_04', name: 'Kaladipet', lines: ['Blue'], lat: 13.1496, lon: 80.2968, isInterchange: false },
  { stationId: 'CMRL_BLUE_05', name: 'Toll Gate', lines: ['Blue'], lat: 13.1415, lon: 80.2940, isInterchange: false },
  { stationId: 'CMRL_BLUE_06', name: 'New Washermanpet', lines: ['Blue'], lat: 13.1333, lon: 80.2911, isInterchange: false },
  { stationId: 'CMRL_BLUE_07', name: 'Tondiarpet', lines: ['Blue'], lat: 13.1243, lon: 80.2882, isInterchange: false },
  { stationId: 'CMRL_BLUE_08', name: 'Sir Theagaraya College', lines: ['Blue'], lat: 13.1155, lon: 80.2845, isInterchange: false },
  { stationId: 'CMRL_BLUE_09', name: 'Washermanpet', lines: ['Blue'], lat: 13.1086, lon: 80.2804, isInterchange: false },
  { stationId: 'CMRL_BLUE_10', name: 'Mannadi', lines: ['Blue'], lat: 13.0956, lon: 80.2856, isInterchange: false },
  { stationId: 'CMRL_BLUE_11', name: 'High Court', lines: ['Blue'], lat: 13.0875, lon: 80.2851, isInterchange: false },
  { stationId: 'CMRL_INT_CENTRAL', name: 'Central Metro', lines: ['Blue', 'Green'], lat: 13.0815, lon: 80.2728, isInterchange: true },
  { stationId: 'CMRL_BLUE_13', name: 'Government Estate', lines: ['Blue'], lat: 13.0695, lon: 80.2731, isInterchange: false },
  { stationId: 'CMRL_BLUE_14', name: 'LIC', lines: ['Blue'], lat: 13.0642, lon: 80.2660, isInterchange: false },
  { stationId: 'CMRL_BLUE_15', name: 'Thousand Lights', lines: ['Blue'], lat: 13.0583, lon: 80.2578, isInterchange: false },
  { stationId: 'CMRL_BLUE_16', name: 'AG-DMS', lines: ['Blue'], lat: 13.0445, lon: 80.2484, isInterchange: false },
  { stationId: 'CMRL_BLUE_17', name: 'Teynampet', lines: ['Blue'], lat: 13.0383, lon: 80.2464, isInterchange: false },
  { stationId: 'CMRL_BLUE_18', name: 'Nandanam', lines: ['Blue'], lat: 13.0315, lon: 80.2400, isInterchange: false },
  { stationId: 'CMRL_BLUE_19', name: 'Saidapet', lines: ['Blue'], lat: 13.0238, lon: 80.2282, isInterchange: false },
  { stationId: 'CMRL_BLUE_20', name: 'Little Mount', lines: ['Blue'], lat: 13.0148, lon: 80.2238, isInterchange: false },
  { stationId: 'CMRL_BLUE_21', name: 'Guindy', lines: ['Blue'], lat: 13.0089, lon: 80.2127, isInterchange: false },
  { stationId: 'CMRL_INT_ALANDUR', name: 'Alandur', lines: ['Blue', 'Green'], lat: 13.0040, lon: 80.2012, isInterchange: true },
  { stationId: 'CMRL_BLUE_23', name: 'OTA-Nanganallur Road', lines: ['Blue'], lat: 12.9999, lon: 80.1939, isInterchange: false },
  { stationId: 'CMRL_BLUE_24', name: 'Meenambakkam', lines: ['Blue'], lat: 12.9877, lon: 80.1765, isInterchange: false },
  { stationId: 'CMRL_BLUE_25', name: 'Chennai Airport', lines: ['Blue'], lat: 12.9808, lon: 80.1636, isInterchange: false },
  // Green Line (Corridor 2, excluding shared Central Metro & Alandur interchanges)
  { stationId: 'CMRL_GREEN_02', name: 'Egmore', lines: ['Green'], lat: 13.0793, lon: 80.2610, isInterchange: false },
  { stationId: 'CMRL_GREEN_03', name: 'Nehru Park', lines: ['Green'], lat: 13.0785, lon: 80.2494, isInterchange: false },
  { stationId: 'CMRL_GREEN_04', name: 'Kilpauk Medical College', lines: ['Green'], lat: 13.0778, lon: 80.2414, isInterchange: false },
  { stationId: 'CMRL_GREEN_05', name: "Pachaiyappa's College", lines: ['Green'], lat: 13.0757, lon: 80.2323, isInterchange: false },
  { stationId: 'CMRL_GREEN_06', name: 'Shenoy Nagar', lines: ['Green'], lat: 13.0788, lon: 80.2255, isInterchange: false },
  { stationId: 'CMRL_GREEN_07', name: 'Anna Nagar East', lines: ['Green'], lat: 13.0847, lon: 80.2187, isInterchange: false },
  { stationId: 'CMRL_GREEN_08', name: 'Anna Nagar Tower', lines: ['Green'], lat: 13.0851, lon: 80.2089, isInterchange: false },
  { stationId: 'CMRL_GREEN_09', name: 'Thirumangalam', lines: ['Green'], lat: 13.0853, lon: 80.1999, isInterchange: false },
  { stationId: 'CMRL_GREEN_10', name: 'Koyambedu', lines: ['Green'], lat: 13.0734, lon: 80.1948, isInterchange: false },
  { stationId: 'CMRL_GREEN_11', name: 'CMBT', lines: ['Green'], lat: 13.0686, lon: 80.2039, isInterchange: false },
  { stationId: 'CMRL_GREEN_12', name: 'Arumbakkam', lines: ['Green'], lat: 13.0622, lon: 80.2116, isInterchange: false },
  { stationId: 'CMRL_GREEN_13', name: 'Vadapalani', lines: ['Green'], lat: 13.0508, lon: 80.2121, isInterchange: false },
  { stationId: 'CMRL_GREEN_14', name: 'Ashok Nagar', lines: ['Green'], lat: 13.0355, lon: 80.2114, isInterchange: false },
  { stationId: 'CMRL_GREEN_15', name: 'Ekkattuthangal', lines: ['Green'], lat: 13.0170, lon: 80.2054, isInterchange: false },
  { stationId: 'CMRL_GREEN_17', name: 'St. Thomas Mount', lines: ['Green'], lat: 12.9949, lon: 80.1984, isInterchange: false },
];

function isInChennaiCoverage(lat: number, lon: number): boolean {
  return lat >= 12.55 && lat <= 13.50 && lon >= 79.75 && lon <= 80.50;
}

function getIstMinutes(referenceDate?: Date): number {
  const now = referenceDate ?? new Date();
  const utcMinutes = now.getUTCHours() * 60 + now.getUTCMinutes();
  return (utcMinutes + 330) % 1440;
}

function formatIstClock(totalMinutes: number): string {
  const wrapped = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h24 = Math.floor(wrapped / 60);
  const mins = wrapped % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 || 12;
  return `${String(h12).padStart(2, '0')}:${String(mins).padStart(2, '0')} ${period}`;
}

function calcWalkMinutes(walkKm: number): number {
  if (walkKm < 0.05) return 0;
  return Math.max(1, Math.round(walkKm * 12));
}

function findNearestCmrlStation(
  lat: number,
  lon: number,
  istMinutes: number
): GraphQLMetroStationSummary {
  let best = CMRL_CORRIDOR_STATIONS[0];
  let bestDist = Infinity;

  for (const station of CMRL_CORRIDOR_STATIONS) {
    const dist = haversineKm(lat, lon, station.lat, station.lon);
    if (dist < bestDist) {
      bestDist = dist;
      best = station;
    }
  }

  const walkKm = Math.round(bestDist * 100) / 100;
  const isPeak =
    (istMinutes >= 8 * 60 + 30 && istMinutes <= 11 * 60) ||
    (istMinutes >= 17 * 60 + 30 && istMinutes <= 21 * 60);
  const headwayMin = isPeak ? 6 : 8;
  const inService = istMinutes >= 5 * 60 && istMinutes <= 23 * 60;
  const waitMin = inService
    ? Math.max(1, headwayMin - (istMinutes % headwayMin))
    : istMinutes > 1380
      ? (1440 - istMinutes) + 300
      : Math.max(1, 300 - istMinutes);
  const nextDeparture = inService ? formatIstClock(istMinutes + waitMin) : '05:00 AM';

  return {
    stationId: best.stationId,
    name: best.name,
    lines: [...best.lines],
    lat: best.lat,
    lon: best.lon,
    walkKm,
    walkMin: calcWalkMinutes(walkKm),
    nextDeparture,
    waitMin,
    headwayMin,
    isInterchange: best.isInterchange,
  };
}

function computeMetroPathStats(
  origin: GraphQLMetroStationSummary,
  dest: GraphQLMetroStationSummary
): { railKm: number; rideMin: number; transferMin: number; transferStation: string | null; lineLabel: string } {
  const sharedLine = origin.lines.find((line) => dest.lines.includes(line));
  if (sharedLine) {
    const railKm = Math.max(1.2, haversineKm(origin.lat, origin.lon, dest.lat, dest.lon) * 1.15);
    const rideMin = Math.max(3, Math.round((railKm / 34) * 60));
    return {
      railKm,
      rideMin,
      transferMin: 0,
      transferStation: null,
      lineLabel: `${sharedLine} Line`,
    };
  }

  const central = CMRL_CORRIDOR_STATIONS.find((s) => s.stationId === 'CMRL_INT_CENTRAL')!;
  const alandur = CMRL_CORRIDOR_STATIONS.find((s) => s.stationId === 'CMRL_INT_ALANDUR')!;
  const viaCentralKm =
    haversineKm(origin.lat, origin.lon, central.lat, central.lon) +
    haversineKm(central.lat, central.lon, dest.lat, dest.lon);
  const viaAlandurKm =
    haversineKm(origin.lat, origin.lon, alandur.lat, alandur.lon) +
    haversineKm(alandur.lat, alandur.lon, dest.lat, dest.lon);

  const interchange = viaCentralKm <= viaAlandurKm ? central : alandur;
  const railKm = Math.max(1.5, Math.min(viaCentralKm, viaAlandurKm) * 1.15);
  const rideMin = Math.max(4, Math.round((railKm / 34) * 60));

  return {
    railKm,
    rideMin,
    transferMin: 5,
    transferStation: interchange.name,
    lineLabel: `${origin.lines[0]} → ${dest.lines[0]}`,
  };
}

function makeUnavailableComparison(
  mode: string,
  label: string,
  reason: string
): GraphQLModeEtaComparison {
  return {
    mode,
    label,
    available: false,
    totalEtaMin: null,
    walkMin: 0,
    waitMin: 0,
    rideMin: 0,
    transferMin: 0,
    fare: null,
    summary: '',
    feederBusRoute: null,
    transferStation: null,
    unavailableReason: reason,
  };
}

export function computeFallbackTransitSummary(params: {
  from: string;
  to: string;
  fromLat?: number | null;
  fromLon?: number | null;
  toLat?: number | null;
  toLon?: number | null;
  distanceKm?: number;
  isInterstate?: boolean;
  referenceDate?: Date;
}): GraphQLTransitSummary {
  if (params.isInterstate) {
    const reason = 'Public transit comparison is unavailable for inter-state routes';
    return {
      inChennaiCoverage: false,
      nearestMetroOrigin: null,
      nearestMetroDest: null,
      metroCorridorStations: [],
      upcomingBus: null,
      busOnly: makeUnavailableComparison('bus_only', 'Bus Only', reason),
      metroOnly: makeUnavailableComparison('metro_only', 'Metro Only', reason),
      busPlusMetro: makeUnavailableComparison('bus_plus_metro', 'Bus + Metro', reason),
      fastestPublicMode: null,
    };
  }

  const hasCoords =
    hasValidCoord(params.fromLat, params.fromLon) &&
    hasValidCoord(params.toLat, params.toLon);

  const inChennai =
    hasCoords &&
    isInChennaiCoverage(params.fromLat!, params.fromLon!) &&
    isInChennaiCoverage(params.toLat!, params.toLon!);

  if (!inChennai) {
    const options = computeFallbackRideOptions(params);
    const busOpt = options.find((o) => o.service.toLowerCase() === 'bus');
    const metroOpt = options.find((o) => o.service.toLowerCase() === 'metro');
    const citySummary = 'City-level estimate (station-level GTFS schedules available in Chennai)';

    const busOnly: GraphQLModeEtaComparison = busOpt
      ? {
          mode: 'bus_only',
          label: 'Bus Only',
          available: true,
          totalEtaMin: busOpt.estimated_time,
          walkMin: 4,
          waitMin: 10,
          rideMin: Math.max(1, busOpt.estimated_time - 14),
          transferMin: 0,
          fare: busOpt.estimated_price,
          summary: citySummary,
          feederBusRoute: null,
          transferStation: null,
          unavailableReason: null,
        }
      : makeUnavailableComparison('bus_only', 'Bus Only', 'Bus estimate unavailable');

    const metroOnly: GraphQLModeEtaComparison = metroOpt
      ? {
          mode: 'metro_only',
          label: 'Metro Only',
          available: true,
          totalEtaMin: metroOpt.estimated_time,
          walkMin: 5,
          waitMin: 6,
          rideMin: Math.max(1, metroOpt.estimated_time - 11),
          transferMin: 0,
          fare: metroOpt.estimated_price,
          summary: citySummary,
          feederBusRoute: null,
          transferStation: null,
          unavailableReason: null,
        }
      : makeUnavailableComparison('metro_only', 'Metro Only', 'Metro estimate unavailable');

    const busPlusMetro = makeUnavailableComparison(
      'bus_plus_metro',
      'Bus + Metro',
      'Combined Bus + Metro routing requires Chennai GTFS station & stop data'
    );

    let fastestPublicMode: string | null = null;
    if (metroOnly.available && busOnly.available) {
      fastestPublicMode =
        (metroOnly.totalEtaMin ?? Infinity) <= (busOnly.totalEtaMin ?? Infinity)
          ? 'metro_only'
          : 'bus_only';
    } else if (metroOnly.available) {
      fastestPublicMode = 'metro_only';
    } else if (busOnly.available) {
      fastestPublicMode = 'bus_only';
    }

    return {
      inChennaiCoverage: false,
      nearestMetroOrigin: null,
      nearestMetroDest: null,
      metroCorridorStations: [],
      upcomingBus: null,
      busOnly,
      metroOnly,
      busPlusMetro,
      fastestPublicMode,
    };
  }

  const istMinutes = getIstMinutes(params.referenceDate);
  const nearestOrigin = findNearestCmrlStation(params.fromLat!, params.fromLon!, istMinutes);
  const nearestDest = findNearestCmrlStation(params.toLat!, params.toLon!, istMinutes);
  const corridorStations = CMRL_CORRIDOR_STATIONS.map((s) => ({ ...s, lines: [...s.lines] }));

  const roadKm =
    params.distanceKm !== undefined &&
    params.distanceKm !== null &&
    Number.isFinite(params.distanceKm) &&
    params.distanceKm >= 0
      ? params.distanceKm
      : Math.max(1.0, haversineKm(params.fromLat!, params.fromLon!, params.toLat!, params.toLon!) * 1.25);

  const busRideMin = Math.max(5, Math.round((roadKm / 20) * 60));
  const busFare = computeBusSlabFare(roadKm);
  const busWaitMin = 6;
  const busWalkFromMin = 4;
  const busWalkToMin = 4;
  const upcomingBus: GraphQLUpcomingBusSummary = {
    routeNumber: 'MTC',
    routeName: `${params.from || 'Pickup'} - ${params.to || 'Dropoff'}`,
    fromStop: `${params.from || 'Pickup'} Stop`,
    toStop: `${params.to || 'Dropoff'} Stop`,
    walkFromKm: 0.3,
    walkFromMin: busWalkFromMin,
    nextDeparture: formatIstClock(istMinutes + busWaitMin),
    waitMin: busWaitMin,
    headwayMin: 12,
    rideMin: busRideMin,
    fare: busFare,
    stopCount: Math.max(3, Math.round(roadKm * 1.4)),
  };

  const busOnly: GraphQLModeEtaComparison = {
    mode: 'bus_only',
    label: 'Bus Only',
    available: true,
    totalEtaMin: busWalkFromMin + busWalkToMin + busWaitMin + busRideMin,
    walkMin: busWalkFromMin + busWalkToMin,
    waitMin: busWaitMin,
    rideMin: busRideMin,
    transferMin: 0,
    fare: busFare,
    summary: `MTC Bus (${upcomingBus.fromStop} → ${upcomingBus.toStop})`,
    feederBusRoute: null,
    transferStation: null,
    unavailableReason: null,
  };

  const metroPath = computeMetroPathStats(nearestOrigin, nearestDest);
  let metroOnly: GraphQLModeEtaComparison;
  if (nearestOrigin.stationId === nearestDest.stationId) {
    metroOnly = makeUnavailableComparison(
      'metro_only',
      'Metro Only',
      `Origin and destination map to the same nearest metro station (${nearestOrigin.name})`
    );
  } else if (nearestOrigin.walkKm > 2.5) {
    metroOnly = makeUnavailableComparison(
      'metro_only',
      'Metro Only',
      `Nearest metro (${nearestOrigin.name}, ${nearestOrigin.walkKm.toFixed(1)} km away) exceeds 2.5 km walk radius`
    );
  } else if (nearestDest.walkKm > 2.5) {
    metroOnly = makeUnavailableComparison(
      'metro_only',
      'Metro Only',
      `Nearest metro (${nearestDest.name}, ${nearestDest.walkKm.toFixed(1)} km away) exceeds 2.5 km walk radius`
    );
  } else {
    const walkMin = nearestOrigin.walkMin + nearestDest.walkMin;
    const waitMin = nearestOrigin.waitMin ?? (istMinutes >= 5 * 60 && istMinutes <= 23 * 60 ? 4 : (istMinutes > 1380 ? (1440 - istMinutes) + 300 : 300 - istMinutes));
    const totalEtaMin = walkMin + waitMin + metroPath.rideMin + metroPath.transferMin;
    const transferNote = metroPath.transferStation ? ` via ${metroPath.transferStation}` : '';
    metroOnly = {
      mode: 'metro_only',
      label: 'Metro Only',
      available: true,
      totalEtaMin,
      walkMin,
      waitMin,
      rideMin: metroPath.rideMin,
      transferMin: metroPath.transferMin,
      fare: computeMetroSlabFare(metroPath.railKm),
      summary: `CMRL ${metroPath.lineLabel} (${nearestOrigin.name} → ${nearestDest.name}${transferNote})`,
      feederBusRoute: null,
      transferStation: metroPath.transferStation,
      unavailableReason: null,
    };
  }

  let busPlusMetro: GraphQLModeEtaComparison;
  if (nearestOrigin.stationId === nearestDest.stationId) {
    busPlusMetro = makeUnavailableComparison(
      'bus_plus_metro',
      'Bus + Metro',
      `Origin and destination share the same nearest metro station (${nearestOrigin.name})`
    );
  } else if (nearestDest.walkKm <= 2.5 && (nearestOrigin.walkKm > 2.5 || nearestOrigin.walkKm >= nearestDest.walkKm)) {
    const feederKm = Math.max(0.8, nearestOrigin.walkKm * 1.2);
    const feederRideMin = Math.max(4, Math.round((feederKm / 20) * 60));
    const walkMin = 3 + nearestDest.walkMin;
    const inMetroService = istMinutes >= 5 * 60 && istMinutes <= 23 * 60;
    const waitMin = inMetroService ? 6 : Math.max(6, nearestOrigin.waitMin ?? 6);
    const transferMin = 5 + metroPath.transferMin;
    const rideMin = feederRideMin + metroPath.rideMin;
    const fare = computeBusSlabFare(feederKm) + computeMetroSlabFare(metroPath.railKm);
    busPlusMetro = {
      mode: 'bus_plus_metro',
      label: 'Bus + Metro',
      available: true,
      totalEtaMin: walkMin + waitMin + rideMin + transferMin,
      walkMin,
      waitMin,
      rideMin,
      transferMin,
      fare,
      summary: `MTC Feeder to ${nearestOrigin.name} Metro (${feederRideMin} min) → CMRL ${metroPath.lineLabel} to ${nearestDest.name} (${metroPath.rideMin} min)`,
      feederBusRoute: 'MTC Feeder',
      transferStation: nearestOrigin.name,
      unavailableReason: null,
    };
  } else if (nearestOrigin.walkKm <= 2.5) {
    const feederKm = Math.max(0.8, nearestDest.walkKm * 1.2);
    const feederRideMin = Math.max(4, Math.round((feederKm / 20) * 60));
    const walkMin = nearestOrigin.walkMin + 3;
    const waitMin = nearestOrigin.waitMin ?? 4;
    const transferMin = 5 + metroPath.transferMin;
    const rideMin = metroPath.rideMin + feederRideMin;
    const fare = computeMetroSlabFare(metroPath.railKm) + computeBusSlabFare(feederKm);
    busPlusMetro = {
      mode: 'bus_plus_metro',
      label: 'Bus + Metro',
      available: true,
      totalEtaMin: walkMin + waitMin + rideMin + transferMin,
      walkMin,
      waitMin,
      rideMin,
      transferMin,
      fare,
      summary: `CMRL ${metroPath.lineLabel} to ${nearestDest.name} (${metroPath.rideMin} min) → MTC Feeder to ${params.to || 'Destination'} (${feederRideMin} min)`,
      feederBusRoute: 'MTC Feeder',
      transferStation: nearestDest.name,
      unavailableReason: null,
    };
  } else {
    busPlusMetro = makeUnavailableComparison(
      'bus_plus_metro',
      'Bus + Metro',
      'Both pickup and dropoff exceed 2.5 km walk radius from nearest CMRL Metro stations'
    );
  }

  const availableModes = [metroOnly, busPlusMetro, busOnly].filter(
    (m) => m.available && m.totalEtaMin !== null
  );
  availableModes.sort((a, b) => (a.totalEtaMin ?? Infinity) - (b.totalEtaMin ?? Infinity));
  const fastestPublicMode = availableModes[0]?.mode ?? null;

  return {
    inChennaiCoverage: true,
    nearestMetroOrigin: nearestOrigin,
    nearestMetroDest: nearestDest,
    metroCorridorStations: corridorStations,
    upcomingBus,
    busOnly,
    metroOnly,
    busPlusMetro,
    fastestPublicMode,
  };
}
