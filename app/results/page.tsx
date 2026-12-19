'use client';

import { useAuth } from '@/components/auth/auth-context';
import { RecentRides } from '@/components/home/recent-rides';
import { SearchBar } from '@/components/home/search-bar';
import { useProfile } from '@/components/profile/profile-context';
import { FilterBar } from '@/components/results/filter-bar';
import { MapView } from '@/components/results/map-view';
import { MetroRouteSvg } from '@/components/results/metro-route-svg';
import { RideOption, ResultsList } from '@/components/results/results-list';
import { TransitComparisonCard } from '@/components/results/transit-comparison-card';
import { Skeleton } from '@/components/ui/skeleton';
import API from '@/lib/api';
import {
  GraphQLTransitSummary,
  TRIP_SEARCH_QUERY,
  TripSearchData,
  TripSearchVariables,
} from '@/lib/graphql/operations';
import { computeFallbackTransitSummary } from '@/lib/redirects';
import { FilterType, parseFilterParam } from '@/lib/ride-filters';
import { matchSavedLocations, resolveSearchCenter } from '@/lib/saved-location-search';
import { useQuery } from '@apollo/client/react';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';

function parseFiniteCoord(raw: string, min: number, max: number): number | null {
  if (!raw) return null;
  const num = parseFloat(raw);
  if (!Number.isFinite(num) || num < min || num > max) return null;
  return num;
}

export default function ResultsPage() {
  return (
    <Suspense fallback={<ResultsPageLoader />}>
      <ResultsPageContent />
    </Suspense>
  );
}

function ResultsPageLoader() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 w-full max-w-6xl px-4">
        {[...Array(6)].map((_, i) => (
          <Skeleton key={i} className="h-40 w-full mb-4" />
        ))}
      </div>
    </div>
  );
}

