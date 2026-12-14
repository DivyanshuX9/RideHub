'use client';

import { useAuth } from '@/components/auth/auth-context';
import { OlaLogo } from '@/components/logos/OlaLogo';
import { RapidoLogo } from '@/components/logos/RapidoLogo';
import { UberLogo } from '@/components/logos/UberLogo';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  CREATE_BOOKING_MUTATION,
  CreateBookingData,
  CreateBookingVariables,
  GraphQLBusRouteMatch,
  MY_BOOKINGS_QUERY,
  MyBookingsData,
  MyBookingsVariables,
} from '@/lib/graphql/operations';
import {
  buildChaloRedirectUrl,
  buildProviderRedirectUrl,
  computeFallbackRideOptions,
  isSafeRedirectUrl,
} from '@/lib/redirects';
import { useMutation } from '@apollo/client/react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  BookmarkCheck,
  Bus,
  Car,
  Check,
  Clock,
  ExternalLink,
  IndianRupee,
  Loader2,
  MapPin,
  Train,
  Zap,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';

export interface RideOption {
  id: string;
  service: string;
  type: string;
  estimated_time: number;
  estimated_price: number;
  distance: number;
  eco_friendly: boolean;
  is_public: boolean;
  operator?: string;
  is_estimate?: boolean;
  fare_note?: string;
  redirect_url?: string;
  redirect_label?: string;
}

interface ResultsListProps {
  filter: 'fastest' | 'cheapest' | 'eco' | 'public';
  rides?: RideOption[];
  busRoutes?: GraphQLBusRouteMatch[];
  selectedBusRouteIdx?: number | null;
  onSelectBusRoute?: (idx: number | null) => void;
  loading?: boolean;
  error?: unknown;
  distanceKm?: number;
  isInterstate?: boolean;
  from?: string;
  to?: string;
  fromLat?: number | null;
  fromLon?: number | null;
  toLat?: number | null;
  toLon?: number | null;
}

function getServiceIcon(service: string) {
  switch ((service || '').trim().toLowerCase()) {
    case 'uber':
      return <UberLogo className="h-12 w-12" />;
    case 'ola':
      return <OlaLogo className="h-10 w-10" />;
    case 'rapido':
      return <RapidoLogo className="h-12 w-12" />;
    case 'namma yatri':
    case 'nammayatri':
      return <Car className="h-8 w-8 text-emerald-500" />;
    case 'metro':
      return <Train className="h-8 w-8 text-blue-500" />;
    case 'bus':
      return <Bus className="h-8 w-8 text-blue-500" />;
    default:
      return <Car className="h-8 w-8" />;
  }
}

function applyFilter(rides: RideOption[], filter: string): RideOption[] {
  switch (filter) {
    case 'fastest':
      return [...rides].filter((r) => !r.is_public).sort((a, b) => a.estimated_time - b.estimated_time);
    case 'cheapest':
      return [...rides].filter((r) => !r.is_public).sort((a, b) => a.estimated_price - b.estimated_price);
    case 'eco':
      return rides.filter((r) => r.eco_friendly);
    case 'public':
      return rides.filter((r) => r.is_public);
    default:
      return rides;
  }
}

