'use client';

import { RecentRides } from '@/components/home/recent-rides';
import { SearchBar } from '@/components/home/search-bar';
import { FilterBar } from '@/components/results/filter-bar';
import { MapView } from '@/components/results/map-view';
import { ResultsList } from '@/components/results/results-list';
import { Skeleton } from '@/components/ui/skeleton';
import { TRIP_SEARCH_QUERY, TripSearchData, TripSearchVariables } from '@/lib/graphql/operations';
import { useQuery } from '@apollo/client/react';
import { motion } from 'framer-motion';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useState } from 'react';

interface RideOption {
  id: string; service: string; type: string;
  estimated_time: number; estimated_price: number;
  distance: number; eco_friendly: boolean; is_public: boolean;
}

export default function ResultsPage() {
  return (
    <Suspense fallback={<ResultsPageLoader />}>
      <ResultsPageContent />
    </Suspense>
  );
}

function ResultsPageLoader() {
  const [show, setShow] = useState(false);
  useEffect(() => { const t = setTimeout(() => setShow(true), 400); return () => clearTimeout(t); }, []);
  if (!show) return null;
  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 w-full max-w-6xl px-4">
        {[...Array(6)].map((_, i) => <Skeleton key={i} className="h-40 w-full mb-4" />)}
      </div>
    </div>
  );
}

