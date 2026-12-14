'use client';

import type { GraphQLBusRouteMatch } from '@/lib/graphql/operations';
import { MapPin } from 'lucide-react';
import dynamic from 'next/dynamic';

interface MapViewProps {
  from: string;
  to: string;
  fromLat?: string;
  fromLon?: string;
  toLat?: string;
  toLon?: string;
  polyline?: [number, number][];
  tripLoading?: boolean;
  activeBusRoute?: GraphQLBusRouteMatch | null;
}

const LeafletMap = dynamic(() => import('./leaflet-map'), { ssr: false });

export function MapView({
  from,
  to,
  fromLat = '',
  fromLon = '',
  toLat = '',
  toLon = '',
  polyline,
  tripLoading = false,
  activeBusRoute = null,
}: MapViewProps) {
  return (
    <div className="h-full w-full relative rounded-xl overflow-hidden border border-border">
      <LeafletMap
        from={from}
        to={to}
        fromLat={fromLat}
        fromLon={fromLon}
        toLat={toLat}
        toLon={toLon}
        polyline={polyline}
        tripLoading={tripLoading}
        activeBusRoute={activeBusRoute}
      />
      <div className="absolute bottom-4 left-4 right-4 z-[1000] bg-card/90 backdrop-blur-sm p-3 rounded-lg shadow border border-border text-xs flex items-center justify-between gap-2 pointer-events-none">
        <div className="flex items-center gap-2 min-w-0">
          <MapPin className="h-4 w-4 text-primary shrink-0" />
          <span className="text-muted-foreground truncate">{from} → {to}</span>
        </div>
        {activeBusRoute && (
          <span className="shrink-0 font-medium text-emerald-600 dark:text-emerald-400">
            MTC {activeBusRoute.routeNumber} · {activeBusRoute.stopCount} stops
          </span>
        )}
      </div>
    </div>
  );
}