export function ResultsList({
  filter,
  rides,
  busRoutes = [],
  selectedBusRouteIdx = null,
  onSelectBusRoute,
  loading = false,
  error,
  distanceKm,
  isInterstate = false,
  from = '',
  to = '',
  fromLat = null,
  fromLon = null,
  toLat = null,
  toLon = null,
}: ResultsListProps) {
  const { user } = useAuth();
  const router = useRouter();
  const [bookingStatus, setBookingStatus] = useState<Record<string, 'idle' | 'booking' | 'booked' | 'error'>>({});
  const [createBooking] = useMutation<CreateBookingData, CreateBookingVariables>(CREATE_BOOKING_MUTATION);

  useEffect(() => {
    setBookingStatus({});
  }, [from, to, rides]);

  const usingOfflineFallback = Boolean(error) && (!rides || rides.length === 0);

  const source = useMemo(() => {
    if (rides && rides.length > 0) return rides;
    if (usingOfflineFallback) {
      return computeFallbackRideOptions({
        from,
        to,
        distanceKm,
        fromLat,
        fromLon,
        toLat,
        toLon,
        isInterstate,
      });
    }
    return [];
  }, [rides, usingOfflineFallback, from, to, distanceKm, fromLat, fromLon, toLat, toLon, isInterstate]);

  if (loading && (!rides || rides.length === 0)) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {[...Array(4)].map((_, i) => (
          <Skeleton key={i} className="h-36 w-full mb-2" />
        ))}
      </div>
    );
  }

  // Interstate: no intra-city public transport
  if (filter === 'public' && isInterstate) {
    return (
      <Card className="border-dashed">
        <CardContent className="p-8 flex flex-col items-center justify-center text-center gap-3">
          <Bus className="h-10 w-10 text-muted-foreground" />
          <p className="font-semibold">No public transport available</p>
          <p className="text-sm text-muted-foreground">
            City Bus and Metro are not available for inter-state routes. Please choose a cab or bike.
          </p>
        </CardContent>
      </Card>
    );
  }

  const filtered = applyFilter(source, filter);

  if (filtered.length === 0) {
    return (
      <Card className="border-dashed">
        <CardContent className="p-6 flex flex-col items-center justify-center text-center gap-3">
          <p className="text-muted-foreground">No ride options found for this filter.</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {usingOfflineFallback && (
        <div className="flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>
            Live pricing service is temporarily unreachable. Showing deterministic INR <strong>Offline Estimate</strong> fares.
          </span>
        </div>
      )}

      <AnimatePresence mode="wait">
        <motion.div key={filter} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          {filtered.map((option, index) => {
            const fallbackRedirect = buildProviderRedirectUrl({
              service: option.service,
              type: option.type,
              from,
              to,
              fromLat,
              fromLon,
              toLat,
              toLon,
            });
            const candidateUrl = option.redirect_url || fallbackRedirect.url;
            const safeRedirectUrl = isSafeRedirectUrl(candidateUrl) ? candidateUrl : null;
            const redirectLabel = option.redirect_label || fallbackRedirect.label;
            const chaloRedirect = option.service.trim().toLowerCase() === 'bus' ? buildChaloRedirectUrl() : null;
            const safeChaloUrl = chaloRedirect && isSafeRedirectUrl(chaloRedirect.url) ? chaloRedirect.url : null;
            const status = bookingStatus[option.id] || 'idle';

            return (
              <motion.div
                key={option.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25, delay: index * 0.05 }}
                whileHover={{ scale: 1.005 }}
                className="mb-3"
              >
                <Card
                  className={`overflow-hidden shadow-sm hover:shadow-md transition-shadow ${
                    option.is_public ? 'border-l-4 border-blue-500' : ''
                  }`}
                >
                  <CardContent className="p-0">
                    <div className="grid grid-cols-1 md:grid-cols-4">
                      <div className="bg-primary/5 p-4 flex items-center justify-center md:border-r border-border">
                        <div className="flex flex-col items-center text-center">
                          {getServiceIcon(option.service)}
                          <div className="text-xs font-medium mt-1">{option.service}</div>
                          <div className="text-xs text-muted-foreground">{option.type}</div>
                        </div>
                      </div>

                      <div className="col-span-2 p-4 space-y-2.5">
                        <div className="flex items-center flex-wrap gap-2.5">
                          <div className="flex items-center">
                            <Clock className="h-4 w-4 text-muted-foreground mr-1" />
                            <span className="text-sm font-medium">{option.estimated_time} min</span>
                          </div>
                          <div className="flex items-center">
                            <IndianRupee className="h-4 w-4 text-muted-foreground mr-0.5" />
                            <span className="text-sm font-medium">{option.estimated_price.toFixed(0)}</span>
                          </div>
                          {option.eco_friendly && (
                            <Badge variant="outline" className="flex items-center gap-1">
                              <Zap className="h-3 w-3" /> Eco
                            </Badge>
                          )}
                          {(option.is_estimate || usingOfflineFallback) && (
                            <Badge variant="secondary" className="text-xs">
                              {usingOfflineFallback ? 'Offline Estimate' : 'Estimated'}
                            </Badge>
                          )}
                          {option.operator && (
                            <Badge variant="outline" className="text-xs">
                              {option.operator}
                            </Badge>
                          )}
                        </div>

                        <div className="space-y-1">
                          <div className="text-sm text-muted-foreground">
                            {option.distance.toFixed(1)} km road distance
                          </div>
                          {option.fare_note && (
                            <div className="text-xs text-muted-foreground">{option.fare_note}</div>
                          )}
                          <div className="flex flex-wrap gap-1.5 pt-0.5">
                            {filter === 'fastest' && index === 0 && (
                              <Badge variant="secondary">Fastest Option</Badge>
                            )}
                            {filter === 'cheapest' && index === 0 && (
                              <Badge variant="secondary">Best Value</Badge>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="bg-card p-4 flex flex-col justify-center items-stretch md:items-end gap-2 border-t md:border-t-0 md:border-l border-border">
                        <div className="text-lg font-semibold flex items-center justify-center md:justify-end">
                          <IndianRupee className="h-4 w-4" />
                          {option.estimated_price.toFixed(0)}
                        </div>

                        {safeRedirectUrl && (
                          <Button size="sm" className="w-full md:w-auto" asChild>
                            <a href={safeRedirectUrl} target="_blank" rel="noopener noreferrer">
                              {redirectLabel}
                              <ExternalLink className="h-3.5 w-3.5 ml-1.5" />
                            </a>
                          </Button>
                        )}

                        {safeChaloUrl && chaloRedirect && (
                          <Button size="sm" variant="secondary" className="w-full md:w-auto" asChild>
                            <a href={safeChaloUrl} target="_blank" rel="noopener noreferrer">
                              {chaloRedirect.label}
                              <ExternalLink className="h-3.5 w-3.5 ml-1.5" />
                            </a>
                          </Button>
                        )}

                        <Button
                          size="sm"
                          variant="outline"
                          className="w-full md:w-auto"
                          disabled={status === 'booking' || status === 'booked'}
                          onClick={async () => {
                            if (!user?.id || user.id === 'guest' || !user?.sessionToken) {
                              router.push('/login');
                              return;
                            }
                            setBookingStatus((prev) => ({ ...prev, [option.id]: 'booking' }));
                            try {
                              const fromLocation = from || 'Pickup Location';
                              const toLocation = to || 'Dropoff Location';
                              const { data } = await createBooking({
                                variables: {
                                  input: {
                                    userId: user.id,
                                    fromLocation,
                                    toLocation,
                                    service: option.service,
                                    rideType: option.type,
                                    price: option.estimated_price,
                                    distance: option.distance,
                                    duration: option.estimated_time,
                                    status: 'scheduled',
                                  },
                                },
                                optimisticResponse: {
                                  createBooking: {
                                    __typename: 'BookingType',
                                    id: `optimistic-${option.id}-${Date.now()}`,
                                    userId: user.id,
                                    fromLocation,
                                    toLocation,
                                    service: option.service,
                                    rideType: option.type,
                                    price: option.estimated_price,
                                    distance: option.distance,
                                    duration: option.estimated_time,
                                    status: 'scheduled',
                                  },
                                },
                                update(cache, result) {
                                  const created = result.data?.createBooking;
                                  if (!created) return;
                                  const existing = cache.readQuery<MyBookingsData, MyBookingsVariables>({
                                    query: MY_BOOKINGS_QUERY,
                                    variables: { userId: user.id },
                                  });
                                  if (existing?.bookings) {
                                    cache.writeQuery<MyBookingsData, MyBookingsVariables>({
                                      query: MY_BOOKINGS_QUERY,
                                      variables: { userId: user.id },
                                      data: {
                                        bookings: [
                                          created,
                                          ...existing.bookings.filter((b) => b.id !== created.id),
                                        ],
                                      },
                                    });
                                  }
                                },
                              });
                              if (data?.createBooking) {
                                setBookingStatus((prev) => ({ ...prev, [option.id]: 'booked' }));
                                setTimeout(() => {
                                  router.push('/bookings');
                                }, 900);
                              } else {
                                setBookingStatus((prev) => ({ ...prev, [option.id]: 'error' }));
                              }
                            } catch {
                              setBookingStatus((prev) => ({ ...prev, [option.id]: 'error' }));
                            }
                          }}
                        >
                          {status === 'booking' ? (
                            <span className="flex items-center gap-1.5">
                              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Saving...
                            </span>
                          ) : status === 'booked' ? (
                            <span className="flex items-center gap-1.5 text-green-600">
                              <Check className="h-3.5 w-3.5" /> Saved!
                            </span>
                          ) : status === 'error' ? (
                            'Retry Save'
                          ) : (
                            <span className="flex items-center gap-1.5">
                              <BookmarkCheck className="h-3.5 w-3.5" /> Save Trip
                            </span>
                          )}
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            );
          })}
        </motion.div>
      </AnimatePresence>

      {busRoutes.length > 0 && (filter === 'public' || filter === 'eco') && !isInterstate && (
        <Card className="border-emerald-500/30 bg-emerald-500/5">
          <CardContent className="p-4 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <Bus className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                <h3 className="font-semibold text-sm">Chennai MTC Bus Routes (GTFS Schedule)</h3>
              </div>
              {isSafeRedirectUrl(buildChaloRedirectUrl().url) && (
                <Button size="sm" variant="outline" asChild>
                  <a href={buildChaloRedirectUrl().url} target="_blank" rel="noopener noreferrer">
                    Open in Chalo
                    <ExternalLink className="h-3.5 w-3.5 ml-1.5" />
                  </a>
                </Button>
              )}
            </div>

            <div className="space-y-2.5">
              {busRoutes.map((route, idx) => {
                const isSelected = selectedBusRouteIdx === idx;
                return (
                  <div
                    key={`${route.routeNumber}-${route.fromStop}-${route.toStop}-${idx}`}
                    className={`rounded-lg border p-3 bg-background/80 flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                      isSelected ? 'border-emerald-500 ring-1 ring-emerald-500/40' : 'border-border'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center flex-wrap gap-2">
                        <Badge className="bg-emerald-600 hover:bg-emerald-600 text-white">
                          Bus {route.routeNumber}
                        </Badge>
                        {route.isTransfer && route.transferStopName && (
                          <Badge variant="outline" className="text-xs">
                            Transfer at {route.transferStopName}
                          </Badge>
                        )}
                        <span className="text-xs text-muted-foreground">
                          Next: <strong className="text-foreground">{route.nextDeparture}</strong>
                          {route.waitMin <= 90 ? ` (in ${route.waitMin} min)` : ` (~${route.headwayMin} min headway)`}
                        </span>
                      </div>
                      <div className="text-xs text-muted-foreground">
                        Board: <span className="text-foreground font-medium">{route.fromStop}</span> ({route.walkFromKm.toFixed(1)} km walk)
                        {' → '}
                        Alight: <span className="text-foreground font-medium">{route.toStop}</span> ({route.walkToKm.toFixed(1)} km walk)
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {route.stopCount} stops · ~{route.rideMin} min ride · ₹{route.fare.toFixed(0)} MTC slab
                      </div>
                    </div>

                    {onSelectBusRoute && (
                      <Button
                        size="sm"
                        variant={isSelected ? 'default' : 'outline'}
                        onClick={() => onSelectBusRoute(isSelected ? null : idx)}
                        className="shrink-0"
                      >
                        <MapPin className="h-3.5 w-3.5 mr-1.5" />
                        {isSelected ? 'Showing on Map' : 'Show Stops on Map'}
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