function ResultsPageContent() {
  const searchParams = useSearchParams();
  const from    = searchParams.get('from')    || '';
  const to      = searchParams.get('to')      || '';
  const fromLat = searchParams.get('fromLat') || '';
  const fromLon = searchParams.get('fromLon') || '';
  const toLat   = searchParams.get('toLat')   || '';
  const toLon   = searchParams.get('toLon')   || '';

  const [activeFilter, setActiveFilter] = useState<'fastest' | 'cheapest' | 'eco' | 'public'>('fastest');
  const [showMap, setShowMap]     = useState(true);
  const [rideType, setRideType]   = useState('now');
  const [date, setDate]           = useState<Date | undefined>(new Date());
  const [time, setTime]           = useState('');
  const [hasSearched, setHasSearched] = useState(!!(from && to));
  const [isLoading, setIsLoading] = useState(false);

  const [resolvedCoords, setResolvedCoords] = useState<{
    fromLat: number | null;
    fromLon: number | null;
    toLat: number | null;
    toLon: number | null;
    ready: boolean;
  }>({
    fromLat: fromLat ? parseFloat(fromLat) : null,
    fromLon: fromLon ? parseFloat(fromLon) : null,
    toLat: toLat ? parseFloat(toLat) : null,
    toLon: toLon ? parseFloat(toLon) : null,
    ready: Boolean(fromLat && fromLon && toLat && toLon),
  });

  // Geocode missing coordinates when user submits raw location text without autocomplete selection
  useEffect(() => {
    if (!from || !to) return;

    const initialFromLat = fromLat ? parseFloat(fromLat) : null;
    const initialFromLon = fromLon ? parseFloat(fromLon) : null;
    const initialToLat = toLat ? parseFloat(toLat) : null;
    const initialToLon = toLon ? parseFloat(toLon) : null;

    if (
      initialFromLat !== null &&
      initialFromLon !== null &&
      initialToLat !== null &&
      initialToLon !== null
    ) {
      setResolvedCoords({
        fromLat: initialFromLat,
        fromLon: initialFromLon,
        toLat: initialToLat,
        toLon: initialToLon,
        ready: true,
      });
      return;
    }

    let cancelled = false;
    setResolvedCoords((prev) => ({ ...prev, ready: false }));

    async function geocodeMissing() {
      let fLat = initialFromLat;
      let fLon = initialFromLon;
      let tLat = initialToLat;
      let tLon = initialToLon;

      if (fLat === null || fLon === null) {
        try {
          const res = await fetch(
            `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(from)}&format=json&limit=1`,
            { headers: { 'Accept-Language': 'en' } }
          );
          const d = await res.json();
          if (d?.[0]) {
            fLat = parseFloat(d[0].lat);
            fLon = parseFloat(d[0].lon);
          }
        } catch {
          /* ignore */
        }
      }

      if (tLat === null || tLon === null) {
        try {
          const res = await fetch(
            `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(to)}&format=json&limit=1`,
            { headers: { 'Accept-Language': 'en' } }
          );
          const d = await res.json();
          if (d?.[0]) {
            tLat = parseFloat(d[0].lat);
            tLon = parseFloat(d[0].lon);
          }
        } catch {
          /* ignore */
        }
      }

      if (!cancelled) {
        setResolvedCoords({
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
    };
  }, [from, to, fromLat, fromLon, toLat, toLon]);

  // Unified GraphQL tripSearch (route + polyline + ride options in one round trip)
  const { data: tripData } = useQuery<TripSearchData, TripSearchVariables>(TRIP_SEARCH_QUERY, {
    variables: {
      input: {
        fromLocation: from,
        toLocation: to,
        fromLat: resolvedCoords.fromLat,
        fromLon: resolvedCoords.fromLon,
        toLat: resolvedCoords.toLat,
        toLon: resolvedCoords.toLon,
      },
      includePolyline: showMap,
    },
    skip: !from || !to || !resolvedCoords.ready,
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
    }));
  }, [tripData]);

  const routeInfo = tripData?.tripSearch?.route;
  const distanceKm = routeInfo?.distanceKm;
  const durationMin = routeInfo?.durationMin;
  const isInterstate = Boolean(routeInfo?.isInterstate);
  const polyline = routeInfo?.polyline;
  const provider = routeInfo?.provider ?? undefined;

  const handleSearch = (searchFrom: string, searchTo: string) => {
    if (searchFrom && searchTo) {
      setHasSearched(true);
      setIsLoading(true);
      setTimeout(() => setIsLoading(false), 1000);
    }
  };

  return (
    <div className="min-h-screen pt-20">
      <div className="max-w-7xl mx-auto px-4 md:px-6 lg:px-8 py-6">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mb-6">
          <h1 className="text-2xl font-bold">Ride Options</h1>
        </motion.div>

        <div className="mb-2">
          <SearchBar
            fromValue={from} toValue={to}
            rideType={rideType} setRideType={setRideType}
            date={date} setDate={setDate}
            time={time} setTime={setTime}
            onSearch={handleSearch}
          />
        </div>

        {date && time && (
          <div className="mb-6 text-sm font-medium text-primary">
            {`${date.getDate().toString().padStart(2,'0')}/${(date.getMonth()+1).toString().padStart(2,'0')}/${date.getFullYear()} | ${(() => {
              const [h, m] = time.split(':');
              let hour = parseInt(h, 10);
              const ampm = hour >= 12 ? 'pm' : 'am';
              hour = hour % 12 || 12;
              return `${hour.toString().padStart(2,'0')}:${m} ${ampm}`;
            })()}`}
          </div>
        )}

        {hasSearched ? (
          isLoading ? (
            <div className="flex flex-col items-center justify-center py-16">
              <motion.div initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.5 }} className="mb-4">
                <svg className="animate-spin h-10 w-10 text-primary" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                </svg>
              </motion.div>
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }} className="text-lg font-semibold text-primary">
                Fetching rides...
              </motion.div>
            </div>
          ) : (
            <>
              {distanceKm && (
                <div className="mb-4 text-sm text-muted-foreground flex items-center flex-wrap gap-2">
                  <span>Road distance: <span className="font-semibold text-foreground">{distanceKm} km</span></span>
                  {durationMin && <span>&nbsp;·&nbsp; ETA: <span className="font-semibold text-foreground">~{durationMin} min</span></span>}
                  {isInterstate && <span className="text-amber-600 font-medium">· Inter-state route</span>}
                  {provider && (
                    <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-secondary text-secondary-foreground border border-border">
                      via {provider === 'google' ? 'Google Maps' : provider === 'tomtom' ? 'TomTom' : provider === 'here' ? 'HERE' : provider === 'haversine' ? 'Direct Estimate' : provider.toUpperCase()}
                    </span>
                  )}
                </div>
              )}
              <FilterBar
                activeFilter={activeFilter} setActiveFilter={setActiveFilter}
                showMap={showMap} setShowMap={setShowMap}
                showPublicOption={true}
              />
              <div className="flex flex-col gap-6 mt-6">
                {showMap && (
                  <motion.div layout className="h-[500px] rounded-xl overflow-hidden">
                    <MapView
                      key={`${from}__${to}`}
                      from={from} to={to}
                      fromLat={fromLat} fromLon={fromLon}
                      toLat={toLat} toLon={toLon}
                      polyline={polyline}
                    />
                  </motion.div>
                )}
                <motion.div layout>
                  <ResultsList
                    filter={activeFilter}
                    rides={rides}
                    distanceKm={distanceKm}
                    isInterstate={isInterstate}
                    from={from}
                    to={to}
                  />
                </motion.div>
              </div>
            </>
          )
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
