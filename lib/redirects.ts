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