function ResultsPageContent() {
  const searchParams = useSearchParams();
  const from = (searchParams.get('from') || '').trim();
  const to = (searchParams.get('to') || '').trim();
  const fromLat = searchParams.get('fromLat') || '';
  const fromLon = searchParams.get('fromLon') || '';
  const toLat = searchParams.get('toLat') || '';
  const toLon = searchParams.get('toLon') || '';
  const filterParam = searchParams.get('filter');
  const promoCode = searchParams.get('promo') || '';

  const { hydrated } = useAuth();
  const { savedLocations, loading: profileLoading, profileReady } = useProfile();
  const [browserCoords, setBrowserCoords] = useState<{ lat: number; lon: number } | undefined>(undefined);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => setBrowserCoords({ lat: coords.latitude, lon: coords.longitude }),
      () => {},
      { enableHighAccuracy: false, timeout: 4000, maximumAge: 300000 }
    );
  }, []);

  const fallbackCenter = useMemo(
    () => resolveSearchCenter(browserCoords, savedLocations),
    [browserCoords, savedLocations]
  );
  const fallbackCenterRef = useRef(fallbackCenter);
  fallbackCenterRef.current = fallbackCenter;

  const [activeFilter, setActiveFilter] = useState<FilterType>(() => parseFilterParam(filterParam));
  const [showMap, setShowMap] = useState(true);
  const [busRouteSelection, setBusRouteSelection] = useState<{ key: string; index: number | null }>({
    key: '',
    index: null,
  });
  const [rideType, setRideType] = useState('now');
  const [date, setDate] = useState<Date | undefined>(new Date());
  const [time, setTime] = useState('');

  useEffect(() => {
    setActiveFilter(parseFilterParam(filterParam));
  }, [filterParam]);

  const hasSearched = Boolean(from && to);

  const parsedFromLat = parseFiniteCoord(fromLat, -90, 90);
  const parsedFromLon = parseFiniteCoord(fromLon, -180, 180);
  const parsedToLat = parseFiniteCoord(toLat, -90, 90);
  const parsedToLon = parseFiniteCoord(toLon, -180, 180);
  const hasUrlCoords =
    parsedFromLat !== null &&
    parsedFromLon !== null &&
    parsedToLat !== null &&
    parsedToLon !== null;

  const searchKey = `${from}||${to}||${fromLat}||${fromLon}||${toLat}||${toLon}`;

  const [resolvedState, setResolvedState] = useState<{
    key: string;
    fromLat: number | null;
    fromLon: number | null;
    toLat: number | null;
    toLon: number | null;
    ready: boolean;
  }>({
    key: searchKey,
    fromLat: parsedFromLat,
    fromLon: parsedFromLon,
    toLat: parsedToLat,
    toLon: parsedToLon,
    ready: hasUrlCoords,
  });

  // Geocode missing coordinates via saved locations first, then backend /geocode/search with 50 km center
  useEffect(() => {
    if (!hasSearched) return;

    if (hasUrlCoords) {
      setResolvedState({
        key: searchKey,
        fromLat: parsedFromLat,
        fromLon: parsedFromLon,
        toLat: parsedToLat,
        toLon: parsedToLon,
        ready: true,
      });
      return;
    }

    if (!hydrated || !profileReady || profileLoading) return;
    if (resolvedState.key === searchKey && resolvedState.ready) return;

    const controller = new AbortController();
    let cancelled = false;

    async function geocodeOne(
      query: string,
      center?: { lat: number; lon: number }
    ): Promise<[number | null, number | null]> {
      const savedMatch = matchSavedLocations(savedLocations, query)[0];
      if (savedMatch && Number.isFinite(savedMatch.lat) && Number.isFinite(savedMatch.lon)) {
        return [savedMatch.lat, savedMatch.lon];
      }

      try {
        const params = new URLSearchParams({ q: query, limit: '1' });
        if (center && Number.isFinite(center.lat) && Number.isFinite(center.lon)) {
          params.set('lat', String(center.lat));
          params.set('lon', String(center.lon));
        }
        const res = await fetch(`${API}/geocode/search?${params.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) return [null, null];
        const d = await res.json();
        if (Array.isArray(d) && d[0]) {
          const lat = parseFiniteCoord(String(d[0].lat), -90, 90);
          const lon = parseFiniteCoord(String(d[0].lon), -180, 180);
          return [lat, lon];
        }
      } catch {
        // aborted or backend offline
      }
      return [null, null];
    }

    async function geocodeMissing() {
      const baseCenter = fallbackCenterRef.current;
      let fLat = parsedFromLat;
      let fLon = parsedFromLon;
      let tLat = parsedToLat;
      let tLon = parsedToLon;

      if (fLat === null || fLon === null) {
        [fLat, fLon] = await geocodeOne(from, baseCenter);
      }

      const toCenter =
        fLat !== null && fLon !== null ? { lat: fLat, lon: fLon } : baseCenter;

      if (tLat === null || tLon === null) {
        [tLat, tLon] = await geocodeOne(to, toCenter);
      }

      if (!cancelled && !controller.signal.aborted) {
        setResolvedState({
          key: searchKey,
          fromLat: fLat,
          fromLon: fLon,
          toLat: tLat,
          toLon: tLon,
          ready: true,
        });
      }
    }

    geocodeMissing();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [
    hasSearched,
    hasUrlCoords,
    hydrated,
    profileReady,
    profileLoading,
    savedLocations,
    searchKey,
    resolvedState.key,
    resolvedState.ready,
    from,
    to,
    parsedFromLat,
    parsedFromLon,
    parsedToLat,
    parsedToLon,
  ]);

  // Synchronously derive coordsReady & effectiveCoords so TRIP_SEARCH_QUERY never uses stale coords
  const coordsReady = hasUrlCoords || (resolvedState.key === searchKey && resolvedState.ready);
  const effectiveFromLat = hasUrlCoords ? parsedFromLat : resolvedState.key === searchKey ? resolvedState.fromLat : null;
  const effectiveFromLon = hasUrlCoords ? parsedFromLon : resolvedState.key === searchKey ? resolvedState.fromLon : null;
  const effectiveToLat = hasUrlCoords ? parsedToLat : resolvedState.key === searchKey ? resolvedState.toLat : null;
  const effectiveToLon = hasUrlCoords ? parsedToLon : resolvedState.key === searchKey ? resolvedState.toLon : null;

  const {
    data: tripData,
    loading: tripLoading,
    error: tripError,
  } = useQuery<TripSearchData, TripSearchVariables>(TRIP_SEARCH_QUERY, {
    variables: {
      input: {
        fromLocation: from,
        toLocation: to,
        fromLat: effectiveFromLat,
        fromLon: effectiveFromLon,
        toLat: effectiveToLat,
        toLon: effectiveToLon,
      },
      includePolyline: showMap,
    },
    skip: !hasSearched || !coordsReady,
    fetchPolicy: 'cache-first',
    errorPolicy: 'all',
  });

  const rides: RideOption[] = useMemo(() => {
    const items = tripData?.tripSearch?.rides;
    if (!items || !Array.isArray(items)) return [];
    return items.map((r) => ({
      id: r.id,
      service: r.service,
      type: r.type,
      estimated_time: r.estimatedTime,
      estimated_price: r.estimatedPrice,
      distance: r.distance,
      eco_friendly: r.ecoFriendly,
      is_public: r.isPublic,
      operator: r.operator,
      is_estimate: r.isEstimate,
      fare_note: r.fareNote,
      redirect_url: r.redirectUrl,
      redirect_label: r.redirectLabel,
    }));
  }, [tripData]);

  const routeInfo = tripData?.tripSearch?.route;
  const busRoutes = useMemo(() => tripData?.tripSearch?.busRoutes ?? [], [tripData]);
  const selectedBusRouteIdx = busRouteSelection.key === searchKey ? busRouteSelection.index : null;
  const effectiveBusRouteIdx =
    selectedBusRouteIdx !== null
      ? selectedBusRouteIdx
      : activeFilter === 'public' && busRoutes.length > 0
      ? 0
      : null;
  const activeBusRoute =
    effectiveBusRouteIdx !== null && busRoutes[effectiveBusRouteIdx]
      ? busRoutes[effectiveBusRouteIdx]
      : null;
  const distanceKm = routeInfo?.distanceKm;
  const durationMin = routeInfo?.durationMin;
  const isInterstate = Boolean(routeInfo?.isInterstate);
  const polyline = routeInfo?.polyline;
  const provider = routeInfo?.provider ?? undefined;
  const isSearching = hasSearched && (!coordsReady || tripLoading);

  const transitSummary: GraphQLTransitSummary | null = useMemo(() => {
    if (!hasSearched || !coordsReady) return null;
    if (tripData?.tripSearch?.transitSummary) {
      return tripData.tripSearch.transitSummary;
    }
    if (Boolean(tripError) || !tripLoading) {
      return computeFallbackTransitSummary({
        from,
        to,
        fromLat: effectiveFromLat,
        fromLon: effectiveFromLon,
        toLat: effectiveToLat,
        toLon: effectiveToLon,
        distanceKm,
        isInterstate,
      });
    }
    return null;
  }, [
    hasSearched,
    coordsReady,
    tripData,
    tripError,
    tripLoading,
    from,
    to,
    effectiveFromLat,
    effectiveFromLon,
    effectiveToLat,
    effectiveToLon,
    distanceKm,
    isInterstate,
  ]);

  return (
    <div className="min-h-screen pt-20">
      <div className="max-w-7xl mx-auto px-4 md:px-6 lg:px-8 py-6">
        <div className="mb-6">
          <h1 className="text-2xl font-bold">Ride Options</h1>
          {promoCode && (
            <p className="text-xs text-primary mt-1">
              Promo code <span className="font-semibold">{promoCode}</span> ready to apply on provider checkout.
            </p>
          )}
        </div>

        <div className="mb-2">
          <SearchBar
            fromValue={from}
            toValue={to}
            fromLat={fromLat}
            fromLon={fromLon}
            toLat={toLat}
            toLon={toLon}
            rideType={rideType}
            setRideType={setRideType}
            date={date}
            setDate={setDate}
            time={time}
            setTime={setTime}
          />
        </div>

        {date && time && (
          <div className="mb-6 text-sm font-medium text-primary">
            {`${date.getDate().toString().padStart(2, '0')}/${(date.getMonth() + 1)
              .toString()
              .padStart(2, '0')}/${date.getFullYear()} | ${(() => {
              const [h, m] = time.split(':');
              let hour = parseInt(h, 10);
              const ampm = hour >= 12 ? 'pm' : 'am';
              hour = hour % 12 || 12;
              return `${hour.toString().padStart(2, '0')}:${m} ${ampm}`;
            })()}`}
          </div>
        )}

        {hasSearched ? (
          <>
            {distanceKm != null && distanceKm > 0 && (
              <div className="mb-4 text-sm text-muted-foreground flex items-center flex-wrap gap-2 tabular-nums">
                <span>
                  Road distance: <span className="font-semibold text-foreground">{distanceKm} km</span>
                </span>
                {durationMin != null && durationMin > 0 && (
                  <span>
                    &nbsp;·&nbsp; ETA: <span className="font-semibold text-foreground">~{durationMin} min</span>
                  </span>
                )}
                {isInterstate && <span className="text-mode-bus font-medium">· Inter-state route</span>}
                {provider && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-secondary text-secondary-foreground border border-border">
                    via{' '}
                    {provider === 'google'
                      ? 'Google Maps'
                      : provider === 'tomtom'
                      ? 'TomTom'
                      : provider === 'here'
                      ? 'HERE'
                      : provider === 'haversine'
                      ? 'Direct Estimate'
                      : provider.toUpperCase()}
                  </span>
                )}
              </div>
            )}

            <FilterBar
              activeFilter={activeFilter}
              setActiveFilter={setActiveFilter}
              showMap={showMap}
              setShowMap={setShowMap}
              showPublicOption={true}
            />

            <div className="flex flex-col gap-6 mt-6">
              {coordsReady && !isInterstate && (
                <TransitComparisonCard
                  transitSummary={transitSummary}
                  loading={isSearching}
                  isInterstate={isInterstate}
                />
              )}

              {coordsReady && !isInterstate && transitSummary?.inChennaiCoverage && (
                <MetroRouteSvg
                  transitSummary={transitSummary}
                  fromLabel={from}
                  toLabel={to}
                />
              )}

              {showMap && (
                <div className="h-[500px] rounded-xl overflow-hidden">
                  {coordsReady ? (
                    <MapView
                      key={`${from}__${to}`}
                      from={from}
                      to={to}
                      fromLat={effectiveFromLat !== null ? String(effectiveFromLat) : ''}
                      fromLon={effectiveFromLon !== null ? String(effectiveFromLon) : ''}
                      toLat={effectiveToLat !== null ? String(effectiveToLat) : ''}
                      toLon={effectiveToLon !== null ? String(effectiveToLon) : ''}
                      fallbackCenterLat={fallbackCenter?.lat}
                      fallbackCenterLon={fallbackCenter?.lon}
                      polyline={polyline}
                      tripLoading={isSearching}
                      activeBusRoute={activeBusRoute}
                      transitSummary={transitSummary}
                    />
                  ) : (
                    <Skeleton className="h-full w-full rounded-xl" />
                  )}
                </div>
              )}

              <div>
                <ResultsList
                  filter={activeFilter}
                  rides={rides}
                  busRoutes={busRoutes}
                  selectedBusRouteIdx={effectiveBusRouteIdx}
                  onSelectBusRoute={(idx) => setBusRouteSelection({ key: searchKey, index: idx })}
                  loading={isSearching}
                  error={tripError}
                  distanceKm={distanceKm}
                  isInterstate={isInterstate}
                  from={from}
                  to={to}
                  fromLat={effectiveFromLat}
                  fromLon={effectiveFromLon}
                  toLat={effectiveToLat}
                  toLon={effectiveToLon}
                />
              </div>
            </div>
          </>
        ) : (
          <>
            <h2 className="text-xl font-semibold mb-4">History</h2>
            <RecentRides />
          </>
        )}
      </div>
    </div>
  );
}
