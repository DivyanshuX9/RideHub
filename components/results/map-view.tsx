'use client';

import type { GraphQLBusRouteMatch, GraphQLTransitSummary } from '@/lib/graphql/operations';
import { Bus, MapPin, Train } from 'lucide-react';
import dynamic from 'next/dynamic';

interface MapViewProps {
  from: string;
  to: string;
  fromLat?: string;
  fromLon?: string;
  toLat?: string;
  toLon?: string;
  fallbackCenterLat?: number;
  fallbackCenterLon?: number;
  polyline?: [number, number][];
  tripLoading?: boolean;
  activeBusRoute?: GraphQLBusRouteMatch | null;
  transitSummary?: GraphQLTransitSummary | null;
}

const LeafletMap = dynamic(() => import('./leaflet-map'), { ssr: false });

export function MapView({
  from,
  to,
  fromLat = '',
  fromLon = '',
  toLat = '',
  toLon = '',
  fallbackCenterLat,
  fallbackCenterLon,
  polyline,
  tripLoading = false,
  activeBusRoute = null,
  transitSummary = null,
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
        fallbackCenterLat={fallbackCenterLat}
        fallbackCenterLon={fallbackCenterLon}
        polyline={polyline}
        tripLoading={tripLoading}
        activeBusRoute={activeBusRoute}
        transitSummary={transitSummary}
      />
      <div className="absolute bottom-4 left-4 right-4 z-[1000] bg-card/90 backdrop-blur-sm p-3 rounded-lg shadow border border-border text-xs flex items-center justify-between flex-wrap gap-2 pointer-events-none">
        <div className="flex items-center gap-2 min-w-0">
          <MapPin className="h-4 w-4 text-primary shrink-0" />
          <span className="text-muted-foreground truncate">{from} → {to}</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {transitSummary?.inChennaiCoverage && transitSummary.nearestMetroOrigin && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-mode-metro/15 text-mode-metro border border-mode-metro/30 font-medium">
              <Train className="h-3 w-3" />
              CMRL {transitSummary.nearestMetroOrigin.name}
            </span>
          )}
          {activeBusRoute && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-mode-bus/15 text-mode-bus border border-mode-bus/30 font-medium">
              <Bus className="h-3 w-3" />
              MTC {activeBusRoute.routeNumber} · {activeBusRoute.stopCount} stops
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
