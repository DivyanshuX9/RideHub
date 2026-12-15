'use client';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import type {
  GraphQLModeEtaComparison,
  GraphQLTransitSummary,
} from '@/lib/graphql/operations';
import { getCmrlLineStyle, getModeStyle } from '@/lib/mode-colors';
import {
  Bus,
  Clock,
  Footprints,
  GitMerge,
  IndianRupee,
  Info,
  Train,
} from 'lucide-react';
import React from 'react';

interface TransitComparisonCardProps {
  transitSummary: GraphQLTransitSummary | null;
  loading?: boolean;
  isInterstate?: boolean;
}

function formatBreakdown(item: GraphQLModeEtaComparison): string {
  const parts = [
    `Walk ${item.walkMin}m`,
    `Wait ${item.waitMin}m`,
    `Ride ${item.rideMin}m`,
  ];
  if (item.transferMin > 0) {
    parts.push(`Transfer ${item.transferMin}m`);
  }
  return parts.join(' · ');
}

export function TransitComparisonCard({
  transitSummary,
  loading = false,
  isInterstate = false,
}: TransitComparisonCardProps) {
  if (isInterstate) return null;

  if (loading && !transitSummary) {
    return (
      <Card className="border-border bg-card">
        <CardContent className="p-4 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Skeleton className="h-24 w-full rounded-lg" />
            <Skeleton className="h-24 w-full rounded-lg" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Skeleton className="h-32 w-full rounded-lg" />
            <Skeleton className="h-32 w-full rounded-lg" />
            <Skeleton className="h-32 w-full rounded-lg" />
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!transitSummary) return null;

  const {
    inChennaiCoverage,
    nearestMetroOrigin,
    nearestMetroDest,
    upcomingBus,
    busOnly,
    metroOnly,
    busPlusMetro,
    fastestPublicMode,
  } = transitSummary;

  const comparisons: GraphQLModeEtaComparison[] = [busOnly, metroOnly, busPlusMetro];
  const minEta = comparisons.reduce<number | null>((acc, item) => {
    if (!item.available || item.totalEtaMin === null) return acc;
    if (acc === null || item.totalEtaMin < acc) return item.totalEtaMin;
    return acc;
  }, null);

  return (
    <Card className="border-border bg-card">
      <CardHeader className="pb-3">
        <CardTitle className="text-base font-semibold flex items-center justify-between flex-wrap gap-2">
          <span>Public Transit &amp; Multimodal ETA Comparison</span>
          <span className="text-xs font-normal text-muted-foreground">
            {inChennaiCoverage ? 'Chennai GTFS (CMRL Metro + MTC Bus)' : 'City-level Transit Estimate'}
          </span>
        </CardTitle>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Section 1: Nearest Metro & Next Upcoming Bus (or non-Chennai banner) */}
        {inChennaiCoverage ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Nearest Metro Station Card */}
            <div className="rounded-lg border border-border border-l-4 border-l-mode-metro bg-mode-metro/5 p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Train className="h-4 w-4 text-mode-metro shrink-0" />
                  <span className="text-xs font-semibold uppercase tracking-wide text-mode-metro">
                    Nearest Metro Station
                  </span>
                </div>
                {nearestMetroOrigin && (
                  <Badge
                    variant="outline"
                    className={`text-xs shrink-0 ${getCmrlLineStyle(nearestMetroOrigin.lines).textClass} ${getCmrlLineStyle(nearestMetroOrigin.lines).borderClass} ${getCmrlLineStyle(nearestMetroOrigin.lines).bgSoftClass}`}
                  >
                    {getCmrlLineStyle(nearestMetroOrigin.lines).label}
                  </Badge>
                )}
              </div>

              {nearestMetroOrigin ? (
                <div className="space-y-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="font-semibold text-sm text-foreground truncate">
                      {nearestMetroOrigin.name}
                    </p>
                    <span className="text-xs font-medium text-muted-foreground tabular-nums shrink-0 flex items-center gap-1">
                      <Footprints className="h-3.5 w-3.5 text-mode-metro" />
                      {nearestMetroOrigin.walkKm.toFixed(1)} km · {nearestMetroOrigin.walkMin} min walk
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground tabular-nums">
                    <span>
                      Next train:{' '}
                      <strong className="text-foreground">
                        {nearestMetroOrigin.nextDeparture || 'Schedule N/A'}
                      </strong>
                      {nearestMetroOrigin.waitMin != null && nearestMetroOrigin.waitMin <= 60
                        ? ` (in ${nearestMetroOrigin.waitMin} min)`
                        : ''}
                    </span>
                    <span>~{nearestMetroOrigin.headwayMin} min headway</span>
                  </div>
                  {nearestMetroDest && (
                    <p className="text-xs text-muted-foreground tabular-nums pt-0.5">
                      Dropoff station:{' '}
                      <span className="text-foreground font-medium">{nearestMetroDest.name}</span> (
                      {nearestMetroDest.walkKm.toFixed(1)} km · {nearestMetroDest.walkMin} min walk)
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  No CMRL Metro station found near pickup.
                </p>
              )}
            </div>

            {/* Next Upcoming Bus Card */}
            <div className="rounded-lg border border-border border-l-4 border-l-mode-bus bg-mode-bus/5 p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Bus className="h-4 w-4 text-mode-bus shrink-0" />
                  <span className="text-xs font-semibold uppercase tracking-wide text-mode-bus">
                    Next Upcoming Bus
                  </span>
                </div>
                {upcomingBus && (
                  <Badge className="text-xs shrink-0 bg-mode-bus text-mode-bus-foreground hover:bg-mode-bus/90">
                    MTC {upcomingBus.routeNumber}
                  </Badge>
                )}
              </div>

              {upcomingBus ? (
                <div className="space-y-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="font-semibold text-sm text-foreground truncate">
                      {upcomingBus.fromStop}
                    </p>
                    <span className="text-xs font-medium text-muted-foreground tabular-nums shrink-0 flex items-center gap-1">
                      <Footprints className="h-3.5 w-3.5 text-mode-bus" />
                      {upcomingBus.walkFromKm.toFixed(1)} km · {upcomingBus.walkFromMin} min walk
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground tabular-nums">
                    <span>
                      Next:{' '}
                      <strong className="text-foreground">{upcomingBus.nextDeparture}</strong>
                      {upcomingBus.waitMin <= 90 ? ` (in ${upcomingBus.waitMin} min)` : ''}
                    </span>
                    <span>~{upcomingBus.headwayMin} min headway</span>
                  </div>
                  {upcomingBus.toStop && (
                    <p className="text-xs text-muted-foreground truncate pt-0.5">
                      Towards <span className="text-foreground font-medium">{upcomingBus.toStop}</span>
                      {upcomingBus.stopCount > 0 ? ` · ${upcomingBus.stopCount} stops` : ''}
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  No upcoming MTC bus stop found within walking distance.
                </p>
              )}
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2 rounded-lg border border-border bg-secondary/50 px-3 py-2 text-xs text-muted-foreground">
            <Info className="h-4 w-4 shrink-0 text-mode-metro" />
            <span>
              City-level transit comparison (Chennai GTFS station timing active for Chennai routes)
            </span>
          </div>
        )}

        {/* Section 2: 3-Way Journey ETA Comparison */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {comparisons.map((item) => {
            const style = getModeStyle(item.mode);
            const isFastest =
              item.available &&
              item.totalEtaMin !== null &&
              (fastestPublicMode === item.mode || (minEta !== null && item.totalEtaMin === minEta));
            const deltaMin =
              item.available && item.totalEtaMin !== null && minEta !== null
                ? item.totalEtaMin - minEta
                : null;

            return (
              <div
                key={item.mode}
                className={`rounded-lg border border-border ${style.borderLeftClass} bg-card p-3.5 flex flex-col justify-between gap-2.5`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <Badge className={`text-xs ${style.badgeClass}`}>
                      {item.mode === 'bus_only' && <Bus className="h-3 w-3 mr-1" />}
                      {item.mode === 'metro_only' && <Train className="h-3 w-3 mr-1" />}
                      {item.mode === 'bus_plus_metro' && <GitMerge className="h-3 w-3 mr-1" />}
                      {item.label}
                    </Badge>

                    {item.available && item.totalEtaMin !== null ? (
                      isFastest ? (
                        <Badge
                          variant="outline"
                          className="text-xs border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 tabular-nums"
                        >
                          Fastest
                        </Badge>
                      ) : deltaMin !== null && deltaMin > 0 ? (
                        <Badge variant="secondary" className="text-xs tabular-nums">
                          +{deltaMin} min
                        </Badge>
                      ) : null
                    ) : (
                      <Badge variant="outline" className="text-xs text-muted-foreground">
                        Unavailable
                      </Badge>
                    )}
                  </div>

                  {item.available && item.totalEtaMin !== null ? (
                    <>
                      <div className="flex items-baseline justify-between gap-2 tabular-nums">
                        <div className="flex items-center gap-1 text-lg font-bold text-foreground">
                          <Clock className={`h-4 w-4 ${style.textClass}`} />
                          <span>{item.totalEtaMin} min</span>
                        </div>
                        {item.fare != null && (
                          <div className="flex items-center text-sm font-semibold text-foreground">
                            <IndianRupee className="h-3.5 w-3.5" />
                            <span>{Math.round(item.fare)}</span>
                          </div>
                        )}
                      </div>

                      <div className="text-xs text-muted-foreground tabular-nums">
                        {formatBreakdown(item)}
                      </div>

                      {item.summary && (
                        <p className="text-xs text-foreground/90 leading-snug">{item.summary}</p>
                      )}
                    </>
                  ) : (
                    <div className="space-y-1 pt-1">
                      <p className="text-xs text-muted-foreground leading-snug">
                        {item.unavailableReason || 'Option unavailable for this route'}
                      </p>
                      {item.transferStation && (
                        <p className="text-xs font-medium text-mode-combo">
                          Transfer hub: {item.transferStation}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
